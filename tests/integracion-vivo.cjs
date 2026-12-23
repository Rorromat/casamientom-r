'use strict';
// Dos navegadores, la tarjeta y el organizador reales, con una base ficticia
// compartida. Los listeners simulan snapshots; no toca Firebase ni reproduce audio.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {createHash,randomUUID}=require('node:crypto'),{chromium}=require('playwright');
const {preparar,servidor,operaciones}=require('../invitacion/tests/recorrido.cjs');
const {memoria}=require('../invitacion/tests/memoria.cjs');
require('../invitacion/web/motor.js');
const root=path.resolve(__dirname,'..');
function adaptador(){
 const op=window.almacenQA,normal=r=>r.replace(/^myrEventos\/boda\//,'');
 Number.prototype.toMillis=function(){return this.valueOf()};
 const snap=(r,d)=>({id:r.split('/').pop(),exists:d!=null,data:()=>d,metadata:{fromCache:false,hasPendingWrites:false}});
 function escuchar(obtener,args){
  const cb=args.find(x=>typeof x==='function');let activo=true,previo,timer;
  async function tick(){try{const s=await obtener(),firma=JSON.stringify(s.docs?s.docs.map(d=>d.data()):s.data());if(activo&&firma!==previo){previo=firma;cb(s)}}finally{if(activo)timer=setTimeout(tick,40)}}
  tick();return()=>{activo=false;clearTimeout(timer)};
 }
 const ref=r=>({ruta:normal(r),get:async()=>snap(r,await op('get',normal(r))),
  update:d=>op('tx',[],[['update',normal(r),d]]),onSnapshot(...args){return escuchar(()=>this.get(),args)}});
 const compat={doc:ref,collection:r=>({doc:id=>ref(r+'/'+id),get:async()=>({docs:(await op('list',normal(r))).map((d,i)=>snap(r+'/'+(d.id||i),d)),metadata:{fromCache:false,hasPendingWrites:false}}),onSnapshot(...args){return escuchar(()=>this.get(),args)}}),runTransaction:async fn=>{
  for(let i=0;i<5;i++){
   const lecturas=[],cambios=[];
   const result=await fn({get:async x=>{const d=await op('get',x.ruta);lecturas.push([x.ruta,d]);return snap(x.ruta,d)},set:(r,d)=>cambios.push(['set',r.ruta,d]),update:(r,d)=>cambios.push(['update',r.ruta,d]),delete:r=>cambios.push(['delete',r.ruta])});
   if(await op('tx',lecturas,cambios))return result;
  }throw Error('conflicto de ensayo');
 }};
 window.iniciarQA=async()=>{
  window.firebase={firestore:{FieldValue:{serverTimestamp:()=>Date.now()}}};
  const user={uid:'organizador',isAnonymous:false,emailVerified:true,getIdTokenResult:async()=>({signInProvider:'google.com'})};
  FB.auth={currentUser:user};FB.db=compat;FB.user=user;
  S=blank();S.invitados=await op('list','invitados');
  await RsvpApp.sesion(user);renderAll();go('invitados');
 };
}
module.exports={adaptador};
if(require.main===module)(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myr-integracion-'));let app,tarjeta,browser;
 try{
  const fixture=await preparar(dir),db=memoria('organizador'),key=fs.readFileSync(fixture.llave,'utf8').trim();
  const fingerprint=createHash('sha256').update(Buffer.from(key,'base64url')).digest('hex');
  const admin=globalThis.crearMYR({...db,modo:'boda',listApp:()=>db.list('invitados')});
  await admin.admin({accion:'inicializar',llave:key});await admin.admin({accion:'control',abierta:true});
  const g={id:'qa_ana',nombre:'Ana Muñoz',grupo:'Amigos',origen:'Mi',enviado:false,confirmado:false,d:false,u:1};
  await db.set('invitados/'+g.id,g);
  tarjeta=servidor(fixture.cifrados);await new Promise(r=>tarjeta.listen(0,'127.0.0.1',r));
  const cardOrigin='http://127.0.0.1:'+tarjeta.address().port;
  app=http.createServer((req,res)=>{
   const file=req.url==='/'?'index.html':req.url.slice(1);let s;
   if(file==='index.html')s=fs.readFileSync(path.join(root,file),'utf8').replace(/<script defer src="vendor\/firebase[^\"]+"><\/script>/g,'').replace('<script defer src="rsvp.js"></script>','<script defer src="rsvp.js"></script><script defer src="/qa.js"></script>').replace("setSync('busy','Conectando…');fbInit();","setSync('busy','Conectando…');window.iniciarQA();");
   else if(file==='qa.js')s='('+adaptador.toString()+')();';
   else if(file==='rsvp.js')s=fs.readFileSync(path.join(root,file),'utf8').replace(/fingerprint='[a-f0-9]{64}'/,'fingerprint='+JSON.stringify(fingerprint));
   else if(file==='invitaciones.js')s=fs.readFileSync(path.join(root,file),'utf8').replace('https://casamiento-mili-y-rorro.web.app/',cardOrigin+'/');
   else if(/^[\w.-]+\.(css|js|svg|png|jpg|mp4)$/.test(file)&&fs.existsSync(path.join(root,file)))s=fs.readFileSync(path.join(root,file));
   else {res.writeHead(404);return res.end()}
   res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream'});res.end(s);
  });
  await new Promise(r=>app.listen(0,'127.0.0.1',r));const appOrigin='http://127.0.0.1:'+app.address().port;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const errors=[];
  async function page(){const p=await browser.newPage({viewport:{width:1280,height:900}});p.on('pageerror',e=>errors.push(e.message));await p.exposeFunction('almacenQA',operaciones(db));await p.addInitScript(()=>{HTMLMediaElement.prototype.play=async function(){};Date.now=()=>Date.parse('2026-12-20T12:00:00Z')});await p.route(/^https?:/,r=>[appOrigin,cardOrigin].some(o=>r.request().url().startsWith(o+'/'))?r.continue():r.abort());return p}
  const a=await page();await a.goto(appOrigin);await a.click('#splashSobre');await a.click('#splashGo');await a.waitForSelector('#splash',{state:'detached'});
  await a.waitForSelector('[data-whatsapp-myr="qa_ana"]');
  await a.evaluate(()=>{window.open=()=>({document:{body:{}},location:{replace:u=>window.envioQA=u},close(){},closed:false})});
  await a.click('#listInv [data-whatsapp-myr="qa_ana"]');await a.waitForFunction(()=>window.envioQA);
  const link=new URL(await a.evaluate(()=>window.envioQA)).searchParams.get('text').split('\n').at(-1);
  const hash=new URL(link).hash,p=await page();await p.goto(cardOrigin+'/confirmar.html'+hash);
  await p.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached'});
  async function si(dietas,cancion){
   await p.click('label[for=a-si]');
   for(const dieta of dietas)await p.locator('#f .chips label').filter({hasText:dieta}).click();
   if(cancion){await p.click('#opcionesDJ:not([open]) summary');await p.fill('#c1',cancion)}
   await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  }
  await si(['Celíaca','Vegetariana'],'');
  assert.match(await p.innerText('#tituloRSVP'),/Asistencia confirmada/);
  const primera=(await db.list('myrRespuestas'))[0].respuesta;
  assert.deepEqual(primera.restricciones,['Vegetariana','Celíaca (sin TACC)']);
  assert.deepEqual(primera.canciones,[]);
  // Debe reflejarse aunque el panel de confirmaciones nunca se haya abierto.
  await a.waitForFunction(()=>document.querySelector('#iFinal').textContent==='1');
  assert.equal((await db.list('myrVinculos'))[0].appId,g.id);
  console.log('OK: respuesta personal vinculada y asistencia actualizada sin abrir ni refrescar el panel.');
  await a.click('[data-iv=confirmaciones]');await a.click('#myr-panel [data-tab=cocina]');
  const cocina=a.locator('#myr-panel #table tbody tr');
  await cocina.filter({hasText:g.nombre}).filter({hasText:'Vegetariana'}).filter({hasText:'Celíaca (sin TACC)'}).waitFor();
  assert.equal(await cocina.count(),1,'Dos restricciones de la misma invitada deben ocupar una sola fila');
  console.log('OK: Celíaca y Vegetariana se guardan juntas y aparecen en una sola fila de Cocina.');
  await a.click('#myr-panel [data-tab=dj]');assert.equal(await a.locator('#myr-panel #table tbody tr').count(),0);
  await p.click('#editarRSVP');await p.click('#opcionesDJ summary');await p.fill('#c1','Tema Uno');await p.click('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await a.waitForFunction(()=>document.querySelector('#myr-panel').shadowRoot.querySelector('#table').textContent.includes('Tema Uno'));
  await a.locator('#myr-panel #search').focus();
  await p.click('#editarRSVP');await p.click('label[for=a-no]');await p.click('#enviar');await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await a.waitForFunction(()=>RsvpApp.totales(list('invitados')).no===1);
  await a.locator('#myr-panel #search').evaluate(e=>e.blur());
  await a.waitForFunction(()=>!document.querySelector('#myr-panel').shadowRoot.querySelector('#table').textContent.includes('Tema Uno'));
  console.log('OK: corrección a no asistir actualiza asistencia y DJ; una actualización durante la búsqueda se aplica al salir.');
  await p.click('#editarRSVP');await si(['Sin lactosa'],'Tema Dos');
  await a.waitForFunction(()=>document.querySelector('#myr-panel').shadowRoot.querySelector('#table').textContent.includes('Tema Dos'));
  await a.click('#myr-panel [data-tab=cocina]');assert.match(await a.locator('#myr-panel #table').innerText(),/Sin lactosa/);
  await a.click('#myr-panel [data-tab=golf]');
  const token=new URLSearchParams(hash.slice(1)).get('i');
  const result=await p.evaluate(b=>window.MYRSpark.enviar(b),{accion:'golf_guardar',token,intento:randomUUID(),nombre:g.nombre,puntos:10000,golpes:35});
  assert.equal(result.ok,true);
  await a.waitForFunction(()=>document.querySelector('#myr-panel').shadowRoot.querySelector('#table').textContent.includes('Ana Muñoz'));
  assert.match(await a.locator('#myr-panel #table').innerText(),/10[. ,]?000/);
  assert.equal(await a.locator('#myr-panel #table').getByText('35',{exact:true}).count(),1);
  assert.equal((await db.list('myrRespuestas')).length,1);assert.equal((await db.list('myrRespuestas'))[0].revision,4);
  assert.deepEqual(await db.get('invitados/'+g.id),{...g,invitacionEnviada:true});assert.deepEqual(errors,[]);
  console.log('OK: dieta, canción y puntaje llegan en vivo. WhatsApp solo modificó la marca de envío.');
  const sol={...g,id:'qa_sol',nombre:'Sol Prueba'};
  await db.set('invitados/'+sol.id,sol);
  await a.click('#myr-panel #refresh');
  await a.click('#myr-panel [data-tab=all]');
  await a.click('#myr-panel .ver-respuesta');
  await a.click('#myr-panel .gestion-vinculo summary');
  await a.click('#myr-panel #detail [data-link]');
  await a.click('#myr-panel [data-guest=qa_sol]');
  await a.click('#myr-panel #confirmMatch');
  await a.waitForSelector('#myr-panel #detail[open]',{state:'detached'});
  const sesion=await page();await sesion.goto(appOrigin);
  await sesion.waitForFunction(()=>RsvpApp.totales(list('invitados')).si===1);
  const vinculo=async()=> (await db.list('myrVinculos'))[0];
  assert.equal((await vinculo()).appId,sol.id);
  await p.click('#editarRSVP');await p.click('label[for=a-no]');await p.click('#enviar');
  await p.waitForSelector('#estadoRSVP[data-estado=recibido]');
  await sesion.waitForFunction(()=>RsvpApp.totales(list('invitados')).no===1);
  assert.equal((await vinculo()).appId,sol.id);assert.equal((await vinculo()).revision,5);
  await a.click('#myr-panel #refresh');
  await a.click('#myr-panel .ver-respuesta');
  await a.click('#myr-panel .gestion-vinculo summary');
  await a.click('#myr-panel #unlink');await a.click('#myr-panel #confirmUnlink');
  await a.waitForSelector('#myr-panel #detail[open]',{state:'detached'});
  await sesion.waitForFunction(()=>RsvpApp.totales(list('invitados')).info.includes('1 por revisar'));
  await p.click('#editarRSVP');await si(['Vegetariana'],'');
  await a.click('#myr-panel #refresh');
  await a.waitForSelector('#myr-panel [data-tab=review]');
  assert.equal((await vinculo()).appId,null);
  assert.equal((await db.list('myrAsignados')).length,0);
  assert.equal((await db.list('myrRespuestas'))[0].revision,6);
  assert.deepEqual(errors,[]);
  console.log('OK: dos sesiones respetan los cambios de vínculo y la desvinculación después de nuevas respuestas.');
 }finally{await browser?.close();for(const s of [app,tarjeta])if(s?.listening)await new Promise(r=>s.close(r));fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).replace(/[\w-]{43,}/g,'[oculto]'));process.exitCode=1});
