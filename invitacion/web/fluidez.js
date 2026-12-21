// Ajustes sobre las dos plantillas de historia, antes de ejecutar sus módulos.
// El formulario liviano y la portada pública no necesitan el visor 3D.
(() => {
 'use strict';
 const estilos = `<style id="myr-fluidez">
 .seguir:not(.on) svg,.ico.pausado *{animation-play-state:paused!important}
 .puntos button,.seguir,.ir,.nav a{touch-action:manipulation}
 #papel .nav{overscroll-behavior-x:contain}
 @media (pointer:coarse),(max-width:760px){
   #puntos{right:max(0px,env(safe-area-inset-right))}
   #puntos button{width:44px;height:clamp(24px,5.6svh,44px)}
   #ir{right:max(14px,env(safe-area-inset-right));min-height:44px}
   #seguir{min-height:44px}
   #papel .nav,#ir,#seguir,.tx.propuesta{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
   #textos .tx .w{filter:none;transition-property:opacity,transform}
 }
 @media (prefers-reduced-motion:reduce){
   html,#papel .nav{scroll-behavior:auto!important}
 }
 </style>`;

 // Detener los cuadros fuera de la historia. Los clics, la navegación,
 // el regreso desde otra app y un cambio de tamaño vuelven a despertarla.
 const bucle = `
let solicitud3D=0,previo3D=-Infinity,ultimaY3D=-1,estabaEnHistoria=true;
function despertar3D(){
  if(!solicitud3D&&!document.hidden)solicitud3D=requestAnimationFrame(frame);
}
function reiniciar3D(){
  previo3D=-Infinity;
  if(document.hidden){
    if(solicitud3D)cancelAnimationFrame(solicitud3D);
    solicitud3D=0;
  }else despertar3D();
}
document.addEventListener('visibilitychange',reiniciar3D);
addEventListener('pageshow',reiniciar3D);
document.addEventListener('click',despertar3D,{capture:true,passive:true});
addEventListener('scroll',()=>{
  if(estabaEnHistoria||scrollY<=papelTop||PAG.anim)despertar3D();
},{passive:true});
function frame(now){
  solicitud3D=0;
  if(!abierto||document.hidden)return;
  if(lenis)lenis.raf(now);
  const posicion=lenis?lenis.scroll:scrollY;
  const y=Math.abs(posicion-papelTop)<.8?papelTop:posicion;
  const historia=y<papelTop;
  // Lenis requiere su reloj en escritorio. En el celular el scroll es nativo.
  if(historia||PAG.anim||lenis)despertar3D();
  const entregando=!historia&&papel.inert&&!PAG.anim;
  if(!historia&&!estabaEnHistoria&&!PAG.anim&&!entregando)return;
  estabaEnHistoria=historia;
  // Mantener la respuesta al gesto y moderar solo la animación ambiental.
  const intervalo=quieto?200:isMobile?1000/30:1000/60;
  if(!entregando&&y===ultimaY3D&&!PAG.anim&&now-previo3D<intervalo-1.5)return;
  ultimaY3D=y;
  previo3D=now;`;

 // El listener cancelable solo existe en el recorrido y el borde de regreso.
 // En el resto de la página el compositor puede avanzar sin esperar a JS.
 const gestos = `
  let frenoActivo=false;
  function frenoHistoria(e){
    if(ty0==null)return;
    if(e.touches.length!==1||window.visualViewport?.scale>1.01){ty0=null;return}
    const dy=e.touches[0].clientY-ty0;
    const dx=e.touches[0].clientX-tx0;
    if(enHist()||anim||(enBorde()&&dy>0&&Math.abs(dy)>Math.abs(dx))){
      bloqTouch=true;
      if(e.cancelable)e.preventDefault();
    }
  }
  function ajustarFreno(){
    const necesario=abierto&&(anim||yA()<=papelTop+3);
    if(necesario===frenoActivo)return;
    frenoActivo=necesario;
    if(necesario)addEventListener('touchmove',frenoHistoria,{passive:false});
    else removeEventListener('touchmove',frenoHistoria);
  }
  addEventListener('touchcancel',()=>{ty0=null;bloqTouch=false;tmx=tmy=0},{passive:true});`;

 // Componer un único cambio de tamaño por cuadro. El teclado no cambia la
 // altura de los capítulos ni la posición del contenido bajo el formulario.
 const reajuste = `
let ajustePendiente=0;
function solicitarAjuste(){
  if(ajustePendiente)return;
  ajustePendiente=requestAnimationFrame(()=>{
    ajustePendiente=0;
    if(isMobile&&innerWidth===VW&&papelTop&&
       (window.visualViewport?.scale>1.01||document.activeElement?.matches('input,select,textarea,[contenteditable]')))return;
    tam();
    reiniciar3D();
    if(abierto)PAG.modo();
  });
}
addEventListener('resize',solicitarAjuste,{passive:true});`;

 window.MYRFluidez = html => {
   const viajes=html.includes('function pasarA(i,now)');
   if(html.includes('id="myr-fluidez"')||!html.includes('const PAG = (() => {')||
      (!viajes&&!html.includes('let SNAPS = [];')))return html;
   const inicio=/function frame\(now\)\{\s*requestAnimationFrame\(frame\);\s*if \(lenis\) lenis.raf\(now\);\s*const y = lenis \? lenis.scroll : scrollY;/;
   const tacto=/addEventListener\('touchmove', e => \{\s*if \(ty0 == null\) return;[\s\S]*?\}, \{passive:false\}\);/;
   if(!inicio.test(html)||!tacto.test(html))return html;
   html=html.replace('</head>',estilos+'\n</head>')
    .replace("powerPreference:'high-performance'","powerPreference:isMobile?'default':'high-performance'")
    .replace('const DPR = Math.min(devicePixelRatio || 1, isMobile ? 1.5 : 2);',`
const sencillo=isMobile&&((navigator.deviceMemory||8)<=3||(navigator.hardwareConcurrency||8)<=4);
const DPR=Math.min(devicePixelRatio||1,isMobile?
  Math.min(sencillo?1.1:1.4,Math.sqrt((sencillo?460000:700000)/Math.max(1,VW*VH))):2);`)
    .replace("addEventListener('resize', tam);",reajuste)
    .replace(inicio,bucle)
    .replace(/precargar\(\);\s*requestAnimationFrame\(frame\);/,'precargar();\ndespertar3D();')
    .replace(tacto,gestos)
    .replace('function modo(){ if (anim) return;', 'function modo(){ ajustarFreno(); if(abierto)despertar3D(); if (anim) return;')
    .replace('const y = yA(), antes = yPrev;', 'ajustarFreno(); const y = yA(), antes = yPrev;')
    .replace('if (e.touches.length !== 1 || libre(e.target))', 'if (e.touches.length !== 1 || !frenoActivo || libre(e.target))')
    .replace('if (libre(e.target)) return;', 'if (libre(e.target)||e.ctrlKey||e.metaKey) return;')
    .replace('function marcar(k){','let marcaK,marcaH; function marcar(k){')
    .replace('const h = abierto && (anim ? k < paradas().length - 1 : enHist());',`$&
    if(k===marcaK&&h===marcaH)return;
    marcaK=k;marcaH=h;`)
    .replace('function irY(y, durF){',`let movimiento=0;
  function irY(y, durF){
    const orden=++movimiento;
    despertar3D();`)
    .replace('(function paso(n){ const u = dur ?','(function paso(n){ if(orden!==movimiento||!anim)return; const u = dur ?')
    .replace('if (anim) terminar(); }, dur * 1000 + 400);','if (anim&&orden===movimiento&&!document.hidden) terminar(); }, dur * 1000 + 400);')
    .replace('performance.now() - finAnim < 120','performance.now() - finAnim < (isMobile?60:120)')
    .replace("const prog = $('#progreso'), ir = $('#ir');",`$&
ir.inert=true;
let ultimoProgreso='';
function progresoDeHistoria(v){
  if(ultimoProgreso!==v){ultimoProgreso=v;prog.style.setProperty('--p',v)}
}`)
    .replace(/prog\.style\.setProperty\('--p',\s*([^;]+\.toFixed\(4\))\);/,'progresoDeHistoria($1);')
    .replace('pausado = false; esc3 = GUION.map','if(!renderer)return; reiniciar3D(); pausado = false; esc3 = GUION.map');
   if(viajes){
     return html
       .replace('d=Math.min(1.7,devicePixelRatio||1)','d=isMobile?Math.min(DPR,1.15):Math.min(1.7,devicePixelRatio||1)')
       .replace('if(now-cdT>1000){cdT=now;cuenta()}','if(visible&&i===N-1&&now-cdT>1000){cdT=now;cuenta()}')
       .replace('if (actualPapel !== candidato) {','const r = linea.getBoundingClientRect();\n  if (actualPapel !== candidato) {')
       .replace(/const r = linea\.getBoundingClientRect\(\);\s*if \(r\.top < innerHeight/,'if (r.top < innerHeight')
       .replace("linea.style.setProperty('--p', p.toFixed(3));","const valor=p.toFixed(3);if(linea._avance!==valor){linea._avance=valor;linea.style.setProperty('--p',valor)}")
       .replace("return {ir, irY, paso, modo, idx, LOG,",`return {ir, irY, paso, modo, idx, LOG, cancelar(){++movimiento;anim=false},`)
       .replace('destinoHistoria=N;','PAG.cancelar(); destinoHistoria=N;')
       .replace("const seccion = $(a.hash);", "PAG.cancelar(); const seccion = $(a.hash);")
       .replace("const inactivo=!abierto||!enPapel;", "const inactivo=!abierto||!enPapel||PAG.anim;");
   }
   return html
    .replace('irOn = irQ; ir.classList.toggle','irOn = irQ; ir.inert=!irQ; ir.classList.toggle')
    .replace("puntos.classList.toggle('on', h);","puntos.inert=seguir.inert=!h; $&")
    .replace(/async function orientacion\(\)\{[\s\S]*?\n\}/,`function orientacion(){
  addEventListener('touchmove',e=>{
    if(e.touches.length===1&&scrollY<papelTop){
      tmx=clamp(e.touches[0].clientX/VW*2-1,-1,1);
      tmy=clamp(1-e.touches[0].clientY/VH*2,-1,1);
    }
  },{passive:true});
  addEventListener('touchend',()=>{tmx=tmy=0},{passive:true});
}`)
    .replace('Math.min(1.25, .75 + d / VH * .28)','isMobile?Math.min(.9,.54+d/VH*.16):Math.min(1.25,.75+d/VH*.28)')
    .replaceAll("behavior:'smooth'","behavior:quieto?'auto':'smooth'")
    .replace("if (e.isIntersecting) { e.target.classList.add('vis'); icoIO.unobserve(e.target); }",`e.target.classList.toggle('pausado',!e.isIntersecting);if(e.isIntersecting)e.target.classList.add('vis');`)
    .replace("addEventListener('scroll', () => { lineaProg(); ctaVer(); pegar(); }, {passive:true}); lineaProg();",`
let pintaPapel=0;
function dibujarPapel(){
  if(pintaPapel)return;
  pintaPapel=requestAnimationFrame(()=>{
    pintaPapel=0;
    if(scrollY>=papelTop-VH||cta._on){ctaVer();lineaProg()}
  });
}
addEventListener('scroll',dibujarPapel,{passive:true});
addEventListener('resize',dibujarPapel,{passive:true});
lineaProg();`);
 };
})();
