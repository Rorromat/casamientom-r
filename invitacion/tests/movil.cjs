'use strict';
// node tests/movil.cjs. Chrome en localhost con Firebase simulado y WAV silencioso.
// No se publican datos y ninguna solicitud HTTP puede salir de la máquina.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {preparar,servidor,operaciones}=require('./recorrido.cjs');
const {memoria}=require('./memoria.cjs');
require('../web/motor.js');

const fecha=Date.parse('2026-12-17T15:00:00Z');
async function enlace(db,llave){
  const motor=globalThis.crearMYR({...db,modo:'boda',ahoraMs:()=>fecha});
  const pedir=async (accion,datos)=>{
    const r=await motor.admin({accion,...datos});
    assert.equal(r.ok,true,r.error);
    return r;
  };
  await pedir('inicializar',{llave:fs.readFileSync(llave,'utf8').trim()});
  await pedir('control',{abierta:true});
  return '#i='+(await pedir('compartir')).token;
}

async function pagina(ctx,{width=390,height=844,reduce=false,demora=false,corte=false}={}){
  const {browser,root,db,cifrados}=ctx;
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,
    reducedMotion:reduce?'reduce':'no-preference',serviceWorkers:'block'});
  p.setDefaultTimeout(17500);
  // Congelar solo la fecha de las confirmaciones. El reloj de Chrome y sus
  // entradas de pintura deben seguir siendo nativos para medir la portada.
  await p.addInitScript(t=>{Date.now=()=>t;},fecha);
  await p.exposeFunction('almacenQA',operaciones(db));
  const errores=[],bloques=[];
  let soltar,interceptado=false,fallosIndice=0;
  const espera=new Promise(ok=>{soltar=ok});
  p.on('pageerror',e=>{
    const aviso=e.message.slice(0,170).replace(/[\w-]{43,}/g,'[oculto]');
    errores.push(aviso);
    console.error('Error de tarjeta',aviso,String(e.stack).replace(/[\w-]{43,}/g,'[oculto]').slice(0,430));
  });
  p.on('request',r=>{
    if(/myr-m-\d+/.test(r.url()))errores.push('Se intentó descargar un marcador sin resolver');
    if(/^data:audio\/mpeg/i.test(r.url()))errores.push('Audio no permitido en la prueba');
  });
  await p.route(/^https?:/,async route=>{
    const url=new URL(route.request().url());
    const ruta=url.pathname;
    if(url.origin!==root)return route.abort();
    if(demora&&ruta==='/firebase.js'){
      interceptado=true;
      await espera;
    }
    if(corte&&ruta==='/privado/indice.json'){
      fallosIndice++;
      return route.fulfill({status:503,body:'Ensayo sin conexión'});
    }
    if(/^\/privado\/[a-f0-9]{64}\.bin$/.test(ruta))
      bloques.push(fs.statSync(path.join(cifrados,path.basename(ruta))).size);
    return route.continue();
  });
  return {p,errores,bloques,soltar,interceptado:()=>interceptado,fallos:()=>fallosIndice,
    conectar(){corte=false},bytes:()=>bloques.reduce((a,b)=>a+b,0)};
}

async function encaja(p){
  const delta=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  assert(delta<=1,'Hay desborde horizontal de '+delta+' px');
}
async function controles(p){
  const fallos=await p.evaluate(()=>[...document.querySelectorAll('#inicioMyr button')]
    .filter(b=>!b.hidden).filter(b=>{
      const r=b.getBoundingClientRect();
      return r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1||r.width<40||r.height<40;
    }).map(b=>b.id));
  assert.deepEqual(fallos,[],'Hay controles de apertura pequeños o fuera de pantalla');
}
async function deslizarIzquierda(p,visible){
  const rect=await visible.boundingBox(),cdp=await p.context().newCDPSession(p);
  try{
    const gesto=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:
      x==null?[]:[{x:rect.x+x*rect.width,y:rect.y+rect.height/2}]});
    await gesto('touchStart',.75);await gesto('touchMove',.3);await gesto('touchEnd');
  }finally{await cdp.detach()}
}

