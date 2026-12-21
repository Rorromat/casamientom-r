(() => {
 'use strict';
 const enlace=window.MYRPersonal.leer(location.hash);
 const clave=enlace?.clave,personal=enlace?.personal;
 const $=s=>document.querySelector(s);
 const ligera=location.pathname.endsWith('confirmar.html');
 const variante=ligera?'confirmar':location.pathname.endsWith('corta.html')?'corta':'viajes';
 const texto=$('#mensaje'),titulo=$('#titulo'),reintentar=$('#otra'),simple=$('#simple'),espera=$('#espera');
 let enCurso=false,activo=true,controller;
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#i='))location.reload()});
 if(!clave)return;
 if(personal){
   const pie=$('.sobre-pie');
   if(pie){const p=document.createElement('p');p.textContent='Para '+personal.nombre;p.style.cssText='font:600 clamp(19px,5vw,26px)/1.25 Figtree,system-ui,sans-serif;margin:0 12px 12px;overflow-wrap:anywhere';pie.prepend(p)}
 }
 simple.onclick=()=>{
   activo=false;controller?.abort();location.replace('/confirmar.html'+enlace.hash);
 };
 const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 const nuevoId=()=>hex(crypto.getRandomValues(new Uint8Array(16)));

 async function respuestas(motor,uid){
   if(personal){
     const acciones=window.MYRPersonal.respuestas(motor,personal);
     return {enviar:b=>['estado','guardar'].includes(b.accion)?acciones.enviar(b):motor.enviar(b)};
   }
   const datos=new TextEncoder().encode(JSON.stringify([uid,clave]));
   const registro='myr:rsvp:'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',datos)));
   let anterior;
   try{anterior=localStorage.getItem(registro)}catch{/* Navegación sin almacenamiento. */}
   // Cada formulario vacío tiene su propio id, incluso si se abren dos pestañas.
   let id=/^[a-f0-9]{32}$/.test(anterior)?anterior:nuevoId();
   function otraPersona(){id=nuevoId()}
   async function enviar(b){
     if(b.accion==='guardar'){
       // Guardamos solo la referencia antes del envío. Si se corta la conexión
       // después de guardar, al abrir el enlace se recupera el comprobante.
       try{localStorage.setItem(registro,id)}catch{/* Se puede reintentar en esta página. */}
       return motor.comun(b,id);
     }
     if(b.accion!=='estado')return motor.enviar(b);
     const consultado=id;
     const d=await motor.comun(b,consultado);
     if(consultado!==id)throw Error('temporal');
     if(!d.ok&&d.error==='otra_sesion'){
       otraPersona();
       return motor.comun(b,id);
     }
     // Una referencia recuperada puede corresponder a un envío que nunca llegó.
     // No compartir un borrador con la pestaña que aún podría reintentarlo.
     if(d.ok&&d.revision===0&&id===anterior)otraPersona();
     return d;
   }
   return Object.freeze({enviar,otraPersona});
 }

 // Las tres tarjetas cifradas comparten el formulario. Adaptarlo en memoria
 // mantiene el sobre, la navegación y la música al cambiar de persona.
 function formularioComun(html){
   const boton='<button type="button" class="btn" id="editarRSVP" hidden>';
   const estado='editar.hidden =';
   const evento="editar.addEventListener('click',()=>{";
   if(![boton,estado,evento].every(m=>html.includes(m)))throw Error('integridad');
   return html
     .replaceAll('tu enlace personal','el enlace de la invitación')
     .replace('La invitación es personal: una respuesta por persona.', 'Completá una respuesta por persona.')
     .replace(boton,'<button type="button" class="btn" id="otraPersona" hidden>Responder por otra persona</button> '+boton)
     .replace(estado,"q('otraPersona').hidden = tipo !== 'recibido'; "+estado)
     .replace(evento,`
       q('otraPersona').addEventListener('click',()=>{
         if(ocupado || pendiente || zona.dataset.estado!=='recibido')return;
         window.MYRSpark.otraPersona();
         revision=0;
         actual=null;
         conflicto=false;
         limpiar();
         consultarEstado(true);
       });
       `+evento)
     .replaceAll('Corregir mi respuesta','Corregir la última respuesta')
     .replace('Guardá el comprobante. Si necesitás hacer un cambio, podés completar el formulario de nuevo.',
       'Es la última respuesta enviada desde este navegador. Si vas a responder por otra persona, usá el botón correspondiente para conservarla.')
     .replace('Cambiar mi respuesta','Corregir la última respuesta')
     .replace('Completá todos los datos. La nueva respuesta reemplazará la anterior cuando recibas el comprobante.',
       'Vas a reemplazar la respuesta de este comprobante. Si sos otra persona, conservá la anterior y elegí «Responder por otra persona».');
 }
 async function abrir(){
   if(enCurso)return;
   enCurso=true;
   window.MYRSobre?.iniciar();
   titulo.textContent=ligera?'Estamos abriendo la confirmación':'Estamos preparando tu invitación';
   texto.textContent=ligera?'Estamos consultando el enlace de la invitación.':'Si tenés poca señal, también podés confirmar sin cargar las fotos.';
   reintentar.hidden=true;simple.hidden=ligera;espera.hidden=false;
   controller=new AbortController();
   const signal=controller.signal;
   let reloj;
   try{
     const proceso=async()=>{
       const indice=ligera?null:window.MYRMedios.indice(signal).catch(()=>null);
       const db=await window.MYRFirebase.invitado();
       const motor=window.crearMYR(db);
       const llave=await motor.desbloquear(clave);
       const pagina=ligera?{html:await window.MYRMedios.abrir(variante,llave,signal)}
         :await window.MYRMedios.progresiva(variante,llave,signal,indice);
       if(signal.aborted)throw Error('temporal');
       const acciones=await respuestas(motor,db.uid);
       return {html:pagina.html,spark:Object.freeze({...acciones,archivo:pagina.archivo,
         simple:()=>location.replace('/confirmar.html'+enlace.hash)})};
     };
     const {html,spark}=await Promise.race([proceso(),new Promise((_,ko)=>{
       reloj=setTimeout(()=>{controller.abort();ko(Error('temporal'))},60000);
     })]);
     if(!activo)return;
     if(!/^\s*<!doctype html>/i.test(html)||!html.includes('id="estadoRSVP"')||!html.trimEnd().endsWith('</html>'))throw Error('integridad');
     if(location.hash!==enlace.hash)return location.reload();
     const adaptada=html.replace('^#i=([A-Za-z0-9_-]{43})$', '^#i=([A-Za-z0-9_-]{43})(?:&p=[A-Za-z0-9_-]{22}&n=[A-Za-z0-9_-]+)?$');
     const base=personal?window.MYRPersonal.formulario(adaptada,personal):formularioComun(adaptada);
     const tarjeta=ligera?base:window.MYRMovil(base,variante);
     window.MYRSpark=spark;
     window.MYRSobre?.terminar();
     document.open();document.write(tarjeta);document.close();
     window.addEventListener('pagehide',e=>{if(!e.persisted)controller.abort()},{once:false});
   }catch(e){
     if(!activo)return;
     controller.abort();
     window.MYRSobre?.error(e.message==='enlace');
     espera.hidden=true;
     if(e.message==='enlace'){
       titulo.textContent='Este enlace no está disponible';
       texto.textContent='Escribinos por privado y te pasamos el enlace de la invitación.';
       simple.hidden=true;return;
     }
     titulo.textContent='No pudimos cargar la invitación';
     texto.textContent=ligera?'Probá de nuevo cuando tengas señal. Si sigue sin funcionar, escribinos por WhatsApp.':'Probá de nuevo o abrí solo la confirmación. Si sigue sin funcionar, escribinos por WhatsApp.';
     reintentar.hidden=false;
   }finally{clearTimeout(reloj);enCurso=false}
 }
 reintentar.onclick=()=>{if(!window.MYRFirebase||!window.MYRMedios||!window.crearMYR||!ligera&&(!window.MYRGaleria||!window.MYRFluidez||!window.MYRMovil))location.reload();else abrir()};
 abrir();
})();
