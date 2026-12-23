// Solo en un emulador local y con un proyecto de prueba. No usar la base de la boda.
// firebase emulators:exec --only firestore --project demo-myr-reglas "node --test tests/reglas.test.mjs"
// Requiere firebase y @firebase/rules-unit-testing. La suite no usa credenciales reales.
import {test, describe, before, beforeEach, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash, randomBytes, randomUUID} from 'node:crypto';

const fragmento = readFileSync(new URL('../myr.fragment.rules', import.meta.url), 'utf8');
// Reproducir el esquema de correo autorizado con identidades sintéticas.
const envolver = texto => [
  "rules_version = '2';",
  'service cloud.firestore {',
  '  match /databases/{database}/documents {',
  "    function esDeLaBoda() { return request.auth != null && request.auth.token.email in ['operador-demo@example.test','segundo-admin@example.test']; }",
  texto,
  '  }',
  '}'
].join('\n');

test('Chequeo local del fragmento. No sustituye al compilador de Firebase', () => {
  const texto = envolver(fragmento).replace(/\/\/[^\n]*/g,'');
  const pila = [];
  const pares = new Map([['{','}'], ['(',')'], ['[',']']]);
  for (const t of texto.match(/'(?:[^'\\]|\\.)*'|[{}()[\]']/g) || []) {
    if (t === "'") assert.fail('Cadena sin terminar');
    if (t.startsWith("'")) continue;
    if (pares.has(t)) pila.push(pares.get(t));
    else assert.equal(pila.pop(), t);
  }
  assert.deepEqual(pila, []);
  assert.doesNotMatch(fragmento, /allow\s+[^:]+:\s*if\s+true\b|[=][*][*]|@/);
  const defs = [...texto.matchAll(/\bfunction\s+(\w+)\(/g)].map(m=>m[1]);
  assert.equal(new Set(defs).size,defs.length);
  for (const [,fn] of texto.matchAll(/\b(myr\w+|esDeLaBoda)\(/g)) assert.ok(defs.includes(fn),fn);
  for (const [,re] of texto.matchAll(/\.matches\('([^']+)'\)/g)) {
    assert.doesNotMatch(re,/\(\?[=!<]/);
    assert.doesNotThrow(()=>new RegExp(re.replaceAll('\\\\','\\')));
  }
  assert.match(texto,/timestamp\.date\(2027, 2, 5\) \+ duration\.value\(3, 'h'\)/);
  assert.match(texto,/timestamp\.date\(2027, 3, 7\) \+ duration\.value\(3, 'h'\)/);
  assert.match(texto,/match \/myrEventos\/\{entornoMyr\}/);
  for (const ruta of texto.matchAll(/\/databases\/\$\(database\)\/documents\/[^;\n ]+/g))
    assert.ok(ruta[0].startsWith('/databases/$(database)/documents/myrEventos/$(entornoMyr)/')||
      ruta[0]==='/databases/$(database)/documents/invitados/$(d.appId)).data',ruta[0]);
});

const host = process.env.FIRESTORE_EMULATOR_HOST;
const local = /^(127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$/.exec(host || '');
if (host && (!local || +local[2] > 65535)) throw Error('Solo se permite Firestore Emulator en localhost.');
const hash = x=>createHash('sha256').update(x).digest('hex');
const aleatorio = n=>randomBytes(n).toString('base64url');
const cierre = Date.parse('2027-02-05T03:00:00Z');
const finGolf = Date.parse('2027-03-07T03:00:00Z');
const control = 'myrControl/evento', llave = 'myrAdmin/llave';
const ficha = f=>'myrPersonas/'+f, pase = h=>'myrPases/'+h;
const marcador = id=>'myrGolf/'+id, credencial = uid=>'myrGolfAcceso/'+uid;
const historial = f=>ficha(f)+'/historial';
const meta = ({revision,recibo,intento})=>({revision,recibo,intento});
const vacio = {revision:0,recibo:null,intento:null};
function invitacion(id='QA-01') {
  const f=hash(id),h=hash(aleatorio(32));
  return {
    f,h,
    persona:{id,nombre:'Persona de prueba',pase:h,...vacio,origen:null,respuesta:null,guardado:null},
    enlace:{ficha:f,sobre:aleatorio(60),...vacio}
  };
}
function si() {
  return {nombre:'Prueba',asiste:true,cantidad:1,restricciones:['Ninguna'],dietaOtra:'',canciones:['Uno'],mensaje:''};
}
function no() {
  return {nombre:'Prueba',asiste:false,cantidad:0,restricciones:[],dietaOtra:'',canciones:[],mensaje:'Gracias'};
}
if (!host) {
  test.skip('Firestore Emulator · falta FIRESTORE_EMULATOR_HOST. No se validaron permisos ni transacciones.',()=>{});
} else describe('Firestore Emulator · capacidades, consistencia e historial', () => {
  let env, sdk, ok, denegar, admin, visitante, segundo, sinSesion, x;
  async function cargar(texto) {
    const testing = await import('@firebase/rules-unit-testing');
    ok=testing.assertSucceeds;
    denegar=testing.assertFails;
    sdk=await import('firebase/firestore');
    sdk.setLogLevel('silent');
    env=await testing.initializeTestEnvironment({
      projectId:'demo-myr-reglas',
      firestore:{host:local[1],port:+local[2],rules:envolver(texto)}
    });
    admin=db('operador-demo','google.com',true);
    visitante=db('demo-a');
    segundo=db('demo-b');
    sinSesion=env.unauthenticatedContext().firestore();
  }
  function db(uid,provider='anonymous',verified=false) {
    return env.authenticatedContext(uid,{
      firebase:{sign_in_provider:provider, identities:{}}, email_verified:verified, ...(provider==='anonymous'?{}:{email:uid+'@example.test'})
    }).firestore();
  }
  const ref=(a,r,entorno='ensayo')=>sdk.doc(a,'myrEventos/'+entorno+'/'+r);
  const leer=(a,r)=>sdk.getDocFromServer(ref(a,r));
  const listar=(a,r,...q)=>sdk.getDocsFromServer(sdk.query(sdk.collection(a,'myrEventos/ensayo/'+r),...q));
  const crear=(a,r,d)=>sdk.setDoc(ref(a,r),d);
  const cambiar=(a,r,d)=>sdk.updateDoc(ref(a,r),d);
  const quitar=(a,r)=>sdk.deleteDoc(ref(a,r));
  const marca=()=>({nombre:'Alias de prueba',golpes:3,puntos:35700,creado:sdk.serverTimestamp()});
  function version(revision=1, respuesta=si(), origen='tarjeta') {
    return {revision,respuesta,origen,guardado:sdk.serverTimestamp(),
      recibo:randomBytes(8).toString('hex').toUpperCase(),intento:randomUUID()};
  }
  function alta(a,lista=[x]) {
    const lote=sdk.writeBatch(a);
    for (const v of lista) {
      lote.set(ref(a,ficha(v.f)),v.persona);
      lote.set(ref(a,pase(v.h)),v.enlace);
    }
    return lote.commit();
  }
  function enviar(a,v=version(),o={}) {
    const lote=sdk.writeBatch(a),f=o.f||x.f;
    if (!o.sinFicha) lote.update(ref(a,ficha(f)),{...v,...o.ficha});
    if (!o.sinHistoria) lote.set(ref(a,historial(f)+'/'+(o.clave||v.intento)),{...v,...o.historia});
    if (!o.sinPase) lote.update(ref(a,pase(o.h||x.h)),{...meta(v),...o.pase});
    return lote.commit();
  }
  function rotar(a,hNuevo=null,estado=vacio,anterior=x.h) {
    const lote=sdk.writeBatch(a);
    if(anterior)lote.delete(ref(a,pase(anterior)));
    if(hNuevo)lote.set(ref(a,pase(hNuevo)),{ficha:x.f,sobre:aleatorio(60),...meta(estado)});
    lote.update(ref(a,ficha(x.f)),{pase:hNuevo});
    return lote.commit();
  }
  async function preparar() {
    await env.clearFirestore();
    x=invitacion();
    await ok(crear(admin,control,{abierta:true}));
    await ok(alta(admin));
  }
  before(async()=>{
    // Primero compilar las fechas literales del archivo, incluso después de la boda.
    await cargar(fragmento);
    await preparar();
    await (Date.now()<cierre ? ok : denegar)(enviar(visitante));
    await ok(crear(visitante,credencial('demo-a'),{pase:x.h}));
    await (Date.now()<finGolf ? ok : denegar)(crear(visitante,marcador(randomUUID()),marca()));
    if (Date.now()>=cierre) {
      await env.cleanup();
      await cargar(fragmento.replaceAll('timestamp.date(2027,','timestamp.date(2099,'));
    }
  });
  beforeEach(preparar);
  after(async()=>{await env?.cleanup()});

  test('Solo los administradores de Google verificados acceden a los datos privados', async()=>{
    await ok(crear(admin,llave,{llave:aleatorio(32)}));
    await ok(leer(admin,llave));
    await denegar(crear(admin,llave,{llave:aleatorio(32)}));
    await denegar(quitar(admin,llave));
    await denegar(quitar(admin,control));
    await denegar(cambiar(admin,control,{abierta:1}));
    await denegar(cambiar(admin,control,{extra:1}));
    await ok(enviar(visitante));
    const i=(await leer(admin,ficha(x.f))).data().intento;
    for(const a of [sinSesion,visitante,segundo,db('operador-demo','google.com',false),
      db('operador-demo','password',true),db('sin-permiso','google.com',true)]) {
      for (const r of [llave,ficha(x.f),historial(x.f)+'/'+i]) await denegar(leer(a,r));
      for (const r of ['myrPersonas','myrPases',historial(x.f)]) await denegar(listar(a,r));
      await denegar(cambiar(a,control,{abierta:false}));
      await denegar(alta(a,[invitacion('QA-02')]));
      await denegar(quitar(a,pase(x.h)));
    }
    await denegar(leer(sinSesion,control));
    await denegar(leer(sinSesion,pase(x.h)));
    await denegar(leer(visitante,pase('abc')));
    await ok(leer(visitante,control));
    const p=(await ok(leer(visitante,pase(x.h)))).data();
    assert.deepEqual(Object.keys(p).sort(),['ficha','intento','recibo','revision','sobre']);
    await ok(listar(admin,'myrPersonas'));
    await ok(listar(admin,historial(x.f)));
    await denegar(listar(admin,'myrPases'));
  });
  test('Alta completa de 50 pares en una sola operación y validación de identidad',async()=>{
    const l=Array.from({length:50},(_,i)=>invitacion('L-'+i));
    await ok(alta(admin,l));
    assert.equal((await listar(admin,'myrPersonas')).size,51);
    const y=invitacion('QA-02');
    for (const cambio of [{id:'otro'},{nombre:' '},{admin:true},{revision:1},{pase:null},{pase:'abc'},
      {nombre:'n'.repeat(121)},{origen:'manual'},{respuesta:si()},{intento:randomUUID()}]) {
      await denegar(crear(admin,ficha(y.f),{...y.persona,...cambio}));
    }
    const incompleta={...y.persona};
    delete incompleta.nombre;
    await denegar(crear(admin,ficha(y.f),incompleta));
    for(const cambio of [{sobre:'abc'},{ficha:'x'},{revision:-1},{revision:0.1},{extra:1},{recibo:'f'.repeat(16)}])
      await denegar(crear(admin,pase(y.h),{...y.enlace,...cambio}));
    await denegar(crear(admin,llave,{llave:'x'.repeat(42)}));
    await denegar(quitar(admin,ficha(x.f)));
    await denegar(cambiar(admin,ficha(x.f),{id:'otro'}));
    await denegar(cambiar(admin,ficha(x.f),{nombre:'Otro'}));
  });
  test('El mismo código en dos entornos no permite usar el pase, la apertura ni el acceso al ranking del otro',async()=>{
    const y=invitacion(x.persona.id);
    assert.equal(y.f,x.f);
    assert.notEqual(y.h,x.h);
    const real=(a,r)=>ref(a,r,'boda');
    const lote=sdk.writeBatch(admin);
    lote.set(real(admin,ficha(y.f)),y.persona);
    lote.set(real(admin,pase(y.h)),y.enlace);
    lote.set(real(admin,control),{abierta:false});
    await ok(lote.commit());
    await denegar(sdk.setDoc(ref(admin,control,'fuera'),{abierta:true}));
    await denegar(sdk.getDocFromServer(ref(visitante,control,'fuera')));
    await denegar(sdk.getDocFromServer(sdk.doc(visitante,control)));
    assert.equal((await sdk.getDocFromServer(real(visitante,pase(x.h)))).exists(),false);
    assert.equal((await leer(visitante,pase(y.h))).exists(),false);
    await ok(crear(visitante,credencial('demo-a'),{pase:x.h}));
    await denegar(sdk.setDoc(real(visitante,credencial('demo-a')),{pase:x.h}));
    await denegar(sdk.setDoc(real(visitante,marcador(randomUUID())),marca()));
    const v=version();
    const intento=sdk.writeBatch(visitante);
    intento.update(real(visitante,ficha(y.f)),v);
    intento.set(real(visitante,historial(y.f)+'/'+v.intento),v);
    intento.update(real(visitante,pase(y.h)),meta(v));
    await denegar(intento.commit());
    await ok(enviar(visitante,v));
    assert.equal((await sdk.getDocFromServer(real(admin,ficha(y.f)))).data().revision,0);
  });

  test('Alta de respuesta, corrección desde otro dispositivo y versión obsoleta',async()=>{
    const v=version(1,{...si(),restricciones:['Vegetariana','Otra'],dietaOtra:'Dato de prueba',
      canciones:['Uno','Dos','Tres'],mensaje:'x'.repeat(1000)});
    await ok(enviar(visitante,v));
    const p=(await leer(admin,ficha(x.f))).data();
    const h=(await leer(admin,historial(x.f)+'/'+v.intento)).data();
    assert.deepEqual(p.respuesta,v.respuesta);
    assert.deepEqual(meta(p),meta(v));
    assert.ok(p.guardado.isEqual(h.guardado));
    assert.deepEqual(h.respuesta,p.respuesta);
    await denegar(enviar(visitante,v));
    await denegar(enviar(segundo,version(1,no())));
    const otro=version(2,no());
    await ok(enviar(segundo,otro));
    await denegar(enviar(visitante,{...version(3),intento:v.intento}));
    await denegar(cambiar(admin,historial(x.f)+'/'+v.intento,{respuesta:no()}));
    await denegar(quitar(admin,historial(x.f)+'/'+v.intento));
    assert.equal((await listar(admin,historial(x.f))).size,2);
    assert.deepEqual((await leer(admin,ficha(x.f))).data().respuesta,no());
    assert.deepEqual(meta((await leer(visitante,pase(x.h))).data()),meta(otro));
  });
  test('No alcanza con conocer la ficha ni con actualizar dos de tres registros',async()=>{
    const y=invitacion('OTRA');
    await ok(alta(admin,[y]));
    for (const o of [{sinFicha:true},{sinHistoria:true},{sinPase:true},{sinFicha:true,sinPase:true},
      {sinHistoria:true,sinFicha:true},{sinHistoria:true,sinPase:true},{h:y.h},{f:y.f},{clave:randomUUID()},
      {pase:{sobre:aleatorio(60)}},{pase:{ficha:y.f}},{pase:{recibo:'0000000000000000'}},
      {ficha:{nombre:'Cambio'}},{ficha:{pase:y.h}},{ficha:{nuevo:true}},
      {historia:{respuesta:no()}},{historia:{extra:'x'}},{historia:{origen:'manual'}}])
      await denegar(enviar(visitante,version(),o));
    await denegar(enviar(visitante,version(1,si(),'manual')));
    await denegar(enviar(admin,version()));
    const docViejo=sdk.Timestamp.fromMillis(1);
    for (const cambio of [{revision:3},{revision:-1},{recibo:'a'.repeat(16)},{guardado:docViejo},
      {guardado:'ayer'},{intento:'no-es-uuid'},{origen:'otro'}])
      await denegar(enviar(visitante,{...version(),...cambio}));
    assert.equal((await leer(admin,ficha(x.f))).data().revision,0);
    assert.equal((await listar(admin,historial(x.f))).size,0);
  });
  test('Tipos, longitudes, permisos y coherencia de asistencia, menú y temas',async()=>{
    const sinCampo=si();
    delete sinCampo.mensaje;
    for (const r of [sinCampo,{...no(),canciones:['Uno']},{...no(),restricciones:['Ninguna']},
      {...no(),cantidad:1},{...no(),dietaOtra:'pendiente'},
      ...[{nombre:' '},{nombre:'a'.repeat(121)},{asiste:1},{cantidad:0},{cantidad:2},
        {restricciones:[]},{restricciones:['Otra']},{restricciones:['Ninguna','Vegana']},
        {restricciones:['Vegana','Vegana']},{restricciones:['A consultar']},{restricciones:[1]},
        {dietaOtra:'dato oculto'},{restricciones:['Otra'],dietaOtra:'x'.repeat(201)},
        {canciones:['']},{canciones:['Uno',0]},{canciones:['a','b','c','d']},
        {canciones:['a','b','c'.repeat(121)]},{mensaje:'x'.repeat(1001)},{mensaje:null},
        {extra:true}].map(o=>({...si(),...o}))]) await denegar(enviar(visitante,version(1,r)));
    await ok(enviar(visitante));
    await denegar(enviar(visitante,version(2,{...si(),mensaje:'x'.repeat(1001)})));
    await denegar(enviar(visitante,version(2,sinCampo)));
    assert.equal((await leer(admin,ficha(x.f))).data().revision,1);
  });
  test('Cerrar, cargar manualmente, renovar, revocar y volver a emitir',async()=>{
    await ok(cambiar(admin,control,{abierta:false}));
    await denegar(enviar(visitante));
    const v=version(1,{...si(),restricciones:['A consultar'],canciones:[]},'manual');
    await ok(enviar(admin,v));
    const nueva=hash('otra-clave');
    await denegar(rotar(admin,nueva,vacio));
    await denegar(cambiar(admin,ficha(x.f),{pase:null}));
    await ok(rotar(admin,nueva,v));
    assert.equal((await leer(visitante,pase(x.h))).exists(),false);
    assert.deepEqual(meta((await leer(visitante,pase(nueva))).data()),meta(v));
    await ok(rotar(admin,null,v,nueva));
    await ok(cambiar(admin,control,{abierta:true}));
    await denegar(enviar(visitante,version(2),{sinPase:true}));
    const v2=version(2,no(),'manual');
    await ok(enviar(admin,v2,{sinPase:true}));
    const ultima=hash('ultima-clave');
    await ok(rotar(admin,ultima,v2,null));
    await denegar(enviar(visitante,version(3),{h:nueva}));
    await ok(enviar(visitante,version(3),{h:ultima}));
  });
  test('Ranking separado. La credencial pertenece a un UID y deja de servir con el pase revocado',async()=>{
    const ruta=credencial('demo-a'),id=randomUUID(),r=marcador(id);
    await denegar(crear(visitante,r,marca()));
    await denegar(crear(segundo,ruta,{pase:x.h}));
    await denegar(crear(visitante,ruta,{pase:hash('inexistente')}));
    await ok(crear(visitante,ruta,{pase:x.h}));
    await denegar(cambiar(visitante,ruta,{extra:true}));
    await denegar(leer(segundo,ruta));
    await denegar(leer(admin,ruta));
    await denegar(crear(visitante,marcador('codigo'),marca()));
    for (const d of [{puntos:35701},{puntos:-1},{puntos:33701,golpes:4},{golpes:2},
      {golpes:13,puntos:25701},{golpes:17,puntos:0},{golpes:30,puntos:-1},{golpes:30.5,puntos:500},
      {creado:sdk.Timestamp.fromMillis(1)},{nombre:'<x>'},{nombre:'a'.repeat(121)},{extra:true}])
      await denegar(crear(visitante,r,{...marca(),...d}));
    for (const [golpes,puntos] of [[7,27700],[8,25700],[12,0],[18,0],[30,0],[33,1050],[1002,25700]])
      await ok(crear(visitante,marcador(randomUUID()),{...marca(),golpes,puntos}));
    await ok(crear(visitante,r,marca()));
    await ok(leer(visitante,r));
    await ok(listar(visitante,'myrGolf',sdk.orderBy('puntos','desc'),sdk.limit(10)));
    await ok(listar(admin,'myrGolf'));
    await denegar(listar(visitante,'myrGolf'));
    await denegar(listar(visitante,'myrGolf',sdk.limit(11)));
    await denegar(listar(segundo,'myrGolf',sdk.limit(10)));
    await denegar(leer(sinSesion,r));
    await denegar(leer(segundo,r));
    await denegar(cambiar(visitante,r,{puntos:100}));
    await denegar(quitar(admin,r));
    await ok(rotar(admin));
    await denegar(leer(visitante,r));
    await denegar(crear(visitante,marcador(randomUUID()),marca()));
  });
  test('Golf acepta partidas anteriores y una huella de jugador opcional, sin ampliar permisos',async()=>{
    const jugador=hash('golf:jugador-de-prueba'),r=marcador(randomUUID());
    const partida=()=>({...marca(),jugador});
    await denegar(crear(sinSesion,r,partida()));
    await denegar(crear(visitante,r,partida()));
    await ok(crear(visitante,credencial('demo-a'),{pase:x.h}));
    for(const valor of [null,42,{},[jugador],'',aleatorio(16),jugador.slice(1),jugador+'a',
        jugador.toUpperCase(),'g'+jugador.slice(1)]){
      await denegar(crear(visitante,r,{...marca(),jugador:valor}));
    }
    for(const extra of [{id:'QA-01'},{codigo:aleatorio(16)},{pase:x.h},{puntos:35701},{creado:sdk.Timestamp.fromMillis(1)}]){
      await denegar(crear(visitante,r,{...partida(),...extra}));
    }
    const sinNombre=partida();
    delete sinNombre.nombre;
    await denegar(crear(visitante,r,sinNombre));
    await ok(crear(visitante,marcador(randomUUID()),marca()));
    await ok(crear(visitante,r,partida()));
    await ok(crear(visitante,marcador(randomUUID()),partida()));
    const filtro=sdk.where('jugador','==',jugador);
    const lista=await ok(listar(visitante,'myrGolf',filtro,sdk.limit(10)));
    assert.equal(lista.size,2);
    await denegar(listar(visitante,'myrGolf',filtro,sdk.limit(11)));
    await denegar(listar(segundo,'myrGolf',filtro,sdk.limit(10)));
    await denegar(cambiar(visitante,r,{jugador:hash('otra-persona')}));
    await denegar(quitar(visitante,r));
    await ok(rotar(admin));
    await denegar(crear(visitante,marcador(randomUUID()),partida()));
  });
  test('El adaptador público pagina el ranking y el historial con el SDK real y mantiene cada documento intacto',async()=>{
    const {runInNewContext}=await import('node:vm');
    const {webcrypto}=await import('node:crypto');
    const {default:{clasificarGolf}}=await import('../web/motor.js');
    const window={},oculto='Ágata Prueba',huellaPrueba=hash(oculto.toLowerCase());
    const fuente=readFileSync(new URL('../web/firebase.js',import.meta.url),'utf8');
    const simulada=fuente.replace(/const huellaExcluida='[a-f0-9]{64}'/,"const huellaExcluida='"+huellaPrueba+"'");
    assert(simulada.includes(huellaPrueba));
    runInNewContext(simulada.replace('window.MYRFirebase=', 'window.ranking=(fs,q,o)=>ranking(fs,q,o,clasificarGolf);window.MYRFirebase='),
      {location:{hostname:'localhost'},window,crypto:webcrypto,TextEncoder,clasificarGolf});

    await ok(crear(visitante,credencial('demo-a'),{pase:x.h}));
    const jugador=hash('perfil de ensayo'),nombre='Sol Ejemplo';
    // El récord es anterior a los identificadores. Las rondas más recientes
    // ya incluyen la huella y algunas llevan el nombre actualizado.
    const rondas=Array.from({length:24},(_,i)=>({
      ...marca(),nombre:i===1?'SOL  EJEMPLO':i>=21?'Sol Ejemplo Sur':nombre,
      puntos:30000-i,...(i<5?{}:{jugador})
    }));
    const demas=Array.from({length:13},(_,i)=>({
      ...marca(),nombre:'Alias de ensayo '+i,jugador:hash('otro '+i),puntos:21000-i
    }));
    const datos=[{...marca(),nombre:oculto},...rondas,...demas];
    for(let i=0;i<datos.length;i+=5){
      const lote=sdk.writeBatch(visitante);
      for(const d of datos.slice(i,i+5))lote.set(ref(visitante,marcador(randomUUID())),d);
      await ok(lote.commit());
    }
    const documentos=async()=>(await listar(admin,'myrGolf')).docs.map(d=>[d.id,d.data()]);
    const antes=await documentos();
    assert.equal(antes.length,datos.length);
    const coleccion=sdk.collection(visitante,'myrEventos/ensayo/myrGolf');
    const consultar=opciones=>window.ranking(sdk,coleccion,opciones);
    const diez=await consultar();
    const ampliado=await consultar({cantidad:20});
    assert.deepEqual(ampliado.map(p=>p.nombre),[nombre,...demas.map(p=>p.nombre)]);
    assert.deepEqual(diez,ampliado.slice(0,10));
    assert.equal(diez[0].jugador,jugador);
    assert.equal(diez[0].puntos,30000);
    const historial=await consultar({historial:diez[0]});
    assert.deepEqual(historial.map(p=>p.puntos),rondas.map(p=>p.puntos));
    assert.equal((await consultar({historial:{nombre:oculto}})).length,0);
    assert.deepEqual(await documentos(),antes);
  });
  test('Simulación separada con ambas fechas vencidas aunque el control siga abierto',async()=>{
    await env.cleanup();
    await cargar(fragmento.replaceAll('timestamp.date(2027,','timestamp.date(2000,'));
    await preparar();
    await denegar(enviar(visitante));
    await ok(enviar(admin,version(1,no(),'manual')));
    await ok(crear(visitante,credencial('demo-a'),{pase:x.h}));
    await denegar(crear(visitante,marcador(randomUUID()),marca()));
  });
});
