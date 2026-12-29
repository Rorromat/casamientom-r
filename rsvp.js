(() => {
 'use strict';
 const utf=s=>new TextEncoder().encode(s);
 const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 const raw=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const azar=n=>crypto.getRandomValues(new Uint8Array(n));
 const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',utf(s))),b=>b.toString(16).padStart(2,'0')).join('');
 const cifrado=t=>crypto.subtle.importKey('raw',raw(t),'AES-GCM',false,['encrypt','decrypt']);
 const formato=/^[a-zA-Z0-9_-]{43}$/;
 const codigo=/^(?!__.*__$)[A-Za-z0-9_-]{1,60}$/;
 const codigoApp=id=>typeof id==='string'&&/^(?!__.*__$)[A-Za-z0-9_-]{1,56}$/.test(id);
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const claveDoc='myrAdmin/llave', control='myrControl/evento';
 const compartido='myrAdmin/compartido',general='MYR_GENERAL';
 const idComun=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
 const respuestaDoc=id=>'myrRespuestas/'+id, reciboDoc=id=>'myrRecibos/'+id;
 const vinculoDoc=id=>'myrVinculos/'+id, asignadoDoc=appId=>'myrAsignados/'+appId;
 const corte=Date.parse('2027-02-05T00:00:00-03:00');
 const dietas=['Ninguna','Vegetariana','Vegana','Celíaca (sin TACC)','Sin lactosa','Otra'];
 class Rechazo extends Error {}
 function exigir(ok,m='invalida'){if(!ok)throw new Rechazo(m)}
 function validarToken(t){
   exigir(typeof t==='string'&&formato.test(t)&&b64(raw(t))===t,'enlace');
   return hash(t);
 }
 function texto(x,min,max){
   exigir(typeof x==='string');const y=x.trim().normalize('NFC');
   exigir(y.length>=min&&y.length<=max);return y;
 }
 function normalizar(r,manual){
   exigir(r&&typeof r.asiste==='boolean');
   const datos={nombre:texto(r.nombre,2,120),asiste:r.asiste,cantidad:r.asiste?1:0,
     restricciones:[],dietaOtra:'',canciones:[],mensaje:texto(r.mensaje??'',0,1000)};
   if(!r.asiste)return datos;
   const d=r.restricciones;
   exigir(Array.isArray(d)&&d.length&&d.length<=6);
   if(manual&&d.length===1&&d[0]==='A consultar')datos.restricciones=['A consultar'];
   else {
     exigir(d.every(x=>dietas.includes(x))&&new Set(d).size===d.length);
     exigir(!d.includes('Ninguna')||d.length===1);
     datos.restricciones=dietas.filter(x=>d.includes(x));
   }
   if(d.includes('Otra'))datos.dietaOtra=texto(r.dietaOtra,2,200);
   exigir(Array.isArray(r.canciones)&&r.canciones.length<=3);
   datos.canciones=r.canciones.map(x=>texto(x,1,120));
   return datos;
 }
 async function ficha(id){exigir(typeof id==='string'&&codigo.test(id));return hash(id)}
 function nombreApp(p){
   if(!p||p.d===true||p.invalido||!codigoApp(p.id)||typeof p.nombre!=='string')return null;
   const n=p.nombre.trim().normalize('NFC');
   return n.length>=2&&n.length<=120&&!/[\x00-\x1f\x7f]/.test(n)?n:null;
 }
 const persona=f=>'myrPersonas/'+f, pase=h=>'myrPases/'+h;
 const metadatos=({revision,recibo,intento})=>({revision,recibo,intento});
 async function enlace(id,nombre,llave){
   const f=await ficha(id), token=b64(azar(32)),h=await validarToken(token);
   const iv=azar(12),key=await cifrado(token);
   const envuelto=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf(f)},key,raw(llave));
   return {f,h,sobre:b64([...iv,...new Uint8Array(envuelto)]),externo:{id,nombre,token}};
 }
 function crearMYR(a){
   const boda=a.modo==='boda',legacy=a.modo==null;
   const ahora=()=>boda&&typeof a.ahoraMs==='function'?a.ahoraMs():Date.now();
   const fecha=t=>t==null?null:new Date(a.millis(t)).toISOString();
   const abierta=c=>c?.abierta===true&&ahora()<corte;
   function verificarPase(p,f){
     exigir(p&&p.ficha===f&&p.revision===0&&p.recibo===null&&p.intento===null&&
       typeof p.sobre==='string'&&/^[A-Za-z0-9_-]{80}$/.test(p.sobre),'enlace');
   }
   const version=({revision,recibo,guardado,origen,respuesta})=>({
     revision,recibo,guardado:fecha(guardado),origen,respuesta
   });
   const informe=async (fn,admin)=>{
     try{return await fn()}catch(e){
       const tipo=e instanceof Rechazo?e.message:
         /permission-denied|unauthenticated/.test(e?.code||'')&&admin?'sin_acceso':'temporal';
       return {ok:false,error:tipo};
     }
   };
   async function desbloquear(token){
     const h=await validarToken(token),p=await a.get(pase(h));
     if(!legacy)verificarPase(p,await ficha(general));
     return abrir(token,p);
   }
   async function abrir(token,p){
     exigir(p,'enlace');
     try{
       const datos=raw(p.sobre);
       const key=await cifrado(token);
       const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:datos.slice(0,12),additionalData:utf(p.ficha)},key,datos.slice(12));
       return b64(new Uint8Array(bytes));
     }catch{throw new Rechazo('enlace')}
   }
   async function inicializar(llave){
     exigir(typeof llave==='string'&&formato.test(llave)&&b64(raw(llave))===llave);
     return a.tx(async t=>{
       const anterior=await t.get(claveDoc);
       if(anterior){exigir(anterior.llave===llave,'duplicado');return {ok:true}}
       t.set(claveDoc,{llave});t.set(control,{abierta:false});return {ok:true};
     });
   }
   async function compartir(){
     const f=await ficha(general);
     return a.tx(async t=>{
       const [k,previo]=await Promise.all([t.get(claveDoc),t.get(compartido)]);
       exigir(k,'sin_acceso');
       if(previo){
         const {token}=previo,h=await validarToken(token),p=await t.get(pase(h));
         verificarPase(p,f);
         exigir(await abrir(token,p)===k.llave,'enlace');
         return {ok:true,token};
       }
       const {h,sobre,externo:{token}}=await enlace(general,'',k.llave);
       exigir(!await t.get(pase(h)),'duplicado');
       t.set(compartido,{token});
       t.set(pase(h),{ficha:f,sobre,revision:0,recibo:null,intento:null});
       return {ok:true,token};
     });
   }
   // El modelo de pases personales queda aislado en los dobles sin modo.
   async function alta(invitados){
     exigir(Array.isArray(invitados)&&invitados.length&&invitados.length<=50);
     exigir(invitados.every(p=>p&&typeof p.id==='string'&&!p.id.startsWith('app_')&&p.id!==general));
     exigir(new Set(invitados.map(x=>x.id)).size===invitados.length,'duplicado');
     const k=await a.get(claveDoc);exigir(k,'sin_acceso');
     const l=await Promise.all(invitados.map(p=>{
       const n=texto(p.nombre,2,120);exigir(!/[\x00-\x1f\x7f]/.test(n));
       return enlace(p.id,n,k.llave);
     }));
     await a.tx(async t=>{
       const prev=await Promise.all(l.map(e=>t.get(persona(e.f))));
       exigir(prev.every(x=>!x),'duplicado');
       for(const {f,h,sobre,externo:{id,nombre}} of l){
         const estado={revision:0,recibo:null,intento:null};
         t.set(persona(f),{id,nombre,pase:h,...estado,respuesta:null,guardado:null,origen:null});
         t.set(pase(h),{ficha:f,sobre,...estado});
       }
     });
     return {ok:true,enlaces:l.map(e=>e.externo)};
   }
   async function cambiar(id,renovar){
     const f=await ficha(id);
     const nuevo=renovar?await enlace(id,'',(await a.get(claveDoc)).llave):null;
     return a.tx(async t=>{
       const p=await t.get(persona(f));exigir(p&&p.appId==null,'enlace');
       if(!p.pase&&!nuevo)return {ok:true};
       if(p.pase)t.delete(pase(p.pase));
       if(nuevo)t.set(pase(nuevo.h),{ficha:f,sobre:nuevo.sobre,...metadatos(p)});
       t.update(persona(f),{pase:nuevo?.h||null});
       return nuevo?{ok:true,enlaces:[{...nuevo.externo,nombre:p.nombre}]}:{ok:true};
     });
   }
   async function preparar(b,manual,id,privado){
     exigir(typeof b.intento==='string'&&uuid.test(b.intento)&&Number.isSafeInteger(b.revision)&&b.revision>=0);
     const intento=b.intento.toLowerCase(),revision=b.revision+1,origen=manual?'manual':'tarjeta';
     const respuesta=normalizar(b.respuesta,manual);
     const recibo=(await hash(JSON.stringify([privado,origen,id,intento,revision,respuesta]))).slice(0,16).toUpperCase();
     return {revision,recibo,intento,origen,respuesta};
   }
   function repetido(actual,v){
     if(actual.intento===v.intento){
       exigir(actual.recibo===v.recibo&&actual.revision===v.revision,'intento_reutilizado');
       return true;
     }
     exigir(actual.revision===v.revision-1,'conflicto');
     return false;
   }
   // El comprobante se entrega después del commit o al recuperar el mismo intento.
   const acuse=({revision,recibo},repetido)=>({ok:true,revision,revisionActual:revision,recibo,repetido});
   async function guardar(b,manual){
     const f=manual?await ficha(b.id):null,h=manual?null:await validarToken(b.token);
     const v=await preparar(b,manual,f,manual?(await a.get(claveDoc)).llave:b.token);
     return a.tx(async t=>{
       const actual=await t.get(manual?persona(f):pase(h));exigir(actual&&actual.appId==null,'enlace');
       const activo=manual?actual.pase:h, quien=manual?f:actual.ficha;
       if(repetido(actual,v))return acuse(v,true);
       if(!manual)exigir(abierta(await t.get(control)),'cerrada');
       const datos={...v,guardado:a.now()};
       t.update(persona(quien),datos);
       t.set(persona(quien)+'/historial/'+v.intento,datos);
       if(activo)t.update(pase(activo),metadatos(v));
       return acuse(v,false);
     });
   }
   // La misma sesión anónima puede usar la tarjeta y el ranking con un pase activo.
   async function acreditar(h){
     const cred='myrGolfAcceso/'+a.uid;
     if((await a.get(cred))?.pase!==h)await a.set(cred,{pase:h});
   }
   async function comun(b,id,personal=false){
     exigir(!legacy&&idComun(id)&&(b.accion==='estado'||b.accion==='guardar'));
     const uid=a.uid;exigir(typeof uid==='string'&&uid.length,'sin_acceso');
     const [h,f]=await Promise.all([validarToken(b.token),ficha(general)]);
     const v=b.accion==='guardar'?await preparar(b,false,id,b.token):null;
     if(personal)await acreditar(h);
     return a.tx(async t=>{
       const [p,c]=await Promise.all([t.get(pase(h)),t.get(control)]);
       verificarPase(p,f);
       // El enlace general solo recupera el recibo de su sesión. Los personales
       // pueden abrir la versión vigente con su código privado desde otro equipo.
       let actual;
       try{actual=await t.get(reciboDoc(id))}catch(e){
         if(/permission-denied/.test(e?.code||''))throw new Rechazo('otra_sesion');
         throw e;
       }
       if(actual&&!personal)exigir(actual.uid===uid,'otra_sesion');
       if(!actual)actual={revision:0,recibo:null,intento:null};
       if(!v){
         const estado={ok:true,revision:actual.revision,recibo:actual.recibo,abierta:abierta(c)};
         if(personal&&actual.revision){
           const doc=await t.get(respuestaDoc(id));
           exigir(doc?.pase===h&&doc.recibo===actual.recibo&&doc.revision===actual.revision,'temporal');
           estado.respuesta=doc.respuesta;
         }
         return estado;
       }
       if(repetido(actual,v))return acuse(v,true);
       exigir(abierta(c),'cerrada');
       const datos={...v,guardado:a.now()};
       const autor=actual.uid||uid;
       if(personal&&!actual.revision)t.set('myrPersonales/'+id,{pase:h});
       t.set(reciboDoc(id),{uid:autor,...metadatos(v)});
       t.set(respuestaDoc(id),{id,uid:autor,pase:h,...datos});
       t.set(respuestaDoc(id)+'/historial/'+v.intento,datos);
       return acuse(v,false);
     });
   }
   function padron(filas){
     const invitados=[];
     let omitidos=0;
     for(const p of filas){
       if(p?.d===true)continue;
       const nombre=nombreApp(p);
       if(!nombre){omitidos++;continue}
       invitados.push({id:p.id,nombre,grupo:typeof p.grupo==='string'?p.grupo:'',
         origen:typeof p.origen==='string'?p.origen:'',dePalabra:p.confirmado===true});
     }
     invitados.sort((x,y)=>x.nombre.localeCompare(y.nombre,'es')||x.id.localeCompare(y.id));
     return {invitados,total:invitados.length,omitidos};
   }
   function estadoVinculo(p,v,actual){
     if(!v?.appId)return null;
     const {appId,revision,recibo}=v;
     const vigente=!!actual&&actual.id===appId&&actual.nombre===v.nombreApp&&
       p.revision===revision&&p.recibo===recibo;
     return {appId,revision,recibo,fecha:fecha(v.fecha),vigente};
   }
   async function vincular(b){
     exigir(boda,'sin_acceso');
     const {id,appId,revision,recibo,anterior}=b,quitar=b.accion==='desvincular';
     exigir(idComun(id)&&Number.isSafeInteger(revision)&&revision>0&&typeof recibo==='string');
     exigir(codigoApp(anterior)||(!quitar&&anterior===null));
     if(!quitar)exigir(codigoApp(appId)&&typeof b.nombreApp==='string');
     return a.tx(async t=>{
       const [p,v]=await Promise.all([t.get(respuestaDoc(id)),t.get(vinculoDoc(id))]);
       exigir(p&&p.id===id&&p.revision===revision&&p.recibo===recibo,'conflicto');
       exigir((v?.appId??null)===anterior,'conflicto');
       // El mismo chequeo protege de una sesión que intenta autoasociar
       // una copia leída antes de la desvinculación manual.
       exigir(!b.automatica||v?.appId!==null,'conflicto');
       if(v?.appId){
         const ocupado=await t.get(asignadoDoc(anterior));
         exigir(v.id===id&&ocupado&&ocupado.id===id&&ocupado.appId===anterior&&
           ocupado.nombreApp===v.nombreApp&&ocupado.revision===v.revision&&ocupado.recibo===v.recibo,'conflicto');
       }
       if(quitar){
         if(b.personal)t.set(vinculoDoc(id),{id,appId:null,fecha:a.now()});
         else t.delete(vinculoDoc(id));
         t.delete(asignadoDoc(anterior));
         return {ok:true};
       }
       const actual=await t.getApp(appId),nombre=nombreApp(actual);
       exigir(nombre&&actual.id===appId&&nombre===b.nombreApp,'conflicto');
       if(anterior!==appId)exigir(!await t.get(asignadoDoc(appId)),'ocupado');
       const datos={id,appId,nombreApp:nombre,revision,recibo,fecha:a.now()};
       if(anterior&&anterior!==appId)t.delete(asignadoDoc(anterior));
       t.set(vinculoDoc(id),datos);t.set(asignadoDoc(appId),datos);
       return {ok:true};
     });
   }
   async function resumen(){
     const k=await a.get(claveDoc);
     if(!k)return {ok:true,inicializado:false};
     const [config,docs,filas,enlaces]=await Promise.all([a.get(control),
       a.list(legacy?'myrPersonas':'myrRespuestas'),boda?a.listApp():[],boda?a.list('myrVinculos'):[]]);
     const organizador=boda?padron(filas):null;
     const porId=new Map(organizador?.invitados.map(p=>[p.id,p]));
     const asociados=new Map(enlaces.map(v=>[v.id,v]));
     const personas=docs.map(p=>{
       if(legacy)return {id:p.id,nombre:p.nombre,activo:!!p.pase,...version(p)};
       const v=asociados.get(p.id);
       return {id:p.id,nombre:p.respuesta.nombre,...version(p),vinculo:estadoVinculo(p,v,porId.get(v?.appId)),
         ...(v?.appId===null?{desvinculada:true}:{})};
     });
     personas.sort((x,y)=>x.id.localeCompare(y.id,'es',{numeric:true}));
     return {ok:true,inicializado:true,local:false,abierta:abierta(config),
       cierre:new Date(corte).toISOString(),personas,organizador};
   }
   async function historial(id){
     if(!legacy)exigir(idComun(id));
     const ruta=legacy?persona(await ficha(id)):respuestaDoc(id);
     return (await a.list(ruta+'/historial')).map(version).sort((x,y)=>y.revision-x.revision);
   }
   async function consultarHistorial(id){
     const lista=await historial(id);
     if(!boda)return {ok:true,historial:lista,vinculo:null};
     const vinculo=await a.tx(async t=>{
       const [p,v]=await Promise.all([t.get(respuestaDoc(id)),t.get(vinculoDoc(id))]);
       exigir(p&&lista[0]?.revision===p.revision&&lista[0]?.recibo===p.recibo,'conflicto');
       if(!v?.appId)return null;
       const actual=await t.getApp(v.appId);
       return estadoVinculo(p,v,{id:actual?.id,nombre:nombreApp(actual)});
     });
     return {ok:true,historial:lista,vinculo};
   }
   const golfLista=async top=>(await a.list('myrGolf',top)).map(({nombre,puntos,golpes,creado})=>({nombre,puntos,golpes,creado:a.millis(creado)}))
     .sort((x,y)=>y.puntos-x.puntos||x.golpes-y.golpes||x.creado-y.creado);
   async function respaldo(){
     const r=await resumen();exigir(r.inicializado,'invalida');
     const exportado=new Date().toISOString();
     for(let i=0;i<r.personas.length;i+=10){
       await Promise.all(r.personas.slice(i,i+10).map(async p=>{
         p.historial=p.revision?(await historial(p.id)).filter(v=>v.revision<=p.revision):[];
         exigir(p.historial.length===p.revision&&(p.historial[0]?.recibo||null)===p.recibo&&p.historial.every((v,j)=>v.revision===p.revision-j),'temporal');
       }));
     }
     return {...r,formato:legacy?'MYR-1':'MYR-2',exportado,partidas:await golfLista(false)};
   }
   async function golf(b,h){
     const guardar=b.accion==='golf_guardar';
     const {puntos,golpes,intento}=b;
     let nombre;
     if(guardar){
       exigir(uuid.test(intento)&&Number.isSafeInteger(golpes)&&golpes>=3);
       // Todos los golpes extra pueden ser de un solo hoyo. Al sexto su base ya vale cero.
       const maximo=35700-2000*Math.min(5,golpes-3);
       // También se aceptan reintentos de la versión anterior (tres hoyos de cuatro golpes).
       exigir(Number.isInteger(puntos)&&puntos<=maximo&&(puntos>0||puntos===0&&(golpes===12||golpes>=18)));
       nombre=texto(b.nombre,2,120);exigir(!/[<>\x00-\x1f\x7f]/.test(nombre));
     }
     const p=await a.get(pase(h));exigir(p,'enlace');
     if(!legacy)verificarPase(p,await ficha(general));
     await acreditar(h);
     if(!guardar)return {ok:true,partidas:await golfLista(true)};
     const ref='myrGolf/'+intento;
     await a.tx(async t=>{
       const previa=await t.get(ref);
       if(previa){exigir(previa.nombre===nombre&&previa.puntos===puntos&&previa.golpes===golpes,'intento_reutilizado');return}
       exigir(ahora()<Date.parse('2027-03-07T00:00:00-03:00'),'cerrada');
       t.set(ref,{nombre,puntos,golpes,creado:a.now()});
     });
     // La transacción ya fue confirmada. La hora solo mejora la indicación del puesto.
     try{return {ok:true,creado:a.millis((await a.get(ref)).creado)}}
     catch{return {ok:true}}
   }
   async function invitado(b){
     const h=await validarToken(b.token);
     exigir(legacy||b.accion==='golf_leer'||b.accion==='golf_guardar');
     switch(b.accion){
       case 'estado': {
         const [p,c]=await Promise.all([a.get(pase(h)),a.get(control)]);
         exigir(p,'enlace');
         return {ok:true,revision:p.revision,recibo:p.recibo,abierta:c?.abierta===true&&ahora()<corte};
       }
       case 'guardar':return guardar(b,false);
       case 'golf_leer':case 'golf_guardar':return golf(b,h);
       default:throw new Rechazo('invalida');
     }
   }
   async function administrar(b){
     switch(b.accion){
       case 'inicializar':return inicializar(b.llave);
       case 'listar':return resumen();
       case 'compartir':exigir(!legacy);return compartir();
       case 'control':
         exigir(typeof b.abierta==='boolean');exigir(!b.abierta||ahora()<corte,'cerrada');
         await a.set(control,{abierta:b.abierta});return {ok:true,abierta:b.abierta};
       case 'vincular':case 'desvincular':return vincular(b);
       case 'alta':exigir(legacy);return alta(b.invitados);
       case 'manual':exigir(legacy);return guardar(b,true);
       case 'revocar':case 'renovar':exigir(legacy);return cambiar(b.id,b.accion==='renovar');
       case 'historial':return consultarHistorial(b.id);
       case 'respaldo':return respaldo();
       default:throw new Rechazo('invalida');
     }
   }
   return Object.freeze({desbloquear,admin:b=>informe(()=>administrar(b),true),enviar:b=>informe(()=>invitado(b),false),
     comun:(b,id,personal)=>informe(()=>comun(b,id,personal),false)});
 }
 globalThis.crearMYR=crearMYR;
})();

