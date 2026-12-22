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
  await otro.waitForSelector('#estadoRSVP[data-estado=recibido]');
  assert.match(await otro.locator('#detalleRSVP').innerText(),/no vas a poder venir/);
  await otro.click('#editarRSVP');assert(await otro.isChecked('#a-no'));
  await otro.click('label[for=a-si]');await otro.click('label[for=d5]');await otro.fill('#dietaOtra','Sin apio');
  await otro.click('#opcionesMensaje summary');await otro.fill('[name=mensaje]','Gracias por invitarnos');
  await otro.click('#opcionesDJ summary');await otro.fill('#c1','Prueba uno');await otro.fill('[name=c2]','Prueba dos');
  await otro.click('#enviar');await otro.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await p.goto(root+'/confirmar.html'+link('María Muñoz',1));await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  async function ubicacion(page,fila){
    const links=page.locator(fila+' > a');
    const agenda=links.nth(0),mapa=links.nth(1);
    await agenda.waitFor({state:'visible'});
    assert.equal(await agenda.innerText(),'Agendar');
    assert.equal(await mapa.innerText(),'Cómo llegar');
    assert.equal(await agenda.getAttribute('href'),await page.getAttribute('#agendar','href'));
    assert.match(await mapa.getAttribute('href'),/^https:\/\/www\.google\.com\/maps\//);
    for(const a of [agenda,mapa])assert.equal(await a.locator('svg[aria-hidden=true]').count(),1);
    const [a,b]=await Promise.all([agenda.boundingBox(),mapa.boundingBox()]);
    assert(Math.abs(a.y-b.y)<2&&a.x+a.width<=b.x,'Agendar y Cómo llegar deben quedar lado a lado');
  }
  assert.match(await p.innerText('#tituloRSVP'),/Asistencia confirmada/);
  await ubicacion(p,'#agendaRSVP');
  await p.click('#editarRSVP');
  assert(await p.isChecked('#a-si'));assert(await p.isChecked('#d5'));
  assert.equal(await p.inputValue('#dietaOtra'),'Sin apio');
  assert.equal(await p.inputValue('#c1'),'Prueba uno');assert.equal(await p.inputValue('[name=c2]'),'Prueba dos');
  assert.equal(await p.inputValue('[name=mensaje]'),'Gracias por invitarnos');
  await p.click('#cancelarRSVP');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await p.goto(root+'/confirmar.html'+link('Juan Pérez',2));await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  await p.click('label[for=a-si]');await p.click('label[for=d1]');
  db.fallar('antes');await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=sin-red]',{state:'attached'});
  await p.goto(root+'/confirmar.html'+link('Juan Pérez',2));await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  assert(await p.isChecked('#a-si'));assert(await p.isChecked('#d1'));assert.match(await p.innerText('#aviso'),/falta enviar/);
  db.fallar('despues');await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  assert.equal((await db.list('myrRespuestas')).length,2);assert.equal((await db.list('myrRespuestas')).find(x=>x.respuesta.nombre==='Juan Pérez').revision,1);
  for(const [v,width] of [['corta',390],['viajes',1280]]){
   const t=await pagina(width);await t.goto(root+'/'+v+'.html'+link('Ana $& Muñoz',v==='viajes'?4:3));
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
   assert(await t.isVisible('#asistenciaGolf'));
   await ubicacion(t,'#dia .cuando .acciones');
   assert(await t.isHidden('#agendaRSVP'));
   await t.click('label[for=a-si]');
   assert.match(await t.innerText('#eleccionRSVP'),/Falta un paso/);
   assert.match(await t.innerText('#enviarTxt'),/Confirmar asistencia/);
   await t.locator('#enviar').evaluate(b=>b.scrollIntoView({block:'center'}));
   if(process.env.MYR_CAPTURAS)await t.screenshot({path:process.env.MYR_CAPTURAS+'/confirmar-'+v+'.png',animations:'disabled'});
   await t.click('#enviar');await t.waitForSelector('#estadoRSVP[data-estado=recibido]');
   assert(await t.isHidden('#asistenciaGolf'));
   await ubicacion(t,'#agendaRSVP');
   assert.match(await t.innerText('#tituloRSVP'),/Asistencia confirmada/);
   assert.match(await t.innerText('#editarRSVP'),/Actualizar confirmación/);
   if(process.env.MYR_CAPTURAS)await t.locator('#estadoRSVP').evaluate(el=>el.scrollIntoView({block:'center'}));
   if(process.env.MYR_CAPTURAS)await t.screenshot({path:process.env.MYR_CAPTURAS+'/confirmada-'+v+'.png',animations:'disabled'});
   await t.locator('#verDC').click();await t.waitForFunction(()=>document.querySelector('#dcv video')?.duration>56);
   assert.equal(Math.round(await t.locator('#dcv video').evaluate(v=>v.duration)),57);
   assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await t.close();
  }
  assert.deepEqual(errores,[]);
  console.log('OK: nombre Unicode, envío, corrección, dos invitados, otra sesión, alias visibles, video 57 s, móvil y escritorio.');
 }finally{await browser?.close();if(server?.listening)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
