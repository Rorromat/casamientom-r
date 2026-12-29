'use strict';
// node herramientas/sobre.cjs, después de regenerar la portada, si corresponde.
// El sobre es solo una carátula. La validación del enlace y la apertura de
// todos los datos privados siguen a cargo de entrada.js y Firebase.
const fs=require('node:fs');
const path=require('node:path');
const {gzipSync}=require('node:zlib');
const arte=require('./sobre-arte.cjs');
const web=path.resolve(__dirname,'..','web');
const inicio='<!-- INICIO SOBRE MYR -->',fin='<!-- FIN SOBRE MYR -->';

// Se ejecuta con el primer HTML, incluso mientras se descargan las dependencias.
// Con JS bloqueado o enlace incompleto queda visible la portada pública original.
function primerSobre(){
  'use strict';
  const q=id=>document.getElementById(id);
  const plantilla=q('inicioPlantilla');
  const mismaEntrada=!location.hash&&history.state?.myrRef;
  const regreso=mismaEntrada&&history.state.myrRegreso;
  const recarga=regreso||mismaEntrada&&['reload','back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
  if(!recarga&&!/^#i=[a-zA-Z0-9_-]{43}(?:&p=[A-Za-z0-9_-]{22}&n=[A-Za-z0-9_-]{1,640})?$/.test(location.hash)){
    plantilla.remove();
    return;
  }
  if(regreso){
    plantilla.remove();
    // La carta está después de este script. Actualizarla antes de que carguen
    // los scripts diferidos, sin mostrar el aviso de enlace incompleto.
    document.addEventListener('readystatechange',()=>{
      q('titulo').textContent='Volviendo a tu invitación…';
      q('mensaje').textContent='';
    },{once:true});
    return;
  }
  plantilla.replaceWith(plantilla.content);
  const raiz=q('inicioMyr'),sobre=q('sobre'),solo=q('solo'),musica=q('musicaFondo');
  const aviso=sobre.querySelector('.hand'),directo=q('inicioSimple');
  const invitacion=aviso.innerHTML,datos=solo.textContent;
  let lento,limite,fallo=false,activo=true;
  const estado=window.MYRSobre={accion:null,musica:true,iniciar,error,terminar};
  // Un toque temprano también sirve en navegadores que exigen el gesto
  // en el mismo elemento de audio. Este WAV de 50 ms contiene solo ceros.
  function prepararAudio(){
    if(!estado.accion||!estado.musica||estado.pista)return;
    try{
      const buf=new ArrayBuffer(844),dv=new DataView(buf);
      for(const [offset,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]){
        for(let i=0;i<s.length;i++)dv.setUint8(offset+i,s.charCodeAt(i));
      }
      for(const [offset,n] of [[4,836],[16,16],[24,8000],[28,16000],[40,800]])dv.setUint32(offset,n,true);
      for(const [offset,n] of [[20,1],[22,1],[32,2],[34,16]])dv.setUint16(offset,n,true);
      const pista=estado.pista=new Audio();
      pista.src=URL.createObjectURL(new Blob([buf],{type:'audio/wav'}));
      pista.play()?.catch(()=>{});
    }catch{}
  }
  window.addEventListener('myr:gesto',prepararAudio);
  function detener(){
    clearTimeout(lento);
    clearTimeout(limite);
  }
  function terminar(){
    activo=false;
    detener();
  }
  function simple(){
    if(!activo)return;
    const aux=q('simple');
    if(aux&&aux.onclick)aux.click();
    else location.replace('/confirmar.html'+location.hash);
  }
  function iniciar(){
    if(!activo||(!fallo&&limite!=null))return;
    detener();
    fallo=false;
    sobre.classList.remove('fallo');
    solo.textContent=datos;
    directo.hidden=true;
    if(estado.accion)esperando();
    else aviso.innerHTML=invitacion;
    lento=setTimeout(()=>{directo.hidden=false},5200);
    // Da salida también si ni siquiera se pudo descargar entrada.js.
    limite=setTimeout(()=>error(false),62000);
  }
  function error(invalido=false){
    if(!activo)return;
    detener();
    if(invalido){
      terminar();
      raiz.remove();
      return;
    }
    fallo=true;
    sobre.classList.remove('esperando');
    sobre.classList.add('fallo');
    aviso.textContent='No se pudo cargar la invitación';
    solo.textContent='Volver a intentar';
    directo.hidden=false;
  }
  function esperando(){
    sobre.classList.add('esperando');
    aviso.textContent=estado.accion==='datos'?'Cargando los datos…':'Abriendo tu invitación…';
  }
  function elegir(accion){
    if(!activo)return;
    estado.accion=accion;
    window.dispatchEvent(new Event('myr:gesto'));
    if(fallo){
      const aux=q('otra');
      if(aux&&aux.onclick)aux.click();
      else location.reload();
    }else esperando();
  }
  q('env').addEventListener('click',()=>elegir('abrir'));
  solo.addEventListener('click',()=>elegir(fallo?estado.accion:'datos'));
  directo.addEventListener('click',simple);
  musica.addEventListener('click',()=>{
    if(!activo)return;
    estado.musica=!estado.musica;
    window.dispatchEvent(new Event('myr:gesto'));
    musica.setAttribute('aria-pressed',String(estado.musica));
    musica.querySelector('span').textContent=estado.musica?'Con música':'Sin música';
    musica.title=estado.musica?'Silenciar música':'Activar música';
  });
  iniciar();
}

const selloCorto=`<defs><path id="pt" d="M 16 60 A 44 44 0 0 1 104 60"/><path id="pb" d="M 20 60 A 40 40 0 0 0 100 60"/></defs>
<circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="60" cy="60" r="35" fill="none" stroke="currentColor"/>
<g fill="currentColor" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="10">
<text letter-spacing="2"><textPath href="#pt" startOffset="50%">BUENOS AIRES</textPath></text>
<text letter-spacing="2.4"><textPath href="#pb" startOffset="50%" dominant-baseline="hanging">2027</textPath></text>
<text x="60" y="67" font-size="19">05·03</text></g>`;
const ajustes=`
#inicioMyr~.letter{display:none}
#sobre{font:18px/1.6 system-ui,sans-serif;-webkit-font-smoothing:antialiased;text-align:left;color-scheme:light;touch-action:manipulation}
#sobre button{touch-action:manipulation}#sobre .sobre-tit small{white-space:nowrap;column-gap:clamp(6px,3svh,14px)}
#sobre .lacre,#sobre #musicaFondo{margin:0}
#sobre .lacre{padding:0;color:inherit}
#sobre .solo{display:inline-block;border-radius:0}
#sobre #musicaFondo svg{width:22px}
#sobre .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#sobre .hand{position:relative}
#sobre.esperando .hand::after{content:"";position:absolute;left:35%;right:35%;height:2px;bottom:-4px;background:currentColor;border-radius:3px;animation:pulso .95s ease-in-out alternate infinite}
@keyframes pulso{from{opacity:.22;transform:scaleX(.32)}to{opacity:.78;transform:scaleX(1)}}
#sobre .env{animation:none}
#sobre.fallo .hand{font-size:18px;color:var(--vino);text-wrap:balance}
#sobre #inicioSimple[hidden]{display:none}
#sobre #inicioSimple{display:block;margin:0 auto;font:500 15px/1.2 system-ui,sans-serif;color:var(--vino)}
#sobre.fallo #solo{font-weight:600;color:var(--vino)}
#sobre .solo:focus-visible{outline:2px solid var(--vino);outline-offset:0}
@media(min-height:501px){
 #sobre #inicioSimple{position:absolute;top:100%;left:50%;transform:translateX(-50%);white-space:nowrap}
}
@media(max-height:500px){
 #sobre #inicioSimple{display:inline-block;font-size:14px}
 #sobre .sobre-pie .solo{padding:0 8px}
}
@media(max-height:395px){
 #sobre .sobre-pie .hand{font-size:17px}
 #sobre .sobre-pie{top:calc(50% + var(--ancho) * .32 + 8px)}
}
@media(max-height:540px){
 #sobre #musicaFondo{top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));padding:0;width:44px}
 #sobre #musicaFondo span{display:none}
}
@media(prefers-reduced-motion:reduce){#sobre,#sobre *,#sobre *::after{transition:none!important;animation:none!important}}
`;
const ajustesCorta=`
#sobre .post{font:700 14px/1.6 system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}
#sobre .hand{font:italic 500 25px/1.6 Georgia,serif}
#sobre .carga{min-height:18px}
#sobre .sobre-pie{position:relative}
#sobre .env-flota{animation:none}
#sobre .env{width:min(86vw,440px,73vh)}
#sobre .solo{font-family:system-ui,sans-serif}
@media(max-height:470px){
 #sobre{gap:8px}
 #sobre .hand{font-size:18px}
 #sobre .carga{display:none}
 #sobre .sobre-pie{top:auto}
 #sobre .solo{font-size:14px;margin-top:2px}
 #sobre .env{width:min(78vw,390px,75vh)}
 #sobre .env .para b{font-size:15px}
 #sobre .env .ms{width:52px;height:52px;right:13px;bottom:18px}
 #sobre .env .para{left:17px;bottom:16px}
 #sobre .lacre{width:62px}
}
`;

// La portada y la tarjeta ya cargada comparten estas medidas. En horizontal
// el nombre y los botones van al costado para dejar espacio para el reintento.
function medidasSobre(corta){
  return `
#sobre .sobre-pie{max-width:calc(100vw - 24px);overflow-wrap:anywhere}
#sobre .sobre-pie .para-personal{font:600 clamp(19px,5vw,26px)/1.25 Figtree,system-ui,sans-serif;margin:0 12px 12px}
#sobre .sobre-pie:has(#inicioSimple:not([hidden])) #inicioSimple{position:static;transform:none;margin:0 auto}
@media(max-height:760px){
 #sobre{touch-action:pan-y;--ancho:min(81vw,56svh)}
 #sobre .sobre-pie{top:calc(50% + var(--ancho) * .32 + 12px);max-height:calc(50svh - var(--ancho) * .32 - 16px);overflow-y:auto;overscroll-behavior:contain}
 #sobre .sobre-pie .hand{font-size:18px;line-height:1.25}
 #sobre .sobre-pie .solo{padding:0 8px;margin-top:0}
 #sobre .sobre-pie :is(.para-personal,.invitado-personal){margin-bottom:4px}
 #sobre .sobre-pie :is(.para-personal,.invitado-personal strong){font-size:19px}
${corta?`
 #sobre{gap:14px}
 #sobre .env{width:min(84vw,440px,68svh)}
 #sobre .sobre-pie{top:auto;max-height:calc(50svh - 18px)}
 #sobre .sobre-pie .carga:empty{display:none}`:''}
}
@media(orientation:landscape) and (max-height:670px){
 #sobre{--ancho:min(40vw,71svh);grid-template-columns:48% 52%;grid-template-rows:auto auto;align-content:center;gap:14px 0;padding:0 max(12px,env(safe-area-inset-right)) 0 max(12px,env(safe-area-inset-left))}
 #sobre .sobre-tit{position:static;grid-area:1 / 1}
 #sobre .env{grid-area:${corta?'1 / 1 / 3':'2 / 1'};width:var(--ancho)}
 #sobre .sobre-pie{grid-area:1 / 2 / 3;position:static;max-width:100%;max-height:calc(100svh - 60px);padding:2px 4px}
 #sobre .sobre-pie .solo{display:block;margin:0 auto}
 #sobre .sobre-pie .solo[hidden]{display:none}
 #sobre .sobre-pie .carga{display:none}
${corta?`
 #sobre .env .para b{font-size:14px}
 #sobre .env .ms{width:44px;height:44px;right:13px;bottom:14px}
 #sobre .env .para{left:16px;bottom:14px}
 #sobre .env .para small{font-size:11px}
 #sobre .lacre{width:clamp(48px,16svh,66px)}`:''}
}`;
}
const textura='<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="p"><feTurbulence baseFrequency=".74" numOctaves="3" type="fractalNoise" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#p)" opacity=".14"/></svg>';

function bloque(variante,marca){
  const corta=variante==='corta',k=corta?'corta':'viajes';
  const css=[
    arte.variables.replace('{','{--grain:url("data:image/svg+xml;base64,'+Buffer.from(textura).toString('base64')+'");'),
    arte.control,arte[k+'Estilo'],ajustes,corta?ajustesCorta:''
  ].join('\n').replaceAll('Lora,Georgia','Georgia').replaceAll('Figtree,system-ui','system-ui').replaceAll('Figtree,sans-serif','system-ui,sans-serif');
  const sobre=arte[k+'HTML']
    .replace('<div class="hand">','<div class="hand" role="status" aria-live="polite">')
    .replace('<div id="logoEnv"></div>','<div id="logoEnv">'+marca+'</div>')
    .replace('data-pm="BUENOS AIRES|05·03|2027" aria-hidden="true"></svg>','aria-hidden="true">'+selloCorto+'</svg>')
    .replace(/(<button [^>]*id="solo"[^>]*>[^<]+<\/button>)/,'$1<button id="inicioSimple" class="solo" hidden type="button">Confirmar sin fotos</button>');
  if(!sobre.includes('id="inicioSimple"')||(!corta&&!sobre.includes(marca))||
      /<script|<image|<iframe|<a |<audio|<video|<img|foreignObject|@import|\son\w+=|SRC\d+_|@gmail|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(css+sobre))
    throw Error('Revisá los recursos de la portada.');
  return inicio+'\n<template id="inicioPlantilla"><div id="inicioMyr"><style>\n'+css.trim()+'\n</style>\n'+sobre+'\n</div></template>\n<style id="myr-medidas-sobre">'+medidasSobre(corta)+'</style>\n<script>('+primerSobre.toString()+')();</script>\n'+fin;
}

function aplicar(html,variante,marca){
  // Sustituir solo el bloque generado. El head, la portada y los scripts
  // externos de la aplicación se conservan byte por byte.
  if(html.includes(inicio)){
    if(html.split(inicio).length!==2||html.split(fin).length!==2||html.indexOf(inicio)>html.indexOf(fin))
      throw Error('No se pudo identificar el sobre anterior.');
    html=html.slice(0,html.indexOf(inicio))+html.slice(html.indexOf(fin)+fin.length);
  }
  if(!html.includes('<body>')||!html.includes('<main class="letter">')||html.includes(fin))throw Error('Falta la portada original.');
  return html.replace('<body>',()=>'<body>'+bloque(variante,marca));
}

function generar(){
  const marca=fs.readFileSync(path.join(web,'marca.svg'),'utf8').trim();
  const paginas=['index','viajes','corta'].map(v=>{
    const archivo=path.join(web,v+'.html'),origen=fs.readFileSync(archivo,'utf8');
    const html=aplicar(origen,v,marca);
    if(html!==aplicar(html,v,marca)||!html.includes('id="inicioMyr"'))throw Error('No se pudo validar '+v+'.');
    return {archivo,html,origen};
  });
  for(const {archivo,html,origen} of paginas){
    if(html!==origen)fs.writeFileSync(archivo,html,'utf8');
    console.log(path.basename(archivo),Buffer.byteLength(html),'bytes · gzip',gzipSync(html).length);
  }
}
if(require.main===module)generar();
module.exports={aplicar,generar,primerSobre};
