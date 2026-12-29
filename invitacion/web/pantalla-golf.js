// Mantener la misma cancha conserva la partida, sus controles y su reloj.
// El diálogo también ocupa todo el área visible donde no existe Fullscreen
// (por ejemplo, Safari en el iPhone y algunos navegadores de mensajería).
export function instalarPantalla(raiz){
  const cancha=raiz.querySelector('.cancha'),fin=cancha.querySelector('.fin');
  const acciones=cancha.querySelector('.jf-acciones')||document.createElement('div');
  const ampliar=document.createElement('button');
  const salir=document.createElement('button'),visor=document.createElement('dialog');
  const icono=trazo=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+trazo+'"/></svg>';
  acciones.className='jf-acciones';
  ampliar.type=salir.type='button';
  ampliar.className='jf-ampliar';
  ampliar.setAttribute('aria-haspopup','dialog');
  ampliar.setAttribute('aria-label','Ampliar el juego a pantalla completa');
  ampliar.innerHTML=icono('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')+'Ampliar';
  acciones.append(ampliar);
  if(!acciones.parentNode)cancha.prepend(acciones);
  acciones.hidden=!fin.hidden;
  salir.className='jf-salir';
  salir.setAttribute('aria-label','Salir de pantalla completa');
  salir.innerHTML=icono('M5 5l14 14M19 5L5 19');
  visor.id='jf-pantalla';
  visor.setAttribute('aria-label','Golf en el castillo a pantalla completa');
  visor.setAttribute('data-lenis-prevent','');
  raiz.append(visor);
  const estilos=document.createElement('style');
  estilos.textContent=estilo;
  document.head.append(estilos);

  let reserva=null,nativa=false;
  function volverAlJuego(){
    if(reserva)return;
    const destino=cancha.querySelector(fin.hidden?'canvas':'.otra');
    destino.focus({preventScroll:true});
    const r=destino.getBoundingClientRect();
    const altoNav=document.querySelector('#papel .nav')?.offsetHeight||0;
    if(r.top<altoNav||r.bottom>innerHeight){
      // La cancha ya reserva la barra fija con scroll-margin-top.
      destino.scrollIntoView({behavior:'instant',block:fin.hidden?'start':'center'});
    }
  }
  function cerrar(){
    if(!reserva)return;
    nativa=false;
    const salida=document.fullscreenElement===cancha?document.exitFullscreen().catch(()=>{}):Promise.resolve();
    if(visor.open)visor.close();
    salir.remove();
    cancha.classList.remove('jf-grande');
    reserva.replaceWith(cancha);
    reserva=null;
    document.documentElement.classList.remove('golf-abierto');
    // Tras un giro, las secciones anteriores pueden ocupar otro alto.
    salida.then(()=>requestAnimationFrame(volverAlJuego));
  }
  ampliar.addEventListener('click',()=>{
    if(reserva||!fin.hidden)return;
    // Reservar el alto original para no desplazar el resto de la invitación.
    reserva=document.createElement('div');
    reserva.setAttribute('aria-hidden','true');
    reserva.style.height=cancha.getBoundingClientRect().height+'px';
    reserva.style.marginBlock=getComputedStyle(cancha).marginBlock;
    cancha.before(reserva);
    document.documentElement.classList.add('golf-abierto');
    cancha.classList.add('jf-grande');
    cancha.prepend(salir);
    visor.append(cancha);
    visor.showModal();
    salir.focus({preventScroll:true});
    if(document.fullscreenEnabled&&cancha.requestFullscreen){
      cancha.requestFullscreen({navigationUI:'hide'}).catch(()=>{/* El diálogo sigue disponible. */});
    }
  });
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===cancha)nativa=true;
    else if(nativa)cerrar();
  });
  salir.addEventListener('click',cerrar);
  visor.addEventListener('cancel',e=>{e.preventDefault();cerrar()});
  visor.addEventListener('close',()=>{if(!visor.open)cerrar()});
  new MutationObserver(()=>{
    acciones.hidden=!fin.hidden;
    if(!fin.hidden)cerrar();
  }).observe(fin,{attributes:true,attributeFilter:['hidden']});
}

