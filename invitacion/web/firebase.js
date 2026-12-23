(() => {
 'use strict';
 const version='13.5.1',web='https://www.gstatic.com/firebasejs/'+version+'/firebase-';
 const proyecto='casamiento-ryr';
 const modo=['casamiento-mili-y-rorro.web.app','casamiento-mili-y-rorro.firebaseapp.com'].includes(location.hostname)?'boda':'ensayo';
 const prefijo='myrEventos/'+modo+'/';
 let base, cargando, anonimo;
 let referencia=null;
 const ahoraMs=()=>referencia?Math.floor(referencia.fecha+(performance.now()-referencia.instante)):Date.now();
 // Las reglas de acceso del invitado admiten hasta diez por consulta.
 // El filtro solo afecta la tabla pública. El historial privado queda intacto.
 const aliasGolf=s=>s.trim().replace(/\s+/g,' ').toLowerCase().normalize('NFC');
 const grafiasPorSesion=new WeakMap();
 async function ranking(fs,coleccion,{cantidad=10,historial}={},clasificar){
   let grafias=grafiasPorSesion.get(fs);
   if(!grafias)grafiasPorSesion.set(fs,grafias=new Map());
   const huellaExcluida='1505dc0f87fdc72bafe1a5b2c0d62e6127376ee0b5b5cffcfbb42289ee1b091c';
   const texto=new TextEncoder();
   async function excluir({nombre}){
     const alias=aliasGolf(nombre);
     const digest=await crypto.subtle.digest('SHA-256',texto.encode(alias));
     return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===huellaExcluida;
   }
   async function visibles(docs){
     const filas=docs.map(d=>d.data());
     const ocultas=await Promise.all(filas.map(excluir));
     const publicas=filas.filter((_,i)=>!ocultas[i]);
     // Firestore compara literalmente. Conservar las grafías que agrupó la tabla
     // para que el historial incluya también los alias previos a las tarjetas.
     for(const {nombre} of publicas){
       const alias=aliasGolf(nombre);
       if(!grafias.has(alias))grafias.set(alias,new Set());
       grafias.get(alias).add(nombre);
     }
     return publicas;
   }
   const limite=fs.limit(10);
   const pagina=async(...orden)=>(await fs.getDocsFromServer(fs.query(coleccion,...orden,limite))).docs;
   if(historial){
     // Leer solo las rondas de esta fila. Combinar por documento porque las
     // consultas por perfil y por nombre se solapan para los enlaces personales.
     const rondas=new Map();
     async function reunir(campo,valor){
       const filtro=fs.where(campo,'==',valor);
       let docs=await pagina(filtro);
       while(docs.length){
         for(const d of docs)rondas.set(d.id,d);
         if(docs.length<10)break;
         docs=await pagina(filtro,fs.startAfter(docs[9]));
       }
     }
     const nombres=new Set();
     function porNombre(nombre){
       const tareas=[];
       for(const n of [nombre,...grafias.get(aliasGolf(nombre))||[]])if(!nombres.has(n)){
         nombres.add(n);
         tareas.push(reunir('nombre',n));
       }
       return Promise.all(tareas);
     }
     const consultas=[porNombre(historial.nombre)];
     if(historial.jugador)consultas.push(reunir('jugador',historial.jugador));
     await Promise.all(consultas);
     // El récord puede ser anterior al primer resultado identificado, o al cambio de nombre.
     let jugador=historial.jugador;
     if(!jugador){
       const ids=new Set([...rondas.values()].map(d=>d.data().jugador).filter(Boolean));
       if(ids.size===1){
         jugador=[...ids][0];
         await reunir('jugador',jugador);
       }
     }
     if(jugador){
       const otros=new Set([...rondas.values()].map(d=>d.data()).filter(p=>p.jugador===jugador).map(p=>p.nombre));
       for(const n of otros)if(!nombres.has(n))await porNombre(n);
     }
     return clasificar(await visibles([...rondas.values()]),historial);
   }
   async function recorrer(...orden){
     const puntos=fs.orderBy('puntos','desc');
     const registros=[];
     let cursor=[];
     for(;;){
       const docs=await pagina(puntos,...orden,...cursor);
       registros.push(...await visibles(docs));
       const mejores=clasificar(registros).slice(0,cantidad);
       if(docs.length<10)return mejores;
       cursor=[fs.startAfter(docs[9])];
       if(mejores.length===cantidad){
         // Sin índice, completar los empates con el último jugador visible.
         const corte=mejores[cantidad-1].puntos;
         if(orden.length||docs[9].data().puntos<corte)return mejores;
         cursor.push(fs.endAt(corte));
       }
     }
   }
   try{
     return await recorrer(fs.orderBy('golpes','asc'),fs.orderBy('creado','asc'));
   }catch(e){
     if(e.code!=='failed-precondition')throw e;
     return recorrer();
   }
 }
 async function cargar(perfil){
   if(!base)base=Promise.all([
     import(web+'app.js'),import(web+'auth.js'),import(web+'firestore.js'),
     fetch('/__/firebase/init.json',{cache:'no-store',redirect:'error',mode:'same-origin'}).then(async r=>{
       if(!r.ok)throw Error('configuracion');
       const fecha=Date.parse(r.headers?.get?.('Date')||'');
       referencia=Number.isFinite(fecha)?{fecha,instante:performance.now()}:null;
       const c=await r.json();
       if(c.projectId!==proyecto||!c.appId||!c.apiKey)throw Error('configuracion');
       return c;
     })
   ]).catch(e=>{base=null;throw e});
   const [app,auth,fs,config]=await base;
   const cli=app.initializeApp(config,'myr-'+perfil);
   const panel=perfil==='panel';
   const sesion=auth.initializeAuth(cli,panel?{
     persistence:auth.inMemoryPersistence,popupRedirectResolver:auth.browserPopupRedirectResolver
   }:{persistence:[auth.browserLocalPersistence,auth.inMemoryPersistence]});
   const db=fs.getFirestore(cli);
   await sesion.authStateReady();
   const ref=r=>fs.doc(db,prefijo+r);
   const valor=s=>s.exists()?s.data():null;
   // El padrón está en la raíz del proyecto y se consulta exclusivamente
   // desde el panel de producción. Nunca devolver el documento completo.
   function soloPanel(){
     if(modo!=='boda'||!panel||!sesion.currentUser||sesion.currentUser.isAnonymous)
       throw Object.assign(Error('sin_acceso'),{code:'permission-denied'});
   }
   function appRef(id){
     if(modo!=='boda'||typeof id!=='string'||!/^(?!__.*__$)[a-zA-Z0-9_-]{1,56}$/.test(id))
       throw Error('invalida');
     return fs.doc(db,'invitados',id);
   }
   function proyectar(doc){
     if(!doc.exists())return null;
     const datos=doc.data();
     return {id:doc.id,nombre:typeof datos.nombre==='string'?datos.nombre:'',
       grupo:typeof datos.grupo==='string'?datos.grupo:'',
       origen:typeof datos.origen==='string'?datos.origen:'',
       confirmado:datos.confirmado===true,d:datos.d===true,
       invalido:Object.hasOwn(datos,'id')&&datos.id!==doc.id};
   }
   const almacen={
     modo,ahoraMs,
     get uid(){return sesion.currentUser?.uid},
     get:async r=>valor(await fs.getDocFromServer(ref(r))),
     async listApp(){
       soloPanel();
       return (await fs.getDocsFromServer(fs.collection(db,'invitados'))).docs.map(proyectar);
     },
     rankingGolf:(opciones,clasificar)=>ranking(fs,fs.collection(db,prefijo+'myrGolf'),opciones,clasificar),
     async list(r,top=false){
       const q=fs.collection(db,prefijo+r);
       // Mantener la firma del motor anterior durante el cambio de versión.
       if(top&&r==='myrGolf')return ranking(fs,q,{},filas=>filas.slice().sort((a,b)=>
         b.puntos-a.puntos||a.golpes-b.golpes||a.creado.toMillis()-b.creado.toMillis()));
       return (await fs.getDocsFromServer(q)).docs.map(doc=>doc.data());
     },
     set:(r,d)=>fs.runTransaction(db,async t=>{t.set(ref(r),d)}),
     now:()=>fs.serverTimestamp(),
     millis:t=>t.toMillis(),
     tx:fn=>fs.runTransaction(db,t=>fn({
       get:async r=>valor(await t.get(ref(r))),
       getApp:async id=>{soloPanel();return proyectar(await t.get(appRef(id)))},
       set:(r,d)=>{t.set(ref(r),d)},
       update:(r,d)=>{t.update(ref(r),d)},
       delete:r=>{t.delete(ref(r))}
     }))
   };
   return {sesion,auth,almacen};
 }
 function iniciar(perfil){
   if(!cargando)cargando=cargar(perfil).catch(e=>{cargando=null;throw e});
   return cargando;
 }
 async function invitado(){
   const c=await iniciar('invitado');
   if(!c.sesion.currentUser?.isAnonymous){
     if(!anonimo)anonimo=c.auth.signInAnonymously(c.sesion).finally(()=>{anonimo=null});
     await anonimo;
   }
   return c.almacen;
 }
 window.MYRFirebase=Object.freeze({modo,panel:()=>iniciar('panel'),invitado});
})();
