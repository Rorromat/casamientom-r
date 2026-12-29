'use strict';
const {test, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID, randomBytes} = require('node:crypto');
const {memoria} = require('./memoria.cjs');
require('../web/motor.js');

const corte = Date.parse('2027-02-05T00:00:00-03:00');
let reloj;
beforeEach(t => {
  reloj = Date.parse('2027-01-02T12:00:00-03:00');
  t.mock.method(Date, 'now', () => reloj);
});
const clave = () => randomBytes(32).toString('base64url');
const persona = id => ({id, nombre:'Prueba de homónimos'});
const estado = token => ({accion:'estado', token});
const pedido = token => ({
  accion:'guardar', token, intento:randomUUID(), revision:0,
  respuesta:{nombre:'Persona ficticia', asiste:true, restricciones:['Vegetariana','Otra'],
    dietaOtra:'Sin nueces', canciones:['Tema uno', 'Tema dos', 'Tema tres'], mensaje:'Texto de prueba'}
});
const valido = r => {
  assert.equal(r.ok, true, r.error || 'Se esperaba una respuesta exitosa');
  return r;
};
const rechazado = (r, error) => {
  assert.equal(r.ok, false);
  if (error) assert.equal(r.error, error);
};
async function preparar(invitados = [persona('A'), persona('B')], abrir = true) {
  const db = memoria();
  const motor = globalThis.crearMYR(db);
  const llave = clave();
  const admin = b => motor.admin(b);
  const enviar = b => motor.enviar(b);
  valido(await admin({accion:'inicializar', llave}));
  const enlaces = invitados.length ? valido(await admin({accion:'alta', invitados})).enlaces : [];
  if (abrir) valido(await admin({accion:'control', abierta:true}));
  return {db, motor, admin, enviar, llave, enlaces, token:enlaces[0]?.token, otro:enlaces[1]?.token};
}

test('El doble local exige lecturas previas y revierte escrituras interrumpidas', async () => {
  const db = memoria();
  await db.set('prueba/a', {valor:1});
  await assert.rejects(db.tx(async t => {
    t.update('prueba/a', {valor:2});
    await t.get('prueba/a');
  }), /Lectura/);
  assert.equal((await db.get('prueba/a')).valor, 1);
  assert.equal(await db.get('prueba/b'), null);
});

test('La llave inicial no puede reemplazarse. Cada invitación habilitada entrega la misma clave', async () => {
  const {motor, admin, enviar, llave, token, otro, db} = await preparar(undefined, false);
  assert.match(token, /^[a-zA-Z0-9_-]{43}$/);
  assert.notEqual(token, otro);
  assert.equal(await motor.desbloquear(token), llave);
  assert.equal(await globalThis.crearMYR(db).desbloquear(otro), llave);
  rechazado(await admin({accion:'inicializar', llave:clave()}));
  assert.equal(await motor.desbloquear(token), llave);
  await assert.rejects(motor.desbloquear(clave()));
  rechazado(await enviar(estado(clave())), 'enlace');
  assert.deepEqual(await enviar(estado(token)), {ok:true, revision:0, recibo:null, abierta:false});
  rechazado(await enviar(pedido(token)), 'cerrada');
  assert.equal(JSON.stringify(db.instantanea()).includes(token), false);
});

test('Un sobre alterado o trasladado a otro pase no libera la llave de la invitación', async () => {
  const {db, motor, token, otro, llave} = await preparar();
  const pases = db.instantanea().filter(([ruta]) => ruta.startsWith('myrPases/'));
  assert.equal(pases.length, 2);
  assert(!JSON.stringify(pases).includes(llave));
  const [[r1,p1], [r2,p2]] = pases;
  await db.set(r1, {...p1, sobre:p2.sobre});
  await db.set(r2, {...p2, ficha:p1.ficha});
  await assert.rejects(motor.desbloquear(token));
  await assert.rejects(motor.desbloquear(otro));
});

test('Los códigos ya emitidos rechazan el lote completo y dos homónimos siguen separados', async () => {
  const {admin, enviar, token, otro} = await preparar();
  rechazado(await admin({accion:'alta', invitados:[persona('C'),persona('B')]}), 'duplicado');
  const a = valido(await enviar(pedido(token)));
  const b = valido(await enviar(pedido(otro)));
  assert.notEqual(a.recibo, b.recibo);
  const {personas} = valido(await admin({accion:'listar'}));
  assert.deepEqual(personas.map(p => p.id).sort(), ['A', 'B']);
  assert(personas.every(p => p.revision === 1 && p.activo));
});