/* Confirmaciones de la invitación. Usa la sesión y los permisos del organizador. */
(() => {
'use strict';
// Misma clasificación y exclusión que la invitación. tests/golf-paridad.test.cjs
// verifica estos dos bloques contra las fuentes del juego sin cargar sus SDK.
 // Las partidas anteriores a la identificación por tarjeta solo llevan el nombre.
 // Se asocian a un perfil si es el único con ese alias. Ante homónimos, se
 // conservan en una fila histórica aparte sin atribuirlas a la persona equivocada.
 const aliasGolf=s=>s.trim().replace(/\s+/g,' ').toLowerCase().normalize('NFC');
 const tiempoGolf=t=>typeof t==='number'?t:t.toMillis();
 const porMarca=(x,y)=>y.puntos-x.puntos||x.golpes-y.golpes||tiempoGolf(x.creado)-tiempoGolf(y.creado);
 function clasificarGolf(partidas,historial){
   const perfiles=new Map(),grupos=new Map();
   for(const p of partidas)if(p.jugador){
     const alias=aliasGolf(p.nombre);
     if(!perfiles.has(alias))perfiles.set(alias,p.jugador);
     else if(perfiles.get(alias)!==p.jugador)perfiles.set(alias,null);
   }
   for(const p of partidas){
     const alias=aliasGolf(p.nombre);
     const jugador=p.jugador||perfiles.get(alias);
     const clave=jugador||'alias:'+alias;
     let grupo=grupos.get(clave);
     if(!grupo){
       grupo={mejor:p,jugador,vueltas:[]};
       grupos.set(clave,grupo);
     }
     if(porMarca(p,grupo.mejor)<0)grupo.mejor=p;
     if(historial)grupo.vueltas.push(p);
   }
   if(historial){
     const alias=aliasGolf(historial.nombre);
     const clave=historial.jugador||perfiles.get(alias)||'alias:'+alias;
     return (grupos.get(clave)?.vueltas||[]).sort(porMarca);
   }
   return [...grupos.values()].map(({mejor,jugador})=>jugador?{...mejor,jugador}:mejor).sort(porMarca);
 }
   const huellaExcluida='1505dc0f87fdc72bafe1a5b2c0d62e6127376ee0b5b5cffcfbb42289ee1b091c';
   const texto=new TextEncoder();
   async function excluir({nombre}){
     const alias=aliasGolf(nombre);
     const digest=await crypto.subtle.digest('SHA-256',texto.encode(alias));
     return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===huellaExcluida;
   }


const mounts=new WeakMap();
const invitacion='https://casamiento-mili-y-rorro.web.app/';
window.montarConfirmaciones=function montarConfirmaciones(root,servicios){
if(!root?.append||typeof servicios?.api!=='function')throw new TypeError('Falta el acceso a las confirmaciones.');
mounts.get(root)?.desmontar();
const frame=document.createElement('div');
frame.className='myr-rsvp';
frame.lang='es-AR';
frame.innerHTML=`
 <header class="wrap toolbar"><div class="titulo"><h1>Confirmaciones</h1><small id="visto"></small></div>
  <button type="button" id="return" class="btn subtle" hidden><svg viewBox="0 0 24 24" class="ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>Volver</button>
  <button type="button" id="refresh" class="btn"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10a8 8 0 1 0 0 5M20 5v5h-5"/></svg><span>Actualizar</span></button>
 </header>
 <div id="notice" class="wrap" role="status" hidden></div>
 <main id="main" aria-label="Confirmaciones">
  
  <p class="small" role="status">Consultando las respuestas de la invitación…</p>
 </main>
 <dialog id="detail" aria-labelledby="modal-title"></dialog>`;
root.append(frame);
const $=s=>frame.querySelector(s);
let disposed=false, inFlight=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
golf:'M8 19V3m0 0 11 4-11 4M4 16c-1 .5-2 1.3-2 2 0 1.7 4.5 3 10 3s10-1.3 10-3c0-1.4-3.5-2.6-10-3',ok:'M4 12l5 5L20 6',no:'M6 6l12 12M6 18L18 6',wait:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',users:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7m1 4q4 0 4 6',cocina:'M3 3v5q0 3 4 3t4-3V3M7 3v18M20 21V3q-5 3-5 11h5',music:'M9 18V5l12-2v13M9 18a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M21 16a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M9 9l12-2',mail:'M3 5h18v14H3zM3 6l9 7 9-7',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',down:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',send:'m3 10 18-7-7 18-3-8-8-3zm8 3L21 3',undo:'M3 4v6h6M4 10a9 9 0 1 1 1 8'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const main=$('#main'),dialog=$('#detail');
const statuses={yes:'Asiste',no:'No asiste',wait:'Pendiente'};
const pill=(s,label=statuses[s])=>'<span class="status '+s+'">'+icon(s==='yes'?'ok':s)+esc(label)+'</span>';
const normalized=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const special=r=>r?.asiste && !r.restricciones.includes('Ninguna');
const diet=r=>!r?.asiste?'—':r.restricciones.map(d=>d==='Otra'?r.dietaOtra:d==='Ninguna'?'Sin restricciones':d).join(' · ');
const dt=new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const fecha=x=>!x||isNaN(+new Date(x))?'—':dt.format(new Date(x));
const zona={timeZone:'America/Argentina/Buenos_Aires'};
const dia=new Intl.DateTimeFormat('es-AR',{...zona,day:'numeric',month:'long'});
const hora=new Intl.DateTimeFormat('es-AR',{...zona,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const diaClave=new Intl.DateTimeFormat('en-CA',zona);
const hoy=x=>diaClave.format(x)===diaClave.format(new Date());
const errors={
 llave_invalida:'La llave guardada no coincide con esta publicación. Usá el paquete original antes de crear o abrir enlaces.',
 sin_acceso:'Tu cuenta no tiene acceso a las respuestas. Ingresá en la app con una de las cuentas autorizadas.',
 conflicto:'Hay una versión más reciente. Actualizá el panel y revisala antes de volver a guardar.',
 invalida:'Revisá los campos. Hay datos que no se pueden guardar.',
 duplicado:'Esa persona ya tiene otra respuesta vinculada. Actualizá la lista antes de continuar.',
 temporal:'No pudimos verificar la operación. Revisá la conexión y actualizá la lista antes de repetirla.',
 cerrada:'Las confirmaciones están cerradas.',
 enlace:'Revisá el código de la invitación y el estado del enlace.',
 intento_reutilizado:'Se usó el mismo intento para datos distintos. Actualizá el panel y revisá la ficha.'
};
const explain=e=>Object.hasOwn(errors,e?.message)?errors[e.message]:errors.temporal;
const api=async data=>{
 if(disposed)throw Error('desmontado');
 const a=await servicios.api(data);
 if(disposed)throw Error('desmontado');
 if(!a?.ok)throw new Error(a?.error||'temporal');
 return a;
};
const perPage=40;
let page=0,actualizado=null,people=[],data=null,tab='all',filter='all',search='',busy=false,noticeTimer;
let guests=[],byId=new Map(),assigned=new Map(),links=null,variante='viajes';
let syncTimer;
// Vista derivada del mismo snapshot que recibe el organizador. No escribe en
// Firestore ni modifica los objetos del respaldo. El filtro se calcula una vez por alias.
const exclusionesGolf=new Map();
const formatoGolf=new Intl.NumberFormat('es-AR');
const fechaGolf=new Intl.DateTimeFormat('es-AR',{...zona,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
let turnoGolf=0,rondasGolf=[],rankingGolf=[],detalleGolf=null,errorGolf=false;
async function recibirGolf(partidas,desdePanel=false){
 const turno=++turnoGolf;
 try{
   const ocultas=await Promise.all(partidas.map(p=>{
     const clave=aliasGolf(p.nombre);
     if(!exclusionesGolf.has(clave))exclusionesGolf.set(clave,excluir(p));
     return exclusionesGolf.get(clave);
   }));
   if(disposed||turno!==turnoGolf)return;
   rondasGolf=partidas.filter((p,i)=>!ocultas[i]);
   rankingGolf=clasificarGolf(rondasGolf);
   errorGolf=false;
 }catch{
   if(disposed||turno!==turnoGolf)return;
   exclusionesGolf.clear();
   errorGolf=true;rondasGolf=[];rankingGolf=[];
 }
 if(desdePanel||!data||tab!=='golf')return;
 // Un puntaje nuevo no interrumpe la búsqueda ni cierra el historial abierto.
 table();
 if(dialog.open&&detalleGolf)mostrarRondas();
}
function filaGolf({data:[puesto,nombre,puntos,golpes]}){
 const pts=formatoGolf.format(puntos);
 return '<li><button type="button" data-golf="'+puesto+'" aria-haspopup="dialog" aria-label="'+
   esc('Puesto '+puesto+', '+nombre+', '+pts+' puntos en '+golpes+' golpes. Ver historial')+'">'+
   '<span class="golf-puesto">'+puesto+'</span><span class="golf-datos"><span class="golf-nombre">'+esc(nombre)+'</span>'+
   '<small><span>'+esc(golpes)+'</span> golpes</small></span>'+
   '<strong class="golf-puntos">'+esc(pts)+' <small>pts</small></strong>'+
   '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></li>';
}
function tablaGolf(lines){
 const total=lines.length;
 page=Math.min(page,Math.max(0,Math.ceil(total/10)-1));
 const hasta=Math.min(total,(page+1)*10);
 const vacio=errorGolf?'No pudimos cargar el ranking. Tocá Actualizar para volver a intentarlo.':
   search?'No hay jugadores para esta búsqueda':'Todavía no hay partidas para mostrar';
 $('#table').innerHTML=total?'<ol class="t-golf" aria-label="Ranking de invitados">'+lines.slice(0,hasta).map(filaGolf).join('')+'</ol>'+
   (hasta<total?'<button type="button" id="golf-mas">Ver más jugadores</button>':''):
   '<div class="empty">'+icon('golf')+'<h3>'+vacio+'</h3></div>';
 $('#count').textContent=(hasta<total?hasta+' de ':'')+total+(total===1?' jugador':' jugadores');
 $('#export').disabled=!total;
}
function mostrarRondas(){
 const lista=$('.golf-historial');
 if(!lista)return;
 const vueltas=clasificarGolf(rondasGolf,detalleGolf);
 const mejor=vueltas[0];
 const n=vueltas.length;
 $('#golf-cantidad').textContent=n===0?'No hay partidas para mostrar.':n===1?'1 partida':n+' partidas · De la más reciente a la más antigua';
 lista.innerHTML=vueltas.sort((a,b)=>b.creado-a.creado).map(p=>{
   const record=p===mejor;
   return '<li'+(record?' class="golf-mejor"':'')+'><div><time datetime="'+new Date(p.creado).toISOString()+'">'+
     esc(fechaGolf.format(p.creado))+'</time><small>'+esc(p.golpes)+' golpes</small></div>'+
     '<div><strong>'+esc(formatoGolf.format(p.puntos))+' <small>pts</small></strong>'+
     (record?'<small>Mejor partida</small>':'')+'</div></li>';
 }).join('');
}
function abrirGolf(puesto){
 const g=rankingGolf[puesto-1];
 if(!g)return;
 detalleGolf=g;
 modal('Historial de partidas',g.nombre,'<p class="small" id="golf-cantidad" role="status"></p>'+
  '<ol class="golf-historial" aria-labelledby="modal-title" tabindex="0"></ol>');
 mostrarRondas();
}
dialog.addEventListener('close',()=>{
 if(!detalleGolf)return;
 const g=detalleGolf;
 detalleGolf=null;
 // Si la tabla cambió de orden, devolver el foco al jugador que abrió el modal.
 const pos=rankingGolf.findIndex(p=>g.jugador?p.jugador===g.jugador:aliasGolf(p.nombre)===aliasGolf(g.nombre));
 if(!disposed&&tab==='golf')($('[data-golf="'+(pos+1)+'"]')||$('#golf-mas')||$('#search'))?.focus({preventScroll:true});
});

function notice(text,problem=false){
 if(disposed)return;
 const area=$('#notice');
 clearTimeout(noticeTimer);
 area.textContent=text;area.className='wrap message '+(problem?'bad':'good');area.hidden=!text;
 if(!problem)noticeTimer=setTimeout(()=>area.hidden=true,6000);
}
function limpiar(){
 clearTimeout(noticeTimer);
 people=[];data=null;guests=[];byId.clear();assigned.clear();links=null;
 turnoGolf++;rondasGolf=[];rankingGolf=[];detalleGolf=null;exclusionesGolf.clear();
 if(dialog.open)dialog.close();
 dialog.replaceChildren();main.replaceChildren();
 $('#notice').textContent='';$('#notice').hidden=true;$('#visto').textContent='';
}
function fallo(message){
 if(disposed)return;
 limpiar();
 main.innerHTML='<section id="lock" class="card stack"><h1>Confirmaciones</h1>'+
 '<p class="small err" role="alert">'+esc(message)+'</p>'+
 '<button type="button" class="btn" id="retry">Volver a consultar</button></section>';
 $('#retry').onclick=actualizar;
}
function avisar(){
 if(!disposed && data && typeof servicios.resumen==='function'){
  try{servicios.resumen({...data,personas:data.personas.map(p=>({...p}))})}catch{}
 }
}
function opError(text){
 const el=$('#op-error');
 if(!el)return notice(text,true);
 el.textContent=text;el.hidden=false;el.scrollIntoView({block:'nearest'});
}
async function run(button,task){
 if(disposed||busy)return false;
 busy=true;
 if(button){button.disabled=true;button.setAttribute('aria-busy','true')}
 if($('#op-error'))$('#op-error').hidden=true;
 try{return await task()}
 catch(e){
   if(disposed)return false;
   if(e?.message==='sin_acceso'||e?.code==='permission-denied')fallo(errors.sin_acceso);
   else if(dialog.open)opError(explain(e));
   else if(!data)fallo('No pudimos consultar las respuestas. Revisá la conexión y volvé a intentarlo.');
   else notice(explain(e),true);
   return false;
 }finally{
   busy=false;
   if(button && button.isConnected){button.disabled=false;button.removeAttribute('aria-busy')}
 }
}

const roster=()=>!!data?.organizador;
const appId=p=>p.vinculo?.appId;
const guest=p=>byId.get(appId(p));
const written=p=>p.respuesta.nombre||p.nombre;
const vote=p=>p.respuesta.asiste?'yes':'no';
// El vínculo reserva el lugar incluso si corrigieron la respuesta. Solo cuenta si el servidor lo validó.
const current=p=>!!p && p.vinculo?.vigente===true && !!guest(p) && assigned.get(appId(p))===p;
const finalState=g=>{
 const p=assigned.get(g.id);
 return current(p)?vote(p):'wait'
};
// Filtrando Sí o No, los invitados van por hora de respuesta: la más reciente arriba.
const respondido=g=>{const p=assigned.get(g.id);return current(p)&&Date.parse(p.guardado)||0};
const porHora=f=>f==='yes'||f==='no'?guests.slice().sort((a,b)=>respondido(b)-respondido(a)||a.nombre.localeCompare(b.nombre,'es')):guests;
const matchText=(value,q)=>normalized(q).split(' ').every(word=>value.includes(word));
const guestText=g=>g?[g.nombre,g.grupo,g.origen,g.id].join(' '):'';
const group=g=>[g.grupo,g.origen].filter(Boolean).join(' · ');
const info=g=>esc([group(g),g.id].filter(Boolean).join(' · '));
const stage=p=>!roster()?'Ensayo':current(p)?'Vinculada':p.vinculo?'Revisar vínculo':'Sin vincular';
async function reload(forzar=false){
 const turno=turnoGolf;
 const next=await api({accion:'listar',forzar});
 if(next.inicializado===false){fallo('La invitación todavía no está configurada.');return false}
 if(!Array.isArray(next.personas)||!Array.isArray(next.organizador?.invitados)||!Array.isArray(next.partidas))throw new Error('temporal');
 // Una notificación más nueva tiene prioridad sobre una consulta en curso.
 if(turno===turnoGolf)await recibirGolf(next.partidas,true);
 if(disposed)return false;
 const before=roster();
 data={...next,personas:next.personas.map(p=>({...p}))};
 people=data.personas.filter(p=>typeof p.respuesta?.asiste==='boolean')
  .sort((a,b)=>Date.parse(b.guardado)-Date.parse(a.guardado));
 guests=(next.organizador?.invitados||[]).slice().sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
 if(links&&(forzar||guests.some(g=>!links.codigos.has(g.id))))links=null;
 byId=new Map(guests.map(g=>[g.id,g]));
 assigned=new Map();
 for(const p of people){
   if(!p.vinculo)continue;
   const id=appId(p);
   assigned.set(id,assigned.has(id)?null:p)
 }
 if(!before){tab='all';filter='all';page=0;search=''}
 actualizado=new Date();
 notice('');panel();avisar();return true
}

const tabs={
 enlaces:['Invitaciones','send','Cada invitado tiene su propio link: lo saluda por su nombre y su respuesta se vincula sola. Mandale a cada uno el suyo.'],
 review:['Por revisar','wait','Estas respuestas necesitan asociarse a un invitado para contar en la asistencia.'],
 all:['Respuestas','mail','Tocá un nombre para ver su respuesta completa.'],
 roster:['Invitados','users','El nombre y el grupo vienen del organizador. Solo las respuestas vinculadas y vigentes definen la asistencia.'],
 cocina:['Cocina','cocina','Menús especiales e indicaciones de quienes confirmaron que vienen y ya tienen un vínculo vigente.'],
 dj:['DJ','music','Pedidos de quienes confirmaron que vienen y ya tienen un vínculo vigente. Cada tema cuenta una vez por persona.'],
 mensajes:['Mensajes','mail','Mensajes de los invitados, incluso los que todavía no vincularon. Tocá el nombre para ver la respuesta.'],
 golf:['Golf','golf','El mejor puntaje de cada persona. Tocá un nombre para ver sus partidas.']
};
const rosterFilters={all:'Toda la lista',wait:'Pendientes',verbal:'De palabra',yes:'Asisten',no:'No asisten'};
function filters(){
 if(tab==='roster')return rosterFilters;
 if(tab==='golf')return {all:'Todos los jugadores',top:'Top 10'};
 if(tab==='enlaces')return {all:'Todos',unsent:'Falta invitar',sent:'Esperando respuesta',wait:'Pendientes',yes:'Asisten',no:'No asisten'};
 if(tab==='cocina'||tab==='dj')return null;
 const options={all:'Todas',yes:'Respondieron que sí',no:'Respondieron que no'};
 if(roster()&&tab!=='review')Object.assign(options,{linked:'Vinculadas',pending:'Por revisar'});
 return options
}
function summary(){
 const total=guests.length;
 const yes=guests.filter(g=>finalState(g)==='yes').length;
 const no=guests.filter(g=>finalState(g)==='no').length;
 const waiting=total-yes-no;
 const pending=people.filter(p=>!current(p)).length;
 const pct=n=>total?(n*100/total).toFixed(2)+'%':'0%';
 const metric=(key,label,n)=>'<button data-filter="'+key+'" class="cuenta '+key+'"><span class="num">'+n+'</span><span class="name">'+label+'</span></button>';
 return '<div class="resumen"><div class="total"><b>'+total+(total===1?' invitado':' invitados')+'</b>'+
   '<span>'+(total?Math.round((yes+no)*100/total):0)+'% ya respondió</span></div>'+
   '<div class="barra" role="img" aria-label="'+yes+' asisten, '+no+' no asisten y '+waiting+' pendientes"><i class="yes" style="width:'+pct(yes)+'"></i><i class="no" style="width:'+pct(no)+'"></i></div>'+
   '<div class="cuentas">'+metric('yes','Asisten',yes)+metric('no','No asisten',no)+metric('wait','Pendientes',waiting)+'</div>'+
   (pending?'<button data-filter="review" class="revisar">'+icon('wait')+'<span><b>'+pending+(pending===1?' respuesta por revisar':' respuestas por revisar')+'</b>'+
     '</span><span class="ir">Revisar →</span></button>':
     '<p class="aldia">'+icon('ok')+(people.length?'Todas las respuestas están vinculadas':'Todavía no llegó ninguna respuesta')+'</p>')+
 '</div>'
}
function panel(){
 const ended=Date.now()>=Date.parse(data.cierre),on=!!data.abierta && !ended;
 const status=ended?'Plazo finalizado':on?'Confirmaciones abiertas':'Confirmaciones en pausa';
 
 const skipped=data.organizador?.omitidos;
 const pending=people.filter(p=>!current(p)).length;
 if(tab==='review'&&!pending){tab='all';filter='all';page=0;search=''}
 const options=filters();
 const primary=['all',...(pending?['review']:[]),'enlaces'];
 const secondary=['cocina','dj','mensajes','golf'];
 const counts={review:pending};
 $('#visto').textContent=actualizado?'Actualizado '+(hoy(actualizado)?'hoy':'el '+dia.format(actualizado))+' a las '+hora.format(actualizado):'';
 main.innerHTML=
   '<section class="card tablero" aria-label="Asistencia definitiva">'+(roster()?summary():'')+
   '<div id="plazo" class="'+(ended?'cerrado':on?'abierto':'pausa')+'"><span class="dot" aria-hidden="true"></span><div><b>'+status+'</b><small>'+
   (ended?'Cerraron el ':'Cierran el ')+esc(dia.format(new Date(data.cierre)))+' a las '+esc(hora.format(new Date(data.cierre)))+'</small></div>'+
   (!ended?'<button id="control" class="btn">'+(on?'Pausar':'Abrir')+'</button>':'')+'</div></section>'+
   (skipped?'<p class="message bad">Hay '+esc(skipped)+' registros omitidos en la lista. Revisá sus datos en el organizador.</p>':'')+
   '<section class="card list"><nav class="views" aria-label="Vistas de confirmaciones">'+[primary,secondary].map((keys,i)=>'<div class="chipbar '+(i?'complementarias':'principales')+'">'+keys.map(key=>'<button data-tab="'+key+'" class="chip'+(key===tab?' on':'')+(key==='review'&&counts[key]?' alerta':'')+'" aria-pressed="'+(key===tab)+'">'+
     icon(tabs[key][1])+tabs[key][0]+(key==='review'&&counts[key]?'<b>'+counts[key]+'</b>':'')+'</button>').join('')+'</div>').join('')+'</nav>'+
   '<div class="explain"><p class="small">'+tabs[tab][2]+'</p>'+
   (tab==='enlaces'?'<div class="variante"><label>Versión <select id="variante"><option value="viajes">Viajes</option><option value="corta">Corta</option><option value="confirmar">Solo confirmación</option></select></label>'+
     '<button id="share" class="org-filter" type="button">Link general</button></div>':'')+
   '</div>'+
   '<div class="filters"><label class="find">'+icon('search')+'<input id="search" type="search" autocomplete="off" aria-label="Buscar en esta vista" placeholder="'+(tab==='dj'?'Buscar tema o artista…':tab==='golf'?'Buscar jugador…':tab==='enlaces'?'Buscar invitado…':'Buscar nombre…')+'" value="'+esc(search)+'"></label>'+
   (options?'<select id="state" aria-label="Filtrar">'+Object.entries(options).map(([val,label])=>'<option value="'+val+'"'+(filter===val?' selected':'')+'>'+label+'</option>').join('')+'</select>':'')+
   '<button class="btn" id="export" aria-label="Descargar CSV de esta vista">'+icon('down')+'<span>CSV</span></button></div><div id="table"></div></section>'+
   '<p class="small" id="count" role="status"></p>'+
   '<details class="card descargas"><summary>Descargas y respaldo</summary>'+
   '<div class="actions"><button id="exportPadron" class="btn">'+icon('down')+'Lista de invitados</button>'+
   '<button id="backup" class="btn">'+icon('down')+'Respaldo</button></div></details>';
 $('#search').oninput=e=>{search=e.target.value;page=0;table()};
 if($('#variante')){$('#variante').value=variante;$('#variante').onchange=e=>{variante=e.target.value;table()}}
 if($('#state'))$('#state').onchange=e=>{filter=e.target.value;page=0;table()};
 if($('#share'))$('#share').onclick=e=>run(e.currentTarget,share);
 $('#export').onclick=e=>run(e.currentTarget,async()=>{
    const view=tab;
    if(!await reload()||view!==tab)return;
    if(tab==='enlaces')await cargarLinks();
    const {csvHeads,lines}=rows();
    if(!lines.length)return notice('Ya no hay filas para este filtro.');
    csv(tab,[csvHeads,...lines.map(row=>row.data)]);
    notice('CSV actualizado con todas las filas del filtro.')
 });
 $('#exportPadron').onclick=e=>run(e.currentTarget,async()=>{
    if(!await reload())return;
    const {csvHeads,lines}=rows('roster','all','');
    if(!lines.length)return notice('No hay invitados para exportar.');
    csv('invitados',[csvHeads,...lines.map(row=>row.data)]);
    notice('CSV con la lista de invitados y su asistencia actualizada.')
 });
 $('#backup').onclick=e=>run(e.currentTarget,async()=>{
    const r=await api({accion:'respaldo'});
    const raw=JSON.stringify(r,(k,v)=>/^(token|enlaceHash|huella|clave|llave|password|accessToken)$/i.test(k)?undefined:v,2);
    saveFile('Respaldo.json',raw,'application/json');
    notice('Respaldo privado preparado. Guardalo en un lugar seguro.')
 });
 if($('#control'))$('#control').onclick=()=>{
   if(busy)return;
   modal('Invitación',on?'¿Pausar las confirmaciones?':'¿Abrir las confirmaciones?',
     '<p class="small">'+(on?'Se conserva todo lo recibido. Mientras estén en pausa, nadie podrá enviar ni corregir una respuesta.':
       'Quien tenga el enlace podrá enviar su respuesta hasta el '+esc(fecha(data.cierre))+' (hora argentina) o hasta que ustedes pausen la recepción.')+'</p>'+
     '<div class="actions"><button class="btn" id="cancelControl">Cancelar</button><button class="btn primary" id="confirmControl">'+(on?'Sí, pausar':'Sí, abrir')+'</button></div>');
   $('#cancelControl').onclick=closeModal;
   $('#confirmControl').onclick=e=>run(e.currentTarget,async()=>{
     const c=await api({accion:'control',abierta:!on});
     if(c.abierta!==!on)throw Error('temporal');
     data.abierta=c.abierta;dismiss();panel();avisar();
     notice(on?'Pausaste las confirmaciones. Las respuestas anteriores se conservaron.':'Las confirmaciones están abiertas.')
   })
 };
 table()
}

function label(name,p,extra=''){
 const initials=esc(name.split(/\s+/).slice(0,2).map(t=>Array.from(t)[0]).join(''));
 return '<div class="by"><span aria-hidden="true">'+initials+'</span><div>'+
  (p?'<button data-person="'+esc(p.id)+'">'+esc(name)+'</button>':'<b>'+esc(name)+'</b>')+
  (extra?'<small>'+extra+'</small>':'')+'</div></div>'
}
const linkButton=p=>'<button class="btn match" data-link="'+esc(p.id)+'">'+(p.vinculo?'Revisar':'Vincular')+'</button>';
function rows(vista=tab,filtro=filter,consulta=search){
 const tab=vista,filter=filtro,search=consulta;
 const lines=[],songs=new Map();
 const heads={
   roster:['Nombre original','Grupo y origen','De palabra','Asistencia final','Respondió como'],
   cocina:['Nombre original','Restricciones o indicaciones'],
   dj:['Tema y artista','Pedidos'],
   golf:['Puesto','Alias','Puntos','Golpes','Fecha y hora'],
   mensajes:['Nombre escrito','Mensaje','Estado'],
   review:['Invitado','Asistencia','Recibida','Revisión'],
   enlaces:['Invitado','Estado','Link personal'],
   all:['Invitado','Asistencia','Recibida','Detalle']
 }[tab];
 if(!roster())heads.pop();
 const csvHeads={
   roster:['Nombre original','ID en la app','Grupo','Origen','De palabra','Asistencia final','Nombre escrito','Estado de vínculo','Recibo','Fecha y hora (Argentina)'],
   mensajes:['Nombre escrito','Mensaje','Estado','Nombre original','Recibo','Fecha y hora (Argentina)'],
   cocina:heads,dj:heads,golf:['Puesto','Alias','Puntos','Golpes','Fecha y hora (Argentina)'],
   enlaces:['Nombre original','ID en la app','Grupo','Origen','Asistencia final','Estado de invitación','Link personal']
 }[tab]||['Nombre escrito','Respuesta recibida','Estado','Nombre original','ID en la app','Asistencia final','Menú','Canciones','Mensaje','Recibo','Versión','Fecha y hora (Argentina)','ID de respuesta'];
 if(tab==='golf'){
   for(const [i,g] of rankingGolf.entries()){
     if(filter==='top'&&i>=10)break;
     if(!matchText(normalized(g.nombre),search))continue;
     lines.push({data:[i+1,g.nombre,g.puntos,g.golpes,fecha(g.creado)]});
   }
   return {heads,csvHeads,lines};
 }
 if(tab==='enlaces'){
   for(const g of porHora(filter)){
     const state=finalState(g);
     const envio=state!=='wait'?'answered':assigned.has(g.id)?'review':servicios.enviada?.(g.id)?'sent':'unsent';
     if(filter!=='all'&&filter!==state&&filter!==envio)continue;
     if(!matchText(normalized(guestText(g)),search))continue;
     const url=enlace(g);
     const estado={answered:'Respondió',review:'Por revisar',sent:'Esperando respuesta',unsent:'Falta invitar'}[envio];
     lines.push({data:[g.nombre,g.id,g.grupo,g.origen,statuses[state],estado,url||''],
      view:[label(g.nombre,null,esc(group(g)||g.id)),pill(state,state==='wait'?estado:statuses[state]),
       url?'<div class="envio"><button class="btn" data-copiar="'+esc(g.id)+'">Copiar</button><button class="btn primary" data-enviar="'+esc(g.id)+'">'+icon('send')+'WhatsApp</button></div>':
        '<small class="warn">Actualizá para generar su link</small>']})
   }
   return {heads,csvHeads,lines}
 }
 if(tab==='roster'){
   for(const g of porHora(filter)){
     const p=assigned.get(g.id),state=finalState(g);
     if(filter==='verbal'?!g.dePalabra:filter!=='all'&&filter!==state)continue;
     if(!matchText(normalized([guestText(g),p&&written(p),p?.recibo].join(' ')),search))continue;
     const verbal=g.dePalabra?'Sí':'';
     lines.push({
      data:[g.nombre,g.id,g.grupo,g.origen,verbal,state==='wait'?'Pendiente':statuses[state],p&&written(p),p&&stage(p),p?.recibo,p&&fecha(p.guardado)],
      view:[label(g.nombre,p,esc(g.id)),esc(group(g)||'—'),verbal?'<span class="verbal">De palabra</span>':'—',pill(state),
       p?'<div>'+esc(written(p))+(current(p)?'':'<small class="warn">Revisar vínculo</small>')+'</div>':'—']
     })
   }
   return {heads,csvHeads,lines}
 }
 for(const p of people){
   const r=p.respuesta,g=guest(p),name=written(p),done=current(p);
   if(tab==='review'&&done)continue;
   if(['cocina','dj'].includes(tab)&&(!done||!r.asiste))continue;
   if(tab==='dj'){
     const seen=new Set();
     for(const title of r.canciones){
       const k=normalized(title);if(seen.has(k)||!matchText(k,search))continue;
       seen.add(k);
       const entry=songs.get(k)||[title,0];entry[1]++;songs.set(k,entry)
     }
     continue
   }
   if(filter==='linked'?!done:filter==='pending'?done:filter!=='all'&&vote(p)!==filter)continue;
   if(!matchText(normalized([name,guestText(g),p.recibo,tab==='mensajes'?r.mensaje:'',tab==='cocina'?diet(r):''].join(' ')),search))continue;
   if(tab==='cocina'){
     if(special(r))lines.push({data:[g.nombre,diet(r)],view:[label(g.nombre,p),esc(diet(r))]});
   }else if(tab==='mensajes'){
     if(!r.mensaje)continue;
     const view=[label(name,p,done?esc(g.nombre):''),'<span class="multiline">'+esc(r.mensaje)+'</span>'];
     if(roster())view.push(esc(stage(p)));
     lines.push({data:[name,r.mensaje,stage(p),g?.nombre,p.recibo,fecha(p.guardado)],view})
   }else{
     const extra=done?esc(group(g)):'<span class="warn">Por revisar'+(p.vinculo?' · '+esc(g?.nombre||appId(p)):'')+'</span>';
     const view=[label(name,p,extra),pill(vote(p)),'<time class="fecha-respuesta" datetime="'+esc(p.guardado)+'">'+esc(fecha(p.guardado))+'</time>'];
     if(roster())view.push(done?'<button class="btn ver-respuesta" data-person="'+esc(p.id)+'">Ver detalle</button>':linkButton(p));
     lines.push({data:[name,statuses[vote(p)],stage(p),g?.nombre,appId(p),done?statuses[vote(p)]:'',diet(r),r.canciones.join(' / '),r.mensaje,p.recibo,p.revision,fecha(p.guardado),p.id],view})
   }
 }
 if(tab==='dj')for(const song of [...songs.values()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')))lines.push({data:song,view:song.map(esc)});
 return {heads,csvHeads,lines}
}
function table(){
 if(tab==='enlaces'&&!links){
   $('#table').innerHTML='<p class="empty small" role="status">Preparando los links personales…</p>';
   if(busy){setTimeout(()=>{if(!disposed&&tab==='enlaces'&&$('#table'))table()},200);return}
   run(null,cargarLinks).then(()=>{
     if(disposed||tab!=='enlaces'||!$('#table'))return;
     if(links)return table();
     $('#table').innerHTML='<div class="empty"><h3>No se pudieron preparar los links</h3><p class="small">Revisá la conexión y volvé a intentarlo.</p><button class="btn" id="reintentarLinks" type="button">Reintentar</button></div>';
     $('#reintentarLinks').onclick=table;
   });
   return;
 }
 const {heads,lines}=rows();
 if(tab==='golf')return tablaGolf(lines);
 const pages=Math.max(1,Math.ceil(lines.length/perPage));
 page=Math.min(page,pages-1);
 const start=page*perPage,end=Math.min(lines.length,start+perPage);
 const pager=pages>1?'<div id="pager"><button class="btn" data-step="-1" '+(page===0?'disabled':'')+'>Anterior</button><small>Página '+(page+1)+' de '+pages+'</small><button class="btn" data-step="1" '+(page===pages-1?'disabled':'')+'>Siguiente</button></div>':'';
 const empty={
   enlaces:'La lista de invitados está vacía',
   review:people.length?'Todas las respuestas están revisadas':'Todavía no llegó ninguna respuesta',
   all:'Todavía no llegó ninguna respuesta',
   roster:'La lista de invitados está vacía',
   cocina:'Todavía no hay menús especiales confirmados',
   dj:'Todavía no hay temas de asistentes confirmados',
   golf:'Todavía no hay partidas guardadas',
   mensajes:'Todavía no hay mensajes'
 }[tab];
 const blank=filter!=='all'||search?'No hay resultados para esta búsqueda':empty;
 $('#table').innerHTML=lines.length?'<table class="t-'+tab+'"><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
 lines.slice(start,end).map(row=>'<tr>'+row.view.map((v,i)=>'<td data-label="'+heads[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+pager:'<div class="empty">'+icon(tabs[tab][1])+'<h3>'+blank+'</h3></div>';
 $('#count').textContent=(pages>1?(start+1)+'–'+end+' de ':'')+lines.length+(tab==='all'||tab==='review'?(lines.length===1?' respuesta':' respuestas'):(lines.length===1?' resultado':' resultados'));
 $('#export').disabled=!lines.length;
}
const personal=p=>Array.isArray(data?.porEnlace)&&data.porEnlace.includes(p.id);
function enlace(g){
 const c=links?.codigos.get(g.id);
 if(!c)return null;
 return window.MYRInvitaciones.link(g,links.token,c,variante);
}
async function cargarLinks(){
 const r=await api({accion:'personales'});
 if(typeof r.token!=='string'||!/^[\w-]{43}$/.test(r.token)||!Array.isArray(r.invitados))throw new Error('temporal');
 links={token:r.token,codigos:new Map(r.invitados.filter(x=>/^[\w-]{22}$/.test(x.codigo)).map(x=>[x.id,x.codigo]))};
}
async function copiarLink(g){
 const url=enlace(g);if(!url)return;
 try{await navigator.clipboard.writeText(url);notice('Link de '+g.nombre+' copiado.')}
 catch{modal('Link personal',g.nombre,'<p class="small">El navegador bloqueó la copia. Copiá el link seleccionado.</p><input class="mono" id="sharedLink" readonly value="'+esc(url)+'">');
   const i=$('#sharedLink');i.focus();i.select()}
}
async function enviarLink(g){
 const url=enlace(g);if(!url)return;
 const abierta=await window.MYRInvitaciones.abrir(()=>({invitado:g,url}),{avisar:mensaje=>notice(mensaje,true)});
 if(!abierta||disposed)return;
 notice('');
 servicios.marcarEnvio?.(g.id);
 if(tab==='enlaces')table();
}

function saveFile(filename,raw,mime){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([raw],{type:mime}));
 a.download='MYR-'+new Date().toISOString().slice(0,10)+'-'+filename;
 frame.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function csv(name,rows){
 const field=v=>{
   let t=String(v??'').replace(/\0/g,'');
   if(/^[\s\uFEFF]*[=+@\-＝＋＠－]|^[\r\t\n]/u.test(t))t="'"+t;
   return '"'+t.replace(/"/g,'""')+'"'
 };
 saveFile(name+'.csv','\uFEFF'+rows.map(r=>r.map(field).join(';')).join('\r\n'),'text/csv;charset=utf-8')
}
function modal(k,title,body,close=true){
 if(disposed)return;
 dialog.innerHTML='<div class="stack"><div class="spread"><span class="eyebrow">'+esc(k)+'</span>'+(close?'<button type="button" id="close" class="x" aria-label="Cerrar">×</button>':'')+'</div>'+
 '<h2 id="modal-title" tabindex="-1">'+esc(title)+'</h2>'+body+'<div id="op-error" class="message bad" role="alert" hidden></div></div>';
 if(!dialog.open)dialog.showModal();
 if($('#close'))$('#close').onclick=closeModal;
 $('#modal-title').focus({preventScroll:true});dialog.scrollTop=0
}
function dismiss(){dialog.close();dialog.innerHTML=''}
function closeModal(){if(!busy)dismiss()}
dialog.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
async function share(){
 const {token}=await api({accion:'compartir'});
 if(typeof token!=='string'||!/^[\w-]{43}$/.test(token))throw new Error('temporal');
 modal(roster()?'Invitación':'Tarjeta de ensayo','Enlace para todos',
  '<p class="small">El enlace es el mismo para todos. Cualquiera que lo reciba puede abrir la tarjeta y responder cuando estén abiertas las confirmaciones.</p>'+
  '<label class="field">Versión de la tarjeta<select id="variant"><option value="viajes">Viajes</option><option value="corta">Corta</option><option value="confirmar">Solo confirmación</option></select></label>'+
  '<label class="field">Enlace de la invitación<input class="mono" id="sharedLink" readonly autocomplete="off"></label>'+
  '<button class="btn primary" id="copyLink">Copiar enlace</button><p id="link-info" class="small" role="status"></p>');
 const input=$('#sharedLink'),variant=$('#variant'),feedback=$('#link-info');
 variant.onchange=()=>{
   input.value=invitacion+(variant.value==='viajes'?'':variant.value+'.html')+'#i='+token;
   feedback.textContent=''
 };
 variant.onchange();
 input.onclick=()=>input.select();
 $('#copyLink').onclick=async()=>{
   const address=input.value;
   try{
     await navigator.clipboard.writeText(address);
     if(input.value===address)feedback.textContent='Enlace copiado.'
   }catch{
     input.focus();input.select();feedback.textContent='El navegador bloqueó la copia. Copiá el enlace seleccionado.'
   }
 }
}
function record(entry,anterior=false){
 const r=entry.respuesta;
 if(!r)return '<div class="record">'+pill('wait')+'<p>Todavía no recibimos una respuesta.</p></div>';
 return '<div class="record respuesta-datos"><div class="spread">'+pill(r.asiste?'yes':'no')+'<small>'+esc(fecha(entry.guardado))+'</small></div>'+
  (anterior?'<p><b>'+esc(r.nombre)+'</b></p>':'')+
  (r.asiste?'<dl><div><dt>Menú</dt><dd>'+esc(diet(r))+'</dd></div><div><dt>Canciones</dt><dd>'+(r.canciones.map(esc).join('<br>')||'Sin sugerencias')+'</dd></div></dl>':'')+
  (r.mensaje?'<blockquote class="multiline">“'+esc(r.mensaje)+'”</blockquote>':'')+
  '<details class="datos-recibo"><summary>Datos de la respuesta</summary><small>Recibo <span class="mono">'+esc(entry.recibo)+'</span> · Versión '+esc(entry.revision)+
  (entry.origen==='manual'?' · Carga manual':entry.origen==='tarjeta'?' · Invitación':'')+'</small></details></div>'
}

const currentName=p=>guest(p)?.nombre||appId(p);
const actionName=p=>!p.vinculo?'Vincular':current(p)?'Cambiar vínculo':'Revisar vínculo';
function unlinkButton(p){
 return p.vinculo?'<button class="btn danger" id="unlink">Desvincular</button>':''
}
function binding(p){
 if(!p.vinculo)return '<p class="small">Esta respuesta todavía no cuenta para la asistencia.</p>';
 return '<div class="message '+(current(p)?'good':'bad')+'"><b>'+esc(currentName(p))+'</b>'+
  (current(p)?'Vínculo vigente · '+esc(fecha(p.vinculo.fecha)):'El vínculo necesita una revisión. Esta respuesta no cuenta hasta que la validen otra vez.')+'</div>'
}
async function details(p){
 const {historial,vinculo}=await api({accion:'historial',id:p.id});
 const history=historial.slice().sort((a,b)=>b.revision-a.revision);
 const changed=roster()&&vinculo!==undefined&&['appId','revision','recibo','vigente'].some(k=>vinculo?.[k]!==p.vinculo?.[k]);
 if(changed||history[0]?.revision!==p.revision||history[0]?.recibo!==p.recibo){
   if(await reload())notice('Cambió la respuesta o el vínculo. Volvé a abrir el detalle para revisar la versión más reciente.',true);
   return
 }
 modal(current(p)?'Respuesta recibida':'Por revisar',written(p),
   '<div>'+record(history[0])+
   (history.length>1?'<details id="history"><summary>Versiones anteriores ('+(history.length-1)+')</summary>'+history.slice(1).map(entry=>record(entry,true)).join('')+'</details>':'')+'</div>'+
   (roster()?(current(p)?'<details class="gestion-vinculo"><summary>Vinculada a '+esc(currentName(p))+'</summary>':binding(p))+
   '<div class="actions"><button class="btn primary" data-link="'+esc(p.id)+'">'+actionName(p)+'</button>'+unlinkButton(p)+'</div>'+(current(p)?'</details>':''):''));
 if(roster())$('#detail [data-link]').onclick=()=>choose(p);
 if($('#unlink'))$('#unlink').onclick=()=>confirmChange(p,null)
}
const tokens=v=>normalized(v).replace(/[^\p{L}\p{N} ]/gu,'').split(' ').filter(t=>t.length>1);
function parecido(p,g){
 const a=tokens(written(p)),b=tokens(g.nombre);
 return a.filter(t=>b.some(u=>u.startsWith(t)||t.startsWith(u))).length
}
function choose(p,q=''){
 if(busy||!roster())return;
 modal('Invitados · Paso 1 de 2',actionName(p),
  '<div class="spread written"><div><b>'+esc(written(p))+'</b><small>'+esc(p.recibo)+' · '+esc(fecha(p.guardado))+'</small></div>'+pill(vote(p))+'</div>'+
  (p.vinculo?binding(p):'')+
  '<label class="field">Buscá y elegí a la persona que respondió<input type="search" id="matchSearch" autocomplete="off" placeholder="Nombre, apellido, grupo o ID" value="'+esc(q)+'"></label>'+
  '<div id="matches"></div><div class="spread"><small id="matchCount" role="status"></small>'+unlinkButton(p)+'</div>');
 const searchBox=$('#matchSearch'),list=$('#matches');
 function find(){
   const buscando=!!searchBox.value.trim();
   const available=guests.filter(g=>matchText(normalized(guestText(g)),searchBox.value)).map(g=>{
     const same=assigned.get(g.id)===p;
     return {g,same,taken:assigned.has(g.id)&&!same,score:buscando?0:parecido(p,g)}
   }).sort((x,y)=>y.same-x.same||x.taken-y.taken||y.score-x.score||x.g.nombre.localeCompare(y.g.nombre,'es'));
   const libres=available.filter(x=>!x.taken).length;
   $('#matchCount').textContent=available.length+(available.length===1?' persona':' personas')+' de '+guests.length+
     (available.length>libres?' · '+(available.length-libres)+' ya '+(available.length-libres===1?'tiene':'tienen')+' respuesta':'');
   list.innerHTML=available.map(({g,same,taken,score})=>{
     const action=taken?'Ocupado':same?(current(p)?'Actual':'Revalidar'):'Elegir';
     return '<button data-guest="'+esc(g.id)+'" class="'+(taken?'ocupado':score?'sugerido':'')+'"'+(taken||same&&current(p)?' disabled':'')+'>'+
       '<span><b>'+esc(g.nombre)+(score&&!taken&&!same?' <em>Sugerido</em>':'')+'</b><small>'+info(g)+'</small>'+
       (taken?'<small class="warn">Ya tiene otra respuesta vinculada</small>':'')+'</span><span>'+action+'</span></button>'
   }).join('')||'<p class="small">Sin coincidencias. Probá con menos palabras o buscá por grupo.</p>';
   list.scrollTop=0
 }
 searchBox.oninput=find;find();
 list.onclick=e=>{
   const b=e.target.closest('[data-guest]');
   if(!b||b.disabled||busy)return;
   const g=guests.find(g=>String(g.id)===b.dataset.guest);
   if(g)confirmChange(p,g,searchBox.value)
 };
 if($('#unlink'))$('#unlink').onclick=()=>confirmChange(p,null);
 searchBox.focus({preventScroll:true})
}
function confirmChange(p,g,q=''){
 if(busy)return;
 const same=g&&g.id===appId(p);
 const title=!g?'¿Desvincular esta respuesta?':same?'¿Revalidar el vínculo?':p.vinculo?'¿Cambiar el vínculo?':'¿Confirmar el vínculo?';
 const next=g||guest(p);
 const consequence=!g?'Se conserva la respuesta y vuelve a quedar por revisar. La persona deja de tener asistencia definitiva.':
   (p.vinculo&&!same?'Se quita el vínculo anterior con '+esc(currentName(p))+' y esa persona vuelve a quedar pendiente. ':'')+
   'En la lista de invitados, '+esc(g.nombre)+' quedará como <strong>'+statuses[vote(p)]+'</strong>.';
 modal(g?'Invitados · Paso 2 de 2':'Invitados',title,
  '<div class="pair"><div><small>Nombre escrito</small><b>'+esc(written(p))+'</b>'+pill(vote(p))+
  '<small>'+esc(p.recibo)+' · '+esc(fecha(p.guardado))+'</small></div>'+
  '<div><small>Nombre original</small><b>'+esc(next?.nombre||appId(p))+'</b><small>'+(next?info(next):'Fuera de la lista')+'</small></div></div>'+
  '<p class="small">'+consequence+'</p><div class="actions"><button id="back" class="btn">'+(g?'Volver a buscar':'Cancelar')+'</button>'+
  (g?'<button id="confirmMatch" class="btn primary">'+(same?'Revalidar vínculo':'Confirmar vínculo')+'</button>':'<button id="confirmUnlink" class="btn primary">Confirmar desvinculación</button>')+'</div>');
 $('#back').onclick=()=>g?choose(p,q):closeModal();
 $(g?'#confirmMatch':'#confirmUnlink').onclick=e=>run(e.currentTarget,()=>saveMatch(p,g))
}
async function saveMatch(p,g){
 const request={id:p.id,revision:p.revision,recibo:p.recibo,anterior:appId(p)||null};
 if(g)Object.assign(request,{accion:'vincular',appId:g.id,nombreApp:g.nombre});
 else Object.assign(request,{accion:'desvincular',personal:personal(p)});
 let failure=null;
 try{await api(request)}
 catch(e){if(e.message==='sin_acceso')throw e;failure=e}
 dismiss();
 // Si se perdió la respuesta de la red, volver a leer antes de ofrecer otro cambio.
 try{
   // Verificar el cambio puntual desde el servidor. Una lectura completa
   // por persona agotaria la cuota si revisan toda la lista en un dia.
   let revisarTodo=!!failure;
   if(!failure){
     try{
       const {historial,vinculo}=await api({accion:'historial',id:p.id});
       const coincide=g?vinculo?.vigente&&vinculo.appId===g.id:vinculo===null;
       if(!coincide||historial[0]?.revision!==p.revision||historial[0]?.recibo!==p.recibo){
         revisarTodo=true;
       }else{
         if(p.vinculo)assigned.delete(appId(p));
         p.vinculo=vinculo;
         if(vinculo)assigned.set(vinculo.appId,p);
         panel();avisar();
       }
     }catch(e){
       if(e.message==='sin_acceso')throw e;
       revisarTodo=true;
     }
   }
   if(revisarTodo&&!(await reload()))return;
 }
 catch(e){
   if(e.message==='sin_acceso')throw e;
   fallo('No se pudo actualizar la lista. Volvé a verificarla antes de hacer otro cambio.');return
 }
 if(failure){
   const conflict=['conflicto','duplicado','ocupado','vinculado'].includes(failure.message);
   notice(conflict?'Cambió la respuesta o el vínculo. Actualizamos la lista. Revisala antes de volver a elegir.':'No pudimos verificar el cambio. Revisá el vínculo en la lista actualizada.',true);
   return
 }
 const latest=people.find(v=>v.id===p.id);
 if(!latest||(g?(!current(latest)||appId(latest)!==g.id||latest.recibo!==p.recibo):latest.vinculo)){
   notice('Hubo otro cambio. Revisá la respuesta en la lista actualizada.',true);return
 }
 notice(g?'Respuesta vinculada a '+g.nombre+' · '+statuses[vote(p)]+'.':'Respuesta desvinculada. Volvió a la lista por revisar.')
}
function navigate(view,option='all'){
 page=0;tab=view;filter=option;search='';panel();
 $('.chipbar .on').scrollIntoView({block:'nearest',inline:'nearest'})
}
main.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||busy||b.disabled)return;
 const d=b.dataset;
 if(d.golf)abrirGolf(Number(d.golf));
 else if(b.id==='golf-mas'){
   const desde=(++page)*10;
   table();frame.querySelectorAll('[data-golf]')[desde]?.focus({preventScroll:true});
 }
 else if(d.step){page+=Number(d.step);table();$('.list').scrollIntoView({block:'start'})}
 else if(d.filter){if(d.filter==='review')navigate('review');else servicios.irLista(d.filter)}
 else if(d.tab)navigate(d.tab);
 else if(d.person){const p=people.find(p=>p.id===d.person);if(p)run(b,()=>details(p))}
 else if(d.link){const p=people.find(p=>p.id===d.link);if(p)choose(p)}
 else if(d.copiar||d.enviar){const g=byId.get(d.copiar||d.enviar);if(g)(d.copiar?copiarLink:enviarLink)(g)}
});
function actualizar(forzar=false){
 if(disposed||dialog.open)return Promise.resolve(false);
 if(busy)return inFlight||Promise.resolve(false);
 inFlight=run($('#refresh'),()=>reload(forzar)).finally(()=>{inFlight=null});
 return inFlight;
}
$('#refresh').onclick=()=>actualizar(true);
if(typeof servicios.cerrar==='function'&&servicios.mostrarVolver!==false){
 $('#return').hidden=false;
 $('#return').onclick=()=>servicios.cerrar();
}
function alVolver(e){
 if(!e.persisted||disposed)return;
 if(!frame.isConnected){desmontar();return}
 if(dialog.open)dismiss();
 actualizar();
}
function desmontar(){
 if(disposed)return;
 disposed=true;clearTimeout(syncTimer);window.removeEventListener('pageshow',alVolver);
 limpiar();frame.remove();mounts.delete(root);
}
async function verInvitado(id){
 if(!await actualizar()||disposed)return;
 const persona=assigned.get(id);
 if(persona)await run(null,()=>details(persona));
 else notice('El vínculo cambió. Revisá las respuestas pendientes.',true);
}
function sincronizar(){
 if(disposed)return;
 clearTimeout(syncTimer);
 if(dialog.open||busy||frame.matches(':focus-within')&&$('input:focus,select:focus,textarea:focus')){
  syncTimer=setTimeout(sincronizar,400);return;
 }
 return actualizar();
}
const control={desmontar,actualizar,verInvitado,sincronizar,recibirGolf};
mounts.set(root,control);
window.addEventListener('pageshow',alVolver);
actualizar();
return control;
};
})();


/* La sesión y la base son las mismas que usa el resto del organizador.
   Las respuestas y los vínculos nunca entran en S, ni se sincronizan con el Sheet. */
(function(){
'use strict';
const pref='myrEventos/boda/',fingerprint='d145178ea9042c0aed4fa751cf4a754bb32df6a888cfc62338f96c0b7ea46b5b';
const permitidas=new Set(['listar','vincular','desvincular','historial','compartir','control','respaldo','personales']);
const elem=id=>document.getElementById(id);
const activa=()=>SCREEN==='invitados'&&INV_VIEW==='confirmaciones';
let raiz,panel,ctx,filas=null,entrando=false;
let estadoSesion='espera',errores='',marcas=null;
function comprobar(c){
 if(!c||ctx!==c||!c.ok||FB.auth.currentUser?.uid!==c.uid)throw Error('sin_acceso');
}
function proyectar(doc){
 if(!doc.exists)return null;
 const d=doc.data();
 return {id:doc.id,nombre:typeof d.nombre==='string'?d.nombre:'',
  grupo:typeof d.grupo==='string'?d.grupo:'',origen:typeof d.origen==='string'?d.origen:'',
  confirmado:d.confirmado===true,d:d.d===true,
  invalido:Object.prototype.hasOwnProperty.call(d,'id')&&d.id!==doc.id};
}
function almacen(c,forzar){
 const db=FB.db, ref=r=>db.doc(pref+r);
 const valor=s=>s.exists?s.data():null, servidor={source:'server'};
 return {modo:'boda',uid:c.uid,now:()=>firebase.firestore.FieldValue.serverTimestamp(),millis:t=>t.toMillis(),
  async get(r){comprobar(c);return valor(await ref(r).get(servidor))},
  async getApp(id){
    comprobar(c);
    if(!/^(?!__.*__$)[a-zA-Z0-9_-]{1,56}$/.test(id))throw Error('invalida');
    const invitado=await db.doc('invitados/'+id).get(servidor);
    comprobar(c);
    return proyectar(invitado);
  },
  async listApp(){
    comprobar(c);
    if(!forzar&&filas)return filas;
    const anterior=filas;
    const copia=(await db.collection('invitados').get(servidor)).docs.map(proyectar);
    comprobar(c);
    if(filas===anterior)filas=copia; // Un snapshot más reciente siempre tiene prioridad.
    return filas;
  },
  async list(r){
    comprobar(c);
    if(!forzar&&c.live.has(r))return c.live.get(r);
    const s=await db.collection(pref+r).get(servidor);
    return s.docs.map(doc=>doc.data());
  },
  set:(r,d)=>db.runTransaction(async t=>{comprobar(c);t.set(ref(r),d)}),
  tx:fn=>db.runTransaction(t=>{
   comprobar(c);
   return fn({
    get:async r=>valor(await t.get(ref(r))),
    async getApp(id){
     comprobar(c);
     if(typeof id!=='string'||!/^(?!__.*__$)[a-zA-Z0-9_-]{1,56}$/.test(id))throw Error('invalida');
     return proyectar(await t.get(db.doc('invitados/'+id)));
    },
    set:(r,d)=>{comprobar(c);t.set(ref(r),d)},
    delete:r=>{comprobar(c);t.delete(ref(r))},
    update:(r,d)=>{comprobar(c);t.update(ref(r),d)}
   });
  })
 };
}
async function verificar(a){
 const k=await a.get('myrAdmin/llave');
 if(!k||!/^[a-zA-Z0-9_-]{43}$/.test(k.llave))throw Error('llave_invalida');
 const bytes=Uint8Array.from(atob(k.llave.replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));
 const suma=await crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(suma),b=>b.toString(16).padStart(2,'0')).join('');
 if(hex!==fingerprint)throw Error('llave_invalida');
}
/* Enlaces personales. Cada invitado recibe el enlace privado de siempre más un
   código propio. El código es el id de su respuesta: la tarjeta guarda ahí y el acceso se autoriza
   con el pase y ese código. Se calcula con un secreto que solo leen las cuentas de la
   boda (config/myrEnlacePersonal), nunca con la llave que abre la tarjeta. */
const secretoDoc='myrEnlacePersonal';
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function secretoPersonal(c){
 if(c.secreto)return c.secreto;
 const ref=FB.db.collection('config').doc(secretoDoc);
 const valido=d=>d&&typeof d.v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(d.v);
 const v=await FB.db.runTransaction(async t=>{
  comprobar(c);
  const s=await t.get(ref);
  if(s.exists){
   if(!valido(s.data()))throw Error('invalida');
   return s.data().v;
  }
  // Se crea una sola vez. u:1 evita que la sincronización del organizador lo reescriba.
  const nuevo=b64url(crypto.getRandomValues(new Uint8Array(32)));
  t.set(ref,{v:nuevo,u:1});
  return nuevo;
 });
 comprobar(c);
 const bytes=Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));
 c.secreto=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 c.codigos=new Map();
 return c.secreto;
}
async function codigo(c,appId){
 const clave=await secretoPersonal(c);
 if(c.codigos.has(appId))return c.codigos.get(appId);
 const firma=new Uint8Array(await crypto.subtle.sign('HMAC',clave,new TextEncoder().encode('MYR_PERSONAL\u0000'+appId))).slice(0,16);
 const r={codigo:b64url(firma),id:Array.from(firma,x=>x.toString(16).padStart(2,'0')).join('')};
 c.codigos.set(appId,r);
 return r;
}
async function porCodigo(c,invitados){
 const m=new Map();
 for(const g of invitados)m.set((await codigo(c,g.id)).id,g);
 return m;
}
// Vincula sola cada respuesta que llegó por un enlace personal. Si el invitado ya
// tiene otra respuesta vinculada, no la pisa: queda en Por revisar.
async function enlazar(c,r){
 const mapa=await porCodigo(c,r.organizador.invitados);
 const porId=new Map(r.organizador.invitados.map(g=>[g.id,g]));
 // Tras una corrección del invitado se revalida a la persona que eligió
 // el organizador, aunque sea distinta del titular del enlace original.
 const destino=p=>p.vinculo?porId.get(p.vinculo.appId):mapa.get(p.id);
 const ocupados=new Map();
 for(const p of r.personas)if(p.vinculo)ocupados.set(p.vinculo.appId,p.id);
 r.porEnlace=r.personas.filter(p=>mapa.has(p.id)).map(p=>p.id);
 if(c.enlazando)return false;
 const pendientes=r.personas.filter(p=>{
  if(!mapa.has(p.id)||p.desvinculada||p.vinculo?.vigente||p.revision<1)return false;
  const g=destino(p);
  if(!g)return false;
  const otro=ocupados.get(g.id);
  return !otro||otro===p.id;
 }).slice(0,25);
 if(!pendientes.length)return false;
 c.enlazando=true;
 let hubo=false;
 try{
  const motor=crearMYR(almacen(c,true));
  for(const p of pendientes){
   const g=destino(p);
   const x=await motor.admin({accion:'vincular',automatica:true,id:p.id,revision:p.revision,recibo:p.recibo,
     anterior:p.vinculo?.appId||null,appId:g.id,nombreApp:g.nombre});
   comprobar(c);
   if(x.ok)hubo=true;else if(x.error==='sin_acceso')throw Error('sin_acceso');
  }
 }finally{c.enlazando=false}
 return hubo;
}
async function personales(c,a,id){
 const motor=crearMYR(a);
 const r=await motor.admin({accion:'compartir'});
 if(!r.ok)return r;
 const listaApp=id?[await a.getApp(id)]:await a.listApp();
 comprobar(c);
 const lista=[];
 for(const p of listaApp){
  if(!p||p.d||p.invalido)continue;
  const nombre=window.MYRInvitaciones.nombreValido(p.nombre);
  if(!nombre){if(id)throw Error('nombre');continue}
  lista.push({id:p.id,nombre,codigo:(await codigo(c,p.id)).codigo});
 }
 return {ok:true,token:r.token,invitados:lista};
}
// El identificador se usa solo para agrupar partidas en el panel. No se
// incluye en los CSV ni se copia al padrón o a la planilla compartida.
function partidasPanel(docs){
 return docs.map(({nombre,puntos,golpes,creado,jugador})=>({
   nombre,puntos,golpes,creado:typeof creado==='number'?creado:creado.toMillis(),...(jugador?{jugador}:{})
 }));
}
async function ejecutar(c,b){
 comprobar(c);
 if(!permitidas.has(b.accion))throw Error('invalida');
 const a=almacen(c,b.accion==='respaldo'||b.forzar===true);
 if(b.accion==='compartir'||b.accion==='personales'||(b.accion==='control'&&b.abierta))await verificar(a);
 if(b.accion==='personales')return personales(c,a,b.id);
 const rev=c.live.get('myrVinculos');
 let r=await crearMYR(a).admin(b);
 comprobar(c);
 if(r.ok&&b.accion==='listar'&&r.inicializado&&r.organizador){
  if(await enlazar(c,r)){
   if(rev===c.live.get('myrVinculos'))c.live.delete('myrVinculos');
   const nuevo=await crearMYR(almacen(c,false)).admin(b);
   comprobar(c);
   if(nuevo.ok){r=nuevo;await enlazar(c,r)}
  }
 }
 if(r.ok&&b.accion==='listar'&&r.inicializado&&!b.soloAsistencia){
  r.partidas=partidasPanel(await a.list('myrGolf'));
  comprobar(c);
 }
 if(r.ok&&(b.accion==='vincular'||b.accion==='desvincular')){
  c.secuencia++;
  if(rev===c.live.get('myrVinculos'))c.live.delete('myrVinculos');
  avisar(c);
 }
 if(!r.ok&&r.error==='sin_acceso')denegar(c);
 return r;
}
async function api(c,b){
 let timer;
 try{
  return await Promise.race([ejecutar(c,b),new Promise((_,fail)=>{
   timer=setTimeout(()=>fail(Error('temporal')),b.accion==='respaldo'?110000:35000);
  })]);
 }catch(e){
  if(e.code==='permission-denied'){denegar(c);throw Error('sin_acceso')}
  throw e;
 }finally{clearTimeout(timer)}
}
function refrescarLista(){
 if(SCREEN==='invitados'&&INV_VIEW==='fiesta')renderInv();
 if(SCREEN==='inicio')renderInicio();
 if(SCREEN==='dia')renderTl();
 const f=elem('myr-ficha');
 if(f){
  const g=find('invitados',f.dataset.persona);
  f.innerHTML=g&&!g.d?ficha(g):'';
 }
}
function firma(d){
 return JSON.stringify([d.abierta,list('invitados').filter(g=>g.invitacionEnviada).map(g=>g.id),d.personas.map(p=>[p.id,p.recibo,p.vinculo?.appId,p.vinculo?.vigente]),d.organizador.invitados.map(g=>[g.id,g.nombre,g.grupo,g.origen,g.dePalabra])]);
}
function resumen(c,d,desdePanel=false){
 if(c!==ctx||!c.ok||!d?.organizador)return;
 const ultima=firma(d);
 if(desdePanel){c.panelFirma=ultima;elem('myr-nuevos').hidden=true}
 const nombres=new Map(d.organizador.invitados.map(g=>[g.id,g.nombre]));
 const mapa=new Map(),asignados=new Map();
 const personas=d.personas.filter(p=>typeof p.respuesta?.asiste==='boolean');
 for(const p of personas){
  const id=p.vinculo?.appId;
  if(id)asignados.set(id,(asignados.get(id)||0)+1);
 }
 let pendientes=0;
 for(const p of personas){
  const v=p.vinculo;
  if(!v?.vigente||!nombres.has(v.appId)||asignados.get(v.appId)!==1){
   pendientes++;
   if(v)mapa.set(v.appId,{revisar:true});
   continue
  }
  mapa.set(v.appId,{nombre:nombres.get(v.appId),asiste:p.respuesta.asiste,cuando:Date.parse(p.guardado)||0});
 }
 marcas=mapa;c.pendientes=pendientes;
 c.plazo=Date.now()>=Date.parse(d.cierre)?'Cerradas':d.abierta?'Abiertas':'En pausa';
 refrescarLista();
 if(!desdePanel&&panel){
  const cambio=!!c.panelFirma&&c.panelFirma!==ultima;
  elem('myr-nuevos').hidden=!cambio;
  if(cambio)panel.sincronizar();
 }
}
function valor(g){
 if(!marcas||!ctx?.ok)return 'private';
 const m=marcas.get(g.id);
 if(!m)return 'wait';
 if(m.revisar||m.nombre!==String(g.nombre||'').trim().normalize('NFC'))return 'review';
 return m.asiste?'yes':'no';
}
function totales(invitados){
 if(!marcas||!ctx?.ok)return {si:null,info:estadoSesion==='espera'||ctx?.ok?'Consultando…':'Entrar con Google'};
 let si=0,no=0,verbal=0,revisar=0;
 for(const g of invitados){
  switch(valor(g)){
   case 'yes':si++;break;
   case 'no':no++;break;
   case 'review':revisar++;break;
   case 'wait':if(g.confirmado)verbal++;break;
  }
 }
 return {si,no,verbal,revisar,pendientes:invitados.length-si-no,info:ctx.pendientes+' por revisar · '+ctx.plazo};
}
function estado(g){
 const v=valor(g);
 if(v==='private')return g.confirmado?'<span class="myr-estado pendiente">De palabra</span>':'';
 const espera=(g.confirmado?'De palabra · ':'')+(g.invitacionEnviada?'Esperando respuesta':'Falta invitar');
 const [clase,texto]=({yes:['si','Confirmado'],no:['no','No asiste'],review:['revisar','Revisar vínculo'],wait:[g.invitacionEnviada?'enviada':'pendiente',espera]})[v];
 return '<span class="myr-estado '+clase+'">'+texto+'</span>';
}
function sello(g){
 const v=valor(g);
 if(!['yes','no','review'].includes(v))return '';
 const leyenda=v==='yes'?'SÍ':v==='no'?'NO':'?';
 return '<button type="button" class="rsvp still" data-detalle-myr="'+esc(g.id)+'" aria-label="Ver respuesta de '+esc(g.nombre)+'" title="Ver respuesta">'+
  pmark('Invitación',leyenda,'',v==='yes'?'vino':'ink',44,-10)+'</button>';
}
function whatsapp(g,detalle=false){
 const icono='<svg class="myr-wa-icon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.9 11.9 0 0 0 12.04 0C5.44 0 .07 5.37.07 11.97c0 2.11.55 4.17 1.6 5.99L0 24l6.2-1.63a11.98 11.98 0 0 0 5.83 1.49h.01c6.6 0 11.97-5.37 11.97-11.97 0-3.2-1.24-6.2-3.49-8.41ZM12.04 21.84a9.94 9.94 0 0 1-5.06-1.39l-.36-.21-3.68.97.98-3.59-.23-.37a9.91 9.91 0 0 1-1.52-5.28c0-5.48 4.46-9.94 9.95-9.94a9.88 9.88 0 0 1 7.04 2.92 9.88 9.88 0 0 1 2.91 7.04c0 5.48-4.46 9.94-9.93 9.94Zm5.45-7.44c-.3-.15-1.77-.87-2.04-.97-.28-.1-.48-.15-.68.15-.2.3-.77.97-.94 1.17-.18.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.11 3.22 5.1 4.51.71.31 1.27.5 1.7.64.72.23 1.37.2 1.88.12.58-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z"/></svg>';
 const reenviar=g.invitacionEnviada||['yes','no','review'].includes(valor(g));
 const accion=reenviar?'Reenviar':'Enviar';
 return '<button type="button" class="myr-whatsapp'+(detalle?' myr-whatsapp-ficha':'')+'" data-whatsapp-myr="'+esc(g.id)+'" aria-label="'+accion+' invitación de '+esc(g.nombre)+' por WhatsApp" title="'+accion+' invitación por WhatsApp">'+icono+'<span>'+(detalle?accion+' por WhatsApp':reenviar?'Reenviar':'Invitar')+'</span></button>';
}
// WhatsApp no informa la entrega. Se registra al abrir el chat y se puede
// corregir en la ficha. El campo enviado sigue siendo solo del Save the date.
// Al recibir un cambio remoto, la versión de la ficha y el envío se
// reconcilian por separado. Un envío local en curso se mantiene visible.
function conciliarEnvios(datos,invitados){
 if(!ctx?.ok)return;
 const marcas=new Map(datos.filter(g=>typeof g.invitacionEnviada==='boolean').map(g=>[g.id,g.invitacionEnviada]));
 for(const g of invitados){
  if(ctx.envios.has(g.id))g.invitacionEnviada=ctx.envios.get(g.id).enviada;
  else if(marcas.has(g.id))g.invitacionEnviada=marcas.get(g.id);
 }
}
function marcarEnvio(c,id,enviada=true){
 if(!c?.ok||ctx!==c||FB.auth.currentUser?.uid!==c.uid)return;
 const g=find('invitados',id);
 if(!g||g.d||!!g.invitacionEnviada===enviada)return;
 // Guardar solo el estado de envío. La marca no modifica la versión de
 // la ficha y nunca debe reescribir una edición de otro dispositivo.
 const escritura=FB.db.doc('invitados/'+docId(id)).update({invitacionEnviada:enviada});
 const pendiente={enviada};
 c.envios.set(id,pendiente);
 g.invitacionEnviada=enviada;
 saveLocal();refrescarLista();
 escritura.then(()=>{
  if(c.envios.get(id)===pendiente)c.envios.delete(id);
 },()=>{
  if(ctx!==c||!c.ok||c.envios.get(id)!==pendiente)return;
  c.envios.delete(id);
  const actual=find('invitados',id);
  if(actual&&!actual.d&&actual.invitacionEnviada===enviada){
   actual.invitacionEnviada=!enviada;
   saveLocal();refrescarLista();panel?.sincronizar();
  }
  toast('No se pudo guardar el estado del envío. Revisá la ficha del invitado.');
 });
}
const preparandoInvitacion=new Set();
async function enviarInvitacion(id,boton){
 if(preparandoInvitacion.has(id))return;
 const c=ctx;
 if(!c?.ok){toast('Entrá con la cuenta de Google del casamiento para enviar invitaciones.');return}
 const g=find('invitados',id);
 if(!g||g.d||!window.MYRInvitaciones.nombreValido(g.nombre)){toast('Guardá un nombre de 2 a 120 caracteres antes de invitar.');return}
 if(boton.closest('#myr-ficha')&&elem('e_n1')?.value.trim()!==g.nombre.trim()){
  toast('Guardá los cambios del nombre antes de enviar su invitación.');return;
 }
 preparandoInvitacion.add(id);boton.disabled=true;boton.setAttribute('aria-busy','true');
 try{
  const abierta=await window.MYRInvitaciones.abrir(async()=>{
   // Si se tocó Invitar inmediatamente después de Guardar, el alta o la
   // corrección del nombre puede seguir esperando el guardado por lotes.
   if(FB.ready&&g.u>(FB.remU['invitados/'+id]||0)){
    if(pendiente)await push(true);
    if(FB.enVuelo)await FB.db.waitForPendingWrites();
    comprobar(c);
    if(pendiente&&g.u>(FB.remU['invitados/'+id]||0))throw Error('temporal');
   }
   const r=await ejecutar(c,{accion:'personales',id});
   comprobar(c);
   if(!r.ok)throw Error(r.error||'temporal');
   const invitado=r.invitados.find(x=>x.id===id);
   if(!invitado)throw Error('sin_invitado');
   return {invitado,url:window.MYRInvitaciones.link(invitado,r.token,invitado.codigo)};
  },{avisar:toast});
  if(abierta)marcarEnvio(c,id);
 }finally{preparandoInvitacion.delete(id);boton.disabled=false;boton.removeAttribute('aria-busy')}
}
function ficha(g){
 if(!String(g.nombre||'').trim())return '';
 const v=valor(g);
 if(v==='private')return '<p class="myr-ayuda">Entrá con Google para ver la asistencia final.</p>';
 const leyenda={yes:'Confirmó que viene',no:'No asiste',review:'Respuesta por revisar',wait:g.invitacionEnviada?'Enviada · Esperando respuesta':'Falta invitar'}[v];
 const ajustar=v==='wait'?'<button type="button" class="myr-cambiar-envio" data-envio-myr="'+esc(g.id)+'">'+(g.invitacionEnviada?'Marcar como no enviada':'Ya envié la invitación')+'</button>':'';
 return '<section class="myr-invitacion-ficha" aria-label="Invitación personal"><div class="myr-invitacion-info"><span>Invitación personal</span><b>'+leyenda+'</b></div>'+whatsapp(g,true)+ajustar+'</section>';
}
// Con el filtro Sí o No, la lista va por hora de respuesta: la más reciente arriba.
const zonaAR={timeZone:'America/Argentina/Buenos_Aires'};
const diaAR=new Intl.DateTimeFormat('es-AR',{...zonaAR,day:'numeric',month:'long'});
const horaAR=new Intl.DateTimeFormat('es-AR',{...zonaAR,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const claveAR=new Intl.DateTimeFormat('en-CA',zonaAR);
function cuando(g){
 const v=valor(g);
 return v==='yes'||v==='no'?marcas.get(g.id).cuando||0:0;
}
function orden(){
 const f=elem('fAsiste').value;
 if(!marcas||!ctx?.ok||(f!=='yes'&&f!=='no'))return null;
 return (a,b)=>cuando(b)-cuando(a)||String(a.nombre).localeCompare(String(b.nombre),'es');
}
function respondio(g){
 const t=cuando(g);
 if(!t)return '';
 const d=new Date(t),ahora=new Date(),ayer=new Date(ahora.getTime()-864e5);
 const k=claveAR.format(d);
 const cuandoTexto=k===claveAR.format(ahora)?'hoy':k===claveAR.format(ayer)?'ayer':'el '+diaAR.format(d);
 return (valor(g)==='yes'?'Confirmó ':'Dijo que no ')+cuandoTexto+' a las '+horaAR.format(d);
}
function filtrar(g){
 const v=valor(g),f=elem('fAsiste').value;
 if(f==='all')return true;
 if(f==='wait')return v==='wait'||v==='review';
 if(f==='sent'||f==='unsent')return v==='wait'&&!!g.invitacionEnviada===(f==='sent');
 if(f==='verbal')return v==='wait'&&g.confirmado;
 return v===f;
}
function lista(t){
 const habilitado=t.si!=null;
 const select=elem('fAsiste');
 select.disabled=!habilitado;
 if(!habilitado)select.value='all';
 elem('iFinal').textContent=habilitado?t.si:'—';
 elem('iFaltan').textContent=habilitado?t.pendientes:'—';
 elem('iNo').textContent=habilitado?t.no:'—';
 elem('miAsistencia').querySelectorAll('button[data-asiste]').forEach(btn=>{
   btn.disabled=!habilitado;
   btn.setAttribute('aria-pressed',btn.dataset.asiste===select.value?'true':'false');
 });
 elem('iAyuda').innerHTML=habilitado?
   (t.verbal?'<button type="button" class="myr-mas" data-asiste="verbal">'+t.verbal+' solo de palabra</button> · ':'')+
   '<button type="button" class="myr-mas" data-iv="confirmaciones">'+(ctx.pendientes?'Revisar respuestas ('+ctx.pendientes+')':'Ver respuestas')+'</button>':
   '<button type="button" class="myr-mas" data-iv="confirmaciones">'+(ctx?.ok?'Consultar respuestas':'Entrar con Google para ver las confirmaciones')+'</button>';
}
function irLista(filtro){
 fInv='todos';fGrupo='';INV_VIEW='fiesta';elem('qInv').value='';elem('fAsiste').value=filtro;
 document.querySelectorAll('#segInv [data-i]').forEach(b=>b.classList.toggle('on',b.dataset.i===fInv));
 document.querySelectorAll('#segInvView [data-iv]').forEach(b=>b.classList.toggle('on',b.dataset.iv===INV_VIEW));
 go('invitados');
}
function avisar(c){
 if(c!==ctx||!c.ok)return;
 const secuencia=++c.secuencia;
 clearTimeout(c.timer);
 c.timer=setTimeout(async()=>{
  if(c!==ctx||!c.ok||!c.live.has('myrRespuestas')||!c.live.has('myrVinculos'))return;
  try{
   const d=await ejecutar(c,{accion:'listar',soloAsistencia:true});
   if(c!==ctx||c.secuencia!==secuencia)return;
   if(d.ok)resumen(c,d);else if(d.error==='sin_acceso')denegar(c);
  }catch(e){if(e.code==='permission-denied')denegar(c)}
 },220);
}
function padron(snap){
 if(!ctx||snap.metadata?.hasPendingWrites||snap.metadata?.fromCache)return;
 filas=snap.docs.map(proyectar);
 avisar(ctx);
}
function escucharDatos(c,r){
 if(c.subs.has(r))return;
 const unsub=FB.db.collection(pref+r).onSnapshot({includeMetadataChanges:true},snap=>{
  if(c!==ctx||!c.ok||snap.metadata?.hasPendingWrites)return;
  if(snap.metadata?.fromCache){c.live.delete(r);return}
  c.live.set(r,snap.docs.map(doc=>doc.data()));
  if(r!=='myrGolf')avisar(c);
  else if(panel)panel.recibirGolf(partidasPanel(c.live.get(r)));
 },e=>{
  if(c!==ctx)return;
  c.live.delete(r);c.subs.delete(r);
  if(e.code==='permission-denied')denegar(c);
 });
 c.subs.set(r,unsub);
}
function limpiar(){
 if(ctx){
  ctx.ok=false;clearTimeout(ctx.timer);
  for(const f of ctx.subs.values())f();
  ctx.subs.clear();ctx.live.clear();
 }
 ctx=null;
 if(panel){panel.desmontar();panel=null}
 marcas=null;filas=null;
 if(elem('myr-inicio'))elem('myr-inicio').textContent='Respuestas de la invitación';
 document.querySelectorAll('#listInv .myr-estado,#listInv [data-detalle-myr]').forEach(el=>el.remove());
 elem('iFinal').textContent='—';elem('iNo').textContent='—';elem('iFaltan').textContent='—';elem('iAyuda').textContent='';
 elem('fAsiste').value='all';elem('fAsiste').disabled=true;
 if(elem('irRespuestas'))elem('irRespuestas').querySelector('.v').textContent='—';
 elem('diaInv').textContent=list('invitados').length+' invitados en la lista';
 elem('myr-nuevos').hidden=true;
 elem('myr-panel').hidden=true;
}
function denegar(c){
 if(c!==ctx)return;
 limpiar();estadoSesion='denegado';
 errores='Esta cuenta no tiene acceso a las confirmaciones. Elegí la cuenta de Google autorizada para la boda.';
 refrescarLista();vistaRsvp();
}
async function sesion(u){
 limpiar();errores='';
 estadoSesion=u?'espera':'google';
 const c=ctx=u?{uid:u.uid,ok:false,secuencia:0,subs:new Map(),live:new Map(),envios:new Map()}:null;
 refrescarLista();vistaRsvp();
 if(!u)return;
 try{
  const token=await u.getIdTokenResult();
  if(c!==ctx)return;
  const provider=token.signInProvider||token.claims?.firebase?.sign_in_provider;
  c.ok=!u.isAnonymous&&provider==='google.com'&&(u.emailVerified||token.claims?.email_verified===true);
  estadoSesion=c.ok?'autorizado':'google';
  if(c.ok){
   escucharDatos(c,'myrRespuestas');
   escucharDatos(c,'myrVinculos');
   const evento=FB.db.doc(pref+'myrControl/evento');
   if(evento.onSnapshot)c.subs.set('evento',evento.onSnapshot(snap=>{
    if(!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites)avisar(c);
   },e=>{if(e.code==='permission-denied')denegar(c)}));
  }
 }catch(e){
  if(c!==ctx)return;
  c.ok=false;estadoSesion='google';errores='No pudimos verificar tu sesión. Revisá la conexión y volvé a entrar con Google.';
 }
 refrescarLista();vistaRsvp();
}
function vistaRsvp(){
 const mostrar=activa(),c=ctx;
 document.querySelector('main').classList.toggle('myr-amplio',mostrar);
 if(!mostrar){
  if(panel){panel.desmontar();panel=null}
  elem('myr-nuevos').hidden=true;
  return;
 }
 elem('myr-ingreso').hidden=!!c?.ok;
 elem('myr-panel').hidden=!c?.ok;
 if(!c?.ok){
  const espera=estadoSesion==='espera'&&!!FB.auth;
  elem('myr-info').textContent=errores||(espera?'Verificando la sesión…':'Para ver las respuestas privadas, entrá con la cuenta de Google que usás para el casamiento.');
  elem('myr-google').hidden=espera||!FB.auth;return;
 }
 if(panel)return;
 escucharDatos(c,'myrGolf');
 panel=window.montarConfirmaciones(raiz,{
   api:b=>api(c,b),mostrarVolver:false,
   enviada:id=>!!find('invitados',id)?.invitacionEnviada,marcarEnvio:id=>marcarEnvio(c,id),
   cerrar:()=>go('inicio'),irLista,resumen:d=>resumen(c,d,true)
 });
}
async function google(btn){
 if(entrando)return;
 if(!FB.auth){toast('Revisá la conexión y recargá la app.');return}
 const texto=btn.textContent;
 entrando=true;btn.disabled=true;btn.textContent='Conectando…';
 try{
  const anterior=FB.auth.currentUser;
  const prov=new firebase.auth.GoogleAuthProvider();
  prov.setCustomParameters(anterior?.email&&estadoSesion!=='denegado'?{login_hint:anterior.email}:{prompt:'select_account'});
  const r=await FB.auth.signInWithPopup(prov);
  if(anterior?.uid===r.user.uid&&!ctx?.ok){
   const lista=filas;
   sesion(r.user);
   filas=lista;
  }
  if(r.user.email){CFG.mail=r.user.email;saveCfg()}
  if(btn.id==='accesoGoogle'&&SHEET_OPEN)closeSheet();
 }catch(e){
  const m=({'auth/popup-closed-by-user':'Se cerró la ventana de Google. Podés volver a intentarlo.',
   'auth/popup-blocked':'Permití la ventana de Google y volvé a intentarlo.',
   'auth/unauthorized-domain':'Google todavía no está habilitado en este sitio.',
   'auth/network-request-failed':'Revisá la conexión y volvé a intentarlo.'
  })[e.code]||'No pudimos entrar con Google. Probá con la cuenta de la boda.';
  elem('myr-info').textContent=m;toast(m);
 }finally{entrando=false;btn.disabled=false;btn.textContent=texto}
}
function iniciar(){
 const host=elem('myr-panel');
 raiz=host.attachShadow({mode:'open'});
 const estilo=document.createElement('style');estilo.textContent=":host{display:block;min-width:0}\n.myr-rsvp{\n --vino:var(--myr-vino,#781f38);--rojo:var(--myr-rojo,#953952);--tinta:var(--myr-tinta,#1f365c);\n --gris:var(--myr-gris,#53647b);--papel:var(--myr-papel,#f8f5ee);--line:var(--myr-linea,#e1ded4);\n --verde:var(--myr-verde,#276252);--crema:var(--myr-crema,#fffdf8);--serif:var(--myr-serif,Georgia,'Times New Roman',serif);\n --sans:var(--myr-sans,'Segoe UI',system-ui,sans-serif);\n font:16px/1.5 var(--sans);color:var(--tinta);background-color:var(--papel);color-scheme:light;\n text-align:left;text-transform:none;letter-spacing:normal;overflow-wrap:anywhere;\n container:myr-panel / inline-size;min-width:0;padding-bottom:calc(24px + env(safe-area-inset-bottom,0px));\n}\n*{box-sizing:border-box}\n:focus-visible{outline:3px solid #2877a3;outline-offset:3px}::selection{background:#eccfd6}button,input,select,textarea{font:inherit;color:inherit}a{color:var(--vino);text-underline-offset:3px}a:hover{color:#9f3b50}button{border:0;cursor:pointer;background:none;padding:0;touch-action:manipulation}button:disabled{opacity:.52;cursor:default}\nh1,h2,h3,p{margin:0}h1,h2,h3{font-family:var(--serif);font-weight:400;line-height:1.11;text-wrap:balance}h1{font-size:clamp(36px,4.7vw,58px);letter-spacing:-.04em}h2{font-size:30px;letter-spacing:-.025em}h3{font-size:23px}\nsmall,.small{font-size:14px;color:var(--gris);line-height:1.48}.eyebrow{font-size:12px;letter-spacing:.15em;font-weight:700;text-transform:uppercase;color:var(--vino)}.ico{width:19px;height:19px;flex:none;vertical-align:middle}\nmain,.wrap{width:min(1100px,92%);margin:auto}\n.toolbar,.row,.spread,.actions,.btn,.filter,.by,.tabs,.status{display:flex;align-items:center;gap:12px}.toolbar,.spread{justify-content:space-between}.row,.actions,.spread{flex-wrap:wrap}\n\n.tabs button{min-height:48px;color:var(--gris);font-weight:600;font-size:15px;border-bottom:3px solid transparent;padding:4px 2px 1px;white-space:nowrap}button:is(:hover,.active){color:var(--vino)}.tabs button.active{border-color:var(--vino)}\n\n.hero{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:32px 0 25px}.hero .eyebrow{margin-bottom:10px}.hero p{margin-top:10px;color:var(--gris);max-width:750px;text-wrap:pretty}\n.btn{justify-content:center;border:1px solid #cdc9c1;border-radius:9px;padding:10px 16px;min-height:44px;font-weight:600;font-size:15px;line-height:1.3;background:var(--crema);gap:9px;text-decoration:none}button.btn:hover{background:#f2e8de;border-color:#b98e83}.btn.primary{background:var(--vino);color:white;border-color:var(--vino)}.btn.primary:hover{background:#541226}.btn.subtle{color:var(--gris);border-color:transparent;background:none}.btn.subtle:hover{color:var(--vino);text-decoration:underline}\n.card{background:var(--crema);border:1px solid var(--line);border-radius:16px;box-shadow:0 4px 18px #41240904;overflow:hidden}.pad{padding:25px 27px}.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;align-items:stretch;padding:23px 0}.summary>*{padding:0 26px;text-align:left;border-right:1px solid var(--line)}.summary>*:last-child{border:0}.summary button:hover .name{text-decoration:underline;text-underline-offset:5px}.name{display:flex;gap:8px;align-items:center;font-size:15px;font-weight:600}.num{font:42px/1.2 var(--serif);font-variant-numeric:tabular-nums;display:block;margin:3px 0}.yes{color:var(--verde)}.no{color:var(--vino)}.wait{color:#926424}.summary small{display:block;font-size:13px}\n.tabs{border-bottom:1px solid var(--line);padding:0 24px;gap:25px;overflow-x:auto}.tabs button{height:58px;display:flex;align-items:center;gap:8px}.tabs .ico{width:17px}.tabs em{font-size:13px;font-style:normal;font-weight:500}\n.list{margin:22px 0 10px}.filters{padding:18px 24px;display:flex;flex-wrap:wrap;gap:12px;align-items:center}.filters .btn{margin-left:auto}.filters input{padding-left:38px}.find{position:relative;flex:0 1 305px}.find svg{position:absolute;left:12px;top:13px;color:var(--gris)}\ninput:not([type=radio],[type=checkbox]),textarea,select{border:1px solid #d2d5d6;border-radius:8px;background:#fff;min-height:44px;padding:9px 12px;font-size:15px;max-width:100%;width:100%}.find input:not([type=radio]){padding-left:38px}.filters select{width:auto}.filters p{flex:1 1 340px;font-size:15px;color:var(--gris)}textarea{resize:vertical}\ntable{border-collapse:collapse;width:100%;font-size:15px;table-layout:fixed}th,td{text-align:left;overflow-wrap:anywhere}td{border-top:1px solid #eae7df;padding:14px 12px;vertical-align:middle}th{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--gris);font-weight:650;padding:11px 12px;background:#f3f1eb}td:first-child,th:first-child{padding-left:25px}td:last-child,th:last-child{padding-right:25px}td button{font-weight:630;text-align:left;text-decoration:underline;text-decoration-color:#cdc6b6;text-underline-offset:4px}tbody tr:hover{background:#f9f6ed}.status{display:inline-flex;white-space:nowrap;gap:6px;font-size:13px;font-weight:600;padding:4px 10px;border-radius:20px}.status.yes{background:#e3f0e8}.status.no{background:#f9e6e7}.status.wait{background:#f8eed6}.status .ico{width:15px;height:15px}.light{color:#697384}.empty{padding:38px 20px;text-align:center;color:var(--gris)}.mono{font:14px/1.4 Consolas,monospace;letter-spacing:.02em}.by{gap:10px}.by>span{width:35px;height:35px;display:grid;place-items:center;background:#e9eef2;font:16px var(--serif);border-radius:50%;flex:none}\n.cols{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:20px;align-items:start}.stack{display:grid;gap:17px}.stack>*{min-width:0}.field,legend{font-size:15px;font-weight:600}.field{display:grid;gap:6px}.field input,.field select,.field textarea,.field small{font-weight:400}fieldset{margin:0;border:0;padding:0;min-width:0}legend{margin-bottom:9px;padding:0}\n.message{border-radius:10px;padding:15px 17px;background:#eef2f5;overflow-wrap:anywhere;font-size:15px}.message.good{background:#e6f1e8;color:#1f5947}.message.bad{background:#fff0d9;color:#74491a}.message b{display:block;margin-bottom:4px}.record{padding:16px 0;border-block:1px solid var(--line)}.record p{overflow-wrap:anywhere;margin-top:6px;font-size:15px}\ndialog{background:var(--crema);color:var(--tinta);width:min(540px,93%);max-height:90dvh;border:0;border-radius:16px;padding:25px;box-shadow:0 20px 80px #101c3833}dialog::backdrop{background:#121f38a1}dialog .record{border-top:0}dialog h2{font-size:27px;overflow-wrap:anywhere}.x{border:1px solid var(--line);font-size:25px;border-radius:100%;height:40px;width:40px;flex:none}#msg{font-size:14px;color:var(--vino);min-height:1em}.mono{overflow-wrap:anywhere}.by button{overflow-wrap:anywhere}.notice{background:#f2eee6;border-left:3px solid #b79552;padding:15px 18px;font-size:15px}.label{font-weight:600}.hint{margin-top:9px;display:block}\n[hidden]{display:none!important}\n@container myr-panel (max-width:920px){\n.cols,.report .answer{grid-template-columns:1fr}.summary>*{padding:0 16px}.tabs{gap:18px}.hero{flex-wrap:wrap}.hero p{max-width:none}.list .tabs .ico{display:none}\n}\n@container myr-panel (max-width:700px){\nmain,.wrap{width:92%}.hero{margin:21px 0 17px;gap:14px}.hero p{font-size:15px}.hero .eyebrow{margin-bottom:7px}.btn{font-size:14px;padding:10px 12px}\n.summary{grid-template-columns:1fr 1fr;padding:0}.summary>*{padding:14px 15px;border-bottom:1px solid var(--line)}.summary>*:nth-child(2){border-right:none}.summary>*:nth-child(3){border-bottom:none}.summary small{font-size:12px}.num{font-size:35px;margin:2px 0}.summary .name{font-size:14px}.summary .name .ico{width:16px}.summary .bar{margin:3px 0}.tabs{padding:0 14px;gap:16px}.tabs button{font-size:14px;height:47px}.list{margin:16px 0}.filters{padding:14px;gap:8px;display:grid;grid-template-columns:1fr 1fr}.find,.filters p{grid-column:1/-1}.filters select,.filters .btn{width:100%;font-size:14px}\ntable,tbody,tr,td{display:block;width:100%}thead{display:none}table tr{border-top:1px solid var(--line);padding:13px 15px}table tr td,table tr td:first-child,table tr td:last-child{display:flex;align-items:center;justify-content:space-between;text-align:right;padding:4px 0;gap:12px;border:0;font-size:14px;overflow-wrap:anywhere}td::before{content:attr(data-label);font-size:12px;color:var(--gris);flex:none}td:first-child::before{display:none}td:first-child{font-weight:600;text-align:left}.by>span{width:29px;height:29px;font-size:13px}.pad,.report .answer{padding:20px 17px}.report .answer{gap:18px}.ticket{padding:15px}.tasks{grid-template-columns:1fr}.report h2,.answer h2{font-size:25px}.report p,.report li{font-size:15px}.actions{gap:8px}.stack{gap:14px}input:not([type=radio],[type=checkbox]),textarea,select{font-size:16px}\n}\n@container myr-panel (max-width:355px){.summary>*{padding:12px}.filters .btn{padding-inline:6px}.summary .name{gap:4px}}\n\n/* Panel privado */\n\n#notice{margin-top:16px}\n#notice{position:sticky;top:.5rem;z-index:5;border:1px solid #b8cdba;box-shadow:0 2px 8px #37201213}\n#notice.bad{border-color:#ecce9e}\n.hero>.actions{flex-shrink:0;gap:9px}\n.hero p{max-width:630px}\n.by>div{min-width:0;display:grid;gap:3px;text-align:left}\n.by small{font-size:12px}\n.warn{color:#8b4d15}\ntd:has(.status){white-space:nowrap}\ntbody .mono{font-size:13px}\n.flex{display:flex;align-items:center;gap:10px;flex-wrap:wrap}\n#detail{width:min(590px,94%);overflow-wrap:anywhere;overscroll-behavior:contain}\ndialog::backdrop{backdrop-filter:blur(2px)}\n\n#detail .spread{gap:10px}\n#detail .spread h2{flex:1}\n#detail .record{padding:12px 0}\n#detail .record+.record{border-top:0}\n#detail .actions{gap:9px}\n.top{margin-top:18px}\n#detail .x{display:grid;place-items:center}\nbutton.danger{color:var(--vino)}\n.fields{display:grid;gap:14px}\n\n#op-error,#link-info{margin:0}\n\n.nowrap{white-space:nowrap}\n.multiline{white-space:pre-wrap;overflow-wrap:anywhere}\n#table td small{display:block}\n#table td:nth-child(1) .by{align-items:center}\n#table td:nth-child(1) .by>span{font-size:14px}\n#summary-status{font-size:14px;border-top:1px solid var(--line);padding:15px 22px}\n#summary-status>*{flex:1 1 auto}\n#summary-status .btn{font-size:14px;flex:0 1 auto}\n.history-title{padding-top:16px}\n#history{margin-top:4px}\n#history summary{cursor:pointer;padding:11px 0;font-weight:600}\n#history summary:hover{color:var(--vino)}\n#history .record{font-size:14px}\n#modal-title{margin:0;font-size:26px}\n#detail :focus-visible{outline-offset:2px}\n\n#lock{max-width:480px;margin:clamp(36px,10vh,94px) auto;text-align:center;padding:36px 28px}\n#lock h1{font-size:clamp(28px,5vw,42px)}\n#lock .btn{margin:auto}\n#lock .err{color:var(--vino)}\n#lock input{max-width:320px}\n#detail .btn{padding-inline:13px}\n\n#count{font-size:14px}\n[id=state]{max-width:100%}\nbutton[aria-busy=true]{cursor:progress}\n\nbutton:is(.primary,.subtle):disabled{opacity:.56}\n\n@container myr-panel (max-width:825px){\n .hero .actions{flex-shrink:1}\n .tabs{gap:18px}\n #summary-status{padding:14px 17px}\n}\n@container myr-panel (max-width:700px){\n \n \n \n \n \n .tabs{gap:clamp(12px,4vw,22px);justify-content:space-between}\n .hero .actions{width:100%}\n .hero .actions button{justify-content:center;flex:1}\n #detail{padding:18px 16px}\n #detail .actions{align-items:stretch}\n #detail .actions button{flex-grow:1}\n #modal-title{font-size:24px}\n\n .hero p,.notice{font-size:14px}\n .summary .name{gap:6px}\n .filters .btn:only-of-type{grid-column:2}\n .filters .btn:has(.ico){padding-inline:10px}\n .filters:has(p) .btn{grid-column:1/-1}\n #summary-status{align-items:start}\n #summary-status .actions{flex:1 1 auto}\n #summary-status .btn{flex:1}\n td .mono{max-width:65%}\n td .multiline{white-space:pre-wrap;text-align:left}\n td .by{max-width:100%}\n .by .mono{max-width:100%}\n}\n@container myr-panel (max-width:370px){.hero .actions button{padding-inline:9px}.filters .btn{gap:5px}.filters .btn .ico{display:none}}\n@media print{header,footer,button:not([data-person]),#notice,.actions,.filters,.tabs,#count{display:none!important}.myr-rsvp{background:white}td{break-inside:avoid}main{width:100%}}\n\n.t-cocina th:first-child,.t-mensajes th:first-child{width:34%}\n.t-dj th:first-child{width:76%}\n@container myr-panel (min-width:701px) and (max-width:915px){\n\n}\n\n#setup input::file-selector-button{background:#f5eee5;color:var(--tinta);border:1px solid #d8cfc2;border-radius:6px;padding:8px 10px;margin-right:8px;cursor:pointer}\n#fresh{margin-top:12px;line-height:1.4}\n\n#pager{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;padding:12px;border-top:1px solid var(--line)}\n#pager .btn{min-height:44px;font-size:14px;padding:8px 13px}\n#pager small{font-variant-numeric:tabular-nums}\n@container myr-panel (max-width:420px){#pager .btn{padding:7px 9px}#pager{gap:7px}}\n\n.org-filter{font-size:14px;font-weight:600;color:var(--vino);text-decoration:underline;text-underline-offset:4px;text-decoration-color:#c68c99}\n.org-filter:hover{text-decoration-color:currentColor}\n.org-filter{white-space:nowrap;min-height:35px}\n.hero>.actions{flex:0 0 auto}\n.hero p{max-width:610px}\n.summary>button{min-width:0}\n.summary>button:last-child .name{color:var(--vino)}\n#summary-status:only-child{border-top:0}\n#fresh{gap:6px 18px}\n#fresh+.message{margin-top:12px}\n.explain{padding:17px 24px 0;display:flex;align-items:center;gap:6px 16px;justify-content:space-between;flex-wrap:wrap}\n.explain p{flex:1 1 450px}\n.filters{padding-top:13px}\n.filters select{min-width:0}\n.empty{padding:44px 16px 54px;border-top:1px solid var(--line)}\n.empty .ico{display:block;width:30px;height:30px;margin:0 auto 13px;color:var(--vino);stroke-width:1.25}\n.empty h3{color:var(--tinta);font-size:clamp(21px,2.5vw,26px)}\n.tabs{gap:clamp(17px,2.1vw,26px)}\n.tabs button{flex:none;justify-content:center}\n.tabs button:focus-visible{outline-offset:-4px}\n.by>div,.by button{max-width:100%;min-width:0;overflow-wrap:anywhere}\n.by button,.by b{font-weight:600}\n.verbal{display:inline-block;color:var(--gris);font-size:13px;line-height:1.3;border:1px solid #d7d6d1;padding:4px 9px;border-radius:16px;white-space:nowrap}\n.match{gap:6px;color:var(--vino);text-decoration:none;padding:8px 16px;min-height:40px;border-color:#d8bfc1}\n.t-roster th:first-child{width:27%}\n.t-roster th:nth-child(3){width:15%}\n.t-roster th:nth-child(4){width:18%}\n.t-all th:first-child,.t-review th:first-child{width:31%}\n.t-all th:nth-child(2),.t-review th:nth-child(2){width:19%}\n.t-mensajes th:first-child{width:28%}\n.t-mensajes th:nth-child(3){width:20%}\n#detail .written{gap:10px 18px}\n#detail .stack>.spread:first-child{flex-wrap:nowrap}\n#detail .eyebrow{line-height:1.3;text-wrap:balance}\n.written>div{flex:1 1 150px;min-width:0}\n.written small,#matches small,.pair b{display:block}\n#sharedLink{font:14px/1.5 Consolas,monospace}\n#link-info:empty{display:none}\n#matches{max-height:min(40dvh,360px);overflow-y:auto;overscroll-behavior:contain;border-block:1px solid var(--line)}\n#matches>p{padding-block:12px}\n#matches button{width:100%;display:flex;gap:10px;align-items:center;text-align:left;justify-content:space-between;min-height:56px;padding:12px;overflow-wrap:anywhere}\n#matches button+button{border-top:1px solid #ebe8e1}\n#matches button:focus-visible{outline-offset:-4px}\n#matches button:not(:disabled):hover{background:#f6f1e8}\n#matches button span+span{color:var(--vino);font-weight:600;font-size:14px}\n#matches button:disabled{opacity:1;background:#f5f3ee;color:var(--gris)}\n#matches button:disabled span+span{color:#73572a}\n#matches button small{margin-top:2px;font-size:13px}\n.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:1px solid var(--line);border-radius:12px;overflow:hidden}\n.pair>div{display:flex;flex-direction:column;align-items:flex-start;gap:7px;padding:16px}\n.pair>div+div{border-left:1px solid var(--line);background:#f5f2e9}\n.pair b{font-size:17px}\n.pair small{font-size:13px}\n#detail .actions{justify-content:flex-end}\n#detail .message{font-size:14px}\n@container myr-panel (max-width:1030px){\n .hero{flex-wrap:wrap}\n .tabs .ico{display:none}\n .tabs{gap:15px}\n}\n@container myr-panel (min-width:701px) and (max-width:920px){\n .hero>.actions{flex-wrap:wrap}\n .tabs{padding-inline:16px;gap:12px}\n .tabs button{font-size:14px}\n .summary>button{padding-inline:14px}\n .summary .name{font-size:14px;gap:5px}\n .summary .name .ico{width:16px}\n .filters{padding-inline:16px;gap:8px}\n .find{flex:1 1 180px;min-width:0}\n .explain{padding-inline:16px}\n .t-roster .by>span{display:none}\n .t-roster .status,.verbal{padding-inline:6px;font-size:12px;gap:3px}\n #table th,#table td{padding-inline:7px}\n #table th:first-child,#table td:first-child{padding-left:14px}\n #table th:last-child,#table td:last-child{padding-right:14px}\n}\n@container myr-panel (max-width:700px){\n .hero>.actions{gap:8px}\n .hero .actions button{min-width:0;padding-inline:8px;gap:6px}\n .hero .actions .ico{width:16px}\n .summary .name{font-size:14px;line-height:1.25}\n .summary>button{padding:14px}\n .summary small{line-height:1.3}\n .list .tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 4px;padding:2px 10px 0}\n .list .tabs:has(button:last-child:nth-child(2)){grid-template-columns:1fr 1fr}\n .list .tabs button{white-space:normal;font-size:14px;line-height:1.15;height:auto;min-height:46px}\n .list .tabs .active{background:#fbf3f1}\n .explain{padding:14px 14px 0}\n .filters{grid-template-columns:repeat(2,minmax(0,1fr))}\n .filters .find{min-width:0}\n .filters select{padding-inline:6px}\n .filters .btn{gap:6px}\n .filters .btn:has(.ico){padding-inline:6px}\n .filters:not(:has(select)) .btn{grid-column:1/-1}\n table tr td:first-child{justify-content:flex-start;text-align:left;font-size:16px;padding-bottom:6px}\n td:has(.match)::before{display:none}\n td .match{width:100%;min-height:42px}\n td .by button{min-height:32px}\n td .by b,td .by button{text-align:left}\n td .by small{text-align:left}\n td .multiline{min-width:0;overflow-wrap:anywhere}\n td::before{max-width:42%;text-align:left}\n #matches button{padding:12px 6px}\n #detail .pair{grid-template-columns:minmax(0,1fr)}\n .pair>div{padding:12px;gap:5px}\n .pair>div+div{border-left:none;border-top:1px solid var(--line)}\n}\n@container myr-panel (max-width:400px){\n .hero .actions .ico,.summary .name .ico,.filters .btn .ico{display:none}\n .summary>button{padding-inline:11px}\n .list .tabs button{font-size:13px}\n}\n@container myr-panel (max-width:350px){\n .hero .actions button{flex-basis:100%}\n .filters select,.filters .btn{font-size:13px}\n}\n@media print{.explain,.match,#fresh{display:none!important}}\n\n/* La barra de la app y la sesión pertenecen al organizador. */\n.toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:14px}\n#return{padding-inline:0 8px}\n#refresh{margin-left:auto;font-size:14px}\n#refresh[aria-busy=true] .ico{animation:recarga 1s linear infinite}\n@keyframes recarga{to{transform:rotate(360deg)}}\n@media(prefers-reduced-motion:reduce){#refresh[aria-busy=true] .ico{animation:none}}\n.hero{margin:16px 0 22px;align-items:flex-end}\n.hero h1{font-size:clamp(32px,4.3cqw,46px)}\n.hero p{font-size:15px;line-height:1.4;max-width:490px;margin-top:6px}\n.hero>.actions{gap:8px}\n#fresh{margin-top:10px}\n.list{scroll-margin-top:12px;margin-top:16px}\n#count{line-height:1.4}\n#notice[hidden]+main{margin-top:0}\n#notice{position:sticky;top:var(--myr-top,8px)}\n#detail{max-height:86vh;max-height:min(88dvh,880px);margin:auto}\n#detail::backdrop{background:rgb(14 26 47/.48)}\n#detail .x{height:44px;width:44px}\n#matches{max-height:38vh;max-height:min(38dvh,360px)}\n.tabular,.t-golf{font-variant-numeric:tabular-nums}\n.t-golf th:first-child{width:18%}\n.t-golf th:nth-child(2){width:30%}\n.t-golf th:nth-child(3),.t-golf th:nth-child(4){width:14%}\n.t-golf th:last-child{width:24%}\n.t-golf td:first-child{white-space:nowrap}\n.t-golf .rank{font-size:15px;display:inline-block;font-weight:650;min-width:33px}\n.t-golf .top-ten{display:inline-block;border:1px solid #e8d8b4;border-radius:6px;padding:2px 6px;background:#fbf3df;color:#714a0e;font-size:12px;font-weight:650}\n.t-golf td:nth-child(3){color:var(--vino)}\n.t-golf td:last-child{color:var(--gris);font-size:14px}\n.tabs{justify-content:space-between;gap:14px}\n.tabs button{gap:6px}\n.filters select{font-size:16px}\n@container myr-panel (min-width:701px) and (max-width:850px){\n .tabs{gap:8px;padding-inline:12px}\n .tabs button{font-size:13px;padding-inline:0}\n .t-golf .rank{min-width:26px}\n .t-golf .top-ten{padding-inline:4px}\n .t-roster .status .ico{display:none}\n .t-roster .status{white-space:normal}\n}\n@container myr-panel (max-width:700px){\n .toolbar{padding-top:8px}\n .hero{margin:10px 0 15px;gap:12px}\n .hero p{font-size:14px}\n .summary>button{min-height:94px;padding-block:11px}\n #summary-status{gap:9px}\n #summary-status small{display:block}\n #summary-status .btn{white-space:nowrap;min-width:min(100%,200px)}\n .list .tabs{grid-template-columns:repeat(12,minmax(0,1fr));gap:0 2px;padding:0 6px}\n .list .tabs button:nth-child(-n+3){grid-column:span 4}\n .list .tabs button:nth-child(n+4){grid-column:span 3;min-height:44px}\n .list .tabs button{height:auto;min-height:44px;line-height:1.2}\n .filters .btn{grid-column:auto}\n .filters select,.find input:not([type=radio]),#sharedLink{font-size:16px}\n .filters select{padding-inline:4px}\n .filters:has(select){grid-template-columns:minmax(0,1fr) minmax(0,145px)}\n #table .t-golf td:first-child{justify-content:flex-start;gap:6px}\n .t-golf .rank{min-width:0}\n #table td>*,#table .by>div{min-width:0}\n .t-golf td:nth-child(2) b{overflow-wrap:anywhere}\n .t-golf td:last-child{font-size:14px}\n .list .tabs button:focus-visible{outline-offset:-4px}\n .match{padding-inline:10px}\n .t-review td:has(.match),.t-all td:has(.match){grid-column:1/-1}\n .multiline{max-width:100%}\n}\n@container myr-panel (max-width:392px){\n .filters:has(select){grid-template-columns:minmax(0,1fr) minmax(0,119px)}\n .filters .btn{font-size:13px;gap:3px}\n #summary-status{flex-direction:column;align-items:stretch}\n #summary-status .btn{width:100%}\n}\n@container myr-panel (max-width:330px){\n .filters:has(select){grid-template-columns:minmax(0,1fr)}\n .filters .btn:only-of-type{grid-column:1/-1}\n .list .tabs button{font-size:12.5px}\n .list .tabs{padding-inline:3px}\n .summary>button{padding-inline:9px}\n}\n\n:host([hidden]){display:none!important}\n.myr-rsvp{--myr-vino:var(--vino-700);--myr-tinta:var(--ink-100);--myr-papel:var(--bg-app);--myr-crema:var(--surface-card);--myr-serif:var(--font-display);--myr-sans:var(--font-sans);background:transparent}\n.myr-rsvp .hero{margin-top:20px}\n.myr-rsvp h1,.myr-rsvp h2,.myr-rsvp h3{font-weight:600}\n.myr-rsvp h1{color:var(--vino);font-size:clamp(30px,4vw,42px)}\n.myr-rsvp .card{box-shadow:var(--shadow-card)}\n@media(max-width:380px){.myr-rsvp h1{font-size:28px}}\n.myr-rsvp .toolbar{padding-top:3px}\n.myr-rsvp .toolbar h1{font-size:clamp(25px,5cqw,38px)}\n.myr-rsvp .hero{margin:12px 0 16px;justify-content:flex-start}\n.myr-rsvp .hero>.actions{width:100%;display:flex;gap:8px}\n.myr-rsvp #summary-status small{padding-left:6px}\n@container myr-panel (max-width:700px){\n .myr-rsvp .list .tabs button:nth-child(n){grid-column:span 4;line-height:1.1}\n .myr-rsvp .hero>.actions{display:grid;grid-template-columns:1fr 1.35fr 1fr;gap:6px}\n .myr-rsvp .hero>.actions button{font-size:13px;padding:6px 2px;min-height:42px}\n .myr-rsvp .summary>button{padding:9px 13px;min-height:70px}\n .myr-rsvp .summary .num{font-size:26px}\n .myr-rsvp #summary-status{padding:12px}\n .myr-rsvp #summary-status small{padding-left:0;font-size:12px}\n .myr-rsvp #fresh{margin-top:7px;margin-bottom:8px}\n .myr-rsvp #fresh small{font-size:12px}\n .myr-rsvp .summary .name{font-size:13px}\n}\n@container myr-panel (max-width:390px){\n .myr-rsvp .toolbar h1{font-size:clamp(21px,6.5cqw,25px)}\n .myr-rsvp #refresh{padding-inline:9px;font-size:13px}\n .myr-rsvp #refresh .ico{width:15px}\n}";raiz.append(estilo);
 const rediseno=document.createElement('style');rediseno.textContent='\n/* Rediseño del panel: tablero, pestañas en chips y filas compactas */\n.myr-rsvp{--verde:#23614b;--verde-suave:#e3efe8;--ambar:#95520a;--ambar-suave:#fbf0dc}\n.myr-rsvp .toolbar{align-items:flex-start}\n.myr-rsvp .titulo{display:grid;gap:2px;min-width:0}\n.myr-rsvp #visto{font-size:12.5px;color:var(--text-muted,var(--gris))}\n.myr-rsvp #visto:empty{display:none}\n.myr-rsvp #refresh{border-radius:999px;min-height:40px;padding:8px 14px;background:var(--surface-card,var(--crema))}\n.myr-rsvp .hero{margin:14px 0 14px;display:block}\n.myr-rsvp .hero #share{width:min(100%,420px);border-radius:999px;min-height:50px;font-size:15.5px;box-shadow:var(--shadow-cta,none)}\n.myr-rsvp .card{border-radius:20px;border-color:var(--border-card,var(--line))}\n.myr-rsvp .btn{border-radius:999px;border-color:var(--border-soft,#cdc9c1)}\n.myr-rsvp .btn.primary{border-color:var(--vino)}\n\n.tablero{overflow:visible}\n.resumen{padding:18px 20px 0}\n.resumen .total{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex-wrap:wrap}\n.resumen .total b{font:600 21px/1.2 var(--serif);color:var(--tinta)}\n.resumen .total span{font-size:13px;color:var(--gris);font-weight:500}\n.barra{display:flex;height:10px;border-radius:99px;background:var(--border-soft,#e7e3da);overflow:hidden;margin:12px 0 4px}\n.barra i{display:block;height:100%;transition:width .6s cubic-bezier(.2,.8,.3,1)}\n.barra i.yes{background:var(--verde)}\n.barra i.no{background:var(--vino-300,#c98a9b)}\n.cuentas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:6px -8px 0}\n.cuenta{display:flex;flex-direction:column;align-items:flex-start;gap:0;padding:8px;border-radius:12px;text-align:left;min-width:0}\n.cuenta:hover{background:var(--surface-sunken,#f3efe6)}\n.cuenta .num{font:600 30px/1.15 var(--serif);font-variant-numeric:lining-nums tabular-nums;color:var(--tinta)}\n.cuenta .name{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--gris)}\n.cuenta .name::before{content:"";width:9px;height:9px;border-radius:50%;background:var(--border-soft,#ddd);flex:none}\n.cuenta.yes .num{color:var(--verde)}.cuenta.yes .name::before{background:var(--verde)}\n.cuenta.no .num{color:var(--vino)}.cuenta.no .name::before{background:var(--vino-300,#c98a9b)}\n.revisar{display:flex;align-items:center;gap:12px;width:calc(100% + 16px);margin:12px -8px 0;padding:12px 14px;border-radius:14px;background:var(--ambar-suave);color:var(--ambar);text-align:left}\n.revisar:hover{filter:brightness(.98)}\n.revisar>.ico{width:22px;height:22px}\n.revisar>span:not(.ir){flex:1;min-width:0;display:grid;gap:1px}\n.revisar b{font-size:15px}\n.revisar small{font-size:12.5px;color:#7b4a12}\n.revisar .ir{flex:none;font-weight:700;font-size:14px;background:var(--surface-card,#fff);border-radius:999px;padding:8px 14px;box-shadow:0 1px 2px #0000000f}\n.aldia{display:flex;align-items:center;gap:8px;margin:12px 0 0;padding:11px 0 0;font-size:14px;color:var(--verde);font-weight:600}\n#plazo{display:flex;align-items:center;gap:12px;margin-top:16px;padding:13px 20px 15px;border-top:1px solid var(--border-hair,var(--line))}\n#plazo:only-child{margin-top:0;border-top:0}\n#plazo>div{flex:1;min-width:0;display:grid;gap:1px}\n#plazo b{font-size:14.5px}\n#plazo small{font-size:12.5px}\n#plazo .dot{width:10px;height:10px;border-radius:50%;flex:none;background:#b0a99b}\n#plazo.abierto .dot{background:var(--verde);box-shadow:0 0 0 4px var(--verde-suave)}\n#plazo.pausa .dot{background:#c08a2c;box-shadow:0 0 0 4px var(--ambar-suave)}\n#plazo.abierto b{color:var(--verde)}#plazo.pausa b{color:var(--ambar)}\n#plazo .btn{min-height:38px;padding:6px 16px;font-size:14px}\n\n.list{margin-top:16px}\n.chipbar{display:flex;gap:8px;overflow-x:auto;padding:16px 18px 2px;scrollbar-width:none;-webkit-overflow-scrolling:touch;scroll-padding-inline:18px}\n.chipbar::-webkit-scrollbar{display:none}\n.chip{flex:none;display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 14px;border-radius:999px;border:1px solid var(--vino-a20,#e5c9cf);background:var(--surface-card,#fff);font-size:14px;font-weight:600;color:var(--gris);white-space:nowrap}\n.chip .ico{width:16px;height:16px}\n.chip b{font-size:12px;font-weight:700;color:var(--text-faint,#8b93a3);font-variant-numeric:tabular-nums}\n.chip:hover{color:var(--vino)}\n.chip.on{background:var(--vino);border-color:var(--vino);color:#fff}\n.chip.on b{color:#ffffffb0}\n.chip.alerta b{background:var(--ambar-suave);color:var(--ambar);border-radius:99px;padding:2px 7px}\n.chip.on.alerta b{background:#ffffff2b;color:#fff}\n.chip:focus-visible{outline-offset:2px}\n.explain{padding:12px 20px 0}\n.explain p{font-size:13.5px}\n.myr-rsvp .filters{display:flex;flex-wrap:nowrap;gap:8px;padding:12px 18px 14px}\n.myr-rsvp .filters .find{flex:1 1 auto;min-width:0}\n.myr-rsvp .filters input,.myr-rsvp .filters select{border-radius:999px;border-color:var(--border-soft,#d2d5d6);background:var(--surface-card,#fff);min-height:42px}\n.myr-rsvp .filters select{flex:0 1 190px;width:auto;padding-inline:14px}\n.myr-rsvp .filters .btn{margin:0;flex:none;min-height:42px;padding-inline:14px}\n.myr-rsvp th{background:var(--surface-sunken,#f3f1eb)}\n.myr-rsvp tbody tr:hover{background:#fbf7ef}\n.myr-rsvp .status{font-size:12.5px}\n.myr-rsvp .status.yes{background:var(--verde-suave);color:var(--verde)}\n.myr-rsvp .status.wait{background:var(--ambar-suave);color:var(--ambar)}\n.myr-rsvp .by>span{background:var(--celeste-100,#e9eef2);color:var(--tinta);font-family:var(--serif);font-weight:600}\n.myr-rsvp .match{border-radius:999px;background:var(--vino-a12,#f3e3e7);color:var(--vino);border-color:transparent;padding:7px 16px;min-height:38px}\n.myr-rsvp button.match:hover{background:var(--vino);color:#fff;border-color:var(--vino)}\n.myr-rsvp .warn{color:var(--ambar)}\n.myr-rsvp .recibo small{display:block}\n.myr-rsvp #count{padding:0 6px;font-size:12.5px}\n.descargas{display:flex;align-items:center;gap:12px 20px;flex-wrap:wrap;padding:16px 20px;margin-top:18px;background:transparent;box-shadow:none!important;border-style:dashed}\n.descargas>div:first-child{flex:1 1 240px;display:grid;gap:2px}\n.descargas b{font-size:15px}\n.descargas .actions{gap:8px}\n.descargas .btn{min-height:40px;font-size:14px}\n#matches button.sugerido{background:#f3f8f5}\n#matches button em{font-style:normal;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--verde);background:var(--verde-suave);border-radius:99px;padding:2px 7px;margin-left:6px;vertical-align:2px}\n#matches button.ocupado b{font-weight:500}\n\n.myr-rsvp .variante{display:flex;align-items:center;gap:14px;flex-wrap:wrap}\n.myr-rsvp .variante label{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;color:var(--gris)}\n.myr-rsvp .variante select{width:auto;min-height:36px;padding:4px 10px;border-radius:999px;font-size:14px}\n.myr-rsvp .envio{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}\n.myr-rsvp .envio .btn{min-height:38px;padding:6px 14px;font-size:14px}\n.myr-rsvp .envio .ico{width:16px;height:16px}\n.myr-rsvp .personal{display:inline-block;font-size:11.5px;font-weight:700;color:var(--tinta-700,#2f5183);background:var(--celeste-100,#eaf1f9);border-radius:99px;padding:1px 8px}\n.myr-rsvp .t-enlaces th:first-child{width:44%}\n.myr-rsvp .t-enlaces th:nth-child(2){width:20%}\n.myr-rsvp .t-enlaces th:last-child{text-align:right}\n@container myr-panel (max-width:700px){\n .myr-rsvp .toolbar{padding-top:6px}\n .myr-rsvp #refresh{padding:0;width:42px;min-height:42px;flex:none}\n .myr-rsvp #refresh span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}\n .myr-rsvp #refresh .ico{width:18px;height:18px}\n .myr-rsvp .hero{margin:12px 0}\n .myr-rsvp .hero #share{width:100%}\n .resumen{padding:16px 16px 0}\n .cuenta .num{font-size:27px}\n .cuenta .name{font-size:12.5px;gap:5px}\n #plazo{padding:12px 16px 14px}\n .chipbar{padding:14px 14px 2px;scroll-padding-inline:14px}\n .explain{padding:10px 16px 0}\n .myr-rsvp .filters{display:flex;padding:10px 14px 12px}\n .myr-rsvp .filters select{flex:0 1 128px;padding-inline:12px 4px;font-size:15px}\n .myr-rsvp .filters .btn{width:auto;padding:0 12px}\n .myr-rsvp .filters .btn .ico{display:block}\n .myr-rsvp .filters .btn span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}\n .myr-rsvp .filters .find input{font-size:16px}\n\n /* Filas compactas en lugar de fichas con etiquetas */\n .myr-rsvp #table tr{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;padding:13px 16px}\n .myr-rsvp #table td,.myr-rsvp #table td:first-child,.myr-rsvp #table td:last-child{display:block;width:auto;padding:0;border:0;text-align:left;font-size:14px;min-width:0}\n .myr-rsvp #table td::before{display:none}\n .myr-rsvp #table .by>span{width:32px;height:32px;font-size:13px}\n .myr-rsvp #table td:first-child{font-size:15px}\n .myr-rsvp #table .t-review td:nth-child(2),.myr-rsvp #table .t-all td:nth-child(2){grid-row:1;grid-column:2}\n .myr-rsvp #table .t-review td:nth-child(3),.myr-rsvp #table .t-all td:nth-child(3){grid-column:1;padding-left:42px}\n .myr-rsvp .recibo{display:flex;flex-wrap:wrap;gap:0 6px;align-items:baseline}\n .myr-rsvp .recibo .mono{font-size:12px;color:var(--gris)}\n .myr-rsvp .recibo small{display:inline;font-size:12px}\n .myr-rsvp .recibo small::before{content:"· "}\n .myr-rsvp #table .t-review td:nth-child(4),.myr-rsvp #table .t-all td:nth-child(4){grid-column:2;justify-self:end}\n .myr-rsvp #table .t-all td:nth-child(4):not(:has(.match)){grid-column:1/-1;justify-self:start;padding-left:42px;font-size:13px;color:var(--gris)}\n .myr-rsvp #table .t-all td:nth-child(4)>div{display:flex;gap:6px;flex-wrap:wrap}\n .myr-rsvp #table .t-all td:nth-child(4) small{display:inline;font-size:13px}\n .myr-rsvp #table .t-all td:nth-child(4) small::before{content:\"· \"}\n .myr-rsvp #table td .match{width:auto;min-height:36px;padding:6px 16px;font-size:13.5px}\n .myr-rsvp #table .t-cocina td:nth-child(2){grid-column:1/-1;padding-left:42px;color:var(--tinta)}\n .myr-rsvp #table .t-mensajes td:nth-child(3){grid-row:1;grid-column:2;font-size:12px;color:var(--gris)}\n .myr-rsvp #table .t-mensajes td:nth-child(2){grid-column:1/-1;padding:4px 0 0 42px}\n .myr-rsvp #table .t-mensajes .multiline{display:block;font-style:italic;color:var(--tinta);border-left:2px solid var(--vino-a20,#e5c9cf);padding-left:10px}\n .myr-rsvp #table .t-dj td:nth-child(2){font-weight:700;color:var(--vino);font-variant-numeric:tabular-nums}\n .myr-rsvp #table .t-dj td:nth-child(2)::after{content:" ×"}\n .myr-rsvp #table .t-golf tr{grid-template-columns:auto minmax(0,1fr) auto}\n .myr-rsvp #table .t-golf td:nth-child(1){grid-row:1/3;align-self:center;display:flex;flex-direction:column;align-items:center;gap:2px}\n .myr-rsvp #table .t-golf td:nth-child(3){grid-row:1;grid-column:3;justify-self:end}\n .myr-rsvp #table .t-golf td:nth-child(4){grid-row:2;grid-column:2;font-size:12px;color:var(--gris)}\n .myr-rsvp #table .t-golf td:nth-child(4)::after{content:" golpes"}\n .myr-rsvp #table .t-golf td:nth-child(5){grid-row:2;grid-column:3;justify-self:end;font-size:12px}\n .myr-rsvp #table .t-enlaces td:nth-child(1){grid-row:1/3}\n .myr-rsvp #table .t-enlaces td:nth-child(2){grid-row:1;grid-column:2;justify-self:end}\n .myr-rsvp #table .t-enlaces td:nth-child(3){grid-row:2;grid-column:2;padding-top:4px}\n .myr-rsvp #table .t-enlaces .status{font-size:12px;padding:3px 8px}\n .myr-rsvp .envio{gap:6px;flex-wrap:nowrap}\n .myr-rsvp .envio .btn{min-height:34px;padding:4px 12px;font-size:13px;gap:5px}\n .myr-rsvp .envio .ico{width:14px;height:14px}\n .descargas{padding:14px 16px}\n .descargas .actions{width:100%;display:grid;grid-template-columns:1fr 1fr}\n .descargas .btn{padding-inline:8px;white-space:nowrap}\n .descargas .btn .ico{display:none}\n}\n@container myr-panel (max-width:360px){\n .cuenta .name::before{display:none}\n .myr-rsvp .filters{flex-wrap:wrap}\n .myr-rsvp .filters .find{flex-basis:100%}\n .myr-rsvp .filters select{flex:1 1 auto}\n}\n@media(prefers-reduced-motion:reduce){.barra i{transition:none}}\n';raiz.append(rediseno);
 const orden=document.createElement('style');orden.textContent=`
/* Los nombres y el estado conservan su espacio con textos largos. */
.myr-rsvp #table .t-enlaces .status{white-space:normal;line-height:1.35}
@container myr-panel (max-width:700px){
 .myr-rsvp #table .t-enlaces td:nth-child(1){grid-row:1}
 .myr-rsvp #table .t-enlaces td:nth-child(2){max-width:126px}
 .myr-rsvp #table .t-enlaces td:nth-child(3){grid-column:1/-1;grid-row:2}
 .myr-rsvp .t-enlaces .envio .btn{min-height:44px}
}
/* Jerarquía de confirmaciones: respuestas primero y navegación completa. */
#detail .respuesta-datos{padding:18px 0}
.respuesta-datos dl{margin:20px 0;display:grid;gap:16px}
.respuesta-datos dl>div{display:grid;gap:4px}
.respuesta-datos dt{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--gris);font-weight:700}
.respuesta-datos dd{margin:0;font-size:15px;line-height:1.6}
.respuesta-datos blockquote{margin:20px 0;padding:12px 16px;border-left:2px solid var(--vino);background:var(--vino-a06,#f9f3ee);border-radius:0 10px 10px 0;font:italic 16px/1.6 var(--serif)}
#detail .datos-recibo summary,#detail .gestion-vinculo summary{cursor:pointer;min-height:44px;padding-block:12px;font-size:12px;color:var(--gris)}
#detail .datos-recibo small{font-size:12px;display:block;padding-bottom:8px}
#detail .datos-recibo .mono{font-size:12px}
#detail .gestion-vinculo{margin-top:2px}
#detail .gestion-vinculo summary{color:var(--verde)}
#detail .gestion-vinculo .actions{padding:8px 0}

.myr-rsvp .toolbar{margin-bottom:18px}
.myr-rsvp :is(.titulo,.chip,.cuenta,.variante,.variante label){min-width:0}
.myr-rsvp .variante label{max-width:100%}
.myr-rsvp .variante select{min-height:44px}
/* El formulario está en un Shadow DOM, fuera de los estilos generales de la app. */
.myr-rsvp :is(.filters,.variante,#detail) :is(input,select,textarea){font-size:16px;min-width:0;max-width:100%}
.myr-rsvp .tablero{box-shadow:none}
.myr-rsvp .resumen{padding:18px 20px 0}
.myr-rsvp .barra{height:6px;margin-top:12px}
.myr-rsvp .cuentas{margin-top:8px}
.myr-rsvp .cuenta{padding-block:4px;min-height:64px}
.myr-rsvp .revisar{width:100%;margin:10px 0 0;padding:10px 12px;min-height:44px;gap:9px;border-radius:10px}
.myr-rsvp .revisar b{font-size:13px}
.myr-rsvp .revisar>.ico{width:18px;height:18px}
.myr-rsvp .revisar .ir{padding:0;background:none;box-shadow:none;font-size:12px}
.myr-rsvp .aldia{font-size:12px;font-weight:500;margin:8px 0 0;padding:0}
.myr-rsvp #plazo{margin-top:14px;padding:12px 20px;gap:10px}
.myr-rsvp #plazo b{font-size:13px}
.myr-rsvp #plazo small{font-size:12px}
.myr-rsvp #plazo .btn{min-height:44px;font-size:12px;padding:8px 14px}
.myr-rsvp .views{padding:14px 18px 0}
.myr-rsvp .chipbar{padding:0;overflow:visible;flex-wrap:wrap;gap:6px}
.myr-rsvp .chip{min-height:44px;height:auto;padding:8px 14px;font-size:13px}
.myr-rsvp .complementarias{border-top:1px solid var(--line);margin-top:12px;padding-top:8px}
.myr-rsvp .complementarias .chip{border:0;background:transparent;border-radius:9px;padding:7px 12px}
.myr-rsvp .complementarias .chip.on{background:var(--vino-a12,#f3e3e7);color:var(--vino)}
.myr-rsvp .explain{padding-top:8px}
.myr-rsvp .explain p{font-size:12px;line-height:1.5}
.myr-rsvp .filters{padding-top:12px}
.myr-rsvp .filters input,.myr-rsvp .filters select,.myr-rsvp .filters .btn{min-height:44px}
.myr-rsvp #table .by button{text-decoration:none;min-height:26px;line-height:1.4}
.myr-rsvp #table .by button:hover{text-decoration:underline}
.myr-rsvp #table .by small{font-size:12px}
.myr-rsvp .fecha-respuesta{font-size:12px;color:var(--gris);line-height:1.5}
.myr-rsvp #table .ver-respuesta,.myr-rsvp #table .match{min-height:44px;font-size:12px;text-decoration:none;padding:8px 14px;white-space:nowrap}
.myr-rsvp .t-all th:first-child,.myr-rsvp .t-review th:first-child{width:35%}
.myr-rsvp .t-all th:nth-child(2),.myr-rsvp .t-review th:nth-child(2){width:20%}
.myr-rsvp .descargas{display:block;padding:0;border:0;border-radius:0;margin-top:18px}
.myr-rsvp .descargas summary{cursor:pointer;min-height:44px;padding:12px 4px;font-size:13px;font-weight:600;color:var(--gris)}
.myr-rsvp .descargas .actions{padding:8px 0}
@container myr-panel (max-width:700px){
 .myr-rsvp .toolbar{margin-bottom:16px}
 .myr-rsvp .resumen{padding:14px 16px 0}
 .myr-rsvp .resumen .total b{font-size:19px}
 .myr-rsvp .resumen .total span{font-size:12px}
 .myr-rsvp .cuenta .num{font-size:26px}
 .myr-rsvp #plazo{padding:10px 16px}
 .myr-rsvp .views{padding:10px 10px 0}
 .myr-rsvp .principales{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px}
 .myr-rsvp .principales .chip{padding:8px 3px;justify-content:center;font-size:12px;gap:4px}
 .myr-rsvp .principales .ico{display:none}
 .myr-rsvp .principales .chip b{padding:1px 5px;font-size:11px}
 .myr-rsvp .complementarias{display:grid;grid-template-columns:1fr .7fr 1.2fr .7fr;gap:0;margin-top:8px;padding-top:4px}
 .myr-rsvp .complementarias .chip{font-size:12px;gap:4px;padding:6px 3px;justify-content:center}
 .myr-rsvp .complementarias .ico{width:14px;height:14px}
 .myr-rsvp .explain{padding:8px 14px 0}
 .myr-rsvp .filters{display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:8px;padding:12px 14px}
 .myr-rsvp .filters .find{grid-column:1/-1}
 .myr-rsvp .filters select{width:100%}
 .myr-rsvp .filters .btn{width:44px;grid-column:2;justify-self:end;padding:0}
 .myr-rsvp .filters:not(:has(select)) .find{grid-column:1}
 .myr-rsvp .filters .find input{border-radius:12px}
 .myr-rsvp #table :is(.t-all,.t-review) tr{grid-template-columns:minmax(0,1fr) auto;gap:5px 8px;padding:14px}
 .myr-rsvp #table :is(.t-all,.t-review) td:nth-child(1){grid-column:1/-1;grid-row:1;padding-right:95px;min-height:42px}
 .myr-rsvp #table :is(.t-all,.t-review) td:nth-child(2){grid-column:2;grid-row:1;align-self:start;padding-top:3px}
 .myr-rsvp #table :is(.t-all,.t-review) td:nth-child(3){grid-column:1;grid-row:2;padding-left:42px}
 .myr-rsvp #table :is(.t-all,.t-review) td:nth-child(4){grid-column:2;grid-row:2;justify-self:end;padding-left:0}
 .myr-rsvp #table .t-all td:nth-child(4):not(:has(.match)){grid-column:2;justify-self:end;padding-left:0}
 .myr-rsvp #table .ver-respuesta,.myr-rsvp #table .match{padding:8px 12px}
 .myr-rsvp .fecha-respuesta{display:block;max-width:145px;font-size:11px}
 .myr-rsvp .descargas .btn{white-space:normal;min-height:44px}
}
@container myr-panel (max-width:340px){
 .myr-rsvp .complementarias .ico{display:none}
 .myr-rsvp .revisar .ir{font-size:11px}
 .myr-rsvp .revisar b{font-size:12px}
 .myr-rsvp #plazo{gap:8px}
 .myr-rsvp #plazo small{font-size:11px}
}
/* Golf. Una fila por jugador y las demás vueltas dentro del historial. */
.myr-rsvp .t-golf,.myr-rsvp .golf-historial{list-style:none;margin:0;padding:0;font-variant-numeric:tabular-nums}
.myr-rsvp .t-golf{border-top:1px solid var(--line);padding-inline:14px}
.myr-rsvp .t-golf li+li,.myr-rsvp .golf-historial li+li{border-top:1px solid var(--line)}
.myr-rsvp #table .t-golf button{display:grid;grid-template-columns:34px minmax(0,1fr) auto 18px;align-items:center;gap:14px;padding:12px 9px;width:100%;border-radius:10px;color:var(--tinta);text-align:left;font:600 16px/1.25 var(--font-sans,system-ui);min-height:64px}
.myr-rsvp .golf-puesto{width:30px;height:30px;display:grid;place-items:center;border-radius:50%;color:var(--gris);font-size:14px}
.myr-rsvp [data-golf="1"] .golf-puesto{background:#f7e7b9;color:#795019}
.myr-rsvp [data-golf="2"] .golf-puesto{background:#e2e9ee;color:#3a526a}
.myr-rsvp [data-golf="3"] .golf-puesto{background:#f5ded0;color:#864528}
.myr-rsvp .golf-datos,.myr-rsvp .golf-historial li div{display:grid;gap:3px;overflow-wrap:anywhere}
.myr-rsvp .t-golf small,.myr-rsvp .golf-historial small{color:var(--gris);font-size:13px;font-weight:500}
.myr-rsvp .t-golf strong,.myr-rsvp .golf-historial strong{font-size:17px;font-weight:650;white-space:nowrap}
.myr-rsvp .t-golf .ico{color:var(--vino);width:16px}
.myr-rsvp #golf-mas{display:block;width:100%;min-height:48px;border-top:1px solid var(--line);color:var(--vino);font-weight:600;font-size:15px}
.myr-rsvp #golf-mas:after{content:'';display:inline-block;width:6px;height:6px;transform:translateY(-3px) rotate(45deg);border-bottom:2px solid;border-right:2px solid;margin-left:10px}
.myr-rsvp #table [data-golf]:focus-visible,.myr-rsvp #golf-mas:focus-visible{outline-offset:-3px}
@media(hover:hover){.myr-rsvp #table .t-golf button:hover,.myr-rsvp #golf-mas:hover{background:var(--papel);color:var(--vino)}}
#detail:has(.golf-historial){width:min(440px,93%);padding:0;overflow:hidden}
#detail .stack:has(.golf-historial){display:flex;flex-direction:column;gap:0;max-height:84vh;max-height:min(84dvh,820px);padding:0}
#detail:has(.golf-historial) .spread{flex:none;background:#faf3e5;padding:12px 16px 0 22px;color:var(--vino)}
#detail:has(.golf-historial) h2{flex:none;font-size:clamp(21px,6vw,27px);background:#faf3e5;margin:0;padding:0 22px 16px;border-bottom:1px solid var(--line);max-height:27vh;overflow:auto;line-height:1.25;overflow-wrap:anywhere}
#detail:has(.golf-historial) .x{border:1px solid #dacbb5;border-radius:50%;color:var(--vino);flex:none}
#detail #golf-cantidad{flex:none;margin:13px 22px 4px;font-size:14px}
#detail .golf-historial{padding:0 12px 12px;overflow:auto;overscroll-behavior:contain;min-height:0;outline-offset:-3px}
#detail .golf-historial li{display:flex;justify-content:space-between;gap:6px;padding:12px 10px;margin:0;align-items:center;font-size:15px;line-height:1.25}
#detail .golf-historial li div+div{text-align:right}
#detail .golf-historial .golf-mejor{border-radius:10px;background:#f9eecd;box-shadow:inset 0 0 0 1px #dfc48e;border-color:transparent}
#detail .golf-mejor+li{border-color:transparent}
#detail .golf-mejor div+div>small{color:#774d15;font-weight:700}
@container myr-panel (max-width:480px){
 .myr-rsvp .t-golf{padding-inline:9px}
 .myr-rsvp #table .t-golf button{padding:11px 0;gap:7px;grid-template-columns:28px minmax(0,1fr) auto 16px;font-size:15px}
 .myr-rsvp .golf-puesto{width:26px;height:26px;font-size:13px}
 .myr-rsvp .t-golf strong{font-size:16px}
 #detail .golf-historial li{font-size:14px;padding:11px 6px}
}
`;raiz.append(orden);
 const cambios=document.createElement('button');
 cambios.type='button';cambios.id='myr-nuevos';cambios.hidden=true;
 cambios.textContent='Hay cambios nuevos. Actualizar respuestas';
 cambios.onclick=()=>panel?.actualizar(true);
 host.before(cambios);
 elem('myr-google').onclick=function(){google(this)};
 elem('fAsiste').onchange=()=>renderInv();
 elem('miAsistencia').addEventListener('click',e=>{
  const boton=e.target.closest('[data-asiste]');
  if(!boton||boton.disabled)return;
  const sel=elem('fAsiste');
  sel.value=sel.value===boton.dataset.asiste?'all':boton.dataset.asiste;
  renderInv();
 });
 document.addEventListener('click',event=>{
   const ajuste=event.target.closest('[data-envio-myr]');
   if(ajuste){
    const g=find('invitados',ajuste.dataset.envioMyr);
    if(g&&valor(g)==='wait')marcarEnvio(ctx,g.id,!g.invitacionEnviada);
    return;
   }
   const envio=event.target.closest('[data-whatsapp-myr]');
   if(envio){if(!envio.disabled)enviarInvitacion(envio.dataset.whatsappMyr,envio);return}
   const detalle=event.target.closest('[data-detalle-myr]');
   if(!detalle&&!event.target.closest('#irRespuestas'))return;
   INV_VIEW='confirmaciones';
   document.querySelectorAll('#segInvView [data-iv]').forEach(b=>b.classList.toggle('on',b.dataset.iv===INV_VIEW));
   go('invitados');
   if(detalle&&panel)panel.verInvitado(detalle.dataset.detalleMyr);
 });
}
window.RsvpApp=Object.freeze({iniciar,google,sesion,vista:vistaRsvp,padron,conciliarEnvios,estado,totales,lista,filtrar,orden,respondio,ficha,sello,whatsapp});
})();
