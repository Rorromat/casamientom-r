'use strict';

// Siluetas, sello, colores y estilos de los sobres de la invitación. Sin medios privados.

exports.variables = `#sobre{--vino:#7a1f38;--vino-8:#651a30;--vino-9:#4e1226;--tinta:#22386a;--tinta-9:#182a52;--tinta-95:#101c38;--celeste:#cddcec;--rubor:#f0c8cd;--rubor-1:#fbe9eb;
--papel:#f6efe4;--carta:#fffdf8;--sobre:#efe3cf;--ink-80:rgba(34,56,106,.94);--ink-70:rgba(34,56,106,.9);--ink-14:rgba(34,56,106,.16);--ink-08:rgba(34,56,106,.08);
--sh-card:0 1px 2px rgba(31,58,99,.06),0 10px 28px -12px rgba(31,58,99,.22);--ease:cubic-bezier(.2,.8,.3,1);--ease-out:cubic-bezier(.16,1,.3,1);

--airmail:repeating-linear-gradient(-45deg,var(--vino) 0 9px,transparent 9px 16px,var(--tinta) 16px 25px,transparent 25px 32px)}`;

exports.control = `#musicaFondo{
  position:fixed;z-index:21;right:max(14px,env(safe-area-inset-right));
  top:calc(14px + env(safe-area-inset-top));height:44px;min-width:44px;
  padding:0 15px;display:flex;align-items:center;justify-content:center;gap:8px;
  color:var(--vino);border:1px solid #7a1f3836;background:rgba(255,253,248,.88);
  border-radius:99px;box-shadow:0 3px 12px #42241a10;touch-action:manipulation;
  font:600 14px/1 Figtree,system-ui,sans-serif;cursor:pointer;
  transition:transform .18s ease,background-color .2s ease;
}
#musicaFondo svg{flex:none}
#musicaFondo:active{transform:scale(.94)}
#musicaFondo:focus-visible{outline-offset:3px;outline:3px solid var(--vino);box-shadow:0 0 0 3px var(--carta)}
#musicaFondo .cruz,#musicaFondo .espera,
#musicaFondo[aria-pressed="false"] .ondas,#musicaFondo.en-espera .ondas{display:none}
#musicaFondo[aria-pressed="false"] .cruz,#musicaFondo.en-espera .espera{display:inline}`;

