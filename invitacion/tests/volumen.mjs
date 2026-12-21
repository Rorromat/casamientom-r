// Correr cada suite en un emulador local nuevo.
// firebase emulators:exec --only firestore --config prueba.json --project demo-myr-reglas "node tests/volumen.mjs"
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import '../web/motor.js';

export const ok=async promesa=>{
  const r=await promesa;
  assert.equal(r.ok,true,r.error);
  return r;
};
export const nuevaClave=()=>({accion:'inicializar',llave:randomBytes(32).toString('base64url')});
export const nuevoId=()=>randomBytes(16).toString('hex');
export const envio=(token,nombre,asiste=true,revision=0)=>({
  accion:'guardar',token,intento:randomUUID(),revision,
  respuesta:{nombre,asiste,cantidad:asiste?1:0,restricciones:asiste?['Vegetariana']:[],
    dietaOtra:'',canciones:asiste?['Tema de prueba']:[],mensaje:'Solo para los novios'}
});
export const vincular=(p,invitado)=>({
  accion:'vincular',id:p.id,revision:p.revision,recibo:p.recibo,anterior:p.vinculo?.appId??null,
  appId:invitado.id,nombreApp:invitado.nombre
});

// Adaptador compartido con organizador-reglas.test.mjs. No hay credenciales ni acceso fuera del emulador.
export async function entorno(){
  const local=/^(127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$/.exec(process.env.FIRESTORE_EMULATOR_HOST||'');
  if(!local||+local[2]>65535)throw Error('Solo se admite Firestore Emulator local.');
  const {initializeTestEnvironment,assertFails}=await import('@firebase/rules-unit-testing');
  const f=await import('firebase/firestore');
  f.setLogLevel('silent');
  const email='demo@example.test';
  const rules=readFileSync(new URL('../privado/firestore-propuesto.rules',import.meta.url),'utf8')
    .replace(/(['"])[^'"\r\n]*@[^'"\r\n]*\1/g,"'"+email+"'");
  if(!rules.includes(email)||rules.replaceAll(email,'').includes('@'))throw Error('No se pudo anonimizar la configuración.');
  const config={projectId:'demo-myr-reglas',firestore:{host:local[1],port:+local[2]}};
  // No cambiar reglas ni borrar datos de otra ejecución.
  const previo=await initializeTestEnvironment(config);
  try{
    await previo.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore();
      for(const r of ['invitados','myrEventos/ensayo/myrAdmin','myrEventos/boda/myrAdmin']){
        const s=await f.getDocsFromServer(f.query(f.collection(db,r),f.limit(1)));
        assert.ok(s.empty,'Usá una instancia vacía y exclusiva del emulador.');
      }
    });
  }finally{await previo.cleanup()}
  const env=await initializeTestEnvironment({...config,firestore:{...config.firestore,rules}});
  const valor=s=>s.exists()?s.data():null;
  const leer=async ref=>valor(await f.getDocFromServer(ref));
  function actor(uid,admin=false,modo='boda'){
    const db=env.authenticatedContext(uid,{firebase:{sign_in_provider:admin?'google.com':'anonymous',identities:{}},
      ...(admin?{email,email_verified:true}:{})}).firestore();
    const ruta=r=>'myrEventos/'+modo+'/'+r,doc=r=>f.doc(db,ruta(r)),app=id=>f.doc(db,'invitados/'+id);
    const docs=async r=>(await f.getDocsFromServer(f.collection(db,r))).docs;
    const proyeccion=s=>{
      if(!s.exists())return null;
      const datos=s.data();
      return {id:s.id,nombre:typeof datos.nombre==='string'?datos.nombre:'',
        grupo:typeof datos.grupo==='string'?datos.grupo:'',
        origen:typeof datos.origen==='string'?datos.origen:'',
        confirmado:datos.confirmado===true,d:datos.d===true,
        invalido:Object.hasOwn(datos,'id')&&datos.id!==s.id};
    };
    const motor=globalThis.crearMYR({
      uid,modo,now:f.serverTimestamp,millis:v=>v.toMillis(),
      get:r=>leer(doc(r)),list:async r=>(await docs(ruta(r))).map(s=>s.data()),
      listApp:async()=> (await docs('invitados')).map(proyeccion),
      set:(r,d)=>f.setDoc(doc(r),d),
      tx:fn=>f.runTransaction(db,tr=>fn({
        get:async r=>valor(await tr.get(doc(r))),set:(r,d)=>tr.set(doc(r),d),
        update:(r,d)=>tr.update(doc(r),d),delete:r=>tr.delete(doc(r)),
        getApp:async id=>proyeccion(await tr.get(app(id)))
      }))
    });
    return {motor,uid,db,ruta,doc,app};
  }
  return {env,f,assertFails,actor,leer};
}