async function visorDeFotos(p,total){
  const miniaturas=p.locator('#fotos .ft'),visor=p.locator('#lb'),imagen=visor.locator('img');
  const barras=visor.locator('.lb-progreso > span');
  assert.equal(await miniaturas.count(),total);
  async function comprobar(i){
    // La versión corta tiene los alt vacíos. Identificar la imagen real también
    // comprueba que una descarga tardía no haya desplazado a la elegida.
    await p.waitForFunction(async i=>{
      const mini=document.querySelectorAll('#fotos .ft img')[i],foto=document.querySelector('#lb[open] img');
      if(!foto?.complete||foto.naturalWidth<2)return false;
      const url=await window.MYRSpark.archivo(mini.dataset.full||mini.dataset.foto,1);
      return foto.currentSrc===url&&foto.alt===mini.alt;
    },i);
    assert.equal(await barras.count(),total,'Una barra por miniatura');
    assert.equal(await visor.locator('.lb-progreso > span[aria-current="true"]').count(),1);
    assert.equal(await barras.nth(i).getAttribute('aria-current'),'true','El indicador debe seguir a la foto '+(i+1));
    assert(await barras.nth(i).isVisible(),'La barra activa tiene que verse');
  }
  async function abrir(i){
    const mini=miniaturas.nth(i);
    await mini.scrollIntoViewIfNeeded();
    await p.waitForFunction(i=>document.querySelectorAll('#fotos .ft img')[i].naturalWidth>1,i);
    await mini.tap({trial:true});
    const y=await p.evaluate(()=>scrollY);
    await mini.tap();
    await visor.waitFor({state:'visible'});
    await comprobar(i);
    return y;
  }
  async function cerrar(y){
    await visor.locator('.lb-x').tap();
    await visor.waitFor({state:'hidden'});
    await p.waitForFunction(y=>Math.abs(scrollY-y)<=2&&!document.querySelector('#lb').open,y);
  }
  async function tocar(fraccion){
    const r=await imagen.boundingBox();
    await p.touchscreen.tap(r.x+r.width*fraccion,r.y+r.height/2);
  }
  const inicio=await abrir(0);
  await tocar(.73);await comprobar(1);
  await tocar(.27);await comprobar(0);
  await visor.locator('.lb-p').tap();await comprobar(total-1);
  await visor.locator('.lb-n').tap();await comprobar(0);
  await deslizarIzquierda(p,imagen);await comprobar(1);
  await cerrar(inicio);
  const otra=await abrir(Math.floor(total/2));
  await cerrar(otra);
  console.log('OK visor de '+total+' fotos, barras, toque a ambos lados, deslizamiento y cierre sin perder la posición.');
}

