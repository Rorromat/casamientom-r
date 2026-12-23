'use strict';
// node tests/golf-organizador.cjs. Solo archivos locales y snapshots ficticios.
// MYR_CAPTURAS guarda el ranking y el historial según el tamaño de pantalla.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash,randomBytes,randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const {adaptador}=require('./integracion-vivo.cjs');
const {memoria}=require('../invitacion/tests/memoria.cjs');
const {operaciones}=require('../invitacion/tests/recorrido.cjs');

const leer=archivo=>fs.readFileSync(path.resolve(__dirname,'..',archivo),'utf8');
const hash=d=>createHash('sha256').update(d).digest('hex');
const ahora=Date.parse('2026-12-20T12:00:00Z');
const jugador=i=>hash('perfil ficticio '+i);
// Orden independiente de la inserción. Dos perfiles homónimos cruzan el corte
// y el empate de tres personas se define primero por golpes y luego por fecha.
const tabla=[
 ['Marina Duval',24302,9,40],
 ['Luca San Martín',21987,8,21],
 ['Flor Núñez',21987,8,22],
 ['Teo Ramos',21987,11,20],
 ['Julieta Méndez',21231,12],
 ['Marcos Funes',20980,9],
 ['Aldana Ledesma',20770,10],
 ['Silvia Díaz',20120,11],
 ['Clara Eugenia Montiel de la Vega y Fernández',19995,10],
 ['Alex Ruiz',19980,10],
 ['Alex Ruiz',19302,11],
 ['Ágata Prueba Sur',18870,13],
 ['Iván del Río',0,18]
];
const vueltas=[22001,23110,22582,23430,22898,23540,23820,22220,23898,22410,24302,23555,22651];

function ronda(db,i,puntos,golpes,minuto,nombre=tabla[i][0],perfil=true){
 const creado=ahora-86400000+minuto*60000;
 return db.set('myrGolf/'+randomUUID(),{nombre,puntos,golpes,creado,...(perfil?{jugador:jugador(i)}:{})});
}
async function preparar(){
 const db=memoria('organizador'),llave=randomBytes(32);
 const motor=globalThis.crearMYR({...db,modo:'boda',ahoraMs:()=>ahora});
 assert((await motor.admin({accion:'inicializar',llave:llave.toString('base64url')})).ok);
 assert((await motor.admin({accion:'control',abierta:true})).ok);
 for(let i=tabla.length-1;i>0;i--){
   const [nombre,puntos,golpes,minuto=i]=tabla[i];
   await ronda(db,i,puntos,golpes,minuto,nombre,i!==11);
 }
 await ronda(db,9,16891,14,25);
 for(const [i,puntos] of vueltas.entries()){
   // Primera vuelta anterior a la incorporación de identificadores personales.
   await ronda(db,0,puntos,9,30+i,tabla[0][0],i!==0);
 }
 // Excluir tanto un alias antiguo como el de un perfil con otras partidas visibles.
 await ronda(db,0,31000,4,43,'  ÁGATA   PRUEBA ');
 await ronda(db,0,32000,4,44,'Ágata Prueba',false);
 return {db,huella:hash(llave)};
}

