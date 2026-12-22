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
 // Mientras se construye el índice compuesto, revisar solo empates con
 // el décimo puntaje en páginas del mismo tamaño, sin ampliar el top.
 async function ranking(fs,coleccion){
   const puntos=fs.orderBy('puntos','desc'),limite=fs.limit(10);
   const pagina=async(...orden)=>(await fs.getDocsFromServer(
     fs.query(coleccion,puntos,...orden,limite)
   )).docs;
   try{
     return (await pagina(fs.orderBy('golpes','asc'),fs.orderBy('creado','asc'))).map(d=>d.data());
   }catch(e){
     if(e.code!=='failed-precondition')throw e;
   }
   let docs=await pagina();
   const mejores=docs.map(d=>d.data());
   if(docs.length===10){
     const corte=mejores[9].puntos;
     do{
       docs=await pagina(fs.startAfter(docs[9]),fs.endAt(corte));
       mejores.push(...docs.map(d=>d.data()));
       mejores.sort((a,b)=>b.puntos-a.puntos||a.golpes-b.golpes||a.creado.toMillis()-b.creado.toMillis());
       mejores.length=10;
     }while(docs.length===10);
   }
   return mejores;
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
     async list(r,top=false){
       const q=fs.collection(db,prefijo+r);
       if(top)return ranking(fs,q);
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