async function abrirCompleta(ctx){
  const q=await pagina(ctx,{demora:true}),{p}=q;
  try{
    // Esperar el inicio de la navegación, nunca el evento load. El SDK queda retenido.
    await p.goto(ctx.root+'/'+ctx.hash,{waitUntil:'commit'});
    await p.locator('#inicioMyr #lacre').waitFor({timeout:6000});
    await p.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
    const pintura=await p.evaluate(()=>Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime));
    await encaja(p);
    await p.tap('#inicioMyr #musicaFondo');
    assert.equal(await p.getAttribute('#musicaFondo','aria-pressed'),'false');
    assert.equal(await p.locator('#inicioMyr .castillo').count(),1,'El castillo debe aparecer antes de que cargue Firebase');
    await p.tap('#inicioMyr #lacre');
    await p.waitForSelector('#inicioMyr #sobre.esperando');
    await controles(p);
    assert(q.interceptado(),'Firebase debe seguir pendiente durante el primer gesto');
    assert.equal(await p.locator('#estadoRSVP').count(),0);
    assert(q.bytes()<500000,'El sobre inicial está pidiendo medios pesados');
    console.log('OK sobre interactivo antes de Firebase. Primera pintura local '+pintura+' ms, '+q.bytes()+' bytes de bloques solicitados.');
  }finally{q.soltar()}

  await p.waitForSelector('#estadoRSVP[data-estado="listo"]',{state:'attached'});
  const bytes=q.bytes();
  assert(bytes<8000000,'Se descargó más de la mitad de la invitación para iniciar el formulario');
  assert(!p.url().includes('#i='),'El código de acceso quedó en la barra');
  await p.waitForSelector('#sobre.abierto',{state:'attached'});
  assert.equal(await p.getAttribute('#musicaFondo','aria-pressed'),'false');
  assert(await p.evaluate(()=>document.querySelector('#pistaFondo').paused));
  await p.waitForSelector('#seguir.on');
  await p.tap('#seguir');
  await p.waitForFunction(()=>scrollY>innerHeight*.8&&document.querySelector('#textos [data-toma="el-si"].on'));
  await p.waitForSelector('#ir.on');
  // La transición no debe devolvernos a la historia tras saltar a los datos.
  await p.waitForFunction(()=>!window.__inv?.pag?.anim);
  await p.tap('#ir');
  await p.waitForFunction(()=>!document.querySelector('#papel').inert&&
    Math.abs(document.querySelector('#papel').getBoundingClientRect().top)<4);
  await encaja(p);
  console.log('OK apertura sin repetir el toque, silencio conservado y navegación a los datos. Al iniciar el formulario se habían solicitado '+bytes+' bytes de bloques.');

  const seccion=async id=>{
    const a='#papel .nav a[href="#'+id+'"]';
    await p.tap(a);
    await p.waitForFunction(id=>{
      const top=document.getElementById(id).getBoundingClientRect().top;
      return top>=0&&top<document.querySelector('#papel .nav').offsetHeight+4;
    },id);
    await encaja(p);
  };
  await seccion('dress');
  await p.tap('#verDC');
  await p.waitForSelector('#dcv[open]');
  await p.waitForFunction(()=>document.querySelector('#dcv video').readyState>=1);
  await p.tap('#dcv .lb-x');
  await p.waitForFunction(()=>!document.querySelector('#dcv').open&&document.querySelector('#dcv video').paused);
  await seccion('fotos');
  await visorDeFotos(p,14);
  assert.equal(await p.locator('a[href="#confirmar"]').count(),0);
  await p.locator('#confirmar').scrollIntoViewIfNeeded();
  await p.fill('#nombre','Nombre de ensayo');
  await p.tap('label[for="a-no"]');
  await p.tap('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado="recibido"]');
  assert.equal((await ctx.db.list('myrRespuestas')).length,1);
  assert.deepEqual(q.errores,[]);
  console.log('OK video de vestimenta, galería, visor, vuelta al formulario y respuesta de ensayo.');
  await p.close();
}

function enlacePersonal(ctx,id){
  return ctx.hash+'&p='+Buffer.alloc(16,id).toString('base64url')+'&n='+
    Buffer.from('María de los Ángeles Pérez Rodríguez').toString('base64url');
}
async function reintento(ctx){
  const q=await pagina(ctx,{width:320,height:568,reduce:true,corte:true}),{p}=q;
  await p.goto(ctx.root+'/corta.html'+enlacePersonal(ctx,41),{waitUntil:'commit'});
  await p.waitForSelector('#inicioMyr #sobre.fallo #solo');
  assert(q.fallos()>0);
  assert(await p.isVisible('#inicioSimple'));
  await encaja(p);
  await controles(p);
  await p.setViewportSize({width:568,height:320});
  await controles(p);
  await p.tap('#musicaFondo');
  q.conectar();
  await p.tap('#inicioMyr #sobre.fallo #solo');
  await p.waitForSelector('#estadoRSVP[data-estado="listo"]',{state:'attached'});
  assert.equal(await p.inputValue('#nombre'),'María de los Ángeles Pérez Rodríguez');
  // Reintentar recupera el sobre. Todavía no se eligió cómo entrar.
  await p.setViewportSize({width:320,height:568});
  await p.tap('#solo');
  await p.waitForSelector('#sobre.abierto',{state:'attached'});
  await p.waitForFunction(()=>scrollY>0);
  await p.tap('#papel .nav a[href="#fotos"]');
  await p.waitForFunction(()=>{
    const top=document.querySelector('#fotos').getBoundingClientRect().top;
    return top>=0&&top<innerHeight/4;
  });
  await visorDeFotos(p,15);
  await encaja(p);
  assert.deepEqual(q.errores,[]);
  console.log('OK corte de conexión, acceso liviano y reintento en pantalla de 320 px con movimiento reducido.');
  await p.close();
}

