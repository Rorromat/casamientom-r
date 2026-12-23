'use strict';
// Se ejercita el motor de gestos de Chromium con datos locales y sin servicios externos.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const leer=n=>fs.readFileSync(path.resolve(__dirname,'..',n),'utf8');
const host='http://127.0.0.1:47859';
const errores=[];
async function preparar(p){
 p.on('pageerror',e=>errores.push(e.message));
 const pagina=leer('index.html').replace(/<script defer src="vendor\/firebase[^"]+"><\/script>/g,'')
   .replace("setSync('busy','Conectando…');fbInit();","setSync('on','Prueba local');");
 await p.route('**/*',r=>{
   const {origin,pathname}=new URL(r.request().url());
   if(origin!==host)return r.abort();
   if(pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:pagina});
   if(!['/rsvp.js','/rsvp.css','/invitaciones.js'].includes(pathname))return r.abort();
   return r.fulfill({body:leer(pathname.slice(1)),contentType:pathname.endsWith('css')?'text/css':'application/javascript'});
 });
 await p.addInitScript(()=>{HTMLMediaElement.prototype.play=async()=>{}});
 await p.goto(host);
 await p.click('#splashSobre');await p.click('#splashGo');await p.waitForSelector('#splash',{state:'detached'});
 await p.evaluate(()=>{
   S.invitados=Array.from({length:22},(_,i)=>({id:'g'+i,nombre:'Invitado ficticio '+i,grupo:'Prueba',origen:'Mi',enviado:true,civil:true,u:2,d:false}));
   S.pagos=[{id:'p1',concepto:'Flores',cat:'Otros',moneda:'ARS',total:100000,pagado:30000,fecha:'2026-10-20',proximo:'2027-02-04',estado:'Señado',contratado:true,u:3,d:false}];
   S.cuotas=[{id:'q1',pagoId:'p1',fecha:'2026-10-20',monto:30000,pagada:true,d:false,u:3}];
   go('invitados');
 });
}
async function gestos(p,medir){
  const cdp=await p.context().newCDPSession(p);
  // Dos puntos de contacto reales para que el compositor decida si hace zoom.
  const tocar=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const dedos=d=>[{x:195-d,y:330,id:1},{x:195+d,y:330,id:2}];
  await tocar('touchStart',dedos(55));
  for(let d=60;d<=145;d+=10)await tocar('touchMove',dedos(d));
  await tocar('touchEnd',[]);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  assert.deepEqual(await medir(),[1,0,390,390],'El gesto de dos dedos movió o amplió la app');
  await tocar('touchStart',[{x:190,y:650,id:1}]);
  for(let y=625;y>=275;y-=25)await tocar('touchMove',[{x:190,y,id:1}]);
  await tocar('touchEnd',[]);
  await p.waitForFunction(()=>scrollY>100,null,{timeout:2500});
  assert.deepEqual(await medir(),[1,0,390,390]);
  await p.evaluate(()=>scrollTo(0,0));
  console.log('OK · Se mantiene la escala al ampliar con dos dedos y funciona el desplazamiento con uno.');
}
async function comprobar(driver){
 const esChrome=driver===chromium;
 const browser=await driver.launch(esChrome?{executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--mute-audio','--no-sandbox']}:{executablePath:webkit.executablePath()});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,reducedMotion:'reduce'});
  await preparar(p);
  const medir=()=>p.evaluate(()=>[visualViewport.scale,visualViewport.offsetLeft,Math.round(visualViewport.width),innerWidth]);
  if(esChrome)await gestos(p,medir);
  const gestosWebKit=await p.evaluate(()=>['gesturestart','gesturechange'].map(tipo=>
    document.body.dispatchEvent(new Event(tipo,{bubbles:true,cancelable:true}))));
  assert.deepEqual(gestosWebKit,[false,false],'Los gestos de escala de WebKit deben cancelarse');
  await p.locator('#qInv').evaluate(e=>e.scrollIntoView({block:'start'}));
  assert(await p.locator('#qInv').evaluate(e=>e.getBoundingClientRect().top>=document.querySelector('header.top').getBoundingClientRect().bottom-1));
  await p.locator('#qInv').tap();
  await p.locator('#qInv').fill('Invitado');
  assert.deepEqual(await medir(),[1,0,390,390],'Enfocar el buscador desajustó el ancho');
  await p.locator('#qInv').blur();
  const fallos=[];
  for(const width of [320,360,375,390,414,430,844]){
   await p.setViewportSize({width,height:width>800?390:780});
   const hallazgos=await p.evaluate(w=>{
    const errores=[];
    function verificar(vista){
     const exceso=document.documentElement.scrollWidth-w;
     if(exceso>1)errores.push(vista+' +'+exceso+'px');
     for(const el of document.querySelectorAll('.top-in>*,#bar button,.screen.on input,.screen.on select,.open .sheet input,.open .sheet select,.open .sheet textarea')){
       const r=el.getBoundingClientRect();
       if(!r.width)continue;
       const etiqueta=vista+' '+(el.id||el.className);
       if(r.right>w+1||r.left<-1)errores.push(etiqueta+' fuera de pantalla');
       if(el.matches('input,textarea,select')&&parseFloat(getComputedStyle(el).fontSize)<16)errores.push(etiqueta+' campo pequeño');
     }
    }
    setSync('err','Sin conexión · se guarda al volver');verificar('Sin conexión');
    setSync('on','Guardado 20:29');
    for(const vista of ['inicio','invitados','tareas','plata','ideas','dia']){
      go(vista);verificar(vista);
    }
    go('invitados');
    editInv('g1');verificar('Ficha');closeSheet();
    editPago('p1');verificar('Pago');closeSheet();
    return [...new Set(errores)];
   },width);
   if(hallazgos.length)fallos.push([width,hallazgos]);
  }
  if(fallos.length)console.log('Errores por ancho',fallos.map(([ancho,items])=>[ancho,items.length,items.slice(0,3)]),fallos[0][1]);
  assert.deepEqual(fallos,[]);
  assert.deepEqual(errores,[]);
  console.log('OK · '+driver.name()+' · Ancho y controles en seis secciones, fichas y avisos de conexión de 320 a 844 px.');
 }finally{await browser.close()}
}
(async()=>{
 await comprobar(chromium);
 if(process.env.MYR_WEBKIT==='1')await comprobar(webkit);
})().catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1});
