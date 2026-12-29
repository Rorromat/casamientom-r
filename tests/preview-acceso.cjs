'use strict';
// Simula un preview privado: los recursos necesitan la cookie de la misma sesión.
const http=require('node:http'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 let sinSesion=0,conSesion=0;
 const proxy=http.createServer((req,res)=>{
  if(req.url.startsWith('/privado/')){
   if(!(req.headers.cookie||'').includes('preview_demo=1')){sinSesion++;res.writeHead(302,{Location:'/login-demo'});return res.end()}
   conSesion++;
  }
  const upstream=http.request({hostname:'127.0.0.1',port:3000,path:req.url,method:req.method,headers:req.headers},r=>{
   res.writeHead(r.statusCode,{...r.headers,'set-cookie':'preview_demo=1; Path=/; HttpOnly; SameSite=Lax'});r.pipe(res);
  });
  upstream.on('error',()=>{res.writeHead(502);res.end()});req.pipe(upstream);
 });
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage();
  await page.addInitScript(()=>{HTMLMediaElement.prototype.play=function(){throw Error('Reproducción deshabilitada en la prueba')}});
  await page.goto('http://127.0.0.1:'+proxy.address().port+'/ver');
  if(process.argv.includes('--reproducir-error')){
   await page.waitForFunction(()=>document.querySelector('#titulo')?.textContent==='No pudimos cargar la invitación');
   assert(sinSesion>0);console.log('Reproducido: los recursos sin cookie fallan dentro del preview privado.');
  }else{
   await page.waitForSelector('#estadoRSVP[data-estado=listo]',{state:'attached',timeout:60000});
   assert.equal(sinSesion,0);assert(conSesion>0);console.log('OK: invitación lista detrás de la sesión del preview; audio no reproducido.');
  }
 }finally{await browser.close();await new Promise(r=>proxy.close(r))}
})().catch(e=>{console.error(e.message);process.exitCode=1});