async function montar(p,db,huella){
 const origen='http://127.0.0.1:47858';
 const html=leer('index.html').replace(/<script defer src="vendor\/firebase[^"]+"><\/script>/g,'')
   .replace('<script defer src="rsvp.js"></script>','<script defer src="rsvp.js"></script><script defer src="qa.js"></script>')
   .replace("setSync('busy','Conectando…');fbInit();","setSync('on','Prueba local');window.iniciarQA();");
 const filtro=/const huellaExcluida='[a-f0-9]{64}'/;
 const panel=leer('rsvp.js'),original=leer('invitacion/web/firebase.js').match(filtro)?.[0];
 assert(original&&panel.includes(original),'El organizador debe aplicar la misma exclusión que la tarjeta');
 const js=panel.replace(/fingerprint='[a-f0-9]{64}'/,"fingerprint='"+huella+"'")
   .replace(filtro,"const huellaExcluida='"+hash('ágata prueba')+"'");
 const archivos={'/':html,'/rsvp.js':js,'/rsvp.css':leer('rsvp.css'),'/invitaciones.js':leer('invitaciones.js'),'/qa.js':'('+adaptador.toString()+')();'};
 await p.route('**/*',ruta=>{
   const {origin,pathname}=new URL(ruta.request().url());
   if(origin!==origen||!Object.hasOwn(archivos,pathname))return ruta.abort();
   const tipo=pathname==='/'?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
   return ruta.fulfill({body:archivos[pathname],contentType:tipo+'; charset=utf-8'});
 });
 await p.exposeFunction('almacenQA',operaciones(db));
 await p.addInitScript(t=>{
   Date.now=()=>t;
   HTMLMediaElement.prototype.play=async()=>{};
   window.AudioContext=window.webkitAudioContext=undefined;
 },ahora);
 await p.goto(origen);
 await p.click('#splashSobre');await p.click('#splashGo');
 await p.waitForSelector('#splash',{state:'detached'});
 await p.click('[data-iv=confirmaciones]');
 await p.click('#myr-panel [data-tab=golf]');
}
async function captura(p,nombre){
 if(!process.env.MYR_CAPTURAS)return;
 fs.mkdirSync(process.env.MYR_CAPTURAS,{recursive:true});
 const archivo=nombre+'-'+p.viewportSize().width+'.png';
 await p.screenshot({path:path.join(process.env.MYR_CAPTURAS,archivo),animations:'disabled'});
}

