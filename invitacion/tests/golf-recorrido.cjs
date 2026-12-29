'use strict';
// Prueba el módulo de golf de la invitación real sobre una base en memoria.
// Solo la copia temporal permite simular el recorrido de la pelota en cada tiro.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const {servidor,operaciones}=require('./recorrido.cjs'),{memoria}=require('./memoria.cjs');
const base=path.resolve(__dirname,'..');
require('../web/motor.js');
// Se inyecta únicamente en la copia de ensayo. Los eventos de puntero pasan
// por los controles del juego y la ronda se cierra mediante el evento de hoyo.
// No se asignan el contador de golpes, el puntaje ni el resultado final.
function* simularVuelta(tiros=[2,2,2],premios=false,probarPantalla=false){
 if(fase==='portada')cv.click();
 const antes=congelado;
 congelado=true;
 try{
  for(let i=0;i<tiros.length;i++){
   if(i)siguiente();
   if(fase!=='apuntar'||hi!==i||golpesH!==0)throw Error('Inicio incorrecto del hoyo '+(i+1));
   const puntero=(tipo,y)=>{
    const r=cv.getBoundingClientRect();
    cv.dispatchEvent(new PointerEvent(tipo,{pointerId:1,pointerType:'touch',clientX:r.left+r.width/2,clientY:r.top+y*r.height}));
   };
   for(let n=1;n<=tiros[i];n++){
    puntero('pointerdown',.5);
    if(!arr)throw Error('No se pudo apuntar en el golpe '+n);
    arr.t0-=200;
    puntero('pointerup',.65);
    if(fase!=='rodando'||golpesH!==n)throw Error('No se registró el golpe '+n);
    if(n===tiros[i]){
     S.mov='adentro';
     evento({tipo:'hoyo'});
     if(resultados.length!==i+1)throw Error('No se registró la embocada');
     break;
    }
    if(i===0&&n===5&&tiros[i]>=10){
     S.mov='agua';
     evento({tipo:'agua',x:S.x,y:S.y});
     for(let t=0;t<90&&fase==='agua';t++)tickJuego();
     n++; // El agua suma un golpe adicional.
    }else{
     if(premios&&n===7){
      S.an[0]=true;
      evento({tipo:'anillo',i:0,x:S.x,y:S.y});
      evento({tipo:'pared',k:-1,v:150,x:S.x,y:S.y});
     }
     S.vx=S.vy=0;
     tickJuego();
    }
    if(fase!=='apuntar'||hi!==i||golpesH!==n||resultados.length!==i||final)throw Error('El hoyo '+(i+1)+' se cerró sin embocar tras el golpe '+n);
    // Dejar la pelota quieta tras el primer tiro mientras se cambia de vista.
    if(probarPantalla&&i===0&&n===1)yield;
   }
  }
  if(fase!=='fin')throw Error('Falta el cierre de la vuelta');
  return {golpes:final.golpes,puntos:final.puntos,hoyos:resultados.map(({golpes,base,bono,anillos,cadena,puntos})=>({golpes,base,bono,anillos,cadena,puntos}))};
 }finally{congelado=antes}
}
async function probarGuia(page){
 const ayuda=page.locator('#juego .cancha .jf-acciones .jf-ayuda');
 const manual=page.locator('dialog#jf-manual');
 async function pagina(numero){
  await manual.locator('[data-guia-pagina="'+numero+'"]').waitFor({state:'visible'});
  assert.equal(await manual.locator('[data-guia-pagina]:visible').count(),1);
 }
 await ayuda.click();
 await pagina(1);
 await manual.locator('[data-guia-siguiente]').click();
 await pagina(2);
 assert(await manual.evaluate(e=>e.hasAttribute('data-lenis-prevent')));
 assert(await manual.locator('.jg-hojas').evaluate(e=>e===document.activeElement));
 await page.keyboard.press('PageDown');
 await page.waitForFunction(()=>document.querySelector('.jg-hojas').scrollTop>0);
 await manual.locator('[data-guia-anterior]').click();
 await pagina(1);
 await manual.locator('[data-guia-cerrar]').click();
 await manual.waitFor({state:'hidden'});
 await ayuda.click();
 await manual.locator('[data-guia-siguiente]').click();
 await pagina(2);
 await manual.locator('[data-guia-listo]').click();
 await manual.waitFor({state:'hidden'});
}