test('La tarjeta devuelve únicamente comprobante y estado. El panel conserva preferencias y mensaje', async () => {
  const {admin, enviar, token, db} = await preparar();
  const e = pedido(token);
  const r = valido(await enviar(e));
  assert.deepEqual(await enviar(estado(token)), {ok:true, revision:1, recibo:r.recibo, abierta:true});
  const p = valido(await admin({accion:'listar'})).personas.find(p => p.id === 'A');
  assert.deepEqual(p.respuesta, {...e.respuesta, cantidad:1});
  assert.equal(p.origen, 'tarjeta');
  assert.equal(p.recibo, r.recibo);
  const pases = await db.list('myrPases');
  assert(pases.length && pases.every(pase => !('respuesta' in pase) && !('nombre' in pase)));
  assert(!JSON.stringify(pases).includes(e.respuesta.mensaje));
});

test('Veinte reenvíos comparten un único recibo. Reutilizar el intento con otro contenido se rechaza', async () => {
  const {admin, enviar, token} = await preparar();
  const e = pedido(token);
  const resultados = await Promise.all(Array.from({length:20}, () => enviar(e)));
  resultados.forEach(valido);
  assert.equal(new Set(resultados.map(r => r.recibo)).size, 1);
  assert.equal(resultados.filter(r => !r.repetido).length, 1);
  rechazado(await enviar({...e, respuesta:{...e.respuesta, mensaje:'Otro texto'}}), 'intento_reutilizado');
  assert.equal(valido(await admin({accion:'historial', id:'A'})).historial.length, 1);
});

test('Una corrección a ausencia conserva las dos revisiones y descarta los campos ocultos', async () => {
  const {admin, enviar, token} = await preparar();
  const inicial = pedido(token), a = valido(await enviar(inicial));
  const cambio = pedido(token);
  cambio.revision = 1;
  cambio.respuesta.asiste = false;
  cambio.respuesta.mensaje = 'Los abrazo';
  const b = valido(await enviar(cambio));
  assert.notEqual(a.recibo, b.recibo);
  // El pase solo contiene el intento vigente. Un reenvío atrasado exige volver a consultar.
  rechazado(await enviar(inicial), 'conflicto');
  assert.equal(valido(await enviar(estado(token))).recibo, b.recibo);
  const {historial} = valido(await admin({accion:'historial', id:'A'}));
  assert.deepEqual(historial.map(h => h.revision), [2,1]);
  assert.deepEqual(historial[0].respuesta, {nombre:'Persona ficticia', asiste:false, cantidad:0,
    restricciones:[], dietaOtra:'', canciones:[], mensaje:'Los abrazo'});
  assert.deepEqual(historial[1].respuesta, {...inicial.respuesta, cantidad:1});
});

test('Una copia inconsistente no se entrega como respaldo completo', async () => {
  const {enviar, admin, token, db} = await preparar();
  valido(await enviar(pedido(token)));
  const [ruta] = db.instantanea().find(([path]) => path.includes('/historial/'));
  await db.tx(t => t.delete(ruta));
  rechazado(await admin({accion:'respaldo'}), 'temporal');
});

test('Dos dispositivos con igual revisión no se sobrescriben', async () => {
  const {enviar, token} = await preparar();
  const otro = pedido(token);
  otro.respuesta.asiste = false;
  const r = await Promise.all([enviar(pedido(token)), enviar(otro)]);
  assert.equal(r.filter(x => x.ok).length, 1);
  rechazado(r.find(x => !x.ok), 'conflicto');
  assert.equal((await enviar(estado(token))).revision, 1);
});

test('Falla antes de guardar y pérdida de acuse posterior no producen versiones parciales ni duplicadas', async () => {
  const {db, enviar, token, admin} = await preparar();
  const e = pedido(token);
  const base = db.instantanea();
  db.fallar('antes');
  rechazado(await enviar(e), 'temporal');
  assert.deepEqual(db.instantanea(), base);
  db.fallar('despues');
  rechazado(await enviar(e), 'temporal');
  const recuperado = valido(await enviar(e));
  assert.equal(recuperado.repetido, true);
  assert.equal((await enviar(estado(token))).recibo, recuperado.recibo);
  assert.equal(valido(await admin({accion:'historial', id:'A'})).historial.length, 1);
});

