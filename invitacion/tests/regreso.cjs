'use strict';
// node tests/regreso.cjs. Invitaciones de ensayo, WAV silencioso y destinos simulados.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {preparar,servidor,operaciones}=require('./recorrido.cjs');
const {memoria}=require('./memoria.cjs');
require('../web/motor.js');

const fecha=Date.parse('2026-12-17T15:00:00Z');
const margen=6; // Píxeles CSS desde el borde superior del área visible.
const calendario='#dia #agendar',mapa='#dia a[href*="/maps/"]',waze='#dia a[href*="waze.com/"]';
const comprobante='#agendaRSVP #calendarioRSVP';

async function prepararContexto(browser,origen,db){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    reducedMotion:'reduce',serviceWorkers:'block'});
  ctx.setDefaultTimeout(20000);
  await ctx.addInitScript(t=>{Date.now=()=>t},fecha);
  // Interceptar en el contexto también alcanza la primera petición de cada pestaña nueva.
  await ctx.route(/^https?:/,ruta=>{
    const solicitud=ruta.request(),url=new URL(solicitud.url());
    if(url.origin===origen)return ruta.continue();
    if(solicitud.isNavigationRequest()&&url.protocol==='https:'&&
      ['calendar.google.com','www.google.com','waze.com'].includes(url.hostname)){
      return ruta.fulfill({status:200,contentType:'text/html',body:'<!doctype html><main id="destino">Destino de ensayo</main>'});
    }
    return ruta.abort();
  });
  const p=await ctx.newPage();
  await p.exposeFunction('almacenQA',operaciones(db));
  return p;
}

async function posicionar(p,selector,fraccion){
  await p.evaluate(()=>document.fonts.ready.then(()=>true));
  // Usar distintas alturas evita que baste con saltar al principio de la sección.
  const enlace=p.locator(selector);
  assert.equal(await enlace.getAttribute('target'),'_blank');
  const top=await enlace.evaluate((a,f)=>{
    const y=a.getBoundingClientRect().top;
    const destino=Math.min(f*innerHeight,y-document.querySelector('#papel').getBoundingClientRect().top-24);
    scrollBy({top:y-destino,behavior:'instant'});
    return destino;
  },fraccion);
  await p.waitForFunction(({selector,top})=>{
    const a=document.querySelector(selector),r=a.getBoundingClientRect();
    return Math.abs(r.top-top)<2&&a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },{selector,top});
  return enlace.evaluate(a=>a.getBoundingClientRect().top);
}

async function comprobarRegreso(p,selector,y,nombre,recibo){
  await p.locator('#estadoRSVP[data-estado="'+(recibo?'recibido':'listo')+'"]').waitFor({state:'attached'});
  await p.locator('#sobre.abierto').waitFor({state:'attached'});
  assert.equal(await p.inputValue('#nombre'),nombre);
  assert.equal(await p.textContent('#reciboRSVP'),recibo);
  assert(!p.url().includes('#i='),'El código personal volvió a aparecer en la URL');
  // No tocar ni enfocar el enlace al volver. Tiene que quedar donde estaba por sí mismo.
  await p.waitForFunction(({selector,y,margen})=>{
    const a=document.querySelector(selector),r=a.getBoundingClientRect();
    return !document.querySelector('#papel').inert&&Math.abs(r.top-y)<=margen&&
      a.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },{selector,y,margen});
  await p.evaluate(async()=>{
    await document.fonts.ready;
    for(let i=0;i<12;i++)await new Promise(requestAnimationFrame);
  });
  const final=await p.locator(selector).evaluate(a=>a.getBoundingClientRect().top);
  assert(Math.abs(final-y)<=margen,selector+' se desplazó al volver de '+y+' a '+final+' px');
}

async function pestañaNueva(p,nombre){
  const y=await posicionar(p,calendario,.36);
  const [externa]=await Promise.all([p.context().waitForEvent('page'),p.tap(calendario)]);
  await externa.waitForSelector('#destino');
  assert.equal(new URL(externa.url()).hostname,'calendar.google.com');
  await externa.close();
  await p.bringToFront();
  await comprobarRegreso(p,calendario,y,nombre,'');
}

async function mismaPestaña(p,nombre,selector,fraccion,recibo=''){
  const y=await posicionar(p,selector,fraccion);
  const destino=await p.getAttribute(selector,'href');
  // Un visor integrado puede ignorar _blank. Conservar el gesto real y sus eventos.
  await p.locator(selector).evaluate(a=>{a.target='_self'});
  await p.tap(selector);
  await p.waitForSelector('#destino');
  assert.equal(p.url(),destino);
  const respuesta=await p.goBack({waitUntil:'commit'});
  assert(respuesta?.ok(),'Atrás debe cargar otro documento, sin usar BFCache');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('navigation')[0].type),'back_forward');
  await comprobarRegreso(p,selector,y,nombre,recibo);
  assert(await p.evaluate(()=>!history.state?.myrRegreso&&
    !Object.keys(sessionStorage).some(k=>k.startsWith('myr:vuelta:'))),'El acceso temporal debe eliminarse al volver');
}