async function liviana(ctx){
  const q=await pagina(ctx,{width:568,height:320,reduce:true,corte:true}),{p}=q;
  await p.goto(ctx.root+'/viajes.html'+enlacePersonal(ctx,42),{waitUntil:'commit'});
  await p.waitForSelector('#inicioMyr #sobre.fallo');
  const lineas=await p.locator('.sobre-tit small').evaluate(e=>{
    const r=document.createRange();r.selectNodeContents(e);
    return new Set([...r.getClientRects()].map(b=>Math.round(b.top))).size;
  });
  assert.equal(lineas,1,'La fecha del sobre debe entrar en una sola linea en horizontal');
  await encaja(p);
  await controles(p);
  q.conectar();
  await p.tap('#inicioSimple');
  await p.waitForSelector('#estadoRSVP[data-estado="listo"]',{state:'attached'});
  assert.equal(new URL(p.url()).pathname,'/confirmar.html');
  assert.equal(await p.inputValue('#nombre'),'María de los Ángeles Pérez Rodríguez');
  assert(!p.url().includes('#i='));
  assert.equal(await p.locator('audio,video').count(),0);
  assert(q.bytes()<50000,'El formulario ligero solicitó recursos extra');
  assert.deepEqual(q.errores,[]);
  console.log('OK acceso al formulario sin fotos ni música en horizontal, sin descargar la tarjeta.');
  await p.close();
}

async function albumDeRecuerdos(p){
  const album=p.locator('.tx.album.on[data-toma="eventos"]');
  const fotos=album.locator('.recuerdo'),barras=album.locator('.barra-foto');
  const visible=album.locator('.recuerdo.actual'),pausa=album.locator('#postal-pausa');
  assert.equal(await fotos.count(),4);
  // Sin avance automático, cada cambio de foto solo puede venir del gesto probado.
  await pausa.tap();
  async function comprobar(numero){
    assert.equal(await p.locator('#lb[open]').count(),0,'El álbum no debe abrir el visor');
    await p.waitForFunction(()=>{
      const b=document.querySelector('.tx.album.on .recuerdo.actual');
      return b && !b.getAnimations().length && b.querySelector('img').naturalWidth>0;
    });
    assert.equal(await pausa.getAttribute('aria-pressed'),'true');
    assert.equal(await visible.count(),1);
    assert.equal(await fotos.nth(numero-1).getAttribute('aria-hidden'),'false','Debe quedar la foto '+numero);
    assert.equal(await barras.nth(numero-1).getAttribute('aria-current'),'true');
    assert.equal(await p.locator('#lb[open]').count(),0);
  }
  await comprobar(1);
  await visible.tap();await comprobar(2);
  await visible.click();await comprobar(3);
  await visible.tap();await comprobar(4);
  await visible.tap();await comprobar(1);
  await album.locator('#postal-anterior').tap();await comprobar(4);
  await album.locator('#postal-siguiente').tap();await comprobar(1);
  await barras.nth(2).tap();await comprobar(3);

  // Un deslizamiento real en Chromium no debe sumar otro avance por el clic de compatibilidad.
  await deslizarIzquierda(p,visible);
  await comprobar(4);
  await pausa.tap();
  assert.equal(await pausa.getAttribute('aria-pressed'),'false');
  console.log('OK álbum de cuatro recuerdos, avance por toque y clic, vuelta al inicio, pausa, flechas, barras y deslizamiento.');
}