test('No se acepta una dieta contradictoria, una canción vacía ni una respuesta incompleta', async () => {
  const {enviar, token} = await preparar();
  const e = pedido(token);
  for (const mal of [{nombre:' '}, {asiste:'sí'}, {restricciones:['Ninguna','Otra']},
      {restricciones:[]}, {restricciones:['A consultar']}, {dietaOtra:''},
      {canciones:[' ']}, {canciones:['a','b','c','d']}, {mensaje:'x'.repeat(1001)}]) {
    rechazado(await enviar({...e, respuesta:{...e.respuesta,...mal}}), 'invalida');
  }
  assert.equal((await enviar(estado(token))).revision, 0);
});

test('Cierre por fecha y pausa manual frenan envíos nuevos pero conservan recibos anteriores', async () => {
  const {enviar, admin, token, otro} = await preparar();
  reloj = corte - 1;
  const e = pedido(token), r = valido(await enviar(e));
  valido(await admin({accion:'control', abierta:false}));
  rechazado(await enviar(pedido(otro)), 'cerrada');
  assert.equal(valido(await enviar(e)).recibo, r.recibo);
  valido(await admin({accion:'control', abierta:true}));
  reloj = corte;
  rechazado(await enviar(pedido(otro)), 'cerrada');
  assert.equal(valido(await enviar(e)).recibo, r.recibo);
  assert.equal(valido(await enviar(estado(token))).abierta, false);
});

test('Al renovar y revocar un enlace se pierde el acceso sin perder la respuesta', async () => {
  const {enviar, admin, token, motor, llave} = await preparar();
  const a = valido(await enviar(pedido(token)));
  const b = valido(await admin({accion:'renovar', id:'A'})).enlaces[0].token;
  assert.notEqual(b, token);
  assert.equal(await motor.desbloquear(b), llave);
  await assert.rejects(motor.desbloquear(token));
  rechazado(await enviar(estado(token)), 'enlace');
  assert.equal(valido(await enviar(estado(b))).recibo, a.recibo);
  valido(await admin({accion:'revocar', id:'A'}));
  await assert.rejects(motor.desbloquear(b));
  rechazado(await enviar(estado(b)), 'enlace');
  assert.equal(valido(await admin({accion:'historial',id:'A'})).historial[0].recibo, a.recibo);
});

test('Carga manual sin enlace activo y con la recepción cerrada', async () => {
  const {admin, enviar, token} = await preparar(undefined, false);
  valido(await admin({accion:'revocar',id:'A'}));
  const b = {accion:'manual',id:'A',revision:0,intento:randomUUID(),respuesta:{
    nombre:'Ejemplo de prueba',asiste:true,restricciones:['A consultar'],canciones:[]}};
  rechazado(await enviar({...b,token}));
  const a = valido(await admin(b));
  assert.equal(valido(await admin(b)).recibo, a.recibo);
  const p = valido(await admin({accion:'listar'})).personas.find(p => p.id === 'A');
  assert.equal(p.activo, false);
  assert.equal(p.origen, 'manual');
  assert.deepEqual(p.respuesta.restricciones, ['A consultar']);
  assert.deepEqual(p.respuesta.canciones, []);
});

test('El ranking publica diez alias, evita partidas duplicadas y conserva todas en el respaldo', async () => {
  const {enviar, admin, token, otro} = await preparar();
  const partida = {accion:'golf_guardar',token,intento:randomUUID(),nombre:'Águila',puntos:35700,golpes:3};
  const a = valido(await enviar(partida));
  assert.equal(valido(await enviar(partida)).creado, a.creado);
  rechazado(await enviar({...partida,puntos:500}), 'intento_reutilizado');
  for (let i = 1; i <= 12; i++) {
    valido(await enviar({...partida,nombre:'Sol'+i,puntos:2000+i,intento:randomUUID()}));
  }
  const ranking = valido(await enviar({accion:'golf_leer',token:otro})).partidas;
  assert.equal(ranking.length,10);
  assert.equal(ranking[0].nombre,'Águila');
  assert.equal(ranking[9].nombre,'Sol4');
  assert.deepEqual(Object.keys(ranking[0]).sort(),['creado','golpes','nombre','puntos']);
  assert.equal(valido(await admin({accion:'respaldo'})).partidas.length,13);
  valido(await admin({accion:'revocar',id:'A'}));
  rechazado(await enviar({accion:'golf_leer', token}));
});

