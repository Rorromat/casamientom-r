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
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--mute-audio']});
  const errores=[];
  const pagina=async(width=390,movil=false)=>{
   const p=await browser.newPage({viewport:{width,height:844},isMobile:movil,hasTouch:movil,reducedMotion:'reduce'});
   await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-20T12:00:00Z')});
   await p.exposeFunction('almacenQA',operaciones(db));
   await p.route(/^https?:/,r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());
   p.on('pageerror',e=>errores.push(e.message));return p;
  };
  const link=(n,num)=>'#i='+token+'&p='+Buffer.alloc(16,num).toString('base64url')+'&n='+Buffer.from(n).toString('base64url');
  async function recargar(page){
   const recibo=await page.textContent('#reciboRSVP');
   assert(recibo);
   const publico=await page.evaluate(()=>JSON.stringify([location.href,history.state,localStorage,sessionStorage,window.MYRInicio]));
   assert(!publico.includes(token)&&!publico.includes('#i='),'No conservar el enlace en el historial o el almacenamiento');
   await page.reload();
   await page.waitForSelector('#estadoRSVP[data-estado=recibido]',{state:'attached'});
   assert.equal(await page.textContent('#reciboRSVP'),recibo);
   assert(!page.url().includes('#i='));
   assert(await page.evaluate(()=>window.MYRInicio===undefined));
  }
  async function probarDietas(){
   for(const [v,id,ancho] of [['viajes',7,390],['corta',8,360],['confirmar',9,320]]){
    await probarMenu(v,id,ancho);
   }
  }
  async function probarMenu(v,id,ancho){
   const nombre='Prueba de menú '+v,url=root+'/'+v+'.html'+link(nombre,id);
   const ambas=['Vegetariana','Celíaca (sin TACC)'];
   async function abrir(estado){
    const t=await pagina(ancho,true);
    await t.goto(url);
    await t.waitForSelector('#estadoRSVP[data-estado='+estado+']',{state:'attached'});
    if(v!=='confirmar'){
     await t.tap('#solo');
     await t.waitForSelector('#sobre.abierto',{state:'attached'});
    }
    return t;
   }
   async function seleccion(t,esperadas){
    const elegidas=await t.locator('#dietaSet .chips input:checked + label').allTextContents();
    assert.deepEqual(elegidas.map(s=>s.trim()),esperadas);
   }
   async function guardar(t,esperadas,revision){
    await t.tap('#enviar');
    await t.waitForSelector('#estadoRSVP[data-estado=recibido][data-asiste=si]');
    assert.equal(await t.innerText('#menuRSVP span'),esperadas.join(' · '));
    const registros=(await db.list('myrRespuestas')).filter(d=>d.respuesta.nombre===nombre);
    assert.equal(registros.length,1);
    assert.equal(registros[0].revision,revision);
    assert.deepEqual(registros[0].respuesta.restricciones,esperadas);
   }
   const t=await abrir('listo');
   await t.tap('label[for=a-si]');
   await seleccion(t,['Ninguna']);
   await t.tap('label[for=d3]');await t.tap('label[for=d1]');
   await seleccion(t,ambas);
   assert.match(await t.innerText('#ayudaDieta'),/más de una/);
   assert(await t.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await t.locator('#dietaSet').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   assert(await t.locator('#dietaSet .chips input').evaluateAll(inputs=>inputs.every(c=>{
    const r=c.getBoundingClientRect();
    return r.width>=16&&r.height>=16&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===c;
   })),'Todas las casillas deben poder tocarse directamente');
   if(process.env.MYR_CAPTURAS)await t.locator('#dietaSet').screenshot({path:process.env.MYR_CAPTURAS+'/menu-'+v+'.png',animations:'disabled'});
   await t.tap('label[for=d0]');
   await seleccion(t,['Ninguna']);
   await t.tap('#d1');await t.tap('#d3');
   await seleccion(t,ambas);
   await guardar(t,ambas,1);
   if(process.env.MYR_CAPTURAS)await t.locator('#estadoRSVP').screenshot({path:process.env.MYR_CAPTURAS+'/recibo-'+v+'.png',animations:'disabled'});
   await t.close();
   console.log('OK móvil '+v+': Celíaca y Vegetariana juntas en ambos órdenes, Ninguna excluyente y guardado sin canción.');
   const otro=await abrir('recibido');
   assert.equal(await otro.innerText('#menuRSVP span'),ambas.join(' · '));
   await otro.tap('#editarRSVP');
   assert(await otro.isHidden('#menuRSVP'));
   await seleccion(otro,ambas);
   await otro.tap('label[for=d4]');
   await guardar(otro,[...ambas,'Sin lactosa'],2);
   await otro.close();
   assert.deepEqual(errores,[]);
   console.log('OK en otro dispositivo: ambas seleccionadas al actualizar y tercera restricción guardada en la misma respuesta.');
  }
  if(process.argv.includes('--dietas'))return await probarDietas();
  const p=await pagina();
  await p.goto(root+'/confirmar.html'+link('María Muñoz',1));
  await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  assert.equal(await p.locator('#nombre').getAttribute('type'),'hidden');
  assert.equal(await p.locator('.invitado-personal strong').innerText(),'María Muñoz');
  await p.click('label[for=a-no]');await p.click('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await recargar(p);
  assert.equal(await p.locator('#otraPersona').count(),0);
  await p.focus('#editarRSVP');await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'a-no');
  assert.equal(await p.locator('#nombre').inputValue(),'María Muñoz');
  await p.click('label[for=a-no]');await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await p.goto(root+'/confirmar.html'+link('Juan Pérez',2));await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  assert.equal(await p.locator('.invitado-personal strong').innerText(),'Juan Pérez');
  const otro=await pagina();await otro.goto(root+'/confirmar.html'+link('María Muñoz',1));
  await otro.waitForSelector('#estadoRSVP[data-estado=recibido]');
  assert.match(await otro.locator('#detalleRSVP').innerText(),/no vas a poder venir/);
  await p.goto(root+'/confirmar.html'+link('María Muñoz',1));
  await p.waitForSelector('#estadoRSVP[data-estado=recibido][data-asiste=no]');
  await otro.click('#editarRSVP');assert(await otro.isChecked('#a-no'));
  await otro.click('label[for=a-si]');await otro.click('label[for=d5]');await otro.fill('#dietaOtra','Sin apio');
  await otro.click('#opcionesMensaje summary');await otro.fill('[name=mensaje]','Gracias por invitarnos');
  await otro.click('#opcionesDJ summary');await otro.fill('#c1','Prueba uno');await otro.fill('[name=c2]','Prueba dos');
  await otro.click('#enviar');await otro.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await p.waitForSelector('#estadoRSVP[data-estado=recibido][data-asiste=si]');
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
  assert.equal(await p.innerText('#menuRSVP span'),'Sin apio');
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
  await p.click('#editarRSVP');
  await p.click('label[for=a-no]');
  await motor.admin({accion:'control',abierta:false});
  await p.click('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado=recibido][data-asiste=si]');
  assert.match(await p.innerText('#detalleRSVP'),/cerradas/);
  assert(await p.isHidden('#editarRSVP'));
  await motor.admin({accion:'control',abierta:true});
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForSelector('#editarRSVP');
  for(const [v,width] of [['corta',390],['viajes',1280]]){
   const t=await pagina(width);await t.goto(root+'/'+v+'.html'+link('Ana $& Muñoz',v==='viajes'?4:3));
   await t.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached',timeout:30000});
   await t.setViewportSize({width:568,height:320});
   await t.locator('#solo').evaluate(b=>b.getAnimations().forEach(a=>a.finish()));
   assert(await t.locator('#solo').evaluate(b=>{
     const r=b.getBoundingClientRect();
     return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>=40;
   }),'El botón de datos debe entrar en horizontal');
   await t.click('#solo');await t.waitForSelector('#sobre.abierto',{state:'attached'});
   await t.setViewportSize({width,height:844});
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
   await t.click('label[for=d0]');
   assert(await t.isChecked('#d0'),'Tocar Ninguna dos veces debe seguir siendo válido');
   await t.click('label[for=d5]');
   await t.click('#opcionesDJ summary');
   await t.click('#enviar');
   assert.equal(await t.getAttribute('#dietaOtra','aria-describedby'),'avisoDieta');
   assert.match(await t.innerText('#avisoDieta'),/cena/);
   assert(await t.locator('#avisoDieta').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
   await t.click('label[for=d5]');
   assert(await t.isChecked('#d0'));
   assert(await t.isHidden('#avisoDieta'));
   await t.click('#opcionesDJ summary');
   assert.match(await t.innerText('#eleccionRSVP'),/Falta un paso/);
   assert.match(await t.innerText('#enviarTxt'),/Confirmar asistencia/);
   await t.locator('#enviar').evaluate(b=>b.scrollIntoView({block:'center'}));
   if(process.env.MYR_CAPTURAS)await t.screenshot({path:process.env.MYR_CAPTURAS+'/confirmar-'+v+'.png',animations:'disabled'});
   db.fallar('antes');await t.click('#enviar');
   await t.waitForSelector('#estadoRSVP[data-estado=sin-red]',{state:'attached'});
   assert(await t.isVisible('#asistenciaGolf'));
   assert.match(await t.innerText('#asistenciaGolf'),/verificar/);
   await t.evaluate(()=>window.dispatchEvent(new Event('online')));
   await t.waitForSelector('#estadoRSVP[data-estado=recibido]');
   assert(await t.isHidden('#asistenciaGolf'));
   await ubicacion(t,'#agendaRSVP');
   assert.match(await t.innerText('#tituloRSVP'),/Asistencia confirmada/);
   assert.match(await t.innerText('#editarRSVP'),/Actualizar confirmación/);
   if(process.env.MYR_CAPTURAS)await t.locator('#estadoRSVP').evaluate(el=>el.scrollIntoView({block:'center'}));
   if(process.env.MYR_CAPTURAS)await t.screenshot({path:process.env.MYR_CAPTURAS+'/confirmada-'+v+'.png',animations:'disabled'});
   await t.locator('#verDC').click();await t.waitForFunction(()=>document.querySelector('#dcv video')?.duration>56);
   assert.equal(Math.round(await t.locator('#dcv video').evaluate(v=>v.duration)),57);
   assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await recargar(t);
   await t.close();
  }
  await probarDietas();
  assert.deepEqual(errores,[]);
  console.log('OK: nombre Unicode, envío, corrección, dos invitados, otra sesión, alias visibles, video 57 s, móvil y escritorio.');
 }finally{await browser?.close();if(server?.listening)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
