'use strict';
// node tests/recorrido.cjs desde spark, con Node 24, Playwright y Chrome.
// Solo loopback. El doble de Firebase no evalúa las reglas de Firestore.
// El MP3 no se copia al ensayo ni al navegador. No se usa la llave real.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const http=require('node:http');
const {randomBytes}=require('node:crypto');
const {chromium}=require('playwright');
const {memoria}=require('./memoria.cjs');
const spark=path.resolve(__dirname,'..');

function silencio(){
  const wav=Buffer.alloc(44+64000);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  return 'data:audio/wav;base64,'+wav.toString('base64');
}
async function preparar(dir){
  const tarjetas=path.join(dir,'spark','privado','fuentes');
  const local=path.join(dir,'spark'),empacar=path.join(local,'herramientas','medios.cjs');
  fs.mkdirSync(tarjetas,{recursive:true});
  fs.mkdirSync(path.dirname(empacar),{recursive:true});
  for(const v of ['viajes','corta','confirmar']){
    const original=path.resolve(spark,'privado/fuentes',v+'.html');
    const h=(fs.existsSync(original)?fs.readFileSync(original,'utf8'):await require('./leer.cjs').leer(v)).replace(/data:audio\/mpeg;base64,[\w+/=]+/g,silencio());
    const n=v==='confirmar'?0:1;
    assert.equal((h.match(/data:audio\//gi)||[]).length,n);
    assert.equal((h.match(/data:audio\/wav;base64,/g)||[]).length,n);
    assert(!/data:audio\/mpeg/i.test(h));
    fs.writeFileSync(path.join(tarjetas,v+'.html'),h,{flag:'wx'});
  }
  fs.copyFileSync(path.join(spark,'herramientas','medios.cjs'),empacar);
  require(empacar).armar();
  return {cifrados:path.join(local,'web','privado'),llave:path.join(local,'privado','llave.txt')};
}

// Único reemplazo en web, /firebase.js. Los callbacks de las transacciones
// se ejecutan en el navegador dentro de motor.js. El almacén vive en Node.
function firebaseSimulado(){
  const sesion={currentUser:null};
  const auth={
    GoogleAuthProvider:class {setCustomParameters(){}},
    async signInWithPopup(){sesion.currentUser={uid:'panel-qa'}},
    async signOut(){sesion.currentUser=null}
  };
  const op=window.almacenQA;
  const almacen={
    uid:sessionStorage.qaUid||(sessionStorage.qaUid=crypto.randomUUID()),now:()=>Date.now(),millis:v=>v,
    modo:'boda',listApp:()=>op('list','invitados'),
    rankingGolf:async({historial},clasificar)=>clasificar(await op('list','myrGolf'),historial),
    list:(ruta,top=false)=>op('list',ruta,top),
    get:ruta=>op('get',ruta),
    set:(ruta,d)=>op('set',ruta,d),
    async tx(fn){
      for(let i=0;i<5;i++){
        const lecturas=[],cambios=[];
        const respuesta=await fn({
          async get(ruta){
            if(cambios.length)throw Error('Lectura posterior a escritura');
            const d=await almacen.get(ruta);
            lecturas.push([ruta,d]);return d;
          },
          async getApp(id){return this.get('invitados/'+id)},
          updateApp:(id,d)=>{cambios.push(['update','invitados/'+id,d])},
          set:(r,d)=>{cambios.push(['set',r,d])},
          update:(r,d)=>{cambios.push(['update',r,d])},
          delete:r=>{cambios.push(['delete',r])}
        });
        if(await op('tx',lecturas,cambios))return respuesta;
      }
      throw Error('No se pudo completar la transacción de prueba');
    }
  };
  window.MYRFirebase=Object.freeze({
    panel:async()=>({auth,sesion,almacen}),invitado:async()=>almacen
  });
}
function operaciones(db){
  return async(op,a,b)=>{
    if(op==='get')return db.get(a);
    if(op==='list')return db.list(a,b);
    if(op==='set')return db.set(a,b);
    assert.equal(op,'tx');
    return db.tx(async t=>{
      for(const [ruta,d] of a){
        if(JSON.stringify(await t.get(ruta))!==JSON.stringify(d))return false;
      }
      for(const [metodo,ruta,d] of b){
        assert(['set','update','delete'].includes(metodo));
        t[metodo](ruta,d);
      }
      return true;
    });
  };
}

function servidor(cifrados){
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript; charset=utf-8',
    '.svg':'image/svg+xml','.bin':'application/octet-stream','.json':'application/json'};
  const permitidos=new Set(['index.html','panel.html','viajes.html','corta.html','confirmar.html','panel.css',
    'auth.js','personal.js','entrada.js','fluidez.js','galeria.js','movil.js','pantalla-golf.js','guia-golf.js','portada.jpg','marca.svg','medios.js','motor.js','panel.js']);
  return http.createServer((req,res)=>{
    const ruta=req.url.slice(1)||'index.html';
    let salida;
    if(ruta==='firebase.js')salida='('+firebaseSimulado.toString()+')();';
    else if(permitidos.has(ruta))salida=fs.readFileSync(path.join(spark,'web',ruta));
    else if(/^privado\/(indice\.json|[a-f0-9]{64}\.bin)$/.test(ruta)){
      // Jamás usar como respaldo el paquete real de web/privado.
      salida=fs.readFileSync(path.join(cifrados,path.basename(ruta)));
    }else return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':mime[path.extname(ruta)]}).end(salida);
  });
}
async function probar(browser,root,llave){
  const db=memoria(),errores=[];
  const abrir=async(width=390)=>{
    const p=await browser.newPage({viewport:{width,height:width>900?900:844},isMobile:width<900,hasTouch:width<900,
      reducedMotion:'reduce',acceptDownloads:true,serviceWorkers:'block'});
    p.setDefaultTimeout(12000);
    await p.clock.setFixedTime(new Date('2026-12-17T15:00:00Z'));
    await p.exposeFunction('almacenQA',operaciones(db));
    await p.route(/^https?:/,r=>r.request().url().startsWith(root+'/')?r.continue():r.abort());
    p.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
    p.on('pageerror',e=>errores.push(e.message.slice(0,120)));
    return p;
  };
  const estado=(p,s)=>p.waitForSelector('#estadoRSVP[data-estado="'+s+'"]',{state:'attached'});
  async function cargar(p,url,s){
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#estadoRSVP',{state:'attached'});
    assert(await p.evaluate(()=>typeof window.MYRSpark?.enviar==='function'),
      'Se perdió window.MYRSpark.enviar tras document.open()');
    await estado(p,s);
    assert(!p.url().includes('#i='));
    if(await p.locator('#solo').count()){
      await p.click('#solo');
      await p.waitForSelector('#sobre.abierto',{state:'attached'});
    }
  }
  const contestarNo=async(p,mensaje)=>{
    await p.click('#editarRSVP');await p.fill('#nombre','Sol Prueba');
    await p.click('label[for=a-no]');await p.click('#opcionesMensaje summary');await p.fill('[name=mensaje]',mensaje);await p.click('#enviar');
  };
  await db.set('invitados/g001',{id:'g001',nombre:'Soledad Prueba',d:false,confirmado:true,grupo:'Sur',nota:'PRIVADA',enviado:true,civilConf:true});
  await db.set('invitados/g002',{id:'g002',nombre:'Soledad Prueba',d:false,grupo:'Norte',confirmado:false});
  await db.set('invitados/g009',{id:'g009',nombre:'Baja',d:true,confirmado:false});
  const anterior=await db.list('invitados');
  const a=await abrir(1280);
  const totales=async(yes,no,wait,review)=>{
    await a.waitForFunction(valores=>['Yes','No','Waiting','Review'].every((s,i)=>
      document.querySelector('#count'+s)?.textContent===String(valores[i])),[yes,no,wait,review]);
  };
  await a.goto(root+'/panel.html');await a.click('#login');
  await a.setInputFiles('#llave',{name:'otra.txt',mimeType:'text/plain',buffer:Buffer.from(randomBytes(32).toString('base64url'))});
  await a.click('#inicializar');await a.waitForSelector('#init-status.bad');
  assert(!(await db.get('myrAdmin/llave')));
  await a.setInputFiles('#llave',llave);await a.click('#inicializar');
  await totales(0,0,2,0);
  await a.click('[data-tab=roster]');assert.equal(await a.innerText('#countVerbal'),'1');
  assert(!(await a.innerText('#main')).includes('PRIVADA'));
  await a.click('[data-tab=review]');
  await a.click('#share');
  const enlaces={};
  for(const v of ['viajes','corta','confirmar']){
    await a.selectOption('#variant',v);
    const url=await a.inputValue('#sharedLink');
    assert(url.startsWith(root+'/'+(v==='viajes'?'':v+'.html')+'#i=')&&/#i=[\w-]{43}$/.test(url));
    enlaces[v]=url;
  }
  assert.equal(new Set(Object.values(enlaces).map(url=>url.split('#i=')[1])).size,1);
  await a.click('#close');await a.click('#share');assert.equal(await a.inputValue('#sharedLink'),enlaces.viajes);
  await a.click('#close');
  const d=await abrir(320);
  await cargar(d,enlaces.confirmar,'cerrado');
  assert.equal(await d.locator('audio,video').count(),0);
  await a.click('#control');await a.waitForSelector('button:has-text("Pausar confirmaciones")');
  console.log('OK panel, llave, 0 definitivos, padrón original y mismo enlace en las tres variantes.');
  const b=await abrir();
  await cargar(b,enlaces.viajes,'listo');
  await b.fill('#nombre','Sol Prueba');await b.click('label[for=a-si]');await b.click('label[for=d5]');
  await b.fill('#dietaOtra','Sin apio');await b.click('#opcionesDJ summary');await b.fill('#c1','Tema de prueba');
  await b.click('#opcionesMensaje summary');await b.fill('[name=mensaje]','Mensaje de prueba');
  db.fallar('despues');await b.click('#enviar');await estado(b,'sin-red');
  await b.click('#reintentarRSVP');await estado(b,'recibido');
  const r1=await b.innerText('#reciboRSVP');assert(/^[A-F0-9]{16}$/.test(r1));
  const [p1]=await db.list('myrRespuestas');assert.equal(p1.recibo,r1);
  const actualizar=async(...n)=>{await a.click('#refresh');await totales(...n)};
  await actualizar(0,0,2,1);
  await a.click('[data-tab=cocina]');assert(!(await a.innerText('#table')).includes('Sin apio'));
  const elegir=async(id,h)=>{
    await a.click('[data-tab=review]');await a.click('[data-link="'+id+'"]');
    await a.fill('#matchSearch','soledád');
    assert.equal(await a.locator('[data-guest]').count(),2);
    assert.equal(await a.locator('[data-guest=g009]').count(),0);
    await a.click('[data-guest="'+h+'"]');await a.click('#confirmMatch');
  };
  await elegir(p1.id,'g002');await totales(1,0,1,0);
  await a.click('[data-tab=cocina]');await a.waitForSelector('text=Sin apio');
  assert((await a.innerText('#table')).includes('Soledad Prueba'));
  await a.click('[data-tab=dj]');await a.waitForSelector('text=Tema de prueba');
  console.log('OK corte tras guardar, reintento sin duplicar, elección entre homónimos, cocina y DJ.');
  await cargar(b,enlaces.corta,'recibido');assert.equal(await b.innerText('#reciboRSVP'),r1);
  await contestarNo(b,'Cambio desde la corta');await estado(b,'recibido');
  assert.notEqual(await b.innerText('#reciboRSVP'),r1);
  await actualizar(0,0,2,1);
  await elegir(p1.id,'g002');await totales(0,1,1,0);
  await a.click('[data-tab=all]');await a.click('[data-person="'+p1.id+'"]');
  await a.click('#unlink');await a.click('#confirmUnlink');await totales(0,0,2,1);
  await elegir(p1.id,'g001');await totales(0,1,1,0);
  console.log('OK comprobante y corrección en versión corta, revalidación, desvinculación y nueva asociación.');
  await b.click('#otraPersona');await estado(b,'listo');assert.equal(await b.inputValue('#nombre'),'');
  await b.fill('#nombre','Soledad Prueba');await b.click('label[for=a-si]');assert(await b.isChecked('#d0'));
  await b.click('#opcionesDJ summary');await b.fill('#c1','Otro tema');await b.click('#enviar');await estado(b,'recibido');
  const p2=(await db.list('myrRespuestas')).find(p=>p.id!==p1.id);
  assert(p2&&p2.uid===p1.uid);
  await actualizar(0,1,1,1);
  await a.click('[data-tab=review]');await a.click('[data-link="'+p2.id+'"]');await a.fill('#matchSearch','');
  assert(await a.isDisabled('[data-guest=g001]'));await a.click('#close');
  await elegir(p2.id,'g002');await totales(1,1,0,0);
  await a.click('[data-tab=roster]');assert.equal(await a.innerText('#countVerbal'),'1');
  const [csv]=await Promise.all([a.waitForEvent('download'),a.click('#export')]);
  assert(fs.readFileSync(await csv.path(),'utf8').includes('Soledad Prueba'));
  const [descarga]=await Promise.all([a.waitForEvent('download'),a.click('#backup')]);
  const raw=fs.readFileSync(await descarga.path(),'utf8'),respaldo=JSON.parse(raw);
  assert(!raw.includes(enlaces.viajes.split('#i=')[1])&&!raw.includes(fs.readFileSync(llave,'utf8').trim()));
  assert.equal(respaldo.personas.length,2);
  assert.equal(respaldo.personas.find(p=>p.id===p1.id).historial.length,2);
  assert.equal(respaldo.personas.find(p=>p.id===p2.id).vinculo.appId,'g002');
  assert.deepEqual(await db.list('invitados'),anterior);
  console.log('OK otra persona en el mismo celular, protección contra vínculo doble, CSV, respaldo e historial.');
  await cargar(d,enlaces.confirmar,'listo');
  await a.click('#control');await a.waitForSelector('button:has-text("Abrir confirmaciones")');
  await d.fill('#nombre','Ana Prueba');await d.click('label[for=a-no]');await d.click('#enviar');await estado(d,'cerrado');
  assert.equal((await db.list('myrRespuestas')).length,2);
  await d.goto(root+'/confirmar.html#i='+'x'.repeat(43));
  await d.waitForSelector('text=Este enlace no está disponible');
  assert.deepEqual(errores,[]);
  console.log('OK cierre con el formulario abierto, enlace inválido y padrón intacto.');
}

async function recorrido(){
  const temporal=fs.mkdtempDisposableSync(path.join(os.tmpdir(),'myr-spark-qa-'));
  let server,browser;
  try{
    const {cifrados,llave}=await preparar(temporal.path);
    server=servidor(cifrados);
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const chrome=path.join(process.env.ProgramFiles||'C:\\Program Files','Google','Chrome','Application','chrome.exe');
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(fs.existsSync(chrome)?chrome:undefined),
      args:['--mute-audio','--disable-background-networking','--disable-gpu',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']});
    await probar(browser,'http://127.0.0.1:'+server.address().port,llave);
  }finally{
    try{await browser?.close()}finally{
      if(server?.listening)await new Promise(resolve=>server.close(resolve));
      temporal.remove();
    }
  }
}
module.exports={preparar,servidor,operaciones};
if(require.main===module)recorrido().catch(e=>{
  console.error(String(e.stack).slice(0,1200).replace(/[\w-]{43,}/g,'[oculto]'));
  process.exitCode=1;
});