async function volumen(){
  const {env,f,actor,assertFails}=await entorno();
  try{
    const a=actor('admin',true),admin=b=>ok(a.motor.admin(b));
    const cantidad=218,porLote=10;
    const invitados=Array.from({length:cantidad},(_,i)=>({
      id:'g'+i,nombre:'Persona '+i,confirmado:i<64,u:Date.now(),d:false,grupo:'Familia',
      origen:'Prueba',civilConf:false,nota:'solo organizador',enviado:true
    }));
    const usuarios=Array.from({length:porLote},(_,i)=>actor('guest'+i));
    const lote=f.writeBatch(a.db);
    for(const p of invitados)lote.set(a.app(p.id),p);
    await lote.commit();
    const verificarPadron=async()=>{
      const docs=await f.getDocsFromServer(f.collection(a.db,'invitados'));
      assert.equal(docs.size,cantidad);
      const porId=new Map(docs.docs.map(s=>[s.id,s.data()]));
      for(const p of invitados)assert.deepEqual(porId.get(p.id),p);
    };
    await assertFails(f.getDocFromServer(usuarios[0].app('g1')));
    const clave=nuevaClave();
    await admin(clave);
    const {token}=await admin({accion:'compartir'});
    assert.equal((await admin({accion:'compartir'})).token,token);
    const inicial=await admin({accion:'listar'});
    assert.equal(inicial.organizador.total,cantidad);
    assert.equal(inicial.organizador.invitados.filter(p=>p.dePalabra).length,64);
    assert.deepEqual(inicial.personas,[]);
    console.log('PADRON_218_64_DE_PALABRA_0_FINALES_OK');

    await admin({accion:'control',abierta:true});
    assert.equal(await usuarios[0].motor.desbloquear(token),clave.llave);
    const registros=invitados.map((app,i)=>({
      app,id:nuevoId(),datos:envio(token,'Apodo '+(i%100),i%4!==0),motor:usuarios[i%porLote].motor
    }));
    async function recorrer(fn){
      for(let i=0;i<cantidad;i+=porLote)
        await Promise.all(registros.slice(i,i+porLote).map((r,j)=>fn(r,i+j)));
    }
    let reintentos=0;
    await recorrer(async (r,i)=>{
      const {datos,id,motor}=r;
      const primero=await ok(motor.comun(datos,id));
      assert.equal(primero.revision,1);
      r.recibo=primero.recibo;
      if(i%porLote===0){
        const repetido=await ok(motor.comun(datos,id));
        assert.equal(repetido.recibo,r.recibo);
        assert.equal(repetido.revision,1);
        reintentos++;
      }
      const estado=await ok(motor.comun({accion:'estado',token},id));
      assert.equal(estado.revision,1);
      assert.equal(estado.recibo,r.recibo);
    });
    assert.equal(reintentos,22);
    assert.equal(new Set(registros.map(p=>p.recibo)).size,cantidad);
    const lista=await admin({accion:'listar'});
    assert.equal(lista.personas.length,cantidad);
    assert.ok(lista.personas.every(p=>p.vinculo===null));
    await verificarPadron();
    console.log('218_RESPUESTAS_22_REINTENTOS_0_VINCULOS_OK');

    await admin({accion:'control',abierta:false});
    const porId=new Map(lista.personas.map(p=>[p.id,p]));
    await recorrer(async ({id,app,recibo})=>{
      const p=porId.get(id);
      assert.equal(p.recibo,recibo);
      await admin(vincular(p,app));
    });
    const final=await admin({accion:'listar'});
    assert.equal(final.organizador.invitados.filter(p=>p.dePalabra).length,64);
    assert.equal(final.personas.length,cantidad);
    assert.equal(final.personas.filter(p=>p.vinculo?.vigente&&p.respuesta.asiste).length,163);
    assert.equal(final.personas.filter(p=>p.vinculo?.vigente&&!p.respuesta.asiste).length,55);
    assert.equal(new Set(final.personas.map(p=>p.vinculo.appId)).size,cantidad);
    await verificarPadron();
    console.log('218_VINCULOS_PADRON_INTACTO_OK');

    const copia=await admin({accion:'respaldo'});
    assert.equal(copia.formato,'MYR-2');
    assert.deepEqual(copia.organizador,inicial.organizador);
    assert.equal(copia.personas.length,cantidad);
    const guardadas=new Map(copia.personas.map(p=>[p.id,p]));
    for(const r of registros){
      const p=guardadas.get(r.id);
      assert.equal(p.revision,1);
      assert.equal(p.recibo,r.recibo);
      assert.deepEqual(p.respuesta,r.datos.respuesta);
      assert.equal(p.historial.length,1);
      assert.equal(p.historial[0].recibo,r.recibo);
      assert.equal(p.vinculo.appId,r.app.id);
      assert.equal(p.vinculo.vigente,true);
    }
    console.log('RESPALDO_218_CON_HISTORIAL_OK');
  }finally{await env.cleanup()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await volumen();
