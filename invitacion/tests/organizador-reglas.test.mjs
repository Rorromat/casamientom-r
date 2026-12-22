// Correr en un emulador local nuevo, separado de volumen.mjs y reglas.test.mjs.
// firebase emulators:exec --only firestore --config prueba.json --project demo-myr-reglas "node --test tests/organizador-reglas.test.mjs"
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {entorno,nuevaClave,nuevoId,envio,ok,vincular} from './volumen.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
const rechazo=async p=>assert.equal((await p).ok,false);
const desvincular=p=>({accion:'desvincular',id:p.id,revision:p.revision,recibo:p.recibo,anterior:p.vinculo.appId});

test('Organizador · un enlace, respuestas privadas y validación manual',{
  skip:!process.env.FIRESTORE_EMULATOR_HOST && 'Falta FIRESTORE_EMULATOR_HOST. No se ejecutó la integración.'
},async t=>{
  const {env,actor,f,assertFails,leer}=await entorno();
  t.after(async()=>{await env.clearFirestore();await env.cleanup()});
  const a=actor('admin',true),g=actor('invitado'),otro=actor('otro'),ensayo=actor('ensayo',true,'ensayo');
  const admin=b=>ok(a.motor.admin(b)),lista=()=>admin({accion:'listar'});
  const persona=async id=>(await lista()).personas.find(p=>p.id===id);
  const ejemplo={id:'g001',nombre:'Persona Uno',confirmado:true,enviado:true,d:false,u:Date.now()-10000,
    grupo:'Familia',origen:'Prueba',nota:'privada',civil:true,civilConf:false};
  const segundo={...ejemplo,id:'g002',grupo:'Amigos',confirmado:false};
  const padron=new Map([[ejemplo.id,ejemplo],[segundo.id,segundo],['g003',{...ejemplo,id:'g099'}]]);
  const verificarPadron=async()=>{
    const documentos=await f.getDocsFromServer(f.collection(a.db,'invitados'));
    assert.equal(documentos.size,padron.size);
    for(const s of documentos.docs)assert.deepEqual(s.data(),padron.get(s.id));
  };
  for(const [id,p] of padron)await f.setDoc(a.app(id),p);
  const clave=nuevaClave();
  await admin(clave);
  await admin({accion:'control',abierta:true});
  const {token}=await admin({accion:'compartir'});
  const pase='myrPases/'+hash(token);
  const id=nuevoId(),id2=nuevoId(),envio1=envio(token,ejemplo.nombre),envio2=envio(token,ejemplo.nombre,false);
  const resumen='myrRecibos/'+id,respuesta='myrRespuestas/'+id,historial=respuesta+'/historial/'+envio1.intento;
  const vinculo='myrVinculos/'+id,asignado='myrAsignados/'+ejemplo.id;
  const estado={accion:'estado',token};

  await t.test('Compartir es idempotente y las confirmaciones de palabra quedan aparte',async()=>{
    assert.equal((await admin({accion:'compartir'})).token,token);
    assert.deepEqual(await leer(a.doc('myrAdmin/compartido')),{token});
    assert.equal((await leer(a.doc(pase))).ficha,hash('MYR_GENERAL'));
    assert.equal(await g.motor.desbloquear(token),clave.llave);
    const {personas,organizador}=await lista();
    assert.deepEqual(personas,[]);
    assert.equal(organizador.total,2);
    assert.equal(organizador.omitidos,1);
    for(const {id,nombre,grupo,origen,confirmado} of [ejemplo,segundo]){
      assert.deepEqual(organizador.invitados.find(p=>p.id===id),{id,nombre,grupo,origen,dePalabra:confirmado});
    }
    await assertFails(f.getDocFromServer(g.doc('myrAdmin/compartido')));
    await assertFails(f.getDocFromServer(g.app(ejemplo.id)));
    await assertFails(f.getDocsFromServer(f.collection(g.db,'invitados')));
    await assertFails(f.updateDoc(g.app(ejemplo.id),{confirmado:false,u:Date.now()}));
    await assertFails(f.deleteDoc(g.app(ejemplo.id)));
    await rechazo(g.motor.admin({accion:'compartir'}));
    await verificarPadron();
  });

  // Escribir directamente con el SDK permite verificar los permisos, incluso si alguien evita la interfaz.
  function guardarDirecto(actor,id,datos,{omitir,uid=actor.uid,revision=1,alterar,editarPadron=false}={}){
    const b=f.writeBatch(actor.db);
    const meta={revision,recibo:randomBytes(8).toString('hex').toUpperCase(),intento:datos.intento};
    const version={...meta,respuesta:datos.respuesta,origen:'tarjeta',guardado:f.serverTimestamp()};
    const documentos=[
      ['myrRecibos/'+id,{uid,...meta}],
      ['myrRespuestas/'+id,{id,uid,pase:hash(datos.token),...version}],
      ['myrRespuestas/'+id+'/historial/'+datos.intento,{...version}]
    ];
    if(alterar)alterar(documentos);
    documentos.forEach(([ruta,doc],i)=>{if(i!==omitir)b.set(actor.doc(ruta),doc)});
    if(editarPadron)b.update(actor.app(segundo.id),{confirmado:true,u:Date.now()});
    return b.commit();
  }
  await t.test('Recibo, respuesta e historial se guardan juntos con la misma versión y el mismo autor',async()=>{
    for(const opciones of [
      {omitir:0},{omitir:1},{omitir:2},{uid:otro.uid},{revision:2},{editarPadron:true},
      {alterar:docs=>{docs[0][1].revision=9}},
      {alterar:docs=>{docs[1][1].pase='0'.repeat(64)}},
      {alterar:docs=>{docs[2][1].respuesta=envio2.respuesta}}
    ])await assertFails(guardarDirecto(g,id,envio1,opciones));
    assert.deepEqual((await lista()).personas,[]);
    await verificarPadron();
  });

  await t.test('Los homónimos y otro envío desde el mismo teléfono quedan independientes',async()=>{
    const primero=await ok(g.motor.comun(envio1,id));
    assert.equal((await ok(g.motor.comun(envio1,id))).recibo,primero.recibo);
    assert.equal((await ok(g.motor.comun(estado,id))).recibo,primero.recibo);
    const segundo=await ok(g.motor.comun(envio2,id2));
    assert.notEqual(segundo.recibo,primero.recibo);
    assert.equal((await ok(g.motor.comun(estado,id2))).recibo,segundo.recibo);
    const {personas}=await lista();
    assert.equal(personas.length,2);
    assert.ok(personas.every(p=>p.nombre===ejemplo.nombre&&p.vinculo===null&&p.revision===1));
    const meta={revision:1,recibo:primero.recibo,intento:envio1.intento};
    assert.deepEqual(await leer(g.doc(resumen)),{uid:g.uid,...meta});
    const v=await leer(a.doc(historial));
    assert.ok(v.guardado.toMillis()>0);
    assert.deepEqual(v,{...meta,guardado:v.guardado,origen:'tarjeta',respuesta:envio1.respuesta});
    assert.deepEqual(await leer(a.doc(respuesta)),{id,uid:g.uid,pase:hash(token),...v});
    assert.equal((await admin({accion:'historial',id})).historial.length,1);
    await verificarPadron();
  });

  await t.test('Un tercero no puede leer ni modificar la respuesta aunque conozca el enlace y el identificador',async()=>{
    for(const ruta of [respuesta,historial])await assertFails(f.getDocFromServer(g.doc(ruta)));
    for(const ruta of [resumen,respuesta,historial])await assertFails(f.getDocFromServer(otro.doc(ruta)));
    for(const col of ['myrRespuestas','myrRecibos','myrVinculos','myrAsignados','myrPases'])
      await assertFails(f.getDocsFromServer(f.collection(g.db,g.ruta(col))));
    const cambio=envio(token,'Otro nombre',false,1);
    assert.equal((await otro.motor.comun(estado,id)).error,'otra_sesion');
    await rechazo(otro.motor.comun(cambio,id));
    await assertFails(guardarDirecto(otro,id,cambio,{revision:2}));
    await assertFails(guardarDirecto(otro,id,cambio,{revision:2,uid:g.uid}));
    await assertFails(f.deleteDoc(g.doc(resumen)));
    await assertFails(f.updateDoc(g.doc(historial),{revision:2}));
    assert.equal((await persona(id)).revision,1);
    assert.equal((await persona(id)).vinculo,null);
  });

  await t.test('Solo el administrador puede asociar la versión revisada a una persona válida',async()=>{
    const p=await persona(id),accion=vincular(p,ejemplo);
    await rechazo(g.motor.admin(accion));
    await rechazo(a.motor.admin({...accion,nombreApp:'Distinto'}));
    await rechazo(a.motor.admin({...accion,appId:'g003'}));
    await rechazo(a.motor.admin({...accion,revision:0}));
    await rechazo(a.motor.admin({...accion,recibo:'0'.repeat(16)}));
    const espejo={id,appId:ejemplo.id,nombreApp:ejemplo.nombre,revision:p.revision,recibo:p.recibo,fecha:f.serverTimestamp()};
    await assertFails(f.setDoc(a.doc(vinculo),espejo));
    await assertFails(f.setDoc(a.doc(asignado),espejo));
    const b=f.writeBatch(g.db);
    b.set(g.doc(vinculo),espejo);
    b.set(g.doc(asignado),espejo);
    await assertFails(b.commit());
    await admin(accion);
    const actual=await leer(a.doc(vinculo));
    assert.ok(actual.fecha.toMillis()>0);
    assert.deepEqual(actual,{...espejo,fecha:actual.fecha});
    assert.deepEqual(await leer(a.doc(asignado)),actual);
    for(const r of [vinculo,asignado]){
      await assertFails(f.getDocFromServer(g.doc(r)));
      await assertFails(f.deleteDoc(a.doc(r)));
    }
    assert.equal((await persona(id)).vinculo.vigente,true);
    await rechazo(a.motor.admin(vincular(await persona(id2),ejemplo)));
    await verificarPadron();
  });

  await t.test('Una corrección exige revalidación y protege contra paneles desactualizados',async()=>{
    const previa=await persona(id);
    await rechazo(g.motor.comun(envio(token,'Apodo',false,0),id));
    const cambio=envio(token,'Apodo',false,1);
    const guardado=await ok(g.motor.comun(cambio,id));
    assert.equal(guardado.revision,2);
    const pendiente=await persona(id);
    assert.equal(pendiente.vinculo.vigente,false);
    assert.equal(pendiente.vinculo.revision,1);
    assert.equal(pendiente.respuesta.asiste,false);
    assert.equal(pendiente.nombre,'Apodo');
    await rechazo(a.motor.admin(vincular(previa,ejemplo)));
    await rechazo(a.motor.admin(desvincular(previa)));
    await admin(vincular(pendiente,ejemplo));
    const validada=await persona(id);
    assert.equal(validada.vinculo.vigente,true);
    assert.equal(validada.vinculo.recibo,guardado.recibo);
    assert.equal(validada.vinculo.revision,2);
    assert.deepEqual(await leer(a.doc(vinculo)),await leer(a.doc(asignado)));
    await admin(vincular(validada,segundo));
    assert.equal(await leer(a.doc(asignado)),null);
    await rechazo(a.motor.admin(desvincular(validada)));
    const reasignada=await persona(id);
    assert.equal(reasignada.vinculo.appId,segundo.id);
    await admin(desvincular(reasignada));
    assert.equal((await persona(id)).vinculo,null);
    assert.equal(await leer(a.doc(vinculo)),null);
    assert.equal(await leer(a.doc('myrAsignados/'+segundo.id)),null);
    assert.equal((await admin({accion:'historial',id})).historial.length,2);
    await verificarPadron();
  });

  await t.test('Dos administradores no pueden asignar el mismo invitado dos veces',async()=>{
    const a2=actor('admin2',true),p1=await persona(id),p2=await persona(id2);
    const resultados=await Promise.all([a.motor.admin(vincular(p1,ejemplo)),a2.motor.admin(vincular(p2,ejemplo))]);
    assert.equal(resultados.filter(r=>r.ok).length,1);
    const asociadas=(await lista()).personas.filter(p=>p.vinculo?.vigente);
    assert.equal(asociadas.length,1);
    assert.equal(asociadas[0].vinculo.appId,ejemplo.id);
    assert.equal((await leer(a.doc(asignado))).id,asociadas[0].id);
    await verificarPadron();
  });

  await t.test('Una desvinculación personal persiste y solo el revisor puede reasignarla',async()=>{
    const personal=nuevoId(),ruta='myrVinculos/'+personal,espejo='myrAsignados/'+segundo.id;
    await ok(g.motor.comun(envio(token,segundo.nombre),personal,true));
    const original=await persona(personal),accion={...vincular(original,segundo),automatica:true};
    const marca={id:personal,appId:null,fecha:f.serverTimestamp()};
    await assertFails(f.setDoc(a.doc(ruta),marca)); // No se crea una marca sin vínculo previo.
    await admin(accion);
    await assertFails(f.setDoc(a.doc(ruta),marca)); // Tampoco sin liberar el espejo.
    const sinPermiso=f.writeBatch(g.db);
    sinPermiso.set(g.doc(ruta),marca);sinPermiso.delete(g.doc(espejo));
    await assertFails(sinPermiso.commit());
    await admin({...desvincular(await persona(personal)),personal:true});
    assert.equal((await leer(a.doc(ruta))).appId,null);
    assert.equal(await leer(a.doc(espejo)),null);
    assert.equal((await persona(personal)).desvinculada,true);
    assert.equal((await admin({accion:'historial',id:personal})).vinculo,null);
    await rechazo(actor('otraSesion',true).motor.admin(accion));
    await assertFails(f.deleteDoc(a.doc(ruta)));
    await ok(g.motor.comun(envio(token,segundo.nombre,false,1),personal,true));
    const p=await persona(personal);
    assert.equal(p.desvinculada,true);
    await rechazo(a.motor.admin({...vincular(p,segundo),automatica:true}));
    await admin(vincular(p,segundo));
    assert.equal((await persona(personal)).vinculo.vigente,true);
    assert.deepEqual(await leer(a.doc(espejo)),await leer(a.doc(ruta)));
    await verificarPadron();
  });

  await t.test('El ensayo no mezcla respuestas ni permite vincular con el padrón de la boda',async()=>{
    await ok(ensayo.motor.admin(nuevaClave()));
    await ok(ensayo.motor.admin({accion:'control',abierta:true}));
    const {token:demo}=await ok(ensayo.motor.admin({accion:'compartir'}));
    assert.notEqual(demo,token);
    const invitado=actor('prueba',false,'ensayo');
    await rechazo(invitado.motor.comun(envio1,nuevoId()));
    await ok(invitado.motor.comun(envio(demo,'Prueba'),id));
    const prueba=await ok(ensayo.motor.admin({accion:'listar'}));
    assert.equal(prueba.organizador,null);
    assert.equal(prueba.personas.length,1);
    assert.equal(prueba.personas[0].nombre,'Prueba');
    await rechazo(ensayo.motor.admin(vincular(prueba.personas[0],ejemplo)));
    const b=f.writeBatch(ensayo.db);
    const espejo={id,appId:ejemplo.id,nombreApp:ejemplo.nombre,revision:1,recibo:prueba.personas[0].recibo,fecha:f.serverTimestamp()};
    b.set(ensayo.doc(vinculo),espejo);
    b.set(ensayo.doc(asignado),espejo);
    await assertFails(b.commit());
    assert.equal((await persona(id)).nombre,'Apodo');
    assert.equal((await lista()).personas.length,3);
    await verificarPadron();
  });

  await t.test('El cierre permite recuperar el mismo comprobante y bloquea altas y cambios',async()=>{
    await admin({accion:'control',abierta:false});
    const actual=await ok(g.motor.comun(estado,id2));
    assert.equal(actual.abierta,false);
    assert.equal((await ok(g.motor.comun(envio2,id2))).recibo,actual.recibo);
    const intento=envio(token,'Ensayo tardío');
    await rechazo(g.motor.comun(intento,nuevoId()));
    await rechazo(g.motor.comun(envio(token,'Cambio tardío',true,1),id2));
    await assertFails(guardarDirecto(g,nuevoId(),intento));
    assert.equal((await lista()).personas.length,3);
    await verificarPadron();
  });
});

