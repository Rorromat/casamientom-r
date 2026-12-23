'use strict';
// node tests/ranking-recorrido.cjs. Tarjetas locales, Firebase en memoria y WAV de silencio.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {chromium}=require('playwright');
const {preparar,servidor,operaciones}=require('./recorrido.cjs');
const {memoria}=require('./memoria.cjs');
require('../web/motor.js');

const ahora=Date.parse('2026-12-20T12:00:00Z');
const id=i=>Buffer.alloc(16,i+1);
const jugador=i=>createHash('sha256').update('myr:ranking:v1:'+id(i).toString('hex')).digest('hex');
// Orden esperado, independiente del orden de inserción. Se desempatan tres
// puntajes por golpes y luego por fecha. Los dos Alex caen a ambos lados del corte.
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
 ['Bruno Laguna',18870,13],
 ['Felipe Muñiz',18317,11],
 ['Agustina Serra',18020,12],
 ['Julia Quiroga',17130,12],
 ['Dante Peralta',16541,11],
 ['Nora Ríos',16210,12],
 ['Marco Cabrera',15127,13],
 ['Leila Vera',14711,12],
 ['Elena Ferrer',14123,12],
 ['Luz Ramírez',10550,14],
 ['Martín Vélez',9599,14],
 ['Iván del Río',0,18]
];
// Las trece vueltas superan al segundo jugador. La mejor no es la más reciente.
const vueltas=[22001,23110,22582,23430,22898,23540,23820,22220,23898,22410,24302,23555,22651];
async function sembrar(db){
 async function partida(i,puntos,golpes,minuto){
   const datos={nombre:tabla[i][0],puntos,golpes,creado:ahora-86400000+minuto*60000};
   if(i!==11)datos.jugador=jugador(i); // También se conserva una partida anterior sin identificador.
   await db.set('myrGolf/'+randomUUID(),datos);
 }
 for(let i=tabla.length-1;i>0;i--){
   const [,puntos,golpes,minuto=i]=tabla[i];
   await partida(i,puntos,golpes,minuto);
 }
 await partida(9,16891,14,25);
 for(const [i,puntos] of vueltas.entries())await partida(0,puntos,9,30+i);
}

async function captura(p,nombre){
 if(!process.env.MYR_CAPTURAS)return;
 fs.mkdirSync(process.env.MYR_CAPTURAS,{recursive:true});
 await p.screenshot({path:path.join(process.env.MYR_CAPTURAS,nombre+'.png'),animations:'disabled'});
}
async function sinDesborde(p,selector){
 const problemas=await p.evaluate(s=>[document.documentElement,...document.querySelectorAll(s)].filter(e=>{
   const r=e.getBoundingClientRect();
   return r.width>0&&(r.left< -1||r.right>innerWidth+1||e.scrollWidth>e.clientWidth+1);
 }).map(e=>[e.tagName,e.id||e.className,e.scrollWidth,e.clientWidth]),selector);
 assert.deepEqual(problemas,[],'Desborde en '+selector+' a '+p.viewportSize().width+' px');
}
const normalizarNumero=s=>s.replace(/(\d)[.,\s](?=\d{3}\b)/g,'$1');
const selector='#juego .ranking ol > li button.rk-fila';

async function comprobarVista(p,n){
 const filas=p.locator(selector);
 await filas.nth(n-1).waitFor();
 assert.equal(await filas.count(),n,'Cantidad de jugadores visibles');
 const visibles=await filas.evaluateAll(botones=>botones.map(b=>({
   nombre:b.querySelector('.rk-nombre').innerText,
   puntos:b.querySelector('.rk-puntos').innerText,
   texto:b.innerText
 })));
 for(const [i,f] of visibles.entries()){
   const [nombre,puntos,golpes]=tabla[i];
   assert.equal(/\bVos\b/.test(f.texto),i===0,'Solo la fila de esta invitación debe decir «Vos»');
   assert(f.nombre.includes(nombre),'Nombre inesperado en el puesto '+(i+1)+': '+f.nombre);
   assert.match(normalizarNumero(f.puntos),new RegExp('\\b'+puntos+'\\b'),'Puntos de '+nombre);
   assert.match(f.texto,new RegExp('\\b'+golpes+'\\s+golpes?\\b|\\bgolpes?\\s*:?\\s*'+golpes+'\\b','i'),'Golpes de '+nombre);
 }
 await sinDesborde(p,'#juego .ranking, #juego .ranking ol, '+selector);
}
async function historial(p,i,puntajes,mejor,v){
 const origen=p.locator(selector).nth(i);
 await origen.tap();
 const dialogo=p.locator('dialog#rkHistorial[open]');
 await dialogo.waitFor();
 const rondas=dialogo.locator('ol > li');
 await rondas.nth(puntajes.length-1).waitFor();
 const textos=await rondas.allInnerTexts();
 assert.equal(textos.length,puntajes.length,'El historial debe incluir solo las rondas de esta persona');
 for(const [j,puntos] of puntajes.entries())
   assert.match(normalizarNumero(textos[j]),new RegExp('\\b'+puntos+'\\b'),'Orden del historial, fila '+(j+1));
 const destacada=dialogo.locator('ol > li.rk-mejor');
 assert.equal(await destacada.count(),1);
 assert.match(normalizarNumero(await destacada.innerText()),new RegExp('\\b'+mejor+'\\b'));
 await sinDesborde(p,'#rkHistorial, #rkHistorial ol, #rkHistorial li');
 assert.equal(await dialogo.locator('h2').innerText(),tabla[i][0]);
 assert(await dialogo.locator('.rk-cab').evaluate(c=>c.scrollHeight<=c.clientHeight+1),'El encabezado del historial queda recortado');
 if(i===0){
   await captura(p,'historial-'+v);
   const cuerpo=dialogo.locator('.rk-cuerpo');
   await cuerpo.press('End');
   await p.waitForFunction(()=>{
     const cuerpo=document.querySelector('#rkHistorial .rk-cuerpo');
     return cuerpo.scrollTop>0&&cuerpo.scrollTop+cuerpo.clientHeight>=cuerpo.scrollHeight-1;
   },null,{timeout:3000});
 }
 if(i===9)await p.keyboard.press('Escape');
 else await dialogo.locator('button.rk-cerrar').tap();
 await dialogo.waitFor({state:'detached'});
 await p.waitForFunction(({s,i})=>document.querySelectorAll(s)[i]===document.activeElement,{s:selector,i});
}

