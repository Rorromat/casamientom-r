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
   async function leerGolf(b){
     const cantidad=b.cantidad??10;
     exigir(Number.isSafeInteger(cantidad)&&cantidad>0);
     const historial=b.historial;
     if(historial){
       texto(historial.nombre,2,120);
       exigir(!historial.jugador||/^[a-f0-9]{64}$/.test(historial.jugador));
     }
     const filas=a.rankingGolf?await a.rankingGolf({cantidad,historial},clasificarGolf)
       :clasificarGolf(await a.list('myrGolf',true),historial);
     const partidas=(historial?filas:filas.slice(0,cantidad)).map(({nombre,puntos,golpes,creado,jugador})=>
       ({nombre,puntos,golpes,creado:Math.trunc(a.millis(creado)),...(!historial&&jugador?{jugador}:{})}));
     return {ok:true,partidas};
   }
   async function golf(b,h){
     const guardar=b.accion==='golf_guardar';
     const {puntos,golpes,intento,jugador}=b;
     let nombre;
     if(guardar){
       exigir(jugador===undefined||typeof jugador==='string'&&/^[a-f0-9]{64}$/.test(jugador));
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
     if(!guardar)return leerGolf(b);
     const ref='myrGolf/'+intento;
     await a.tx(async t=>{
       const previa=await t.get(ref);
       if(previa){exigir(previa.nombre===nombre&&previa.puntos===puntos&&previa.golpes===golpes&&(!previa.jugador||previa.jugador===jugador),'intento_reutilizado');return}
       exigir(ahora()<Date.parse('2027-03-07T00:00:00-03:00'),'cerrada');
       t.set(ref,{nombre,puntos,golpes,creado:a.now(),...(jugador?{jugador}:{})});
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
 if(typeof module==='object'&&module.exports)module.exports={clasificarGolf};
 globalThis.crearMYR=crearMYR;
})();