test('Links personales · otra sesión recupera y actualiza solo la última respuesta', {
  skip:!process.env.FIRESTORE_EMULATOR_HOST
},async t=>{
  const {env,actor,f,assertFails,leer}=await entorno();
  t.after(async()=>{await env.clearFirestore();await env.cleanup()});
  const a=actor('admin',true),g=actor('persona'),otro=actor('otro'),tercero=actor('tercero');
  await ok(a.motor.admin(nuevaClave()));
  const {token}=await ok(a.motor.admin({accion:'compartir'}));
  await ok(a.motor.admin({accion:'control',abierta:true}));
  const id=nuevoId(),estado={accion:'estado',token},b=envio(token,'Invitada de prueba');
  b.respuesta.canciones=[];
  const consultar=actor=>ok(actor.motor.comun(estado,id,true));
  assert.equal((await consultar(g)).revision,0);
  const r=await ok(g.motor.comun(b,id,true));
  assert.equal((await ok(g.motor.comun(b,id,true))).recibo,r.recibo);
  await assertFails(leer(tercero.doc('myrRespuestas/'+id)));
  await assertFails(leer(tercero.doc('myrRecibos/'+id)));
  assert.deepEqual((await consultar(otro)).respuesta,b.respuesta);
  await assertFails(f.getDocsFromServer(f.collection(otro.db,otro.ruta('myrRespuestas'))));
  await assertFails(leer(otro.doc('myrRespuestas/'+id+'/historial/'+b.intento)));
  await assertFails(leer(otro.doc('myrPersonales/'+id)));
  const cambio=envio(token,b.respuesta.nombre,true,1);
  const dos=await ok(otro.motor.comun(cambio,id,true));
  assert.equal(dos.revision,2);
  assert.deepEqual((await consultar(g)).respuesta,cambio.respuesta);
  assert.equal((await leer(a.doc('myrRespuestas/'+id))).uid,g.uid);
  assert.equal((await g.motor.comun(envio(token,b.respuesta.nombre,false,1),id,true)).error,'conflicto');
  const comun=nuevoId();
  await ok(g.motor.comun(b,comun));
  await assertFails(f.setDoc(otro.doc('myrPersonales/'+comun),{pase:hash(token)}));
  await assertFails(leer(otro.doc('myrRespuestas/'+comun)));
  assert.equal((await otro.motor.comun(estado,comun,true)).error,'otra_sesion');
  const vuelta={accion:'golf_guardar',token,puntos:0,golpes:12,intento:randomUUID(),nombre:'Invitada con un nombre de más de cuarenta caracteres'};
  await ok(g.motor.enviar(vuelta));
  await ok(g.motor.enviar(vuelta));
  assert.equal((await f.getDocsFromServer(f.collection(a.db,a.ruta('myrGolf')))).size,1);
});