// La misma sombra se conserva después de abrir la tarjeta cifrada.
const sombra=`<div class="sobre-fondo" aria-hidden="true">
<style id="myr-sombra">
.sobre-fondo{overflow:hidden;pointer-events:none}
.sobre-fondo .hechizo{position:absolute;width:min(41vw,72svh);aspect-ratio:1;bottom:-5%;right:-2.5%;pointer-events:none;--bruma:clamp(3px,.42vw,8px)}
.sobre-fondo .torres{position:absolute;inset:0;transform-origin:54% 100%;transform:skewX(-6deg) translateX(-2%)}
.sobre-fondo .hechizo svg.castillo{display:block;width:100%;height:100%;position:absolute;inset:0;color:#614423;opacity:.215;filter:blur(var(--bruma));mask-image:linear-gradient(#000 12%,#000d 52%,#0007 82%,transparent 100%)}
.sobre-fondo .luz{position:absolute;display:block;left:var(--x);top:var(--y);width:clamp(10px,1.28vw,21px);aspect-ratio:1;translate:-50% -50%;opacity:0;pointer-events:none;background:radial-gradient(closest-side,#fffffa 10%,#fffbe870 40%,transparent 100%)}
.sobre-fondo .luz:before{content:"";position:absolute;inset:1%;background:#fffdf1;clip-path:polygon(50% 0,58% 36%,64% 43%,100% 50%,64% 57%,58% 64%,50% 100%,42% 64%,36% 57%,0 50%,36% 43%,42% 36%)}
.sobre-fondo .luz:nth-of-type(1){--x:31%;--y:27%;--t:0s}
.sobre-fondo .luz:nth-of-type(2){--x:45%;--y:12%;--t:-6.9s}
.sobre-fondo .luz:nth-of-type(3){--x:71%;--y:21%;--t:-5.85s}
.sobre-fondo .luz:nth-of-type(4){--x:85%;--y:47%;--t:-3.4s}
.sobre-fondo .luz:nth-of-type(5){--x:16%;--y:51%;--t:-1.22s}
@media (max-aspect-ratio:23/20){
 .sobre-fondo .hechizo{width:min(73vw,43svh);bottom:-6%;right:-5%;--bruma:clamp(2px,.59vw,4.5px)}
 .sobre-fondo .hechizo svg.castillo{opacity:.205}
}
@media (max-aspect-ratio:3/4){
 .sobre-fondo .hechizo{width:min(70vw,33svh);right:max(-13vw,-6svh);bottom:-4%}
 .sobre-fondo .luz{width:13px}
 .sobre-fondo .luz:nth-of-type(3){--x:65%}
 .sobre-fondo .luz:nth-of-type(4){--x:23%;--y:40%}
}
@media (max-height:680px) and (orientation:portrait){
 .sobre-fondo .hechizo{width:32svh;bottom:-4%;right:max(-11vw,-6svh)}
}
@media (prefers-reduced-motion:no-preference){
 #sobre:not(.abierto) .torres{animation:sombraMyr 7.5s ease-in-out var(--fase,0s) infinite alternate}
 #sobre:not(.abierto) .luz{animation:polvoMyr 8s ease-in-out calc(var(--fase,0s) + var(--t)) infinite}
}
@keyframes sombraMyr{
 from{transform:skewX(-8deg) translate(-3%,.9%) rotate(-1.1deg);opacity:.89}
 to{transform:skewX(-4deg) translate(-1%,-.7%) rotate(.8deg);opacity:1}
}
@keyframes polvoMyr{
 0%,33%,100%{opacity:0;transform:translate(-3px,9px) scale(.2) rotate(-15deg)}
 12%{opacity:1;transform:translate(0,0) scale(1.04) rotate(0deg)}
 30%{opacity:0;transform:translate(5px,-14px) scale(.3) rotate(24deg)}
}
</style>
<span class="hechizo"><span class="torres">
<svg class="castillo" viewBox="0 0 600 600" fill="currentColor" aria-hidden="true" focusable="false">
<path fill-rule="evenodd" d="M-2 570Q51 534 93 519V431L80 417V402H99V414H116V402H135V414H153V402H171V417L159 431V459H178V345L165 332V318H154Q183 284 206 198Q226 277 256 318H244V332L233 345V375H253V306L263 295V210L248 192V180H238Q276 139 296 61V15H304Q332 4 346 17T388 17Q365 52 334 43Q320 36 304 46V61Q324 139 362 180H352V192L337 210V295L347 306V375H367V340L354 327V313H344Q374 274 394 189Q416 272 447 313H434V327L422 340V452H441V418L429 405V390H447V402H465V390H484V402H501V390H520V405L507 418V510Q570 532 602 552V620H-2Z
M278 277V244Q278 231 287 226Q296 231 296 244V277ZM306 277V244Q306 231 315 226Q324 231 324 244V277Z
M196 400V369Q196 359 206 352Q216 359 216 369V400ZM383 396V365Q383 354 394 347Q405 354 405 365V396Z
M259 581V494Q259 462 300 437Q341 462 341 494V581Z"/>
</svg>
<i class="luz"></i><i class="luz"></i><i class="luz"></i><i class="luz"></i><i class="luz"></i>
</span></span></div>`;

