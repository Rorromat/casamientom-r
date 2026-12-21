'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const {preparar,servidor,operaciones}=require('./recorrido.cjs');
const {memoria}=require('./memoria.cjs');
require('../web/motor.js');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myr-personal-'));
 let server,browser;
 try{
  const {cifrados,llave}=await preparar(dir),db=memoria();
  const motor=globalThis.crearMYR({...db,modo:'boda',ahoraMs:()=>Date.parse('2026-12-20T12:00:00Z')});
  for(const b of [{accion:'inicializar',llave:fs.readFileSync(llave,'utf8').trim()},{accion:'control',abierta:true}])assert.equal((await motor.admin(b)).ok,true);
  const {token}=await motor.admin({accion:'compartir'});
  server=servidor(cifrados);await new Promise(r=>server.listen(0,'127.0.0.1',r));const root='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const errores=[];
  const pagina=async(width=390)=>{
   const p=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
   await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-20T12:00:00Z')});
   await p.exposeFunction('almacenQA',operaciones(db));
   await p.route(/^https?:/,r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());
   p.on('pageerror',e=>errores.push(e.message));return p;
  };
  const link=(n,num)=>'#i='+token+'&p='+Buffer.alloc(16,num).toString('base64url')+'&n='+Buffer.from(n).toString('base64url');
  const p=await pagina();
  await p.goto(root+'/confirmar.html'+link('María Muñoz',1));
  await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  assert.equal(await p.locator('#nombre').getAttribute('type'),'hidden');
  assert.equal(await p.locator('.invitado-personal strong').innerText(),'María Muñoz');
  await p.click('label[for=a-no]');await p.click('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  assert.equal(await p.locator('#otraPersona').count(),0);
  await p.click('#editarRSVP');assert.equal(await p.locator('#nombre').inputValue(),'María Muñoz');
  await p.click('label[for=a-no]');await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await p.goto(root+'/confirmar.html'+link('Juan Pérez',2));await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  assert.equal(await p.locator('.invitado-personal strong').innerText(),'Juan Pérez');
  const otro=await pagina();await otro.goto(root+'/confirmar.html'+link('María Muñoz',1));
  await otro.waitForSelector('#estadoRSVP[data-estado=invalido]');assert.match(await otro.locator('#tituloRSVP').innerText(),/Ya recibimos/);
  for(const [v,width] of [['corta',390],['viajes',1280]]){
   const t=await pagina(width);await t.goto(root+'/'+v+'.html'+link('Ana $& Muñoz',3));
   await t.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached',timeout:30000});
   await t.click('#solo');await t.waitForSelector('#sobre.abierto',{state:'attached'});
   assert.equal(await t.locator('a[href="#confirmar"]').count(),0,'No debe haber atajos al formulario');
   assert(await t.evaluate(()=>{
    const dress=document.querySelector('#dress'),regalo=document.querySelector('#regalo'),form=document.querySelector('#confirmar');
    return !!(dress.compareDocumentPosition(regalo)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(regalo.compareDocumentPosition(form)&Node.DOCUMENT_POSITION_FOLLOWING);
   }),'Vestimenta y regalo deben aparecer antes del formulario');
   for(const [id,alias] of [['alias','MILI.RORRO.HMOON'],['alias-usd','MILI.RORRO.USD']]){
    await t.locator('#'+id).scrollIntoViewIfNeeded();assert(await t.locator('#'+id).isVisible());assert.equal(await t.locator('#'+id).innerText(),alias);
   }
   assert.equal(await t.locator('.datos-jp').count(),0);
   assert.equal(await t.locator('#nombre').inputValue(),'Ana $& Muñoz');
   assert.match(await t.locator('#verDC').innerText(),/57 s/);
   await t.locator('#verDC').click();await t.waitForFunction(()=>document.querySelector('#dcv video')?.duration>56);
   assert.equal(Math.round(await t.locator('#dcv video').evaluate(v=>v.duration)),57);
   assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await t.close();
  }
  assert.deepEqual(errores,[]);
  console.log('OK: nombre Unicode, envío, corrección, dos invitados, otra sesión, alias visibles, video 57 s, móvil y escritorio.');
 }finally{await browser?.close();if(server?.listening)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