const normalizar=t=>t.replace(/(\d)[.,\s](?=\d{3}\b)/g,'$1');
const botones='#myr-panel .t-golf button[data-golf]';
async function comprobar(p,esperados){
 const lista=p.locator(botones);
 await lista.nth(esperados.length-1).waitFor();
 const filas=await lista.evaluateAll(bs=>bs.map(b=>({
   nombre:b.querySelector('.golf-nombre').innerText,
   puntos:b.querySelector('.golf-puntos').innerText,
   golpes:b.querySelector('.golf-datos small').innerText
 })));
 assert.equal(filas.length,esperados.length,'Una fila por perfil en el ranking');
 for(const [i,[nombre,puntos,golpes]] of esperados.entries()){
   assert.equal(filas[i].nombre,nombre,'Nombre incorrecto en fila '+(i+1));
   assert.equal(filas[i].golpes,golpes+' golpes','Golpes de '+nombre);
   assert.match(normalizar(filas[i].puntos),new RegExp('\\b'+puntos+'\\b'),'Puntaje incorrecto de '+nombre);
 }
 assert(await p.locator('#myr-panel #table').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'La tabla se desborda');
}
async function historial(p,i,puntajes,mejor,jugar){
 const fila=p.locator(botones).nth(i);
 const nombre=await fila.locator('.golf-nombre').innerText();
 await fila.click();
 const dialogo=p.locator('#myr-panel dialog[open]');
 await dialogo.waitFor();
 const partidas=dialogo.locator('.golf-historial li');
 async function verificar(puntos,record){
   await partidas.nth(puntos.length-1).waitFor();
   assert.equal(await dialogo.locator('#modal-title').innerText(),nombre);
   const textos=await partidas.allInnerTexts();
   assert.equal(textos.length,puntos.length,'El historial incluye solo partidas de este perfil');
   for(const [n,v] of puntos.entries()){
     assert.match(normalizar(textos[n]),new RegExp('\\b'+v+'\\b'),'Orden de la partida '+(n+1));
   }
   const destacada=dialogo.locator('.golf-historial li.golf-mejor');
   assert.equal(await destacada.count(),1);
   assert.match(normalizar(await destacada.innerText()),new RegExp('\\b'+record+'\\b'));
   assert(await dialogo.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'El historial se desborda');
 }
 await verificar(puntajes,mejor);
 if(i===0)await captura(p,'historial');
 if(jugar){
   const actual=await dialogo.elementHandle();
   await actual.evaluate(el=>el.addEventListener('close',()=>{el.dataset.cerrado='si'},{once:true}));
   await jugar();
   await verificar([24871,...puntajes],24871);
   assert(await actual.evaluate(e=>e.isConnected&&e.open&&!e.dataset.cerrado),'Se cerró el historial al actualizar la lista');
 }
 if(i===9)await p.keyboard.press('Escape');
 else await dialogo.locator('#close').click();
 await dialogo.waitFor({state:'detached'});
 const puesto=jugar?1:i+1;
 await p.waitForFunction(pos=>document.querySelector('#myr-panel').shadowRoot.activeElement?.dataset.golf===String(pos),puesto);
}
async function csv(p){
 // Se exportan todos los jugadores del filtro aunque la lista siga contraída.
 const [descarga]=await Promise.all([p.waitForEvent('download'),p.click('#myr-panel #export')]);
 const contenido=fs.readFileSync(await descarga.path(),'utf8').trim();
 await descarga.delete();
 const filas=contenido.split(/\r?\n/).slice(1).map(s=>s.slice(1,-1).split('";"'));
 assert.equal(filas.length,tabla.length,'El CSV debe incluir una sola fila por jugador');
 for(const [i,[nombre,puntos]] of tabla.entries()){
   assert(filas[i].includes(nombre),'Falta '+nombre+' en la fila '+(i+1)+' del CSV');
   assert(filas[i].includes(String(puntos)),'Puntaje de '+nombre+' en el CSV');
 }
 assert(!/[a-f0-9]{64}/.test(contenido),'Los identificadores quedan fuera del CSV');
}
async function probar(browser,viewport){
 const {db,huella}=await preparar();
 const p=await browser.newPage({viewport,hasTouch:viewport.width<600,isMobile:viewport.width<600,
  reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'America/Argentina/Buenos_Aires'});
 const errores=[];
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>errores.push(e.message));
 try{
   await montar(p,db,huella);
   const mas=p.locator('#myr-panel #golf-mas'),filtro=p.locator('#myr-panel #state'),buscar=p.locator('#myr-panel #search');
   await comprobar(p,tabla.slice(0,10));
   await p.mouse.move(0,0);
   await p.locator('#myr-panel [data-tab=golf]').evaluate(e=>{
     scrollBy({top:e.getBoundingClientRect().top-document.querySelector('.top').offsetHeight-12,behavior:'instant'});
   });
   await captura(p,'golf');
   await csv(p);
   await historial(p,0,[...vueltas].reverse(),24302);
   await mas.click();
   await comprobar(p,tabla);
   assert(!await mas.isVisible(),'No quedan perfiles');
   await historial(p,9,[16891,19980],19980);
   await historial(p,10,[19302],19302);
   await filtro.selectOption('top');
   await comprobar(p,tabla.slice(0,10));
   assert(!await mas.isVisible(),'Top 10 debe limitar la lista');
   await buscar.fill('alex');
   await comprobar(p,[tabla[9]]);
   await filtro.selectOption('all');
   await comprobar(p,tabla.slice(9,11));
   await buscar.fill('agata');
   await comprobar(p,[tabla[11]]);
   await buscar.fill('');await buscar.blur();
   // Una partida nueva mueve a uno de los dos Alex al primer puesto mientras
   // sigue abierto su historial. Se conserva el perfil, sin mezclar homónimos.
   await mas.click();
   await comprobar(p,tabla);
   await historial(p,10,[19302],19302,()=>ronda(db,10,24871,7,45));
   await p.locator(botones).first().filter({hasText:'Alex Ruiz'}).waitFor();
   await comprobar(p,[['Alex Ruiz',24871,7],...tabla.slice(0,10),...tabla.slice(11)]);
   assert.equal((await db.list('myrGolf')).length,tabla.length+vueltas.length+3);
   assert.deepEqual(errores,[]);
   console.log('OK Golf del organizador '+viewport.width+' px. Ranking, historial, perfiles, filtros y cambios en vivo.');
 }finally{await p.close()}
}

(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
   args:['--mute-audio','--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
 try{
   await probar(browser,{width:390,height:844});
   await probar(browser,{width:1280,height:900});
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