exports.viajesEstilo = `#sobre{position:fixed;inset:0;z-index:20;display:grid;place-items:center;isolation:isolate;overflow:hidden;overscroll-behavior:none;touch-action:none;color:#68182c;transition:opacity .36s ease,visibility 0s .4s;--ancho:min(85vw,590px,68vh);--ancho:min(85vw,590px,68svh)}
#sobre.abierto{visibility:hidden;opacity:0;pointer-events:none}
.sobre-fondo{position:absolute;inset:0;z-index:-1;overflow:hidden;
background:linear-gradient(127deg,#c8b9a1 0%,#e9dfcf 21%,#f6efdf 47%,#e9decc 65%,#c9b89d 112%)}
.sobre-fondo::before{content:"";position:absolute;inset:0;background:linear-gradient(119deg,#75533628,transparent 16% 25%,#fffcf45c 47%,transparent 65%,#76573920);filter:blur(22px)}
.sobre-fondo::after{content:"";position:absolute;inset:0;background:var(--grain);mix-blend-mode:multiply;opacity:.95}
.env{position:relative;width:var(--ancho);aspect-ratio:1.56;transform:rotate(-1.9deg);animation:envIn .85s var(--ease-out) both;-webkit-tap-highlight-color:transparent}
@keyframes envIn{0%{transform:translateY(1.6vh) rotate(-3deg);opacity:0}100%{transform:rotate(-1.9deg);opacity:1}}
.env-back,.bolsillo,.solapa,.ala,.carta,.carta-in,.pliegue{position:absolute;inset:0;border-radius:3px}
.env-back{background:linear-gradient(178deg,#6f142c 0%,#490d20 55%,#380718);box-shadow:0 1px 1px #51301c80,1px 4px 4px #4223104d,4px 15px 21px -6px #40241151,8px 33px 60px -14px #56321654}
.env-back::before,.ala.dorso::before{content:"";position:absolute;inset:0;background:radial-gradient(circle,#eebd8a80 .6px,transparent 1.2px) 0 0/11px 11px,radial-gradient(circle,#eebd8a80 .6px,transparent 1.2px) 5.5px 5.5px/11px 11px}
.bolsillo{z-index:3;overflow:hidden}
.bolsillo .lado{position:absolute;inset:0;background:linear-gradient(64deg,#f7edda,#ecdcc3 35%,#c3a77e 65%);clip-path:polygon(0 0,62% 56%,0 100%)}
.bolsillo .lado+.lado{transform:scaleX(-1);background:linear-gradient(80deg,#ecdcc2,#e3cbac 40%,#af926b)}
.bolsillo .base{position:absolute;inset:0;filter:drop-shadow(0 -1px 1px #69451f33) drop-shadow(0 -4px 7px #6e481c18)}
.bolsillo .pliegue{clip-path:polygon(0 100%,46% 45%,48% 43.2%,50% 42.6%,52% 43.2%,54% 45%,100% 100%);background:linear-gradient(148deg,#fffef3,#f6ebd4 56%,#e3d2b9 100%)}
.bolsillo::after,.carta::before,.ala::after{content:"";position:absolute;inset:0;pointer-events:none;background:var(--grain);mix-blend-mode:multiply}
.bolsillo::after{clip-path:polygon(0 0,50% 45%,100% 0,100% 100%,0 100%)}
.solapa{z-index:4;transform-origin:50% 0;transform-style:preserve-3d}
.env-flota{position:absolute;inset:0;perspective:calc(var(--ancho) * 2.1)}
.ala{pointer-events:none}
.ala.cara{filter:drop-shadow(.5px 1px .6px #39230860) drop-shadow(2px 4px 5px #4a2a0840)}
.ala.cara .pliegue,.ala.cara::after{clip-path:polygon(0 0,100% 0,54% 53.4%,52.2% 55%,50% 55.6%,47.8% 55%,46% 53.4%)}
.ala.cara .pliegue{background:linear-gradient(158deg,#fffdf2,#f8f0de 30%,#edddc4 70%,#e5d3b4);box-shadow:inset 0 1px 1px #fffdf8}
.ala.dorso{opacity:0;background:linear-gradient(#6f142c,#893448);clip-path:polygon(0 0,100% 0,54% 53.4%,52.2% 55%,50% 55.6%,47.8% 55%,46% 53.4%)}
.ala.dorso .pliegue{box-shadow:inset 0 1px 3px #2c041ac0}
.cera{position:absolute;left:50%;top:53.5%;width:24%;overflow:visible;transform:translate(-50%,-50%) rotate(-5deg);filter:drop-shadow(0 1px 1px #2a0014b0) drop-shadow(1px 4px 4px #4a101568);-webkit-backface-visibility:hidden;backface-visibility:hidden}
.lacre{border:0;background:none;position:absolute;inset:-1%;width:102%;height:102%;z-index:6;cursor:pointer;outline-offset:8px;-webkit-tap-highlight-color:transparent}
.lacre:focus-visible,.solo:focus-visible{outline:2px solid #742034}
.carta{z-index:2;inset:6% 4%;text-align:center;background:#fffaf0;box-shadow:0 2px 4px #613e1935,0 12px 35px -10px #45281375}
.carta-in{inset:5% 3%;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid #b0966580;outline:1px solid #be945a59;outline-offset:-4px;gap:calc(var(--ancho) * .019)}
.carta-in #cartaLogo{width:72%}.carta-in svg,.sobre-tit svg{display:block;width:100%;height:auto}
.carta-in .k{font:600 calc(var(--ancho) * .027) Figtree,system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase}
.carta-in .f{font:italic calc(var(--ancho) * .041) Georgia,serif;color:var(--tinta)}
.sobre-tit,.sobre-pie{position:absolute;text-align:center;transition:opacity .27s}
.sobre-tit{bottom:calc(50% + var(--ancho) * .418);width:calc(var(--ancho) * .77);line-height:1}
.sobre-tit small{display:flex;align-items:center;justify-content:center;gap:14px;font:500 clamp(12px,2vh,17px) Georgia,serif;letter-spacing:.28em;margin-top:clamp(12px,2.3vh,20px)}
.sobre-tit small::before,.sobre-tit small::after{content:"";height:1px;width:13%;background:linear-gradient(to right,transparent,#9c7951)}
.sobre-tit small::after{transform:rotate(180deg)}
.sobre-pie{top:calc(50% + var(--ancho) * .32 + clamp(26px,5.2vh,55px));color:#691c32}
.sobre-pie .hand{font:italic 500 clamp(20px,4.8vw,26px)/1.32 Lora,Georgia,serif}
.sobre-pie .solo{border:0;cursor:pointer;margin-top:clamp(8px,1.8vh,22px);min-height:44px;padding:0 12px;font:500 15px Figtree,system-ui,sans-serif;letter-spacing:.01em;color:#605046;background:none;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;text-decoration-color:#74593e77}
#sobre.abriendo{pointer-events:none}
#sobre.abriendo .sobre-tit,#sobre.abriendo .sobre-pie{opacity:0}
#sobre.abriendo .env{animation:none;transform:rotate(-1.9deg)}
#sobre:not(.abriendo):has(.lacre:active) .cera{transform:translate(-50%,-50%) rotate(-5deg) scale(.96)}
@media(max-height:580px){
 #sobre{--ancho:min(81vw,60svh)}
 .sobre-pie{top:calc(50% + var(--ancho) * .32 + 20px)}
 .sobre-tit small{margin-top:8px}
 .sobre-pie .hand{font-size:18px}
 .sobre-pie .solo{margin-top:1px;font-size:14px}
}
@media(prefers-reduced-motion:reduce){#sobre{transition:none}.env{animation:none}}`;

