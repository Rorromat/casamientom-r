'use strict';
// Ejecutar desde la raíz con una instancia nueva del emulador de Firestore.
// Usa el SDK del organizador y credenciales ficticias. Ninguna petición sale de localhost.
const fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
const host=process.env.FIRESTORE_EMULATOR_HOST||'';
if(!/^127\.0\.0\.1:\d+$/.test(host))throw Error('Falta el emulador en 127.0.0.1.');
const port=Number(host.split(':')[1]);
let browser,env;
try{
const {entorno,ok:validar,nuevaClave,envio}=await import('../invitacion/tests/volumen.mjs');
const {createHash}=require('crypto'),assert=require('node:assert/strict');
const base=await entorno();env=base.env;
const org=base.actor('organizador',true),g=base.actor('invitado');
const cred=nuevaClave(),huella=createHash('sha256').update(Buffer.from(cred.llave,'base64url')).digest('hex');
await validar(org.motor.admin(cred));await validar(org.motor.admin({accion:'control',abierta:true}));
browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--mute-audio','--no-sandbox']});
const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
const errores=[];
p.on('pageerror',e=>{console.log('Error DOM',e.message.slice(0,95));errores.push(e.message)});
p.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Firestore'))console.log('Firebase',msg.text().slice(0,135))});
p.setDefaultTimeout(30000);
const root='http://127.0.0.1:'+port;
await p.route('**/*',r=>{
 const u=new URL(r.request().url()),f=u.pathname.slice(1)||'index.html';
 if(u.origin===root&&(/^(google\.firestore|v1\/|v1beta)/.test(f)))return r.continue();
 if(u.origin!==root)return r.abort();
 if(f==='index.html'){
 const h=fs.readFileSync(f,'utf8').replace(/var FB_CONFIG=\{[^}]*\};/,"var FB_CONFIG={apiKey:'local-demo',projectId:'demo-myr-reglas',appId:'local'};")
 .replace("FB.db.useEmulator('127.0.0.1',8085)","FB.db.useEmulator('127.0.0.1',"+port+", {mockUserToken:{sub:'organizador',email:'demo@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}}})")
 .replace('  loadCfg();','  CFG.fbMigrado=true;');
 return r.fulfill({body:h,contentType:'text/html; charset=utf-8'});
 }
 if(f==='vendor/firebase-auth-compat.js')return r.fulfill({contentType:'application/javascript',body:"const user={uid:'organizador',email:'demo@example.test',emailVerified:true,isAnonymous:false,getIdTokenResult:async()=>({signInProvider:'google.com'})}; firebase.auth=()=>({currentUser:user,useEmulator(){},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0)})"});
 if(f==='rsvp.js')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(f,'utf8').replace(/fingerprint='[a-f0-9]{64}'/,"fingerprint='"+huella+"'")});
 if(['vendor/firebase-app-compat.js','vendor/firebase-firestore-compat.js','invitaciones.js','rsvp.css'].includes(f))return r.fulfill({path:f});
 return r.abort();
});
await p.addInitScript(()=>{HTMLMediaElement.prototype.play=async()=>{};window.open=()=>({document:{body:{}},location:{replace:u=>window.capture=u},close(){},closed:false})});
await p.goto(root);await p.click('#splashSobre');await p.click('#splashGo');await p.waitForSelector('#splash',{state:'detached'});
await p.waitForFunction(()=>FB.ready);
console.log('OK reglas y sesión');
await p.click('#bar [data-s=invitados]');await p.evaluate(()=>addInv());await p.fill('#e_n1','Invitada de prueba');await p.click('#e_save');
await p.waitForFunction(()=>!pendiente&&!FB.enVuelo);
await p.click('#listInv [data-whatsapp-myr]');await p.waitForFunction(()=>window.capture);
const url=new URL(new URL(await p.evaluate(()=>window.capture)).searchParams.get('text').split('\n').at(-1));
const {personal,clave}=require('../invitacion/web/personal.js').leer(url.hash);
const datos=envio(clave,personal.nombre);datos.respuesta.canciones=[];
await validar(g.motor.comun(datos,personal.id,true));
await p.waitForFunction(()=>document.querySelector('#iFinal').textContent==='1');
const id=await p.evaluate(()=>list('invitados')[0].id);
assert.equal((await base.leer(org.doc('myrVinculos/'+personal.id))).appId,id);
assert.equal((await base.leer(org.app(id))).invitacionEnviada,true);
assert.equal(await p.evaluate(()=>JSON.stringify([S,FB.ultimo,localStorage]).includes('myrEnlacePersonal')),false);
console.log('OK creado en la misma sesión, invitación enviada, confirmado y vinculado automáticamente. Config privada excluida.');
await validar(g.motor.comun(envio(clave,personal.nombre,false,1),personal.id,true));
await p.waitForFunction(()=>RsvpApp.totales(list('invitados')).no===1);
// Usar los dos SDK contra la misma base aislada, incluyendo una ronda previa a los perfiles.
await p.click('#segInvView [data-iv=confirmaciones]');
await p.click('#myr-panel [data-tab=golf]');
const jugador=createHash('sha256').update('myr:ranking:v1:'+personal.id).digest('hex');
const partida=(puntos,perfil=true)=>validar(g.motor.enviar({
 accion:'golf_guardar',token:clave,intento:require('node:crypto').randomUUID(),nombre:personal.nombre,
 puntos,golpes:7,...(perfil?{jugador}:{})
}));
await partida(20700,false);
await partida(16000);
const boton=p.locator('#myr-panel [data-golf]');
await boton.first().waitFor();
assert.equal(await boton.count(),1);
assert.match(await boton.innerText(),/20[. ,]?700/);
await boton.click();
const historial=p.locator('#myr-panel .golf-historial');
await historial.locator('li').nth(1).waitFor();
assert.match(await historial.locator('.golf-mejor').innerText(),/20[. ,]?700/);
await partida(25100);
await historial.locator('li').nth(2).waitFor();
assert.match(await historial.locator('.golf-mejor').innerText(),/25[. ,]?100/);
await p.click('#myr-panel #close');
assert.equal(await boton.count(),1);
assert.match(await boton.innerText(),/25[. ,]?100/);
const verPartidas=async()=>(await base.f.getDocsFromServer(base.f.collection(org.db,org.ruta('myrGolf')))).docs.map(doc=>[doc.id,doc.data()]);
const guardadas=await verPartidas();
assert.equal(guardadas.length,3);
await p.locator('#myr-panel .descargas summary').click();
const [descarga]=await Promise.all([p.waitForEvent('download'),p.click('#myr-panel #backup')]);
const copia=JSON.parse(fs.readFileSync(await descarga.path(),'utf8'));
await descarga.delete();
assert.deepEqual(copia.partidas.map(d=>d.puntos),[25100,20700,16000]);
assert.deepEqual(await verPartidas(),guardadas);
console.log('OK golf en vivo desde la tarjeta, tres rondas intactas y respaldo completo.');
assert.deepEqual(errores,[]);
console.log('OK cambio a No');
}finally{if(browser)await browser.close();if(env)await env.cleanup();}
})().catch(e=>{console.error(e.stack.slice(0,540));process.exitCode=1})
