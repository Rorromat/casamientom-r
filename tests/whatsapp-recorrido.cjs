'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errores=[];
  page.on('pageerror',e=>errores.push(e.message));
  await page.route(/^https?:/,r=>r.request().url().startsWith('http://127.0.0.1:3000/')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:3000/organizador');
  await page.click('#splashSobre');await page.click('#splashGo');await page.waitForSelector('#splash',{state:'detached'});
  await page.waitForSelector('#listInv [data-whatsapp-myr="demo_maria"]');
  await page.evaluate(()=>{
   window.destinos=[];
   navigator.share=()=>{throw Error('No debe abrir el menú genérico')};
   window.open=()=>({document:{body:{}},location:{replace:url=>window.destinos.push(url)},close(){},closed:false});
  });
  for(const [id,nombre] of [['demo_maria','María Prueba'],['demo_juan','Juan Prueba']]){
   await page.click('#listInv [data-whatsapp-myr="'+id+'"]');
   await page.waitForFunction(n=>window.destinos.length===n,id==='demo_maria'?1:2);
   const url=new URL(await page.evaluate(()=>window.destinos.at(-1)));
   assert.equal(url.host,'wa.me');assert.equal(url.pathname,'/');
   const enlace=new URL(url.searchParams.get('text').split('\n').at(-1));
   const hash=new URLSearchParams(enlace.hash.slice(1));assert.equal(Buffer.from(hash.get('n'),'base64url').toString(),nombre);
   assert(await page.evaluate(id=>find('invitados',id).enviado===false,id));
  }
  const urls=await page.evaluate(()=>window.destinos);assert.notEqual(new URLSearchParams(new URL(new URL(urls[0]).searchParams.get('text').split('\n').at(-1)).hash.slice(1)).get('p'),new URLSearchParams(new URL(new URL(urls[1]).searchParams.get('text').split('\n').at(-1)).hash.slice(1)).get('p'));
  await page.click('#listInv [data-edit="invitados"][data-id="demo_maria"]');
  await page.waitForSelector('#myr-ficha [data-whatsapp-myr]');
  await page.click('#myr-ficha [data-whatsapp-myr]');await page.waitForFunction(()=>window.destinos.length===3);
  assert.equal(await page.evaluate(()=>window.destinos[0]===window.destinos[2]),true);
  assert.deepEqual(errores,[]);
  console.log('OK: botones en lista y ficha, WhatsApp directo, nombres Unicode, links distintos y estado de envío intacto.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