exports.viajesHTML = `<div id="sobre" role="dialog" aria-modal="true" aria-label="Invitación de Mili y Rorro">
 <button id="musicaFondo" type="button" aria-label="Música de fondo" aria-pressed="true" title="Silenciar música">
 <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
 <path d="M3 9h4l5-4v14l-5-4H3z"/>
 <path class="ondas" d="M15.6 8.5a5 5 0 0 1 0 7M18.4 5.6a9 9 0 0 1 0 12.8"/>
 <path class="cruz" d="m16 9 6 6m0-6-6 6"/>
 <path class="espera" d="M16 9v6m4-6v6"/>
 </svg>
 <span aria-hidden="true">Con música</span>
</button>
 ${sombra}
 <div class="sobre-tit" aria-hidden="true"><div id="logoEnv"></div><small>05 · 03 · 27</small></div>
 <div class="env" id="env">
 <div class="env-flota" aria-hidden="true">
 <div class="env-back"></div>
 <div class="carta"><div class="carta-in"><span class="k">Nos casamos</span><div id="cartaLogo"></div><span class="f">Viernes 5 de marzo de 2027</span></div></div>
 <div class="bolsillo"><div class="lado"></div><div class="lado"></div><div class="base"><div class="pliegue"></div></div></div>
 <div class="solapa"><div class="ala cara"><div class="pliegue"></div></div><div class="ala dorso"><div class="pliegue"></div></div><svg class="cera" viewBox="0 0 200 200" fill="none" aria-hidden="true">
<defs>
 <path id="ceraBorde" d="M95 6C112 7 123 5 135 13C144 18 151 17 161 25C173 33 173 41 181 51C190 63 191 80 191 91C190 102 196 108 193 119C190 129 184 134 181 144C176 159 166 165 156 172C145 180 138 179 128 186C116 194 105 193 93 191C82 189 67 193 55 184C43 175 36 173 27 160C22 153 21 147 15 140C6 130 9 116 7 105C4 92 10 81 11 73C12 60 16 51 27 43C34 37 37 28 46 22C56 16 66 17 74 11C80 7 86 5 95 6Z"/>
 <linearGradient id="ceraLuz" x1="30" y1="12" x2="163" y2="184" gradientUnits="userSpaceOnUse">
 <stop stop-color="#e19b8e"/><stop offset=".09" stop-color="#a03746"/><stop offset=".24" stop-color="#7d142a"/><stop offset=".5" stop-color="#541127"/><stop offset=".77" stop-color="#931b32"/><stop offset=".94" stop-color="#50051b"/><stop offset="1" stop-color="#300716"/>
 </linearGradient>
 <radialGradient id="ceraRibete"><stop offset=".75" stop-color="#51091a"/><stop offset=".815" stop-color="#5b0c21"/><stop offset=".86" stop-color="#af3746"/><stop offset=".93" stop-color="#731328"/><stop offset="1" stop-color="#49041a"/></radialGradient>
 <linearGradient id="ceraCentro" x1=".2" y1="0" x2=".7" y2="1">
 <stop stop-color="#6e0d25"/><stop offset=".33" stop-color="#971e36"/><stop offset=".72" stop-color="#791328"/><stop offset="1" stop-color="#630b22"/>
 </linearGradient>
 <linearGradient id="ceraOro" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#f8daa4"/><stop offset=".27" stop-color="#eda176"/><stop offset=".52" stop-color="#fff0c6"/><stop offset=".78" stop-color="#d9986f"/><stop offset="1" stop-color="#f1d29f"/></linearGradient>
 <g id="grabado"><g transform="translate(47.06 36.16) scale(.4)">

 <path d="M96.99,73.28c1.29,4.18-1.86,6.75-2.56,9.94-2.73,12.45-1.15,26.75-1.4,39.6-.47,24.21-1.85,51.84-.08,76,.45,6.19,3.11,11.45,3.04,17.46h-19c.55-6.54,2.64-12.86,3.04-19.46,1.58-26.12-.85-54.28-.54-80.55l-22.14,81.06-3.73-.19-1.45-1.56-20.18-74.31c.18,8.49-.26,17.04-.05,25.54.45,18.11-.58,38.02,1.01,55.99.36,4.06,1.47,7.33,3.05,11.02l-1.51,2.45h-18c-.66,0-1.43-1.68-1.56-2.53-.57-3.69,2.13-4.3,3.26-6.77,3.78-8.23,5.44-48.75,5.84-60.16.35-10.28,1.52-42.92-1.31-50.78-.93-2.58-4.25-4.22-2.74-8.76h19c1.07,8.97,2.82,17.85,4.87,26.63,3.58,15.4,7.64,33.71,12.43,48.58.34,1.05.25,3.02,1.69,2.78l23.01-91.99h16Z"></path>
 <path d="M164.28,184.42c1.42,1.4,1.84-.12,2.01-1.5.28-2.31-.75-12.09-1.15-14.87-.37-2.6-.84-5.95-1.67-8.38-1.36-4.02-5.69-4.06-4.26-9.6.42-1.68,14.38-2.54,15.62-.72,1.95,15.86,4.39,31.97-1.32,47.4,5.34,7.9,12.75,17.17,21.37,21.57,2.59,1.32,6.57.51,3.89,5.11-1.47,2.53-9.21,2.27-11.92,1.9-7.97-1.09-14.14-10.15-19.12-15.91-7.66,6.86-16.04,11.96-26.86,10.89-30.13-2.97-39.24-40.01-26.02-63.81,3.36-6.06,8.67-10.73,12.37-16.53-5.49-14.86-10.7-31.55-2.34-46.43,7.99-14.22,29.39-14.25,33.92,2.84,4.37,16.46-7.32,31.67-17.14,43.54l22.61,44.5ZM139.25,130.42c3.1-7.92,7.46-14.62,8.05-23.46,1.3-19.55-12.72-20.91-14.06-2.08-.45,6.32,1.33,18.41,3.94,24.14.53,1.16-.48,1.81,2.08,1.4ZM131.76,150.45c-10.95,12.7-11.11,35.82-2.94,49.92,8.29,14.3,24.62,16.3,32.19.55-12.03-15.4-20.62-33.04-29.25-50.47Z"></path>
 <path d="M222.88,73.62c36.11,4.87,29.44,64.63,1.5,76.01l.14,1.31c10.35,18.67,16.44,41.53,27.34,59.69,2.58,4.3,5.07,8.8,10.36,10.13,2.41,6.26-5.7,7.19-10.22,6.81-8.54-.72-12.56-9.57-15.8-16.29-6.93-14.37-11.99-30.6-18.97-45.03-1.74-3.6-3.47-8.52-6.86-10.64v46.5c0,.41,3.69,4.47,2,7.5h-19c-.86-4.18,2.34-6.66,2.91-10.59.97-6.62-.98-14.13,1.13-20.87-2.71-29.21,3.47-64.6-.02-93.07-.53-4.3-4.33-6.59-3.03-11.47,8.91.86,19.86-1.17,28.5,0ZM210.38,146.62c27.32-2.33,34.35-67.99,1.65-65.86l-1.55,1.51-.1,64.35Z"></path>
 <path d="M125.46,22.74l10.96.05c-1.16-7.42,3.99-14.26,11.48-15.03,19.58-2.03,25.41,27.68,4.51,29.04,9.05,40.8-52.17,40.81-44.01.01-18.53-1.35-15.92-27.54,1.52-29.03,9.96-.85,14.99,5.53,15.54,14.96ZM121.43,26.78c2.41-8.16.09-15.89-9.51-16.07-17.51-.33-18.52,27.11,1.5,23.08-15.92,40.56,50.94,41.16,34.01,0,21.74,4.1,18.83-26.06-.45-22.95-7.28,1.18-9.34,9.92-6.56,15.93-6.39-1.42-12.63-1.41-18.99,0Z"></path>
 <path d="M113.53,245.74c18.73-4.28,19.78,27.53,6.58,30.57-18.59,4.28-19.24-27.68-6.58-30.57ZM116.48,247.73c-8.88.8-7.88,30.96,3.36,25.31,4.85-2.44,5.54-26.11-3.36-25.31Z"></path>
 <path d="M14.56,245.77c19.1-4.95,19.34,27.61,6.55,30.54-18.37,4.2-19.25-27.24-6.55-30.54ZM17.56,247.65c-8.12,1.16-7.93,25.95.76,25.96s8.2-27.24-.76-25.96Z"></path>
 <path d="M49.82,256.52c20.14-3.61,17.54,24.12-1.29,19.78-3.08-.71-5.77-3.07-3.22-5.78,15.45,12.28,18.47-18.24.51-9.01l.99-16c4.42.28,8.84-.2,13.24-.34,4.83-.15,2.02,4.53.1,5.18-2.52.86-7.53-.72-9.4.6l-.94,5.56Z"></path>
 <path d="M204.32,276.52l-1.5-2.49c4.92-4.58,17.74-16.61,13.07-23.84-4.97-5.66-9.56,4.29-10.58,4.31s-1.61-2.05-1.3-3.26c2.53-10.13,24.45-7.7,16.2,9.18l-10.39,11.09c4.94.29,8.59.36,12.99-1.98l-.99,6.99h-17.5Z"></path>
 <path d="M142.83,271.53c2.3-.56,3.69,1.68,5.57,1.99,10.81,1.79,10.03-14.4-.58-13l6.26-6.28c2.27-4.31-2.18-7.06-6.24-5.21-.27.12-5.15,4.85-4.99.99.01-.32,3.78-4.02,4.68-4.29,9.74-2.9,16.84,5.17,8.32,12.29,11.58,6.75,5.38,19.86-7.53,18.52-3.09-.32-6.13-1.3-5.48-5.02Z"></path>
 <path d="M255.82,245.52l-9.89,30.42c-.98,1.44-6.34.92-5.97-1.73l10.85-24.68c-5.3-.66-9.12.37-13.99,1.99l1-5.99h18Z"></path>
 <path d="M77.42,40.78H13.92c-.17,0-1.57-1.35-1.5-1.99,12.82-.24,25.71.27,38.54.03,7.07-.13,14.44-1.73,22.01-1.09,2.26.19,4.66-.13,4.45,3.05Z"></path>
 <path d="M184.42,40.78c-.21-3.18,2.19-2.86,4.45-3.05,7.58-.63,14.94.96,22.01,1.09,12.83.24,25.72-.27,38.54-.03.07.64-1.33,1.99-1.5,1.99h-63.5Z"></path>
 <polygon points="125.83 308.52 125.83 311.52 82.83 310.51 99.28 308.48 125.83 308.52"></polygon>
 <polygon points="182.82 309.53 163.36 311.56 139.82 311.52 139.82 308.52 182.82 309.53"></polygon>
 <polygon points="188.82 265.52 176.82 265.52 176.82 261.52 187.17 261.68 188.38 262.46 188.82 265.52"></polygon>
 <rect x="78.82" y="261.53" width="11.01" height="3.99"></rect>
 <path d="M84.09,36.94c4.61-1.24,3.75,5.3.7,5.78-2.72.42-4.99-4.63-.7-5.78Z"></path>
 <path d="M131.43,307.61c3.71-1.14,6.04,2.61,3.43,4.44-3.91,2.74-7.31-3.24-3.43-4.44Z"></path>
 <path d="M179.32,41.68c-.46.73-4.18,1.7-4.84-.47-2.14-6.94,7.96-4.49,4.84.47Z"></path>
</g></g>
</defs>
<use href="#ceraBorde" fill="#3f0a15" transform="translate(1 4)"/>
<use href="#ceraBorde" fill="url(#ceraLuz)"/>
<use href="#ceraBorde" fill="url(#ceraRibete)" opacity=".58"/>
<g stroke-linecap="round">
<path d="M15 80Q16 59 30 48M47 28Q55 22 65 21M81 14Q87 11 98 12M156 29Q168 37 170 43" stroke="#f4afa2" opacity=".6" stroke-width="3"/>
<path d="M17 136Q11 124 13 115M78 16Q88 12 111 14M181 129Q171 154 159 162" stroke="#f49a8b" opacity=".48" stroke-width="1.7"/>
</g>
<circle cx="100" cy="101" r="78" stroke="#bb4651" stroke-width="4"/>
<circle cx="100" cy="99" r="78" fill="url(#ceraCentro)" stroke="#57081e" stroke-width="4"/>
<circle cx="100" cy="99" r="73" stroke="#38061a" stroke-width="3"/>
<circle cx="100" cy="97" r="73" stroke="#ce5b5f" stroke-width="1.5"/>
<circle cx="100" cy="99" r="68" stroke="#f0ad85" opacity=".58" stroke-width="1.3"/>
<use href="#grabado" fill="#3d0617" transform="translate(0 3)"/>
<use href="#grabado" fill="url(#ceraOro)"/>
</svg></div>
 </div>
 <button type="button" class="lacre" id="lacre" aria-label="Abrir la invitación de Mili y Rorro"></button>
 </div>
 <div class="sobre-pie"><div class="hand">Tocá el sello para abrir</div><span class="sr" id="carga" aria-live="polite"></span><button class="solo" type="button" id="solo">Ver los datos de la fiesta</button></div>
</div>`;