const estilo=`
  /* La versión corta usa una barra de 70px y no define --nav-alto. */
  #juego .cancha:not(.jf-grande) canvas{scroll-margin-top:calc(var(--nav-alto,70px) + 10px)}
  @media(orientation:landscape){
    #juego .cancha:not(.jf-grande) canvas{width:min(100%,calc((100dvh - var(--nav-alto,70px) - 20px) * .5625))}
  }
  #juego .jf-acciones[hidden],#juego .jf-grande .jf-acciones{display:none}
  #juego .jf-ampliar,#juego .jf-salir{
    display:inline-flex;align-items:center;justify-content:center;gap:6px;
    background:none;cursor:pointer;color:#22386a;font:650 14px/1.2 Figtree,system-ui,sans-serif;
    border:0;border-radius:10px;padding:0 6px;min-height:44px;touch-action:manipulation
  }
  #juego .jf-ampliar{margin-left:auto}
  #juego .jf-ampliar:hover{background:#2338670c}
  #juego .jf-ampliar:focus-visible,#juego .jf-salir:focus-visible{outline:2px solid #a86c14;outline-offset:-2px}
  html.golf-abierto,html.golf-abierto body{overflow:hidden;overscroll-behavior:none}
  #jf-pantalla[open]{
    position:fixed;inset:0;margin:0;padding:0;border:0;max-width:none;max-height:none;
    width:100%;height:100vh;height:100dvh;overflow:hidden;background:#101b34
  }
  #jf-pantalla::backdrop{background:#101b34}
  #juego .cancha.jf-grande{
    --sup:env(safe-area-inset-top,0px);--inf:env(safe-area-inset-bottom,0px);
    --izq:env(safe-area-inset-left,0px);--der:env(safe-area-inset-right,0px);
    --alto:calc(100dvh - var(--sup) - var(--inf));
    --ancho:calc(100vw - var(--izq) - var(--der));
    --tablero:min(var(--ancho),calc((var(--alto) - 108px) * .5625));
    width:100%;height:100%;max-width:none;max-height:none;position:relative;box-sizing:border-box;
    margin:0;border:0;border-radius:0;padding:var(--sup) var(--der) var(--inf) var(--izq);
    background:radial-gradient(ellipse at center,#243e68,#111f3a 68%,#0c162b);color:#fff9ed;
    display:grid;grid-template:52px minmax(0,1fr) 56px / minmax(0,1fr);
    justify-items:center;align-items:center;overflow:hidden;overscroll-behavior:none
  }
  #juego .jf-grande .jf-salir{
    position:absolute;z-index:2;top:calc(var(--sup) + 4px);right:calc(var(--der) + 5px);
    width:44px;height:44px;min-width:44px;padding:0;color:#fff9ed;border-radius:50%
  }
  #juego .jf-salir svg{width:25px;height:25px}
  #juego .jf-grande .jf-salir:is(:hover,:active){background:#ffffff1f}
  #juego .jf-grande .marcador{
    grid-row:1;width:min(100%,480px);padding:0 56px 0 16px;box-sizing:border-box;
    justify-content:space-between;align-items:center
  }
  #juego .jf-grande .marcador b{font-size:20px}
  #juego .jf-grande .marcador small{font-size:10px}
  #juego .jf-grande .marcador :is(b,small){color:#fff9ed}
  #juego .jf-grande .marcador .jf-record :is(b,small){color:#f9d99b}
  #juego .jf-grande canvas{
    grid-row:2;width:var(--tablero);height:auto;aspect-ratio:9/16;border-radius:9px;
    margin:0;scroll-margin:0;box-shadow:0 6px 28px #0003
  }
  #juego .jf-grande .jf-barra{
    grid-row:3;display:flex;gap:10px;padding:0 10px;margin:0;
    width:min(100%,420px);box-sizing:border-box
  }
  #juego .jf-grande .jf-b{flex:1;min-height:44px;color:#fff9ed;border:1px solid #fff9ed80;font-size:15px}
  #juego .jf-grande .jf-b[aria-pressed=true]{background:#fff9ed;color:#182a52}
  #juego .jf-grande .msg{position:absolute;overflow:hidden;clip-path:inset(50%);width:1px;height:1px;min-height:0;margin:0}
  @media (orientation:landscape){
    #juego .cancha.jf-grande{
      --tablero:min(calc(var(--ancho) - 238px),calc((var(--alto) - 8px) * .5625));
      grid-template: minmax(0,1fr) / 1fr var(--tablero) 1fr
    }
    #juego .jf-grande .marcador{grid-area:1/1;flex-direction:column;gap:clamp(12px,5vh,36px);padding:0}
    #juego .jf-grande .marcador span,#juego .jf-grande .marcador span:last-child{text-align:center;gap:4px}
    #juego .jf-grande .marcador small{font-size:clamp(10px,1.5vw,14px)}
    #juego .jf-grande .marcador b{font-size:clamp(18px,3.2vw,32px)}
    #juego .jf-grande canvas{grid-area:1/2}
    #juego .jf-grande .jf-barra{grid-area:1/3;flex-direction:column;max-width:190px;padding:0 6px}
  }
`;