test('La consulta pública agrupa perfiles sin perder rondas en el historial ni en el respaldo',async()=>{
  const {enviar,admin,token,otro}=await preparar();
  const jugador='a'.repeat(64),homonimo='b'.repeat(64),nombre='Jugador de ensayo';
  const partida={accion:'golf_guardar',token,nombre,jugador,puntos:22000,golpes:5,intento:randomUUID()};
  const leer=async opciones=>valido(await enviar({accion:'golf_leer',token:otro,...opciones})).partidas;
  const guardar=async cambios=>{
    reloj++;
    return valido(await enviar({...partida,intento:randomUUID(),...cambios}));
  };
  const primera=valido(await enviar(partida));
  assert.equal(valido(await enviar(partida)).creado,primera.creado);
  rechazado(await enviar({...partida,jugador:homonimo}),'intento_reutilizado');
  for(const id of ['a'.repeat(63),'A'.repeat(64),null,123]){
    rechazado(await enviar({...partida,jugador:id,intento:randomUUID()}),'invalida');
  }
  const mejor=await guardar({golpes:4});
  await guardar({golpes:4});
  for(let i=0;i<11;i++)await guardar({puntos:18000+i});
  await guardar({jugador:homonimo,puntos:21000});
  await guardar({jugador:undefined,puntos:20000});
  for(let i=0;i<12;i++)await guardar({jugador:undefined,nombre:'Otra persona '+i,puntos:9000-i});
  const diez=await leer(),todas=await leer({cantidad:30});
  assert.equal(diez.length,10);
  assert.equal(todas.length,15);
  assert.deepEqual(diez,todas.slice(0,10));
  assert.deepEqual(todas.slice(0,3).map(r=>[r.jugador,r.puntos]),[[jugador,22000],[homonimo,21000],[undefined,20000]]);
  assert.equal(todas[0].creado,mejor.creado);
  const vueltas=await leer({historial:{nombre,jugador},cantidad:1});
  assert.equal(vueltas.length,14);
  assert(vueltas.every(r=>!('jugador' in r)));
  assert.deepEqual(vueltas.slice(0,3).map(r=>r.golpes),[4,4,5]);
  assert.equal(vueltas[0].creado,mejor.creado);
  assert.deepEqual((await leer({historial:{nombre,jugador:homonimo}})).map(r=>r.puntos),[21000]);
  assert.deepEqual((await leer({historial:{nombre}})).map(r=>r.puntos),[20000]);
  assert.equal(valido(await admin({accion:'respaldo'})).partidas.length,28);
  rechazado(await enviar({accion:'golf_leer',token,cantidad:0}),'invalida');
  rechazado(await enviar({accion:'golf_leer',token,historial:{nombre,jugador:'invalido'}}),'invalida');
});

test('Golf sin tope de golpes, con base independiente por hoyo y reintentos de la versión anterior',async()=>{
  const {enviar,token}=await preparar();
  const guardar=(golpes,puntos)=>enviar({accion:'golf_guardar',token,intento:randomUUID(),nombre:'Prueba',golpes,puntos});
  for(const [g,p] of [[7,27700],[8,25700],[12,0],[18,0],[30,0],[33,1050],[1002,25700]]) valido(await guardar(g,p));
  for(const [g,p] of [[7,27701],[8,25701],[13,25701],[33,-1],[17,0],[10.5,500],[2**53,100]]) rechazado(await guardar(g,p));
});

test('Respaldo MYR-1 de 200 personas y 400 envíos. Cien asistentes y cien ausencias', async () => {
  const {admin, enviar, llave} = await preparar([]);
  const enlaces = [];
  for (let i=0; i<200; i+=50) {
    const invitados = Array.from({length:50},(_,j) => persona('Q'+(i+j)));
    enlaces.push(...valido(await admin({accion:'alta', invitados})).enlaces);
  }
  assert.equal(new Set(enlaces.map(p => p.token)).size,200);
  const solicitudes = enlaces.map(({token},i) => {
    const e = pedido(token);
    e.respuesta.asiste = i%2 === 0;
    return e;
  });
  const r = await Promise.all([...solicitudes,...solicitudes].map(enviar));
  r.forEach(valido);
  assert.equal(r.filter(v => v.repetido).length,200);
  const copia = valido(await admin({accion:'respaldo'}));
  assert.equal(copia.formato,'MYR-1');
  assert.equal(copia.personas.length,200);
  assert.equal(copia.personas.reduce((s,p) => s + p.respuesta.cantidad,0),100);
  assert(copia.personas.every(p => p.revision===1 && p.historial.length===1 &&
    p.historial[0].recibo === p.recibo && p.historial[0].origen === 'tarjeta'));
  const texto = JSON.stringify(copia);
  assert(!texto.includes(llave) && !texto.includes(enlaces[0].token));
});