exports.cortaEstilo = `#sobre{position:fixed;inset:0;z-index:20;isolation:isolate;display:grid;place-items:center;align-content:center;gap:26px;touch-action:none;overscroll-behavior:none;
  transition:opacity .7s var(--ease),visibility 0s .8s}
#sobre.abierto{opacity:0;visibility:hidden}
.env{position:relative;width:min(86vw,440px);aspect-ratio:1.45;cursor:pointer;perspective:1100px;animation:envIn 1s cubic-bezier(.34,1.4,.64,1) .1s both}
.env-flota{position:absolute;inset:0;animation:envFlota 5s ease-in-out 1.2s infinite}
@keyframes envIn{from{opacity:0;transform:translateY(40px) scale(.9) rotate(-3deg)}}
@keyframes envFlota{0%,100%{transform:translateY(0) rotate(-.6deg)}50%{transform:translateY(-6px) rotate(.6deg)}}
.env-back{position:absolute;inset:0;border-radius:14px;padding:9px;background:var(--airmail);box-shadow:0 30px 60px -28px rgba(31,58,99,.5)}
.env-back::after{content:"";position:absolute;inset:9px;border-radius:7px;background:linear-gradient(180deg,#cdb994,#e0cfb0 55%,#e9dcc4)}
.carta{position:absolute;left:6%;right:6%;top:7%;bottom:6%;z-index:2;border-radius:3px;background:linear-gradient(180deg,#fffef9,#fbf5ea) ,var(--grain);box-shadow:0 1px 2px rgba(31,58,99,.18),0 6px 14px -8px rgba(31,58,99,.35);
  display:grid;padding:7px;color:var(--vino)}
.carta-in{border:1px solid rgba(122,31,56,.45);outline:1px solid rgba(122,31,56,.2);outline-offset:-4px;border-radius:2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:6px 10px;text-align:center}
.carta .k{font:700 8.5px Figtree,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:var(--tinta)}
.carta svg{width:min(68%,230px);height:auto;display:block;margin:2px 0 1px}
.carta .f{font:500 clamp(10.5px,3vw,13px)/1.2 Lora,Georgia,serif;color:var(--tinta)}
.carta .l{font:600 clamp(8.5px,2.4vw,10.5px)/1.2 Figtree,sans-serif;letter-spacing:.06em;color:var(--ink-70)}
.carta .orla{width:44px;height:8px;color:var(--vino);opacity:.7}
.bolsillo{position:absolute;inset:0;z-index:3;border-radius:14px;padding:9px;background:var(--airmail);clip-path:polygon(0 0,50% 58%,100% 0,100% 100%,0 100%)}
.bolsillo::after{content:"";position:absolute;inset:9px;border-radius:7px;background:linear-gradient(180deg,#f3e8d6,var(--sobre)) ,var(--grain);clip-path:polygon(0 0,50% 57%,100% 0,100% 100%,0 100%)}
.solapa{position:absolute;left:0;right:0;top:0;height:60%;z-index:4;transform-origin:50% 0}
.solapa i{position:absolute;inset:0}
.solapa .cara{background:var(--airmail);clip-path:polygon(0 0,100% 0,50% 100%);border-radius:14px 14px 0 0}
.solapa .cara::after{content:"";position:absolute;left:9px;right:9px;top:9px;bottom:8%;background:linear-gradient(180deg,#efe2cb,#e6d6bb);clip-path:polygon(0 0,100% 0,50% 100%)}
.solapa .dorso{opacity:0;clip-path:polygon(0 0,100% 0,50% 100%);background:radial-gradient(circle at 50% 50%,rgba(240,200,205,.55) 0 1.3px,transparent 1.8px) 0 0/11px 11px,linear-gradient(180deg,#22386a,#182a52)}
.solapa .sh{position:absolute;inset:0;background:#0b1428;opacity:0;pointer-events:none}.solapa .dorso .sh{opacity:.45}
.env-flota .solapa{will-change:transform}
.carta .sh{position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(16,28,56,.35),transparent 60%);opacity:0;pointer-events:none}
.sobre-fondo{position:absolute;inset:0;z-index:-1;background:var(--papel) var(--grain)}
.env .pa{position:absolute;right:26px;bottom:24px;color:var(--vino);z-index:5;font-size:12px}
.env .para{position:absolute;left:24px;bottom:18px;z-index:5;max-width:44%}
.env .para small{display:block;color:var(--ink-70)}
.env .para b{display:block;font:italic 500 clamp(16px,4.3vw,21.6px)/1.02 Lora,Georgia,serif;color:var(--tinta)}
.env .ms{position:absolute;right:20px;bottom:44px;width:74px;height:74px;color:var(--vino);opacity:.78;transform:rotate(-12deg);z-index:5}
.lacre{-webkit-tap-highlight-color:transparent;outline:none;position:absolute;left:50%;top:60%;z-index:6;width:clamp(70px,19vw,84px);aspect-ratio:1;height:auto;margin:0;border:0;padding:0;background:none;cursor:pointer;translate:-50% -50%;border-radius:50%}
.lacre i{position:absolute;inset:0;border-radius:47% 53% 50% 50%/52% 47% 53% 48%;display:grid;place-items:center;
  background:radial-gradient(circle at 36% 30%,#8f3049,#651a30 58%,#33091a);box-shadow:0 2px 0 rgba(255,255,255,.12) inset,0 -3px 6px rgba(0,0,0,.3) inset,0 8px 18px -6px rgba(78,18,38,.65);
  font:500 24px/1 Lora,Georgia,serif;color:rgba(255,240,240,.92);text-shadow:0 -1px 0 rgba(0,0,0,.35);transform:rotate(-6deg)}
.lacre i::before{content:"";position:absolute;inset:10px;border-radius:50%;border:1.5px solid rgba(255,255,255,.16);box-shadow:inset 0 1px 2px rgba(0,0,0,.25)}
.lacre i:nth-child(1){clip-path:polygon(-30% -30%,54% -30%,54% 0,46% 38%,58% 62%,44% 100%,44% 130%,-30% 130%)}
.lacre i:nth-child(2){clip-path:polygon(54% -30%,130% -30%,130% 130%,44% 130%,44% 100%,58% 62%,46% 38%,54% 0)}
.lacre i.entero{clip-path:none;z-index:1}
.lacre::after{content:"";position:absolute;inset:-8px;border-radius:50%;box-shadow:0 0 0 0 rgba(122,31,56,.35)}
.lacre.listo::after{animation:latido 2.4s ease-out infinite}
@keyframes latido{0%{box-shadow:0 0 0 0 rgba(122,31,56,.4)}70%,100%{box-shadow:0 0 0 18px rgba(122,31,56,0)}}
.lacre:active i{transform:rotate(-6deg) scale(.94)}
.lacre:focus-visible{outline:none}.lacre:focus-visible i.entero{box-shadow:0 0 0 3px #fffdf8,0 0 0 6px var(--vino)}
.sobre-pie{text-align:center;color:var(--ink-70);transition:opacity .3s}
.sobre-pie .hand{font-size:25px;color:var(--tinta)}
.sobre-pie .carga{margin-top:4px;font:italic 500 15.2px Lora,Georgia,serif}
.sobre-pie .solo{display:inline-block;margin-top:14px;min-height:44px;padding:10px 6px;color:var(--tinta);font:500 16px Figtree,sans-serif;text-decoration:underline;text-underline-offset:3px;background:none;border:0;cursor:pointer}

#sobre.abriendo .env,#sobre.abriendo .env-flota{animation:none}
#sobre.abriendo .lacre::after{animation:none;opacity:0}
#sobre.abriendo .sobre-pie{opacity:0}
@media (prefers-reduced-motion:reduce){.env,.env-flota{animation:none}}`;