async function historia(ctx){
  const q=await pagina(ctx,{width:375,height:740,demora:true}),{p}=q;
  await p.goto(ctx.root+'/'+ctx.hash,{waitUntil:'commit'});
  await p.tap('#inicioMyr #lacre');q.soltar();
  await p.waitForSelector('#sobre.abierto',{state:'attached'});
  await p.waitForFunction(()=>!document.querySelector('#pistaFondo').paused);
  assert((await p.getAttribute('#pistaFondo','src')).startsWith('blob:'));
  assert.equal(await p.getAttribute('#musicaFondo','aria-pressed'),'true');await p.tap('#musicaFondo');assert(await p.evaluate(()=>document.querySelector('#pistaFondo').paused));
  await p.tap('#musicaFondo');await p.waitForFunction(()=>!document.querySelector('#pistaFondo').paused);
  console.log('OK gesto anticipado y dos cambios en pista ficticia WAV.');
  for (const [i,nombre] of ['propuesta','el-si','dunas-sol','loop','castillo','eventos','duna'].entries()){
    if(i)await p.tap('#seguir');
    await p.waitForFunction(n=>document.querySelector('#textos .tx.on')?.dataset.toma===n&&!window.__inv.pag.anim,nombre);
    if(['propuesta','loop'].includes(nombre))await p.waitForFunction(()=>document.querySelector('.tx.on video').readyState>=2);
    else if(nombre==='eventos'){
      await albumDeRecuerdos(p);
    }else if(nombre==='duna'){
      await p.waitForFunction(()=>!!document.querySelector('.cierre.on .arboleda')?.style.getPropertyValue('--foto'));
      const cierre=await p.evaluate(async()=>{
        const el=document.querySelector('.cierre.on');
        const fondo=el.querySelector('.arboleda'),cover=fondo.style.getPropertyValue('--foto');
        const foto=await window.MYRSpark.archivo(document.querySelector('.ft img[data-toma="parque"]').dataset.full,0);
        const im=new Image();im.src=foto;await im.decode();
        const r=el.querySelector('.cuenta').getBoundingClientRect();
        return {parque:cover.includes(foto)&&im.naturalWidth>0,estilo:el.dataset.estilo,
          arriba:r.top>0&&r.bottom<innerHeight*.42,reloj:[...el.querySelectorAll('.cuenta b')].map(x=>x.textContent)};
      });
      assert(cierre.parque&&cierre.estilo==='2'&&cierre.arriba);
      assert.match(cierre.reloj.join('-'),/^\d+-\d{2}-\d{2}$/);
      console.log('OK foto del parque y cuenta de vidrio en la parte superior.');
    }else await p.waitForFunction(()=>document.querySelector('#alternativa')?[...document.querySelectorAll('#alternativa img')].some(im=>im.naturalWidth>0):document.querySelector('#gl').style.visibility==='visible');
    await p.waitForTimeout(250);
    if(nombre==='loop'){
      assert.equal(await p.textContent('.tx.on .epigrafe .grande'),'A una buena comida siempre se le dice que sí.');
      assert.equal(await p.textContent('.tx.on .epigrafe .chica'),'(aunque haya que viajar hasta Fátima, por ejemplo...)');
    }
    console.log(nombre,q.bytes(),nombre==='duna'?'vidrio':await p.evaluate(()=>document.querySelector('#alternativa')?'2D':'WebGL'));
    await encaja(p);
  }
  await p.tap('#seguir');
  await p.waitForFunction(()=>!document.querySelector('#papel').inert);
  // La galería de la fiesta sigue abriendo el visor después de recorrer el álbum.
  await p.tap('#papel .nav a[href="#fotos"]');
  await p.waitForFunction(()=>document.querySelector('#fotos .ft img').naturalWidth>1&&
    Math.abs(document.querySelector('#fotos').getBoundingClientRect().top-document.querySelector('#papel .nav').offsetHeight)<4);
  await p.tap('#fotos .ft[data-i="0"]');
  await p.waitForSelector('#lb[open]');
  await p.waitForFunction(()=>document.querySelector('#lb img').naturalWidth>1);
  await p.tap('#lb .lb-x');
  await p.waitForSelector('#lb[open]',{state:'detached'});
  await p.tap('#papel .nav a[href="#juego"]');
  await p.waitForFunction(()=>document.querySelector('#juego').getBoundingClientRect().top<innerHeight);
  await p.waitForFunction(()=>document.querySelector('#juego [data-msg]').textContent.includes('Tocá la cancha'));
  console.log('OK recorrido de las siete escenas, postales y carga del juego.');
  assert.deepEqual(q.errores,[]);
  await p.close();
}

async function movil(){
  const dir=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'myr-movil-'));
  let server,browser;
  try{
    const {cifrados,llave}=await preparar(dir.path);
    const db=memoria(),hash=await enlace(db,llave);
    server=servidor(cifrados);
    await new Promise((ok,ko)=>server.once('error',ko).listen(0,'127.0.0.1',ok));
    const chrome=path.join(process.env.ProgramFiles||'C:\\Program Files','Google','Chrome','Application','chrome.exe');
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined),
      args:['--mute-audio','--disable-background-networking','--enable-unsafe-swiftshader',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']});
    const ctx={browser,root:'http://127.0.0.1:'+server.address().port,db,cifrados,hash};
    if(process.argv.includes('--historia'))return await historia(ctx);
    if(!process.argv.includes('--reintento'))await abrirCompleta(ctx);
    await reintento(ctx);
    await liviana(ctx);
  }finally{
    try{await browser?.close()}finally{
      if(server?.listening)await new Promise(ok=>server.close(ok));
      dir.remove();
    }
  }
}
movil().catch(e=>{
  console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]').slice(0,1200));
  process.exitCode=1;
});
