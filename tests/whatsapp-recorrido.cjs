'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errores=[];
  page.on('pageerror',e=>errores.push(e.message));
  await page.addInitScript(()=>{HTMLMediaElement.prototype.play=async function(){}});
  await page.route(/^https?:/,r=>r.request().url().startsWith('http://127.0.0.1:3000/')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:3000/organizador');
  await page.click('#splashSobre');await page.click('#splashGo');await page.waitForSelector('#splash',{state:'detached'});
  await page.waitForSelector('#listInv [data-whatsapp-myr="demo_maria"]');
  await page.evaluate(()=>{
   window.destinos=[];window.bloqueada=true;
   // La demo solo ofrece transacciones. Pasamos por el mismo guardado por
   // lotes que en producción, usando su almacén local de invitados ficticios.
   FB.ready=true;
   for(const g of list('invitados'))FB.remU['invitados/'+g.id]=g.u;
   FB.db.batch=()=>{
    const ops=[];
    return {set:(ref,data,opts)=>ops.push([ref,data,opts]),commit:()=>FB.db.runTransaction(async t=>{for(const [ref,data,opts] of ops)t[opts?.merge?'update':'set'](ref,data)})};
   };
   navigator.share=()=>{throw Error('No debe abrir el menú genérico')};
   window.open=()=>window.bloqueada?null:({document:{body:{}},location:{replace:url=>window.destinos.push(url)},close(){},closed:false});
  });
  await page.click('#listInv [data-whatsapp-myr="demo_maria"]');
  assert.equal(await page.evaluate(()=>!!find('invitados','demo_maria').invitacionEnviada),false);
  await page.evaluate(()=>window.bloqueada=false);
  await page.waitForSelector('#fAsiste:enabled');
  await page.fill('#qInv','maria');
  assert.equal(await page.locator('#listInv .item').count(),1);
  await page.fill('#qInv','');
  await page.click('#agregarInvitado');await page.fill('#e_n1','X');await page.click('#e_save');
  assert(await page.locator('#e_n1').evaluate(e=>!e.checkValidity()));
  await page.click('#sheet .x');
  assert.equal(await page.locator('#listInv .item').count(),2);
  await page.evaluate(()=>{
   window.lecturasQA=[];
   const collection=FB.db.collection;
   FB.db.collection=r=>{
    const c=collection(r),leer=c.get;
    c.get=async opts=>{
     if(opts?.source==='server')window.lecturasQA.push(r);
     return leer(opts);
    };
    return c;
   };
  });
  await page.selectOption('#fAsiste','unsent');
  assert.equal(await page.locator('#listInv .item').count(),2);
  for(const [id,nombre] of [['demo_maria','María Prueba'],['demo_juan','Juan Prueba']]){
   await page.click('#listInv [data-whatsapp-myr="'+id+'"]');
   await page.waitForFunction(n=>window.destinos.length===n,id==='demo_maria'?1:2);
   const url=new URL(await page.evaluate(()=>window.destinos.at(-1)));
   assert.equal(url.host,'wa.me');assert.equal(url.pathname,'/');
   const enlace=new URL(url.searchParams.get('text').split('\n').at(-1));
   const hash=new URLSearchParams(enlace.hash.slice(1));assert.equal(Buffer.from(hash.get('n'),'base64url').toString(),nombre);
   await page.waitForFunction(id=>find('invitados',id).invitacionEnviada&&FB.enVuelo===0,id);
   assert(await page.evaluate(async id=>{
    const guardado=(await FB.db.doc('invitados/'+id).get()).data();
    const local=JSON.parse(localStorage.getItem(LS)).invitados.find(g=>g.id===id);
    return guardado.invitacionEnviada&&local.invitacionEnviada&&guardado.enviado===false&&guardado.confirmado===false;
   },id));
   assert.equal(await page.locator('#listInv [data-whatsapp-myr="'+id+'"]').count(),0);
  }
  assert(!await page.evaluate(()=>window.lecturasQA.includes('invitados')),'Cada envío debe leer solo una ficha');
  await page.evaluate(async()=>RsvpApp.padron(await FB.db.collection('invitados').get()));
  await page.waitForTimeout(400);
  assert(!await page.evaluate(()=>window.lecturasQA.some(x=>x.endsWith('myrGolf'))),'Actualizar asistencia en Fiesta no requiere leer las partidas');
  await page.selectOption('#fAsiste','sent');
  assert.equal(await page.locator('#listInv .item').count(),2);
  assert.equal(await page.locator('#listInv .myr-estado.enviada').first().innerText(),'Esperando respuesta');
  assert.equal(await page.locator('#iFinal').innerText(),'0');
  if(process.env.MYR_SCREENSHOTS){
   await page.mouse.move(0,0);
   await page.waitForSelector('#toast.show',{state:'detached'});
   await page.screenshot({path:process.env.MYR_SCREENSHOTS+'/esperando-respuesta.png',animations:'disabled'});
  }
  const urls=await page.evaluate(()=>window.destinos);assert.notEqual(new URLSearchParams(new URL(new URL(urls[0]).searchParams.get('text').split('\n').at(-1)).hash.slice(1)).get('p'),new URLSearchParams(new URL(new URL(urls[1]).searchParams.get('text').split('\n').at(-1)).hash.slice(1)).get('p'));
  await page.click('#listInv [data-edit="invitados"][data-id="demo_maria"]');
  await page.waitForSelector('#myr-ficha [data-whatsapp-myr]');
  assert.match(await page.locator('#myr-ficha').innerText(),/Esperando respuesta/);
  await page.click('#myr-ficha [data-envio-myr]');
  assert.equal(await page.locator('#listInv .item').count(),1);
  await page.click('#myr-ficha [data-whatsapp-myr]');await page.waitForFunction(()=>window.destinos.length===3);
  assert.equal(await page.evaluate(()=>window.destinos[0]===window.destinos[2]),true);
  await page.waitForSelector('#myr-ficha .myr-invitacion-info b');
  assert.match(await page.locator('#myr-ficha').innerText(),/Esperando respuesta/);
  await page.click('#myr-ficha [data-envio-myr]');
  await page.click('#sheet .x');
  await page.click('#segInvView [data-iv=confirmaciones]');
  await page.click('#myr-panel [data-tab=enlaces]');
  await page.waitForSelector('#myr-panel [data-enviar=demo_maria]');
  await page.selectOption('#myr-panel #state','unsent');
  assert.equal(await page.locator('#myr-panel [data-enviar]').count(),1);
  await page.evaluate(()=>window.bloqueada=true);
  await page.click('#myr-panel [data-enviar=demo_maria]');
  assert.equal(await page.evaluate(()=>!!find('invitados','demo_maria').invitacionEnviada),false);
  await page.evaluate(()=>window.bloqueada=false);
  await page.click('#myr-panel [data-enviar=demo_maria]');
  await page.waitForFunction(()=>window.destinos.length===4);
  assert.equal(await page.evaluate(()=>window.destinos[0]===window.destinos[3]),true);
  assert(await page.locator('#myr-panel #notice').isHidden());
  assert.equal(await page.locator('#myr-panel [data-enviar]').count(),0);
  await page.selectOption('#myr-panel #state','sent');
  assert.equal(await page.locator('#myr-panel [data-enviar]').count(),2);
  if(process.env.MYR_SCREENSHOTS){
   await page.mouse.move(0,0);
   await page.locator('#myr-panel .list').scrollIntoViewIfNeeded();
   await page.screenshot({path:process.env.MYR_SCREENSHOTS+'/esperando-panel.png',animations:'disabled'});
  }
  await page.click('#segInvView [data-iv=fiesta]');
  assert.equal(await page.locator('#listInv .item').count(),2);
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert(await page.locator('#listInv [data-whatsapp-myr]').evaluateAll(botones=>botones.every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)));
  }
  await page.selectOption('#fAsiste','all');
  await page.click('#listInv [data-edit=invitados][data-id=demo_maria]');
  await page.click('#myr-ficha [data-envio-myr]');await page.click('#sheet .x');
  await page.evaluate(async()=>{
   // Otro dispositivo editó la ficha. La escritura del envío tarda y en el
   // medio llega el snapshot anterior, todavía sin la marca.
   const doc=FB.db.doc;
   await doc('invitados/demo_maria').update({nombre:'Mariana Prueba',grupo:'Trabajo',nota:'Cambio remoto',u:2});
   FB.db.doc=r=>{
    const ref=doc(r),guardar=ref.update;
    if(r==='invitados/demo_maria')ref.update=d=>new Promise(resolve=>{window.terminarEnvio=()=>resolve(guardar(d))});
    return ref;
   };
  });
  await page.click('#listInv [data-whatsapp-myr=demo_maria]');
  await page.waitForFunction(()=>window.terminarEnvio);
  await page.evaluate(async()=>{
   const arr=(await FB.db.collection('invitados').get()).docs.map(d=>d.data());
   recibir('invitados',arr);
  });
  assert.match(await page.locator('#listInv [data-id=demo_maria] .myr-estado').innerText(),/Esperando respuesta/);
  await page.evaluate(()=>window.terminarEnvio());
  const guardado=()=>page.evaluate(async()=>(await FB.db.doc('invitados/demo_maria').get()).data());
  const m=await guardado();
  assert.deepEqual([m.nombre,m.grupo,m.nota,m.u,m.invitacionEnviada],['Mariana Prueba','Trabajo','Cambio remoto',2,true]);
  await page.evaluate(async()=>{
   const g=find('invitados','demo_maria');
   g.invitacionEnviada=false;g.grupo='Familia';stamp(g);await push(true);
  });
  assert.equal((await guardado()).invitacionEnviada,true);
  assert.equal((await guardado()).grupo,'Familia');
  // Guardar e invitar en el mismo turno, antes de que corra el debounce.
  await page.click('#agregarInvitado');await page.fill('#e_n1','Ana Nueva');
  await page.evaluate(()=>{
   const id=NUEVO.id;
   document.querySelector('#e_save').click();
   document.querySelector('#listInv [data-whatsapp-myr="'+id+'"]').click();
  });
  await page.waitForFunction(()=>window.destinos.length===6);
  const nuevo=new URL(await page.evaluate(()=>window.destinos.at(-1))).searchParams.get('text').split('\n').at(-1);
  assert.equal(Buffer.from(new URLSearchParams(new URL(nuevo).hash.slice(1)).get('n'),'base64url').toString(),'Ana Nueva');
  await page.click('#segInvView [data-iv=confirmaciones]');
  await page.click('#myr-panel [data-tab=enlaces]');
  await page.waitForSelector('#myr-panel [data-enviar=demo_maria]');
  const alta=async(id,nombre,pendiente)=>page.evaluate(async({id,nombre,pendiente})=>{
   await FB.db.runTransaction(t=>t.set(FB.db.doc('invitados/'+id),{id,nombre,d:false,u:1}));
   const snap=await FB.db.collection('invitados').get();
   RsvpApp.padron({...snap,metadata:{fromCache:false,hasPendingWrites:pendiente}});
   recibir('invitados',snap.docs.map(d=>d.data()));
  },{id,nombre,pendiente});
  await alta('qa_clara','Clara Prueba',false);
  await page.waitForSelector('#myr-panel [data-enviar=qa_clara]');
  await alta('qa_luz','Luz Prueba',true);
  await page.click('#myr-panel #refresh');
  await page.waitForSelector('#myr-panel [data-enviar=qa_luz]');
  assert.deepEqual(errores,[]);
  console.log('OK: WhatsApp en lista, ficha y panel, bloqueos, filtros, validación y acciones simultáneas sin pisar ediciones.');
  console.log('OK: alta e invitación inmediata, enlaces nuevos, refresco del padrón y lecturas acotadas.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
