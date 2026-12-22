'use strict';
// Prueba el módulo de golf de la invitación real sobre una base en memoria.
// Solo la copia temporal incluye un atajo para terminar los tres hoyos.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const {servidor,operaciones}=require('./recorrido.cjs'),{memoria}=require('./memoria.cjs');
const base=path.resolve(__dirname,'..');
require('../web/motor.js');
async function prepararGolf(dir){
 const fuentes=path.join(dir,'privado/fuentes'),herramientas=path.join(dir,'herramientas');
 fs.mkdirSync(fuentes,{recursive:true});fs.mkdirSync(herramientas);
 for(const v of ['viajes','corta','confirmar']){
   const original=path.join(base,'privado/fuentes',v+'.html');
   const html=(fs.existsSync(original)?fs.readFileSync(original,'utf8'):await require('./leer.cjs').leer(v))
      .replace(/data:audio\/mpeg;base64,[\w+/=]+/g,'data:audio/wav;base64,AA==');
   assert(!html.includes('data:audio/mpeg'));
   fs.writeFileSync(path.join(fuentes,v+'.html'),html);
 }
 execFileSync('python3',[path.join(base,'herramientas/golf_automatico.py'),fuentes]);
 for(const v of ['viajes','corta']){
   const ruta=path.join(fuentes,v+'.html'),html=fs.readFileSync(ruta,'utf8');
   const b64=html.match(/import\('data:text\/javascript;base64,([\w+/=]+)'\).*?iniciarJuego/)[1];
   const js=Buffer.from(b64,'base64').toString().replace(
    '  if (fin) fin.hidden = true;',
    '  window.finQA = (g=2) => { empezar(); for(let i=0;i<3;i++){if(i)cargarHoyo(i);golpesH=g;terminarHoyo(true);} };\n  if (fin) fin.hidden = true;'
   );
   assert(js.includes('window.finQA'));
   fs.writeFileSync(ruta,html.replace(b64,Buffer.from(js).toString('base64')));
 }
 fs.copyFileSync(path.join(base,'herramientas/medios.cjs'),path.join(herramientas,'medios.cjs'));
 require(path.join(herramientas,'medios.cjs')).armar();
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myr-golf-'));
 let app,browser;
 try{
  await prepararGolf(dir);
  const db=memoria(),op=operaciones(db);
  const motor=crearMYR({...db,modo:'boda',ahoraMs:()=>Date.parse('2026-12-20T12:00:00Z')});
  assert((await motor.admin({accion:'inicializar',llave:fs.readFileSync(path.join(dir,'privado/llave.txt'),'utf8').trim()})).ok);
  const {token}=await motor.admin({accion:'compartir'});
  app=servidor(path.join(dir,'web/privado'));await new Promise(r=>app.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+app.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox','--mute-audio']});
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errores=[];page.on('pageerror',e=>errores.push(e.message));
  await page.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-20T12:00:00Z');HTMLMediaElement.prototype.play=async()=>{};window.AudioContext=undefined;window.webkitAudioContext=undefined});
  await page.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  let corte=false,perderAcuse=false;
  await page.exposeFunction('almacenQA',async(...args)=>{
   if(args[0]==='tx'&&args[2].some(([,ruta])=>ruta.startsWith('myrGolf/'))){
    if(corte)throw Error('sin conexión');
    if(perderAcuse){db.fallar('despues');perderAcuse=false}
   }
   return op(...args);
  });
  async function abrir(v,n,i){
    const hash='#i='+token+(n?'&p='+Buffer.alloc(16,i).toString('base64url')+'&n='+Buffer.from(n).toString('base64url'):'');
    await page.goto(origin+'/'+v+'.html'+hash);
    await page.waitForSelector('#estadoRSVP',{state:'attached'});
    await page.click('#solo');await page.waitForSelector('#sobre.abierto',{state:'attached'});
    await page.locator('#juego canvas').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>typeof window.finQA==='function');
  }
  const estado=s=>page.waitForSelector('#rkRespuesta[data-estado='+s+']');
  const pendientes=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('myr:golf:')).length);
  const ana='Ana Muñoz $&',sol='Sol Pérez';
  await abrir('viajes',ana,1);
  assert.equal(await page.locator('#rk-nombre,.guardar button').count(),0);
  perderAcuse=true;await page.evaluate(()=>finQA());
  await estado('pendiente');assert.equal((await db.list('myrGolf')).length,1);
  assert.deepEqual(await page.locator('#juego button:visible').allTextContents(),['Jugar de nuevo']);
  await page.evaluate(()=>dispatchEvent(new Event('online')));await estado('guardado');
  assert((await page.locator('#rkRespuesta').innerText()).includes(ana));
  assert.equal((await db.list('myrGolf')).length,1);
  assert.equal(await pendientes(),0);
  await page.click('#juego .otra');corte=true;await page.evaluate(()=>finQA(3));
  await estado('pendiente');assert.equal(await pendientes(),1);
  await page.click('#juego .otra');
  await abrir('corta',sol,2);corte=false;await page.evaluate(()=>finQA());
  await estado('guardado');assert.equal(await pendientes(),1);
  assert.equal((await db.list('myrGolf')).length,2);
  await abrir('corta',ana,1);
  await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('myr:golf:')));
  const partidas=await db.list('myrGolf');
  assert.deepEqual(partidas.map(r=>[r.nombre,r.golpes]),[[ana,6],[sol,6],[ana,9]]);
  assert.equal((await db.list('myrRespuestas')).length,0);
  await abrir('viajes');assert.equal(await page.locator('#rk-nombre').count(),1);
  assert.deepEqual(errores,[]);
  console.log('OK: golf automático, nombre del link, reinicio, pérdida de acuse, reintento por invitación, dos variantes, sin crear confirmaciones.');
 }finally{await browser?.close();if(app?.listening)await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