async function probar(browser,origen,db,token,variante,id){
  const nombre='Invitada de prueba '+id;
  const hash='#i='+token+'&p='+Buffer.alloc(16,id).toString('base64url')+'&n='+Buffer.from(nombre).toString('base64url');
  const p=await prepararContexto(browser,origen,db),errores=[];
  // Hay visores móviles que no conservan procesos compartidos al cambiar de app.
  if(variante==='corta')await p.addInitScript(()=>{delete window.SharedWorker});
  p.on('pageerror',e=>errores.push(e.message));
  try{
    await p.goto(origen+'/'+variante+'.html'+hash);
    await p.locator('#estadoRSVP[data-estado=listo]').waitFor({state:'attached'});
    if(variante==='corta')assert(await p.evaluate(()=>typeof SharedWorker==='undefined'));
    await p.tap('#solo');
    await p.locator('#sobre.abierto').waitFor({state:'attached'});
    await p.waitForFunction(()=>scrollY>0&&!document.querySelector('#papel').inert&&!window.__inv?.pag?.anim);
    await pestañaNueva(p,nombre);
    console.log('OK',variante,'mantiene la tarjeta al cerrar la pestaña del calendario.');
    await mismaPestaña(p,nombre,calendario,.28);
    console.log('OK',variante,'vuelve al mismo lugar desde el calendario.');
    await p.tap('label[for=a-si]');
    await p.tap('label[for=d1]');
    await p.tap('#opcionesDJ summary');
    await p.fill('#c1','Canción de ensayo');
    for(const [selector,fraccion] of [[mapa,.49],[waze,.62]]){
      await mismaPestaña(p,nombre,selector,fraccion);
      assert(await p.isChecked('#a-si'));
      assert(await p.isChecked('#d1'));
      assert(await p.isVisible('#c1'));
      assert.equal(await p.inputValue('#c1'),'Canción de ensayo');
      console.log('OK',variante,'vuelve al mismo lugar y conserva el borrador desde',selector);
    }
    await p.tap('#enviar');
    await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
    const recibo=await p.textContent('#reciboRSVP');
    assert(recibo);
    await mismaPestaña(p,nombre,comprobante,.49,recibo);
    assert.deepEqual(errores,[]);
    console.log('OK',variante,'conserva la confirmación y el calendario del comprobante.');
  }catch(error){
    // Solo metadatos públicos de diagnóstico. Nunca volcar URL, borrador ni recibo.
    console.error(variante,await p.evaluate(()=>({
      vuelta:!!history.state?.myrRegreso,
      memoria:!!history.state?.myrRef,
      copia:Object.keys(sessionStorage).some(k=>k.startsWith('myr:vuelta:')),
      portada:document.querySelector('#titulo')?.textContent,
      estado:document.querySelector('#estadoRSVP')?.dataset.estado,
      abierto:document.querySelector('#sobre')?.classList.contains('abierto'),
      boton:document.querySelector('#dia #agendar')?.getBoundingClientRect().top
    })).catch(()=>null),'Errores de página',errores.length);
    throw error;
  }finally{await p.context().close()}
}

async function regreso(){
  const dir=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'myr-regreso-'));
  let server,browser;
  try{
    const {cifrados,llave}=await preparar(dir.path),db=memoria();
    const motor=globalThis.crearMYR({...db,modo:'boda',ahoraMs:()=>fecha});
    const solicitar=async datos=>{
      const d=await motor.admin(datos);
      assert.equal(d.ok,true,d.error);
      return d;
    };
    await solicitar({accion:'inicializar',llave:fs.readFileSync(llave,'utf8').trim()});
    await solicitar({accion:'control',abierta:true});
    const {token}=await solicitar({accion:'compartir'});
    server=servidor(cifrados);
    await new Promise((ok,ko)=>server.once('error',ko).listen(0,'127.0.0.1',ok));
    const origen='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
      args:['--disable-back-forward-cache','--mute-audio','--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']});
    await probar(browser,origen,db,token,'corta',1);
    await probar(browser,origen,db,token,'viajes',2);
  }finally{
    try{await browser?.close()}finally{
      if(server?.listening)await new Promise(ok=>server.close(ok));
      dir.remove();
    }
  }
}
regreso().catch(e=>{
  console.error(String(e.stack).replace(/#i=\S+|[\w-]{32,}/g,'[oculto]').slice(0,1000));
  process.exitCode=1;
});
