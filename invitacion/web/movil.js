(() => {
 'use strict';
 // El sobre del HTML inicial recibe los toques que lleguen antes de la
 // sesión. Entre document.open y la inicialización de Three también puede
 // llegar un gesto, por eso el puente se instala al principio del documento.
 function puente(){
   const estado=window.MYRSobre;
   if(!estado)return;
   if(estado.regresar)document.documentElement.classList.add('myr-regresando');
   function guardar(e){
     const boton=e.target.closest?.('#musicaFondo,#lacre,#solo,#env');
     if(!boton)return;
     e.stopImmediatePropagation();
     if(boton.id==='musicaFondo'){
       estado.musica=!estado.musica;
       boton.setAttribute('aria-pressed',String(estado.musica));
       boton.querySelector('span').textContent=estado.musica?'Con música':'Sin música';
     }else estado.accion=boton.id==='solo'?'datos':'abrir';
   }
   document.addEventListener('click',guardar,true);
   estado.entregar=()=>document.removeEventListener('click',guardar,true);
   // Siempre dejar acceso al formulario si un visor no puede iniciar el módulo.
   const ver=setTimeout(()=>{
     if(estado.listo)return;
     const b=document.querySelector('#solo');
     if(!b)return;
     document.documentElement.classList.remove('myr-regresando');
     b.textContent='Confirmar sin fotos';
     estado.entregar();
     b.addEventListener('click',()=>window.MYRSpark.simple(),{once:true});
   },9500);
   estado.finalizar=()=>{
     estado.listo=true;
     clearTimeout(ver);
     estado.entregar();
   };
 }
 // Se inyecta en el módulo de la tarjeta, sin dependencias externas.
 function conectarMusica(){
   const estado=window.MYRSobre,mando=document.querySelector('#musicaFondo');
   const original=document.querySelector('#pistaFondo'),medio=original.dataset.medio;
   const pista=estado?.pista||original;
   if(pista!==original){
     pista.pause();
     const url=pista.src;
     pista.removeAttribute('src');
     if(url.startsWith('blob:'))URL.revokeObjectURL(url);
     pista.id=original.id;pista.loop=true;pista.hidden=true;pista.preload='none';
     original.replaceWith(pista);
     delete estado.pista;
   }
   const modal=document.querySelector('#dcv'),video=modal.querySelector('video');
   let elegida=estado?.musica!==false,iniciada=false,juego=false,fuera=false,intento=0,cargando=null;
   try{pista.volume=.35}catch{}
   const pausa=()=>juego||fuera||document.hidden||
     (modal.open&&!video.paused&&!video.ended&&!video.muted&&video.volume>0);
   function pintar(){
     const espera=elegida&&iniciada&&(pausa()||!pista.hasAttribute('src'));
     mando.classList.toggle('en-espera',espera);
     mando.setAttribute('aria-pressed',String(elegida));
     mando.querySelector('span').textContent=elegida?'Con música':'Sin música';
     mando.title=!elegida?'Activar música':espera?'Música en espera · Desactivar':'Silenciar música';
   }
   function fuente(){
     if(!cargando)cargando=window.MYRSpark.archivo(medio,1).then(url=>{
       pista.src=url;
       if(estado?.tiempo>0)pista.currentTime=estado.tiempo;
     })
        .catch(e=>{cargando=null;throw e});
     return cargando;
   }
   async function sincronizar(){
     const turno=++intento;
     pintar();
     if(!iniciada||!elegida||pausa()){if(!pista.paused)pista.pause();return}
     if(!pista.paused)return;
     try{
       if(!pista.hasAttribute('src'))await fuente();
       if(turno!==intento||!elegida||pausa())return;
       if(pista.error)pista.load();
       await pista.play();
     }catch{
       if(turno===intento&&pista.paused&&!pausa())elegida=false;
     }
     pintar();
   }
   mando.addEventListener('click',()=>{elegida=!elegida;sincronizar()});
   // El gesto inicial puede dejar un pause encolado del fragmento mudo.
   // Solo una interrupción de la pista ya iniciada debe apagar el mando.
   let reproduciendo=false;
   pista.addEventListener('playing',()=>{reproduciendo=true;pintar()});
   pista.addEventListener('pause',()=>{
     if(!reproduciendo)return;
     reproduciendo=false;
     if(pista.paused&&iniciada&&elegida&&!pausa()){elegida=false;pintar()}
   });
   for(const t of ['play','pause','ended','volumechange','error'])video.addEventListener(t,sincronizar);
   modal.addEventListener('close',sincronizar);
   document.addEventListener('musica-minigolf',e=>{juego=e.detail;sincronizar()});
   document.addEventListener('visibilitychange',sincronizar);
   addEventListener('pagehide',()=>{fuera=true;sincronizar()});
   addEventListener('pageshow',()=>{fuera=false;sincronizar()});
   pintar();
   if(elegida&&!navigator.connection?.saveData)fuente().catch(()=>{});
   return ()=>{iniciada=true;document.body.insertBefore(mando,document.querySelector('#sobre'));sincronizar()};
 }
 function videoEscena(g){
   const v=g.el.querySelector('video'),b=g.el.querySelector('.play-v');
   let pendiente;
   v.muted=v.defaultMuted=true;
   g.video=v;
   function preparar(){
     if(!v.hasAttribute('poster'))window.MYRSpark.archivo(v.dataset.tapa,0).then(u=>{v.poster=u}).catch(()=>{});
     if(!pendiente)pendiente=window.MYRSpark.archivo(v.dataset.peli,1).then(url=>{v.src=url})
       .catch(e=>{pendiente=null;throw e});
     return pendiente;
   }
   g.anticipar=()=>preparar().catch(()=>{});
   async function iniciar(){
     if(!g.on||document.hidden)return;
     b.hidden=true;
     try{
       if(!v.hasAttribute('src'))await preparar();
       if(!g.on||document.hidden)return;
       await v.play();
     }catch{if(g.on&&v.paused)b.hidden=false}
   }
   b.addEventListener('click',iniciar);
   v.addEventListener('playing',()=>b.hidden=true);
   v.addEventListener('pause',()=>{if(g.on&&!v.ended&&!document.hidden)b.hidden=false});
   v.addEventListener('ended',()=>{
     if(g.on&&!quieto&&!document.hidden&&!PAG.anim&&PAG.idx()===0)PAG.ir(1);
     else if(g.on)b.hidden=false;
   });
   document.addEventListener('visibilitychange',()=>{
     if(!g.on)return;
     if(document.hidden){g.reanudar=!v.paused;v.pause()}
     else if(g.reanudar){g.reanudar=false;iniciar()}
     else if(v.paused)b.hidden=false;
   });
   g.ver=()=>{
     if(v.hasAttribute('src'))try{v.currentTime=0}catch{}
     if(quieto){g.anticipar();b.hidden=false}else iniciar();
   };
   g.salir=()=>{g.reanudar=false;v.pause();b.hidden=true};
 }

 const estiloCierre=`<style id="myr-vidrio">
/* La misma foto que la postal «parque». La capa de color solo está en la interfaz. */
#textos .tx.portada.cierre{
 --crema:#fff9ec;--oro:#ead6a7;
 --u: min(1vw, .52svh, 6px);
 --lado:clamp(58px,calc(var(--u) * 20),107px);
 --inicio:max(calc(env(safe-area-inset-top,0px) + 10px), min(6.5svh, 13.5vw));
 position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;padding:0;margin:0;display:flex;
 flex-direction:column;align-items:center;justify-content:flex-start;text-align:center;
 isolation:isolate;overflow:hidden;color:var(--crema);line-height:1.1;
 background:#15281f;text-shadow:0 2px 14px #06140dc7, 0 1px 2px #0f1e1466;
}
#textos .tx.portada.cierre>.arboleda{
 z-index:-2;position:absolute;inset:0;animation:none;overflow:hidden;
 background:var(--foto) center top/cover no-repeat;
}
#textos .cierre>.arboleda:before{
 content:"";position:absolute;inset:max(0px,100% - 173vw) 0 0;
 background:var(--foto) 38% 58% /cover no-repeat;
 -webkit-mask-image:linear-gradient(transparent,#000 22%);mask-image:linear-gradient(transparent,#000 22%);
}
#textos .cierre>.arboleda:after{
 content:"";position:absolute;inset:0;
 background:linear-gradient(180deg,rgba(9,24,18,.75),rgba(12,26,21,.59) 21%,rgba(12,24,20,.48) 33%,rgba(7,22,15,0) 50%,transparent 82%,rgba(12,17,15,.35));
}
#textos .tx.portada.cierre .logo{margin:var(--inicio) 0 0;width:calc(var(--u) * 69);color:var(--crema);filter:drop-shadow(0 2px 10px #0d261c77)}
#textos .tx.portada.cierre .logo svg{display:block;width:100%;height:auto}
#textos .tx.portada.cierre .script{
 margin:calc(2.8 * var(--u)) 0 0;display:flex;align-items:center;justify-content:center;
 font:italic 500 clamp(21px, calc(var(--u)*6.3), 36px)/1.1 Georgia,serif;
 gap:.5em
}
#textos .tx.portada.cierre .script:before,#textos .tx.portada.cierre .script:after{content:"";width:1.65em;height:1px;background:linear-gradient(90deg, transparent, var(--oro))}
#textos .tx.portada.cierre .script:after{transform:rotate(180deg)}
#textos .tx.portada.cierre .dia{margin:calc(var(--u)*3.3) 0 0;letter-spacing:.002em;font:normal 500 clamp(15px,calc(var(--u)*4.7),27px)/1.17 Georgia,serif}
#textos .tx.portada.cierre .lugar-boda{margin:calc(1.7 * var(--u)) 0 0;font:600 clamp(11px,calc(var(--u)*3.1),18px)/1.22 system-ui,sans-serif;letter-spacing:.045em}
#textos .tx.portada.cierre .cuenta{
 display:flex;flex-direction:row;justify-content:center;align-items:center;
 gap:calc(var(--lado) * .145);margin:calc(var(--u)*5) 0 0;
 padding:0;text-shadow:none;line-height:1;white-space:nowrap
}
#textos .tx.portada.cierre .cuenta div{
 box-sizing:border-box;display:grid;grid-auto-flow:row;place-content:center;align-items:center;justify-items:center;
 position:relative;isolation:isolate;gap:calc(var(--lado)*.077);
 width:var(--lado);height:var(--lado);padding:0 0 calc(.051 * var(--lado));text-align:center;
}
#textos .tx.portada.cierre .cuenta div+div:before{content:none}
#textos .tx.portada.cierre .cuenta b{font:normal 400 calc(var(--lado)*.5)/.96 "Times New Roman",serif;font-variant-numeric:lining-nums tabular-nums;letter-spacing:-.035em;padding:0 .027em 0 0}
#textos .tx.portada.cierre .cuenta span{display:block;white-space:nowrap;text-transform:uppercase;opacity:1;
 font:700 clamp(9px,calc(var(--lado)*.126),13px)/1 system-ui,sans-serif;letter-spacing:.14em;padding-left:.14em}
/* Ocultar la capa de contraste inferior de la antigua foto en el banco. */
#textos:has(.cierre.on) #scrimBot{opacity:0}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){
 #textos .tx.portada.cierre .cuenta{background-color:#102117c9!important}
}
/* Cuenta regresiva sobre vidrio */
#textos .tx.portada.cierre .cuenta{
 gap:0;border-radius:calc(var(--lado)*.21);border:1px solid #fff7df99;
 background:linear-gradient(155deg,#edf0da30,#13241fc4);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
 box-shadow:0 6px 24px #0b161533,inset 0 1px #fffcf02a;color:#fffdf4;
 text-shadow:0 1px 6px #0c140e4a;
}
#textos .tx.portada.cierre .cuenta div{width:calc(1.19 * var(--lado));height:calc(var(--lado)*1.02);gap:calc(var(--lado)*.069)}
#textos .tx.portada.cierre .cuenta div+div:before{content:"";position:absolute;inset:22% auto 22% 0;width:1px;height:auto;background:#f4e5bd99}
#textos .tx.portada.cierre .cuenta b{font-size:calc(.535 * var(--lado))}
#textos .tx.portada.cierre .cuenta span{color:#fff4d7}
@media (max-aspect-ratio:1/1) and (min-aspect-ratio:13/25){
 #textos .tx.portada.cierre{--u:min(.49svh,6px);--inicio:max(3.5svh,env(safe-area-inset-top,0px))}
 #textos .cierre>.arboleda:before{background-position:38% 20%}
 #textos .tx.portada.cierre .cuenta{margin-top:calc(var(--u)*3.6)}
}
@media (max-aspect-ratio:1/1) and (max-height:630px){
 #textos .tx.portada.cierre{--inicio:max(2.2svh,env(safe-area-inset-top,0px))}
 #textos .tx.portada.cierre .script{font-size:19px;margin-top:6px}
 #textos .tx.portada.cierre .lugar-boda{margin-top:3px}
 #textos .tx.portada.cierre .dia{font-size:15px;margin-top:7px}
 #textos .tx.portada.cierre .cuenta{margin-top:11px}
}
@media (min-aspect-ratio:1/1){
 #textos .tx.portada.cierre{--u:min(.85svh,.64vw,7px);--lado:clamp(42px,calc(var(--u)*18),112px);--inicio:0px;
  box-sizing:border-box;justify-content:center;padding:0 49% max(7svh,36px) 0}
 #textos .tx.portada.cierre>.arboleda{background:#172f25}
 #textos .cierre>.arboleda:before{inset:0 0 0 auto;width:min(62vw,143svh);background-position:center 60%;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 19%);mask-image:linear-gradient(90deg,transparent,#000 19%)}
 #textos .cierre>.arboleda:after{background:linear-gradient(90deg,#0b1d16b8,transparent 56%),linear-gradient(transparent 82%,#07171440)}
 #textos .tx.portada.cierre .script{font-size:clamp(16px,calc(5 * var(--u)),34px);margin-top:calc(2.5 * var(--u))}
 #textos .tx.portada.cierre .dia{font-size:clamp(13px,calc(3.55 * var(--u)),25px)}
 #textos .tx.portada.cierre .lugar-boda{font-size:clamp(10px,calc(2.5 * var(--u)),17px)}
 #textos .tx.portada.cierre .cuenta span{font-size:clamp(7px,calc(var(--lado)*.12),14px)}
}
@media (orientation:landscape) and (max-height:475px){
 #textos .tx.portada.cierre{padding-bottom:49px}
}

@media (min-aspect-ratio:4/5) and (max-aspect-ratio:999/1000){
 #textos .cierre>.arboleda:before{background-position:40% 43%}
}
@media (max-aspect-ratio:12/25) and (min-height:750px){
 #textos .tx.portada.cierre .cuenta{margin-top:calc(var(--u)*6)}
}

html.en-historia,html.en-historia body{overflow-anchor:none}
</style>`;
 function instalarCierre(){
 const g=GUION.find(g=>g.id==='duna');
 const el=g.el;
 el.dataset.estilo='2';
 el.classList.add('cierre');
 const im=document.createElement('div');
 im.className='arboleda';
 im.setAttribute('role','img');
 im.setAttribute('aria-label','Mili y Rorro de la mano en el parque');
 el.prepend(im);
 const poster=document.querySelector('.ft img[data-toma="parque"]');
 let pendiente;
 g.traer=()=>{
  if(pendiente)return pendiente;
  pendiente=window.MYRSpark.archivo(FOTOS_VIAJE.parque,0)
   .catch(()=>window.MYRSpark.archivo(poster.dataset.foto,1))
   .then(url=>im.style.setProperty('--foto','url("'+url+'")'))
   .catch(()=>{pendiente=null});
  return pendiente;
 };
 // Si al precargar no había conexión, permitir recuperar la foto en la misma escena.
 addEventListener('online',()=>{if(g.on)g.traer()});
}

 function cuentaCierre(){
   const d=$('#cd-d'),h=$('#cd-h'),m=$('#cd-m');
   if(!d||!h||!m)return;
   const minutos=Math.max(0,Math.floor((BODA-new Date())/60000));
   if(cuentaCierre.ultimo===minutos)return;
   cuentaCierre.ultimo=minutos;
   const dias=Math.floor(minutos/1440),horas=Math.floor(minutos/60)%24;
   d.textContent=String(dias);
   h.textContent=String(horas).padStart(2,'0');
   m.textContent=String(minutos%60).padStart(2,'0');
   d.nextElementSibling.textContent=dias===1?'día':'días';
   h.nextElementSibling.textContent=horas===1?'hora':'horas';
 }
 function adaptar(html,variante){
   const larga=variante==='viajes';
   let h=window.MYRGaleria(window.MYRFluidez(html),variante);
   function cambiar(patron,s){
     const nuevo=h.replace(patron,()=>s);
     if(nuevo===h)throw Error('integridad');
     h=nuevo;
   }
   // Reutilizar el mismo fondo en la segunda etapa, sin pedir recursos ni reiniciar el movimiento.
   const fondo=document.querySelector('#inicioMyr .sobre-fondo');
   if(fondo?.querySelector('.castillo') && window.MYRSobre){
     const torres=fondo.querySelector('.torres');
     const tiempo=torres?.getAnimations?.()[0]?.currentTime;
     if(Number.isFinite(tiempo))torres.style.setProperty('--fase',-tiempo+'ms');
     window.MYRSobre.paisaje=fondo;
     h=h.replace(/\.sobre-fondo svg(?:\+svg)?\{[^}]*\}/g,'');
     h=h.replace(/<div class="sobre-fondo" aria-hidden="true">[\s\S]*?<\/div>/,()=>'<script>document.currentScript.replaceWith(window.MYRSobre.paisaje);delete window.MYRSobre.paisaje;</script>');
   }
   cambiar('<head>','<head><style>html.myr-regresando body{opacity:0}html.myr-regresando{background:#fffaf1}</style><script>('+puente.toString()+')();</script>');
   // Omitir el desplazamiento animado a la primera sección al regresar de otra app.
   cambiar('if (saltar) irDatos(); else lacre.blur();',`
     if(saltar&&window.MYRSobre?.regresar){
       ${larga?'destinoHistoria=N;':''}
       papel.inert=false;
       window.MYRSobre.regresar();
       delete window.MYRSobre.regresar;
     }else if(saltar)irDatos();else lacre.blur();`);
   const medidasSobre=document.getElementById('myr-medidas-sobre');
   if(medidasSobre)cambiar('</head>',medidasSobre.outerHTML+'</head>');
   cambiar('</head>', '<style>.env{animation:none!important}#sobre .lacre,#sobre button{touch-action:manipulation}#sobre .sobre-tit small{white-space:nowrap;column-gap:clamp(6px,3svh,14px)} @media(max-width:760px){input:not([type=radio]):not([type=checkbox]),textarea,select{font-size:16px!important}}</style></head>');
   h=h.replace(/<link rel="artifact-thumbnail"[^>]*>/,'')
      .replace(/<meta property="og:image" content="myr-m-\d+">/,'<meta property="og:image" content="https://casamiento-mili-y-rorro.web.app/portada.jpg">')
      .replace(/(<audio id="pistaFondo"[^>]*?)src="(myr-m-\d+)"/,'$1data-medio="$2"');
   cambiar(/const iniciarMusica = \(\(\) => \{[\s\S]*?\}\)\(\);(?=\s*function abrir\(saltar\))/,'const iniciarMusica=('+conectarMusica.toString()+')();');
   cambiar('function tex(url, mip = true){','async function tex(url, mip = true){\n  url=await window.MYRSpark.archivo(url,1);');
   if(larga){
     // Mantener la escena al girar el teléfono. El scroll anterior corresponde al alto viejo.
     cambiar('return {ir, irY, paso, modo, idx, LOG,', 'return {ir, irY, paso, modo, idx, LOG, recalcularPrevio(){yPrev=yA()},');
     cambiar('if(abierto)PAG.modo();', 'if(abierto){PAG.recalcularPrevio();PAG.modo()}');
     cambiar('enPapel = papelTop && y > papelTop - VH;', 'enPapel = papelTop && y >= papelTop - 2;');
     cambiar('</head>',estiloCierre+'</head>');
     cambiar("{id:'duna', len:1.4,","{id:'duna', dom:true, len:1.4,");
     cambiar('const BODA = new Date(', '('+instalarCierre.toString()+')();\nconst BODA = new Date(');
     cambiar(/function cuenta\(\)\{ const d = \$\('#cd-d'\);[\s\S]*?(?=\s*function sinWebGL\(\))/,cuentaCierre.toString().replace('function cuentaCierre()', 'function cuenta()').replaceAll('cuentaCierre.','cuenta.'));
     cambiar('A cualquier lado, <i>si vamos juntos.</i>', 'A una buena comida <i>siempre se le dice que sí.</i>');
     cambiar('(y si hay algo rico para comer, mejor)', '(aunque haya que viajar hasta Fátima, por ejemplo...)');
     cambiar('aria-label="Juntos de viaje"', 'aria-label="Segunda regla de viaje"');
     cambiar('</head>',`<style id="myr-cena">
       #textos .tx.cine.escapada[data-toma="loop"] .grande{max-width:11.5em;font-size:clamp(21px,min(7.4vw,4svh),43px)}
       #textos .tx.cine.escapada[data-toma="loop"] .grande i{display:block;text-wrap:balance}
       #textos .tx.cine.escapada[data-toma="loop"] .chica{display:block;max-width:15em;text-wrap:balance}
       @media (min-aspect-ratio:114/100){
         #textos .tx.cine.escapada[data-toma="loop"] .grande{font-size:min(3.8vw,6.4svh,68px)}
       }
     </style></head>`);
     cambiar('<video src="'+"'+archivo+'"+'" poster="','<video data-peli="'+"'+archivo+'"+'" data-tapa="');
     cambiar(/function prepararVideo\(g\)\{[\s\S]*?(?=GUION\.filter\(g=>g\.el\.querySelector\('video'\)\))/, 'const prepararVideo='+videoEscena.toString()+';\n');
     cambiar('if (renderer) esc3[1].cargar();',`
     const salta=window.MYRSobre?.accion==='datos';
     if(!salta&&!navigator.connection?.saveData)GUION[0].anticipar();
     if(!salta&&renderer&&!navigator.connection?.saveData)esc3[1].cargar();`);
     cambiar('if(g.ver)g.ver();',`if(g.ver)g.ver();
       g.traer?.();
       if(!navigator.connection?.saveData){
         GUION[i+1]?.anticipar?.();
         GUION[i+1]?.traer?.();
       }`);
     cambiar('const peli=GUION[0].video;peli.muted=true;',`GUION[0].anticipar();
     const peli=GUION[0].video;peli.muted=true;`);
     cambiar('try{peli.play().then(',`if(peli.hasAttribute('src'))try{peli.play().then(`);
     // La alternativa sin WebGL también resuelve solo la escena actual y la próxima.
     cambiar('paisaje.src=v.bg; pareja.src=v.cut;',`
       const version=g.version=(g.version||0)+1;
       Promise.all([v.bg,v.cut].map(x=>window.MYRSpark.archivo(x,1))).then(([bg,cut])=>{
         if(g.version===version){paisaje.src=bg;pareja.src=cut}
       }).catch(()=>{});`);
     cambiar("componer();addEventListener('resize',componer);return;",`
       g.traer=componer;
       if(g.on||i===1&&window.MYRSobre?.accion!=='datos'&&!navigator.connection?.saveData)componer();
       addEventListener('resize',()=>{if(g.on)componer()});return;`);
     cambiar('im.src=FOTOS_VIAJE[g.plano.nombre];',`
       g.traer=()=>{if(!im.hasAttribute('src'))window.MYRSpark.archivo(FOTOS_VIAJE[g.plano.nombre],1).then(u=>im.src=u).catch(()=>{})};
       if(g.on)g.traer();`);
   }else{
     cambiar('id="vProp" src="myr-m-38" poster="myr-m-39"', 'id="vProp" data-peli="myr-m-38" data-tapa="myr-m-39"');
     cambiar(/function tocarProp\(\)[^\n]+\s*playProp\.addEventListener\('click',[^\n]+/,`
       let pendienteProp;
       function prepararProp(){
         if(!pendienteProp){
           window.MYRSpark.archivo(vProp.dataset.tapa,1).then(u=>vProp.poster=u).catch(()=>{});
           pendienteProp=window.MYRSpark.archivo(vProp.dataset.peli,2).then(u=>vProp.src=u)
            .catch(e=>{pendienteProp=null;throw e});
         }
         return pendienteProp;
       }
       async function tocarProp(){
         playProp.hidden=true;
         try{
           if(!vProp.hasAttribute('src'))await prepararProp();
           if(vProp.closest('.tx')?.classList.contains('on'))await vProp.play();
         }catch{playProp.hidden=false}
       }
       playProp.addEventListener('click',tocarProp);
       if(!navigator.connection?.saveData&&window.MYRSobre?.accion!=='datos')prepararProp().catch(()=>{});`);
     cambiar("v.className = 'vivo-v'; v.src = src;",`v.className='vivo-v';
       window.MYRSpark.archivo(src,2).then(u=>{if(v.isConnected)v.src=u}).catch(()=>{});`);
     cambiar('<figure><img src="myr-m-44"','<figure><img data-tapa="myr-m-44"');
     cambiar('story.replaceWith(w);',`story.replaceWith(w);
       window.MYRSpark.archivo('myr-m-44',1).then(url=>w.querySelectorAll('figure>img[data-tapa]').forEach(im=>im.src=url)).catch(()=>{});
       prepararProp().catch(()=>{});`);
   }
   cambiar(/\}\s*<\/script>\s*<\/body>\s*<\/html>\s*$/,`
     const gestoInicial=window.MYRSobre;
     gestoInicial?.finalizar?.();
     if(gestoInicial?.accion)document.getElementById(gestoInicial.accion==='datos'?'solo':'lacre').click();
   }
   </script></body></html>`);
   if(/(?:\s(?:src|poster|href)="|import\(')myr-m-\d+/.test(h))throw Error('integridad');
   return h;
 }
 window.MYRMovil=adaptar;
})();