async function probar(browser,origin,token,db,v,viewport){
 const p=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce',serviceWorkers:'block'});
 try{
   const errores=[];
   p.on('pageerror',e=>errores.push(e.message));
   await p.route(/^https?:/,r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await p.exposeFunction('almacenQA',operaciones(db));
   await p.addInitScript(t=>{
     Date.now=()=>t;
     HTMLMediaElement.prototype.play=async()=>{};
     window.AudioContext=window.webkitAudioContext=undefined;
   },ahora);
   const hash='#i='+token+'&p='+id(0).toString('base64url')+'&n='+Buffer.from(tabla[0][0]).toString('base64url');
   await p.goto(origin+'/'+v+'.html'+hash,{waitUntil:'domcontentloaded'});
   await p.waitForSelector('#estadoRSVP',{state:'attached'});
   await p.tap('#solo');
   await p.waitForSelector('#sobre.abierto',{state:'attached'});
   await p.waitForFunction(()=>scrollY>0&&!document.querySelector('#papel').inert&&!window.__inv?.pag?.anim);
   await p.tap('#papel .nav a[href="#juego"]');
   await comprobarVista(p,10);
   const mas=p.locator('#rkMas');
   assert.match(await mas.innerText(),/Ver más jugadores/i);
   await p.locator('#juego .ranking').evaluate(e=>{
     scrollBy({top:e.getBoundingClientRect().top-document.querySelector('#papel .nav').offsetHeight-16,behavior:'instant'});
   });
   await captura(p,'ranking-'+v);
   await historial(p,0,[...vueltas].reverse(),tabla[0][1],v);
   await mas.tap();
   await comprobarVista(p,20);
   await historial(p,9,[16891,19980],19980,v);
   await historial(p,10,[19302],19302,v);
   await mas.press('Enter');
   await comprobarVista(p,tabla.length);
   assert(await p.locator(selector).nth(20).evaluate(b=>b===document.activeElement),'Foco en la primera fila nueva al expandir con el teclado');
   assert.equal(await mas.isVisible(),false,'Ya no quedan jugadores para mostrar');
   assert.deepEqual(errores,[]);
   console.log('OK '+v+' '+viewport.width+' px. 23 jugadores, 13 rondas, desempates, homónimos, historial y foco.');
 }finally{await p.close()}
}

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myr-ranking-'));
 let app,browser;
 try{
   const {cifrados,llave}=await preparar(dir);
   const db=memoria(),motor=crearMYR({...db,modo:'boda',ahoraMs:()=>ahora});
   assert((await motor.admin({accion:'inicializar',llave:fs.readFileSync(llave,'utf8').trim()})).ok);
   const {token}=await motor.admin({accion:'compartir'});
   await sembrar(db);
   app=servidor(cifrados);
   await new Promise((ok,fallo)=>app.once('error',fallo).listen(0,'127.0.0.1',ok));
   const origin='http://127.0.0.1:'+app.address().port;
   browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',
     args:['--no-sandbox','--mute-audio','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
   await probar(browser,origin,token,db,'viajes',{width:390,height:844});
   await probar(browser,origin,token,db,'corta',{width:320,height:568});
   assert.equal((await db.list('myrGolf')).length,tabla.length+vueltas.length);
   assert.equal((await db.list('myrRespuestas')).length,0);
 }finally{
   await browser?.close();
   if(app?.listening)await new Promise(ok=>app.close(ok));
   fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
