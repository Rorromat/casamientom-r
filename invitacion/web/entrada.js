(async () => {
 'use strict';
 const $=s=>document.querySelector(s);
 const ligera=location.pathname.endsWith('confirmar.html');
 const variante=ligera?'confirmar':location.pathname.endsWith('corta.html')?'corta':'viajes';
 const texto=$('#mensaje'),titulo=$('#titulo'),reintentar=$('#otra'),simple=$('#simple'),espera=$('#espera');
 let enCurso=false,activo=true,controller;
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#i='))location.reload()});
 const fragmento=location.hash;
 if(!window.MYRPersonal){
   if(fragmento.startsWith('#i=')||history.state?.myrRef){
     window.MYRSobre?.error();
     titulo.textContent='No pudimos cargar la invitación';
     texto.textContent='Volvé a intentarlo cuando tengas señal.';
     reintentar.onclick=()=>location.reload();
     reintentar.hidden=false;
   }
   return;
 }
 const anterior=fragmento?null:await window.MYRPersonal.retomar();
 const enlace=window.MYRPersonal.leer(fragmento||anterior?.hash);
 const vuelta=anterior?.regreso;
 const clave=enlace?.clave,personal=enlace?.personal;
 if(!clave){
   window.MYRSobre?.error(true);
   if(!fragmento&&history.state?.myrRegreso){
     titulo.textContent='Abrí el enlace de la invitación';
     texto.textContent='Volvé al enlace original que recibiste por WhatsApp.';
   }
   return;
 }
 if(personal){
   const pie=$('.sobre-pie');
   if(pie){const p=document.createElement('p');p.textContent='Para '+personal.nombre;p.className='para-personal';pie.prepend(p)}
 }
 simple.onclick=()=>{
   activo=false;controller?.abort();location.replace('/confirmar.html'+enlace.hash);
 };
 const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 const nuevoId=()=>hex(crypto.getRandomValues(new Uint8Array(16)));

 async function respuestas(motor,uid){
   if(personal){
     const acciones=window.MYRPersonal.respuestas(motor,personal);
     // Un identificador de juego independiente de los códigos de respuesta y del récord local.
     const jugador=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',
       new TextEncoder().encode('myr:ranking:v1:'+personal.id))));
     return {async enviar(b){
       if(['estado','guardar'].includes(b.accion))return acciones.enviar(b);
       if(b.accion==='golf_guardar')return motor.enviar({...b,jugador});
       const r=await motor.enviar(b);
       if(r.ok&&b.accion==='golf_leer'&&!b.historial){
         for(const fila of r.partidas)if(fila.jugador===jugador)fila.propio=true;
       }
       return r;
     }};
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

 // Las dos filas conservan los enlaces de la tarjeta, incluida la fecha que el
 // formulario asigna a calendarioRSVP al recibir una respuesta afirmativa.
 function accionesDelDia(){
   const estilo=document.createElement('style');
   estilo.id='myr-acciones-dia';
   estilo.textContent=estiloAcciones;
   document.head.append(estilo);
   const icono=trazos=>'<svg width="25" height="25" viewBox="0 0 28 28" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+trazos+'</svg>';
   const corazon='<path fill="var(--corazon)" stroke="none" d="M14 20.6c-.8-.6-4.7-3-4.7-5.1a2.56 2.56 0 0 1 4.7-1.3 2.56 2.56 0 0 1 4.7 1.3c0 2.1-3.9 4.5-4.7 5.1Z"/>';
   const fecha=icono('<rect x="3.5" y="5" width="21" height="19.5" rx="3.3"/><path d="M3.5 10h21M9 2.6v4.8m10-4.8v4.8"/>'+corazon);
   const destino=icono('<path d="M22.3 10.7c0 5.7-8.3 12.5-8.3 12.5S5.7 16.4 5.7 10.7a8.3 8.3 0 1 1 16.6 0Z"/><path d="M8.3 21.4c-7.2 1.8-3.1 4.4 5.7 4.4s12.9-2.6 5.7-4.4" stroke-width="1.3"/><g transform="translate(0 -6)">'+corazon+'</g>');
   const rumbo=icono('<path d="m4 13.2 20-9.1-9.1 20-2.6-8.3Z"/><path d="m12.3 15.8 11.7-11.7"/>');
   for(const fila of document.querySelectorAll('#dia .cuando .acciones,#agendaRSVP')){
     const agenda=fila.querySelector('#agendar,#calendarioRSVP');
     const mapa=fila.querySelector('a[href*="/maps/"]');
     const waze=fila.querySelector('a[href*="waze.com/"]');
     if(!agenda||!mapa)continue;
     fila.classList.add('myr-ubicacion');
     agenda.innerHTML=fecha+'Agendar';
     agenda.setAttribute('aria-label','Agendar en Google Calendar');
     mapa.classList.add('myr-mapa');
     mapa.innerHTML=destino+'Cómo llegar';
     mapa.setAttribute('aria-label','Cómo llegar con Google Maps');
     fila.prepend(agenda,mapa);
     if(waze){
       waze.classList.add('myr-waze');
       waze.innerHTML=rumbo+'Abrir en Waze';
     }
   }
 }
 const estiloAcciones=`main:not(#papel) #agendaRSVP.myr-ubicacion{
 --tinta:#22386a;--tinta-9:#182a52;--vino:#7a1f38;--carta:#fffdf8;--rubor:#f0c8cd;--rubor-1:#fbe9eb;
 background:none;border:0;padding:0
}
:is(#papel,main) :is(#dia .acciones,#agendaRSVP).myr-ubicacion:not([hidden]){
 display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px clamp(8px,2vw,12px);
 width:100%;max-width:394px;margin:20px auto 0
}
:is(#papel,main) :is(#dia .acciones,#agendaRSVP).myr-ubicacion>a{
 --corazon:var(--vino);display:inline-flex;align-items:center;justify-content:center;
 min-width:0;min-height:52px;padding:8px 4px;gap:clamp(5px,1.8vw,9px);border-radius:999px;
 font:600 clamp(14px,3.8vw,16px)/1.2 Figtree,system-ui,sans-serif;text-decoration:none;
 text-align:center;touch-action:manipulation
}
:is(#papel,main) .myr-ubicacion :is(#agendar,#calendarioRSVP){
 grid-column:auto;justify-self:stretch;border:1.3px solid var(--tinta);color:var(--tinta);background:var(--carta)
}
:is(#papel,main) .myr-ubicacion #agendar::before{content:none}
:is(#papel,main) .myr-ubicacion a svg{flex:none}
:is(#papel,main) :is(#dia .acciones,#agendaRSVP).myr-ubicacion>.myr-mapa{
 --corazon:var(--rubor);border:1.3px solid var(--tinta);background:var(--tinta);color:var(--carta)
}
:is(#papel,main) #dia .myr-ubicacion>.myr-waze{
 grid-column:1/-1;justify-self:center;min-height:44px;gap:6px;border:0;color:var(--tinta);font-size:14px
}
:is(#papel,main) #dia .myr-waze svg{width:18px;height:18px}
:is(#papel,main) .myr-ubicacion a:focus-visible{outline:3px solid var(--vino);outline-offset:3px}
@media (hover:hover){
 :is(#papel,main) .myr-ubicacion :is(#agendar,#calendarioRSVP):hover{background:var(--rubor-1);text-decoration:none}
 :is(#papel,main) :is(#dia .acciones,#agendaRSVP).myr-ubicacion>.myr-mapa:hover{background:var(--tinta-9)}
 :is(#papel,main) #dia .myr-ubicacion>.myr-waze:hover{text-decoration:underline;text-underline-offset:4px}
}
@media (max-width:370px){
 :is(#papel,main) :is(#dia .acciones,#agendaRSVP).myr-ubicacion>a:not(.myr-waze){flex-direction:column;gap:5px;border-radius:16px;min-height:68px}
}
`;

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
 // Guardar el enlace que se tocó y su posición visible. No depende del dominio
 // externo ni de que el visor respete target="_blank".
 function seguirEnlaces(sesion,copia){
   if(!sesion)return;
   const form=$('#f'),zona=$('#estadoRSVP');
   let pendiente=false,borrador,edicion=0;
   function actualizar(){
     const turno=++edicion;
     borrador=null;
     if(!copia||form.hidden||!['listo','correccion'].includes(zona.dataset.estado))return;
     const campos=Array.from(form.querySelectorAll('input:not([type=hidden]),textarea,details'),el=>
       el.matches('details')?el.open:el.matches('[type=checkbox],[type=radio]')?el.checked:el.value);
     copia.cifrar({campos,estado:zona.dataset.estado,recibo:$('#reciboRSVP').textContent})
       .then(datos=>{if(turno===edicion)borrador=datos}).catch(()=>{});
   }
   for(const tipo of ['change','input','toggle'])form.addEventListener(tipo,actualizar,tipo==='toggle');
   $('#editarRSVP')?.addEventListener('click',actualizar);
   $('#cancelarRSVP')?.addEventListener('click',actualizar);
   function limpiar(){
     if(!pendiente)return;
     pendiente=false;
     window.MYRPersonal.olvidar(sesion.ref);
     const {myrRegreso,...resto}=history.state||{};
     if(resto.myrRef===sesion.ref)try{history.replaceState(resto,'')}catch{}
   }
   // Si la pestaña sigue viva, mantener el formulario y corregir la posición
   // del enlace por si cambió la altura de la ventana al abrir la otra app.
   function volver(){
     if(!pendiente||document.hidden)return;
     const r=history.state?.myrRegreso;
     limpiar();
     if(r)regresar(r);
   }
   window.addEventListener('pageshow',e=>{if(e.persisted)volver()});
   window.addEventListener('focus',volver);
   document.addEventListener('visibilitychange',volver);
   for(const tipo of ['pointerdown','keydown','wheel'])document.addEventListener(tipo,limpiar,{capture:true,passive:true});
   document.addEventListener('click',e=>{
     const a=e.target.closest?.('a[href]');
     if(!a||a.origin===location.origin||a.hasAttribute('download'))return;
     const grupo=a.parentElement.closest('[id]')||document.body;
     const r={grupo:grupo.id,indice:Array.from(grupo.querySelectorAll('a')).indexOf(a),
       y:scrollY,top:a.getBoundingClientRect().top,musica:$('#musicaFondo')?.getAttribute('aria-pressed')==='true',
       tiempo:$('#pistaFondo')?.currentTime||0};
     sesion.renovar();
     try{
       r.enlace=copia?.guardar(sesion.ref);
       if(!form.hidden&&borrador)r.borrador=borrador;
     }catch{/* Si se deniega sessionStorage, usar la referencia de memoria. */}
     try{
       history.replaceState({...history.state,myrRegreso:r},'');
       pendiente=true;
     }catch{window.MYRPersonal.olvidar(sesion.ref)}
   },true);
 }

 function recuperarFormulario(borrador){
   if(!borrador)return;
   const zona=$('#estadoRSVP'),form=$('#f');
   function completar(){
     const estado=zona.dataset.estado;
     if(!estado||estado==='consultando')return;
     observador.disconnect();
     // Una confirmación posterior, incluso desde otro dispositivo, tiene prioridad.
     if(borrador.estado==='correccion'&&estado==='recibido'&&!$('#editarRSVP').hidden&&
       borrador.recibo===$('#reciboRSVP').textContent)$('#editarRSVP').click();
     if(zona.dataset.estado!==borrador.estado||form.hidden)return;
     const campos=form.querySelectorAll('input:not([type=hidden]),textarea,details');
     if(campos.length!==borrador.campos.length)return;
     campos.forEach((el,i)=>{
       const v=borrador.campos[i];
       if(el.matches('details'))el.open=v;
       else if(el.matches('[type=checkbox],[type=radio]'))el.checked=v;
       else el.value=v;
     });
     form.dispatchEvent(new Event('change',{bubbles:true}));
   }
   const observador=new MutationObserver(completar);
   observador.observe(zona,{attributes:true,attributeFilter:['data-estado']});
   completar();
 }

 function regresar(r){
   const grupo=document.getElementById(r.grupo)||document.body;
   const enlace=grupo.querySelectorAll('a')[r.indice];
   const papel=$('#papel'),zona=$('#estadoRSVP'),agenda=$('#agendaRSVP');
   const eventos=new AbortController();
   let tarea,fin;
   const medidas=new ResizeObserver(programar);
   const cambios=new MutationObserver(programar);
   function terminar(){
     clearTimeout(fin);
     cancelAnimationFrame(tarea);
     eventos.abort();medidas.disconnect();cambios.disconnect();
     document.documentElement.classList.remove('myr-regresando');
   }
   function ajustar(){
     tarea=0;
     const api=window.__inv;
     // Mostrar el estado de la consulta enseguida, aunque tarde el comprobante.
     const destino=agenda?.contains(enlace)&&agenda.hidden?zona:enlace;
     const esperando=destino===zona&&(!zona.dataset.estado||zona.dataset.estado==='consultando');
     let y=r.y;
     if(destino?.getClientRects().length){
       const rect=destino.getBoundingClientRect();
       const top=Math.min(r.top,Math.max(0,innerHeight-rect.height-8));
       y=scrollY+rect.top-top;
     }
     y=Math.max(papel?.offsetTop||0,y);
     if(api?.lenis){
       api.lenis.start();api.lenis.resize?.();
       api.lenis.scrollTo(y,{immediate:true,force:true});
     }else window.scrollTo({top:y,behavior:'instant'});
     api?.pag?.recalcularPrevio?.();
     api?.pag?.modo();
     document.documentElement.classList.remove('myr-regresando');
     if(!fin&&!esperando)fin=setTimeout(terminar,3500);
   }
   function programar(){
     if(!tarea&&!eventos.signal.aborted)tarea=requestAnimationFrame(ajustar);
   }
   // La fuente web, el recibo y la versión sin WebGL pueden llegar después.
   for(const el of [papel,$('#story'),grupo,document.body])if(el)medidas.observe(el);
   cambios.observe(zona,{attributes:true,attributeFilter:['data-estado']});
   document.fonts?.ready.then(programar);
   window.addEventListener('resize',programar,{signal:eventos.signal});
   window.addEventListener('pagehide',terminar,{signal:eventos.signal});
   for(const tipo of ['pointerdown','touchstart','wheel','keydown']){
     window.addEventListener(tipo,terminar,{signal:eventos.signal,passive:true,capture:true});
   }
   ajustar();
 }

 async function abrir(){
   if(enCurso)return;
   enCurso=true;
   window.MYRSobre?.iniciar?.();
   titulo.textContent=ligera?'Estamos abriendo la confirmación':vuelta?'Volviendo a tu invitación…':'Estamos preparando tu invitación';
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
     if(location.hash!==fragmento)return location.reload();
     const adaptada=html.replace('^#i=([A-Za-z0-9_-]{43})$', '^#i=([A-Za-z0-9_-]{43})(?:&p=[A-Za-z0-9_-]{22}&n=[A-Za-z0-9_-]+)?$');
     const base=personal?window.MYRPersonal.formulario(adaptada,personal):formularioComun(adaptada);
     const copia=await window.MYRPersonal.prepararRegreso(enlace.hash).catch(()=>null);
     if(!activo||location.hash!==fragmento)return;
     if(vuelta&&!ligera){
       window.MYRSobre={accion:'datos',musica:vuelta.musica,tiempo:vuelta.tiempo,
         regresar:()=>regresar(vuelta)};
     }
     const tarjeta=ligera?base:window.MYRMovil(base,variante);
     window.MYRSpark=spark;
     window.MYRSobre?.terminar?.();
     document.open();
     document.addEventListener('myr:formulario',accionesDelDia,{once:true});
     if(!fragmento)window.MYRInicio=enlace.hash;
     document.write(tarjeta);document.close();
     delete window.MYRInicio;
     seguirEnlaces(window.MYRPersonal.recordar(enlace.hash),copia);
     recuperarFormulario(anterior?.borrador);
     if(vuelta&&ligera)regresar(vuelta);
     window.addEventListener('pagehide',e=>{if(!e.persisted)controller.abort()},{once:false});
   }catch(e){
     if(!activo)return;
     controller.abort();
     window.MYRSobre?.error?.(e.message==='enlace');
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
