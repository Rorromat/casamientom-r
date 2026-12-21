'use strict';
// Regenera las cuatro páginas públicas y la tarjeta de WhatsApp con la marca local.
// Desde la raíz de spark, ejecutar: node herramientas/portada.cjs https://dominio.web.app
// Con --solo-html conserva la JPG existente y solo actualiza metadatos y maquetación.
const fs = require('node:fs');
const path = require('node:path');
const web = path.join(__dirname, '..', 'web');
const url = new URL(process.argv.slice(2).find(x => !x.startsWith('--')) || 'https://casamiento-mili-y-rorro.web.app/');
if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password)
  throw Error('Se necesita el origen HTTPS del sitio, sin ruta, clave ni parámetros.');
const root = url.origin + '/';
const brand = fs.readFileSync(path.join(web, 'marca.svg'), 'utf8').trim()
  .replace('<svg ', '<svg role="img" aria-label="Mili y Rorro" ');
if(!brand.startsWith('<svg ') || /<script|<image|foreignObject|href=|url\(|\son\w+=/i.test(brand)) throw Error('Revisá la marca local.');

// Cierre de lacre con relieve. Los contornos irregulares evitan el aspecto de un botón.
const wax = `<svg aria-hidden="true" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
<defs>
 <linearGradient id="wax" x1=".1" y1=".1" x2=".92" y2=".9">
  <stop stop-color="#c2646a"/><stop offset=".18" stop-color="#9b3745"/><stop offset=".47" stop-color="#6e162a"/><stop offset=".76" stop-color="#8c2434"/><stop offset=".95" stop-color="#60172a"/>
 </linearGradient>
 <linearGradient id="wax2" x1=".6" y1="0" x2=".3" y2="1">
  <stop stop-color="#65172a"/><stop offset=".4" stop-color="#90263c"/><stop offset=".9" stop-color="#781e30"/><stop offset="1" stop-color="#a53b4b"/>
 </linearGradient>
 <linearGradient id="gold" x1="0" y1="0" x2=".6" y2="1">
  <stop stop-color="#d7a260"/><stop offset=".35" stop-color="#fff3cb"/><stop offset=".82" stop-color="#efc48b"/><stop offset="1" stop-color="#ce9856"/>
 </linearGradient>
 <path id="outline" d="M62 6C73 4 82 8 89 12C100 16 104 14 111 27C118 38 114 40 119 50C125 62 120 67 120 79C118 92 110 94 107 101C100 113 90 112 82 117C72 124 59 119 52 120C41 121 37 113 26 109C14 103 17 96 11 87C5 77 6 71 7 60C8 50 6 42 14 35C22 27 24 20 35 16C47 12 51 6 62 6Z"/>
</defs>
<use href="#outline" fill="#4c1123" transform="translate(0 3)"/>
<use href="#outline" fill="url(#wax)" stroke="#842737" stroke-width="1"/>
<circle cx="64" cy="64" r="48" fill="url(#wax2)" stroke="#561427" stroke-width="2.5"/>
<circle cx="64" cy="64" r="46" fill="none" stroke="#c85f65" stroke-width="1.5"/>
<circle cx="64" cy="64" r="42" fill="none" stroke="#e6b583" stroke-opacity=".85" stroke-width="1.25"/>
<g fill="url(#gold)" font-family="Georgia,serif" text-anchor="middle"><text x="64" y="75" font-size="30" letter-spacing="-1">M<tspan font-size="22" font-style="italic">&amp;</tspan>R</text>
<path d="M64 44C59 40 56 36 59 34C61 32 63 34 64 36C65 34 67 32 69 34C72 36 69 40 64 44Z"/>
<path d="M43 88h16v1H43zm26 0h16v1H69zm-5-3 3 3.5-3 3.5-3-3.5z"/></g>
</svg>`;
const plane = `<svg aria-hidden="true" viewBox="0 0 310 260" xmlns="http://www.w3.org/2000/svg">
 <path d="M-12 198C43 162 137 229 141 167C144 126 58 121 73 164C89 212 215 122 221 86"
  fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-dasharray="6 9"/>
 <g transform="translate(198 55) rotate(-4)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none">
  <path d="M-9-9 54-41 32 22 13 5 3 17 4-2Z" fill="#faf3e3"/>
  <path d="M4-2 54-41 13 5M3 17 13 5"/>
  <path d="M-15 8l-17 11M-8 14l-10 8"/>
 </g>
</svg>`;
const post = `<svg aria-hidden="true" viewBox="0 0 310 225" xmlns="http://www.w3.org/2000/svg">
<g transform="translate(183 99) rotate(13)" fill="none" stroke="currentColor">
 <circle r="79" stroke-width="2.6"/>
 <circle r="73" stroke-width="1.2"/>
 <circle r="48" stroke-width="1.7"/>
 <circle r="44" stroke-width="1" stroke-dasharray="1 3"/>
 <path id="stampTop" d="M-55 0A55 55 0 0 1 55 0" stroke="none"/>
 <path id="stampBot" d="M-66 0A66 66 0 0 0 66 0" stroke="none"/>
 <g fill="currentColor" stroke="none" text-anchor="middle" font-family="Georgia,serif">
  <text font-size="14" letter-spacing="1.6"><textPath href="#stampTop" startOffset="50%">CORREO AÉREO</textPath></text>
  <text font-size="15" letter-spacing="2.5"><textPath href="#stampBot" startOffset="50%">ARGENTINA</textPath></text>
  <text y="-7" font-size="15" letter-spacing="2">05 MAR</text>
  <text y="18" font-size="21" letter-spacing="2">2027</text>
  <path d="M-61-5l2 4 4 1-4 1-2 4-2-4-4-1 4-1zM61-5l2 4 4 1-4 1-2 4-2-4-4-1 4-1z"/>
 </g>
 <path d="M-31-1h62M-20 25h40" stroke-width="1.2"/>
</g>
<g fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(-8 70 135)">
 ${[0,10,20,30,40].map(y=>'<path transform="translate(0 '+y+')" d="M8 128c44-30 73 20 118-4"/>').join('')}
</g>
</svg>`;
// La textura se dibuja dentro de la propia página y nunca solicita archivos externos.
const paper = `<svg class="grain" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><filter id="fibra"><feTurbulence baseFrequency=".74" numOctaves="3" type="fractalNoise" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#fibra)"/></svg>`;
const shared = `
:root{--vino:#751c35;--azul:#203759;--sombra:#76563a;--papel:#fff9ed;--linea:#be9e74;--sellos:repeating-linear-gradient(128deg,#7b2038 0 15px,#f9f1df 15px 31px,#253c61 31px 46px,#f9f1df 46px 62px)}
*{box-sizing:border-box}
body,h1,p{margin:0}
body{color:var(--azul);background:radial-gradient(ellipse at 28% 15%,#fcf6e7 0%,#e8dac2 87%,#deccb0 100%);font:17px/1.5 Georgia,serif;text-align:center}
svg{display:block;width:100%}
.letter{position:relative;isolation:isolate;background:var(--sellos);border-radius:4px;box-shadow:0 26px 55px -23px #583e244b,0 8px 18px -6px #50371935}
.sheet{position:relative;isolation:isolate;background:radial-gradient(ellipse at 60% 42%,#fffdf3 3%,#fcf6e8 70%,#f5ead3 100%);overflow:hidden}
.sheet:before{content:'';position:absolute;inset:13px;border:1px solid #bd9e746e;pointer-events:none}
.grain{position:absolute;inset:0;opacity:.145;z-index:2;pointer-events:none;mix-blend-mode:multiply}
.wordmark{color:var(--vino);margin-inline:auto}
.stamp,.plane{position:absolute;pointer-events:none}
.plane{color:#243f63;opacity:.86}
.stamp{color:#873146;opacity:.73}
.wax{margin-inline:auto;transform:rotate(-7deg);filter:drop-shadow(1px 4px 4px #44101638)}
.kicker{font:600 16px/1.25 'Segoe UI',Arial,sans-serif;letter-spacing:.30em;padding-left:.30em;text-transform:uppercase}
.fecha{display:flex;align-items:center;justify-content:center;gap:.7em;font-family:Georgia,serif;line-height:1.2;color:var(--azul)}
.fecha:before,.fecha:after{content:"";width:1.6em;border-top:1px solid #ad895b}
`;

const date = '5 de marzo de 2027';
const title = 'Mili y Rorro · ¡Nos casamos!';
const description = 'Nos casamos el 5 de marzo de 2027. ¡Nos encantaría que nos acompañes!';
const alt = 'Mili y Rorro · Nos casamos el 5 de marzo de 2027';
const art = `<div class="plane">${plane}</div>
<div class="stamp">${post}</div>
<div class="wax">${wax}</div>
<p class="kicker">Nos casamos</p>
<div class="wordmark">${brand}</div>
<time class="fecha" datetime="2027-03-05">${date}</time>`;

const poster = `<!DOCTYPE html><html lang="es-AR"><head><meta charset="utf-8"><style>${shared}
body{width:1200px;height:630px;display:grid;place-items:center}
.letter{width:1150px;height:580px;padding:12px}
.sheet{height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center}
.wax{width:117px;margin-bottom:30px}
.kicker{font-size:23px}
.wordmark{width:548px;margin:35px auto 40px}
.fecha{font-size:38px}
.plane{left:-14px;bottom:25px;width:307px}
.stamp{right:-8px;top:36px;width:307px}
</style></head><body><main class="letter"><div class="sheet">${art}${paper}</div></main></body></html>`;

function landing(file) {
  const canonical = root + (file === 'index.html' ? '' : file);
  const pageTitle = file === 'confirmar.html' ? 'Mili y Rorro · Confirmá tu asistencia' : title;
  const instruction = file === 'confirmar.html' ? 'Para confirmar tu asistencia, usá el enlace completo que te mandamos por WhatsApp.' : 'Usá el enlace completo que te mandamos por WhatsApp.';
  return `<!DOCTYPE html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="same-origin">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>${pageTitle}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_AR">
<meta property="og:title" content="${pageTitle}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${root}portada.jpg">
<meta property="og:image:secure_url" content="${root}portada.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${pageTitle}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${root}portada.jpg">
<meta name="twitter:image:alt" content="${alt}">
<meta name="theme-color" content="#f9f1df">
<link rel="preconnect" href="https://www.gstatic.com" crossorigin>
<link rel="canonical" href="${canonical}">
<style>${shared}
body{display:grid;min-height:100vh;min-height:100svh;place-items:center;padding:clamp(14px,4vw,34px)}
.letter{width:min(100%,630px);min-width:0;padding:9px}
.sheet{padding:clamp(30px,5vh,52px) clamp(25px,7vw,44px) clamp(42px,7vh,68px)}
.plane{left:-10px;top:42px;width:34%}
.stamp{right:-5px;top:22px;width:33%}
.wax{width:clamp(70px,15vw,94px);margin-bottom:22px}
.kicker{font-size:clamp(12px,2.6vw,15px)}
.wordmark{width:min(100%,345px);margin:23px auto 22px}
.fecha{font-size:clamp(17px,4vw,23px);gap:.55em}
.fecha:before,.fecha:after{width:1.1em}
h1{margin:0 auto 12px;max-width:22ch;font:400 clamp(24px,5vw,32px)/1.15 Georgia,serif;text-wrap:balance;overflow-wrap:anywhere;color:var(--vino)}
h1:before{content:'';display:block;width:50px;border-top:1px solid #c4ab86;margin:clamp(24px,5vh,40px) auto clamp(24px,4vh,35px)}
#mensaje,noscript{font:400 clamp(16px,3.7vw,17px)/1.55 'Segoe UI',Arial,sans-serif;color:#454c59;margin:0 auto;max-width:39ch;text-wrap:pretty;overflow-wrap:anywhere}
button{font:600 16px/1.3 'Segoe UI',Arial,sans-serif;border-radius:25px;cursor:pointer;background:none;color:var(--vino);border:1px solid var(--vino);padding:12px 20px;margin:18px auto 0}
button:not([hidden]){display:block}
#otra,#simple:hover{background:var(--vino);color:white}
button:focus-visible{outline:3px solid var(--azul);outline-offset:4px}
#espera{height:3px;width:138px;border-radius:3px;margin:30px auto;background:#dfd0c3;overflow:hidden}
#espera:after{content:'';display:block;width:50%;height:100%;background:var(--vino);animation:pase 1.4s alternate infinite ease-in-out}
#espera:not([hidden]) + h1:before{display:none}
@keyframes pase{to{transform:translateX(100%)}}
@media(prefers-reduced-motion:reduce){#espera:after{animation:none}}
@media(max-width:450px){
 .letter{padding:6px}
 .sheet:before{inset:9px}
 .plane{top:42px}
 .stamp{top:20px}
}
@media(max-height:640px){
 .sheet{padding-top:24px;padding-bottom:29px}
 .wax{width:65px;margin-bottom:16px}
 .wordmark{max-width:285px;margin-block:17px}
 h1:before{margin-block:21px}
 .plane,.stamp{max-width:155px;top:16px}
}
</style>
</head>
<body>
<main class="letter">
<div class="sheet">
${art}
<div id="espera" hidden></div>
<h1 id="titulo">Abrí el enlace de la invitación</h1>
<p id="mensaje" role="status">${instruction} Si no lo encontrás, escribinos por privado.</p>
<button id="otra" hidden>Volver a intentar</button>
<button id="simple" hidden>Confirmar sin cargar las fotos</button>
<noscript>Activá JavaScript para usar la invitación.</noscript>
${paper}
</div>
</main>
<script defer src="/firebase.js"></script>
<script defer src="/motor.js"></script>
<script defer src="/medios.js"></script>
${file==='confirmar.html'?'':`<script defer src="/fluidez.js"></script>
<script defer src="/galeria.js"></script>
<script defer src="/movil.js"></script>`}
<script defer src="/personal.js"></script>
<script defer src="/entrada.js"></script>
</body>
</html>
`;
}

async function capture() {
  const {chromium} = require('playwright');
  const executablePath = process.env.CHROME_PATH || [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ].find(file => fs.existsSync(file));
  const browser = await chromium.launch({headless:true,executablePath,args:['--mute-audio','--disable-background-networking']});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1,offline:true});
    await page.route('**/*',route => route.abort());
    await page.setContent(poster);
    await page.evaluate(() => document.fonts.ready);
    for (const quality of [94,92,90,88,85,82,79,76]) {
      const jpeg = await page.screenshot({type:'jpeg',quality});
      if (jpeg.length >= 200000) continue;
      fs.writeFileSync(path.join(web,'portada.jpg'),jpeg);
      console.log('portada.jpg',jpeg.length,'bytes');
      return;
    }
    throw Error('La portada supera los 200 kB.');
  } finally {
    await browser.close();
  }
}

(async () => {
  if (!process.argv.includes('--solo-html')) await capture();
  for (const file of ['index.html','viajes.html','corta.html','confirmar.html']) {
    fs.writeFileSync(path.join(web,file),landing(file),'utf8');
  }
  require('./sobre.cjs').generar();
  console.log('Páginas listas para',root);
})().catch(e => { console.error(e.message); process.exitCode = 1; });