async function cambiarPantalla(page){
 const ampliar=page.locator('#juego .cancha .jf-acciones .jf-ampliar');
 const pantalla=page.locator('#juego dialog#jf-pantalla[open]');
 const original=await page.locator('#juego .cancha canvas').elementHandle();
 const inicio=await page.evaluate(()=>estadoGolfQA());
 assert.equal(inicio.fase,'apuntar');
 assert.equal(inicio.golpes,1);
 async function comprobar(cancha){
  await cancha.waitFor({state:'visible'});
  assert(await cancha.evaluate((canvas,anterior)=>canvas===anterior,original),'Debe conservar el mismo canvas');
  assert.deepEqual(await page.evaluate(()=>estadoGolfQA()),inicio,'Cambiar la vista reinició la partida');
 }
 await ampliar.click();
 await comprobar(pantalla.locator('.cancha canvas'));
 const originalVista=page.viewportSize();
 await page.setViewportSize({width:568,height:320});
 await pantalla.locator('.jf-salir').click();
 await pantalla.waitFor({state:'detached'});
 await comprobar(page.locator('#juego .cancha canvas'));
 await page.waitForFunction(()=>{
   const cv=document.querySelector('#juego .cancha canvas'),r=cv.getBoundingClientRect();
   const nav=document.querySelector('#papel .nav')?.offsetHeight||0;
   return cv===document.activeElement&&r.top>=nav-1&&r.bottom<=innerHeight+1;
 });
 await page.setViewportSize(originalVista);
 await ampliar.click();
 await comprobar(pantalla.locator('.cancha canvas'));
 await original.dispose();
}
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
 for(const script of ['golf_automatico.py','golf_sin_limite.py','golf_accesible.py'])
   execFileSync('python3',['-B',path.join(base,'herramientas',script),fuentes]);
 for(const v of ['viajes','corta']){
   const ruta=path.join(fuentes,v+'.html'),html=fs.readFileSync(ruta,'utf8');
   const b64=html.match(/import\('data:text\/javascript;base64,([\w+/=]+)'\).*?iniciarJuego/)[1];
   const js=Buffer.from(b64,'base64').toString().replace(
    '  if (fin) fin.hidden = true;',
    ()=>`  window.finQA = (...args)=>{
      const vuelta=(${simularVuelta.toString()})(...args);
      window.continuarQA=()=>vuelta.next().value;
      return window.continuarQA();
    };
    window.estadoGolfQA=()=>({fase,hoyo:hi,golpes:golpesH,x:S.x,y:S.y,puntos:totalPuntos()});
    if (fin) fin.hidden = true;`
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
  // Viajes simula navegadores móviles sin la API nativa. Corta conserva la API de Chromium.
  await page.addInitScript(()=>{
   if(location.pathname.endsWith('/viajes.html')){
    for(const key of ['requestFullscreen','webkitRequestFullscreen','webkitRequestFullScreen'])
      Object.defineProperty(Element.prototype,key,{configurable:true,value:undefined});
   }
  });
  let fallosPantalla=0;
  await page.route(/^https?:/,r=>{
    if(!r.request().url().startsWith(origin+'/'))return r.abort();
    if(new URL(r.request().url()).pathname==='/pantalla-golf.js'&&fallosPantalla++===0)
      return r.fulfill({status:503,body:'corte'});
    return r.continue();
  });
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
    await page.locator('#juego .cancha canvas').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>typeof window.finQA==='function');
  }
  const estado=s=>page.waitForSelector('#rkRespuesta[data-estado='+s+']');
  const pendientes=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('myr:golf:')).length);
  const ana='Ana Muñoz $&',sol='Sol Pérez';
  await abrir('viajes',ana,1);
  assert.equal(await page.locator('#rk-nombre,.guardar button').count(),0);
  await probarGuia(page);
  await page.locator('.jf-ampliar').waitFor();
  assert(fallosPantalla>=2,'Falta volver a solicitar el control de pantalla');
  assert.equal(await page.locator('.jf-acciones').count(),1);
  await page.evaluate(()=>finQA([10,11,12],true,true));
  await cambiarPantalla(page);
  perderAcuse=true;
  const larga=await page.evaluate(()=>continuarQA());
  await page.locator('#juego dialog#jf-pantalla[open]').waitFor({state:'detached'});
  assert.deepEqual(larga.hoyos,[10,11,12].map(golpes=>({golpes,base:0,bono:50,anillos:250,cadena:50,puntos:350})));
  assert.equal(larga.golpes,33);assert.equal(larga.puntos,1050);
  assert.match(await page.locator('#juego [data-res]').innerText(),/33 golpes/);
  await estado('pendiente');assert.equal((await db.list('myrGolf')).length,1);
  assert.deepEqual(await page.locator('#juego .cancha button:visible').allTextContents(),['Jugar de nuevo']);
  await page.evaluate(()=>dispatchEvent(new Event('online')));await estado('guardado');
  assert((await page.locator('#rkRespuesta').innerText()).includes(ana));
  assert.equal((await db.list('myrGolf')).length,1);
  assert.equal(await pendientes(),0);
  await page.click('#juego .otra');corte=true;
  const corta=await page.evaluate(()=>finQA([3,3,3]));
  assert.equal(corta.puntos,18000);assert.equal(corta.golpes,9);
  await estado('pendiente');assert.equal(await pendientes(),1);
  await page.click('#juego .otra');
  await abrir('corta',sol,2);corte=false;
  assert.equal(await page.locator('.jf-record b').textContent(),'—','El récord de Ana no es de Sol');
  await page.evaluate(()=>finQA([10,10,10],false,true));
  await cambiarPantalla(page);
  const sinBonos=await page.evaluate(()=>continuarQA());
  await page.locator('#juego dialog#jf-pantalla[open]').waitFor({state:'detached'});
  await page.locator('#juego .otra').waitFor({state:'visible'});
  assert.deepEqual(await page.locator('#juego .cancha button:visible').allTextContents(),['Jugar de nuevo']);
  console.log('OK guía, cancha ampliada y normal con la misma partida, salida al finalizar y un solo botón de reinicio.');
  assert.equal(sinBonos.puntos,0);assert.equal(sinBonos.golpes,30);
  await estado('guardado');assert.equal(await pendientes(),1);
  assert.equal((await db.list('myrGolf')).length,2);
  await abrir('corta',ana,1);
  assert.equal(await page.locator('.jf-record b').textContent(),'18.000','El récord debe seguir a Ana en la otra variante');
  await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('myr:golf:')));
  const partidas=await db.list('myrGolf');
  assert.deepEqual(partidas.map(r=>[r.nombre,r.golpes,r.puntos]),[[ana,33,1050],[sol,30,0],[ana,9,18000]]);
  assert.equal((await db.list('myrRespuestas')).length,0);
  const mixta=await page.evaluate(()=>finQA([1,5,6]));
  assert.deepEqual(mixta.hoyos.map(r=>r.base),[10000,2000,0]);
  assert.equal(mixta.puntos,12000);assert.equal(mixta.golpes,12);
  await estado('guardado');
  const guardadas=await db.list('myrGolf');
  assert.equal(guardadas.length,4);
  assert.match(guardadas[0].jugador,/^[a-f0-9]{64}$/);
  assert.equal(guardadas[0].jugador,guardadas[2].jugador);
  assert.equal(guardadas[0].jugador,guardadas[3].jugador);
  assert.notEqual(guardadas[0].jugador,guardadas[1].jugador);
  await page.waitForFunction(()=>document.querySelector('.rk-propia .rk-puntos')?.textContent.includes('18.000'));
  assert.equal(await page.locator('.rk-fila').count(),2);
  await page.locator('.rk-propia .rk-fila').click();
  await page.locator('#rkHistorial li').nth(2).waitFor();
  assert.match(await page.locator('#rkHistorial li.rk-mejor').innerText(),/18\.000/);
  await page.locator('.rk-cerrar').click();
  assert.deepEqual(await db.list('myrGolf'),guardadas);
  await abrir('viajes');assert.equal(await page.locator('#rk-nombre').count(),1);
  const canvas=page.locator('#juego .cancha canvas');
  assert.equal(await canvas.getAttribute('tabindex'),'0');
  await canvas.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>estadoGolfQA().fase),'apuntar');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('ArrowUp');
  assert.match(await page.locator('#juego [data-msg]').textContent(),/4°.*55%/);
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(()=>estadoGolfQA().golpes),1);
  await page.keyboard.press('Tab');
  assert(!(await canvas.evaluate(c=>document.activeElement===c)));
  console.log('OK reintento de controles, foco, teclado y récord individual.');
  assert.deepEqual(errores,[]);
  console.log('OK: golpes hasta embocar, agua, base agotada con y sin bonos, partidas de 33, 30, 9 y 12 golpes, guardado automático sin duplicados por invitación en ambas variantes.');
 }finally{await browser?.close();if(app?.listening)await new Promise(r=>app.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