exports.cortaHTML = `<div id="sobre" role="dialog" aria-modal="true" aria-label="Invitación cerrada">
 <button id="musicaFondo" type="button" aria-label="Música de fondo" aria-pressed="true" title="Silenciar música">
 <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
 <path d="M3 9h4l5-4v14l-5-4H3z"/>
 <path class="ondas" d="M15.6 8.5a5 5 0 0 1 0 7M18.4 5.6a9 9 0 0 1 0 12.8"/>
 <path class="cruz" d="m16 9 6 6m0-6-6 6"/>
 <path class="espera" d="M16 9v6m4-6v6"/>
 </svg>
 <span aria-hidden="true">Con música</span>
</button>
 ${sombra}
 <div class="env" id="env"><div class="env-flota">
 <div class="env-back"></div>
 <div class="carta" aria-hidden="true"><div class="carta-in"><span class="k">Nos casamos</span><div id="cartaLogo"></div><svg class="orla" viewBox="0 0 44 8" fill="none" stroke="currentColor" stroke-width="1"><path d="M1 4h15M28 4h15"/><path d="M22 7.2c-2.4-1.6-4-2.8-4-4.3a2 2 0 0 1 4-.6 2 2 0 0 1 4 .6c0 1.5-1.6 2.7-4 4.3z" fill="currentColor" stroke="none"/></svg><span class="f">Viernes 5 de marzo de 2027</span></div><b class="sh"></b></div>
 <div class="bolsillo"></div>
 <div class="solapa"><i class="cara"><b class="sh"></b></i><i class="dorso"><b class="sh"></b></i></div>
 <svg class="ms" viewBox="0 0 120 120" data-pm="BUENOS AIRES|05·03|2027" aria-hidden="true"></svg>

 <div class="para"><small class="post">Para</small><b>vos, que no podés faltar</b></div>
 <button class="lacre" id="lacre" aria-label="Abrir la invitación"><i aria-hidden="true">M&amp;R</i><i aria-hidden="true">M&amp;R</i><i class="entero">M&amp;R</i></button>
 </div></div>
 <div class="sobre-pie"><div class="hand">Tocá el sello para abrir <span aria-hidden="true">✦</span></div><div class="carga" id="carga" aria-live="polite"></div>
 <button class="solo" id="solo" type="button">Ver solo los datos</button></div>
</div>`;
