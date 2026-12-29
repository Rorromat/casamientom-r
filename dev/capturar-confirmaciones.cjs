'use strict';
// Revisión visual con datos ficticios. No carga ni escribe respuestas reales.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const invitados=[['ana','Ana Muñoz','Amigos'],['juan','Juan Pérez','Familia'],['sofia','Sofía Ramírez','Amigos'],['lucas','Lucas Fernández','Familia'],['maria','María Emilia López','Familia'],['pablo','Pablo Martínez','Amigos']].map(([id,nombre,grupo])=>({id,nombre,grupo,origen:'Ro',dePalabra:false}));
const now='2026-12-20T15:30:00.000Z';
const personas=invitados.slice(0,4).map((g,i)=>({id:String(i+1).padStart(32,'0'),nombre:g.nombre,revision:1,recibo:'0123456789ABCDE'+i,guardado:now,origen:'tarjeta',respuesta:{nombre:g.nombre,asiste:i!==2,cantidad:i!==2?1:0,restricciones:i!==2?[i===0?'Vegetariana':'Ninguna']:[],dietaOtra:'',canciones:i!==2?['Dancing Queen — ABBA']:[],mensaje:i===0?'¡Nos vemos en la fiesta!':''},vinculo:i===3?null:{appId:g.id,revision:1,recibo:'0123456789ABCDE'+i,fecha:now,vigente:true}}));
const datos={ok:true,inicializado:true,local:false,abierta:true,cierre:'2027-02-05T03:00:00.000Z',organizador:{invitados,total:6,omitidos:0},personas,porEnlace:personas.slice(0,3).map(x=>x.id),partidas:[{nombre:'Ana',puntos:12250,golpes:6,creado:Date.parse(now)}]};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await page.addInitScript(()=>{HTMLMediaElement.prototype.play=async function(){}});
 await page.goto('http://127.0.0.1:3000/organizador');await page.click('#splashSobre');await page.click('#splashGo');await page.waitForSelector('#splash',{state:'detached'});await page.click('[data-iv=confirmaciones]');
 await page.waitForSelector('#myr-panel #main .list');
 await page.evaluate(d=>{window.datosQA=d;window.panelQA=window.montarConfirmaciones(document.querySelector('#myr-panel').shadowRoot,{mostrarVolver:false,irLista:()=>{},api:async b=>b.accion==='personales'?{ok:true,token:'a'.repeat(43),invitados:d.organizador.invitados.map((g,i)=>({...g,codigo:btoa(String.fromCharCode(...new Uint8Array(16).fill(i+1))).replace(/=/g,'')}))}:b.accion==='historial'?{ok:true,historial:d.personas.filter(p=>p.id===b.id),vinculo:d.personas.find(p=>p.id===b.id)?.vinculo}:d})},datos);
 await page.waitForSelector('#myr-panel [data-tab=all]');
 assert.equal(await page.locator('#myr-panel [data-tab=all]').getAttribute('aria-pressed'),'true');
 const suffix=process.argv[2]||'actual';
 for(const w of [320,390,1280]){
 await page.setViewportSize({width:w,height:900});await page.click('#myr-panel [data-tab=all]');await page.evaluate(()=>scrollTo(0,0));
 await page.screenshot({path:'/workspace/entregables/confirmaciones-'+suffix+'-'+w+'.png',fullPage:true,animations:'disabled'});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Desborde en '+w);
 assert(await page.locator('#myr-panel .views').evaluate(el=>[...el.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.height>=44})), 'Pestañas completas y accesibles en '+w);
 if(w===390){
  await page.locator('#myr-panel .list').scrollIntoViewIfNeeded();
  await page.screenshot({path:'/workspace/entregables/confirmaciones-lista-390.png',animations:'disabled'});
 }

 }
 await page.setViewportSize({width:390,height:844});
 await page.fill('#myr-panel #search','Juan');assert.equal(await page.locator('#myr-panel #table tbody tr').count(),1);
 await page.fill('#myr-panel #search','');await page.selectOption('#myr-panel #state','no');
 assert.match(await page.locator('#myr-panel #table').innerText(),/Sofía/);assert.equal(await page.locator('#myr-panel #table tbody tr').count(),1);
 await page.selectOption('#myr-panel #state','all');
 assert(!(await page.locator('#myr-panel #table').innerText()).includes('0123456789ABCDE'));
 await page.locator('#myr-panel .ver-respuesta').first().click();await page.waitForSelector('#myr-panel #detail[open]');
 const detalle=await page.locator('#myr-panel #detail').innerText();
 assert.match(detalle,/Vegetariana/);assert.match(detalle,/Dancing Queen/);assert.match(detalle,/Nos vemos/);
 await page.screenshot({path:'/workspace/entregables/confirmaciones-detalle-390.png',animations:'disabled'});
 await page.locator('#myr-panel #detail .x').click();
 await page.click('#myr-panel [data-tab=review]');assert.equal(await page.locator('#myr-panel #table tbody tr').count(),1);
 assert.match(await page.locator('#myr-panel #table').innerText(),/Lucas/);
 for(const [tab,texto] of [['cocina','Vegetariana'],['dj','Dancing Queen'],['mensajes','Nos vemos'],['golf','12.250']]){
  await page.click('#myr-panel [data-tab='+tab+']');assert((await page.locator('#myr-panel #table').innerText()).includes(texto));
 }
 await page.click('#myr-panel [data-tab=enlaces]');await page.waitForSelector('#myr-panel [data-enviar]');assert.equal(await page.locator('#myr-panel [data-enviar]').count(),6);
 await page.click('#myr-panel [data-tab=all]');
 const downloading=page.waitForEvent('download');await page.click('#myr-panel #export');const download=await downloading;assert.match(download.suggestedFilename(),/\.csv$/);
 // La pestaña aparece con pendientes y desaparece al resolver el último,
 // incluso cuando estaba seleccionada y la actualización llega en vivo.
 await page.click('#myr-panel [data-tab=review]');
 await page.evaluate(()=>{datosQA.personas[3].vinculo={appId:'lucas',revision:1,recibo:datosQA.personas[3].recibo,fecha:datosQA.personas[3].guardado,vigente:true};panelQA.sincronizar()});
 await page.waitForSelector('#myr-panel [data-tab=review]',{state:'detached'});
 assert.equal(await page.locator('#myr-panel [data-tab=all]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#myr-panel .principales button').count(),2);
 assert.equal(await page.locator('#myr-panel .complementarias button').count(),4);
 await page.screenshot({path:'/workspace/entregables/confirmaciones-sin-pendientes-390.png',animations:'disabled'});
 await page.evaluate(()=>{datosQA.personas[3].vinculo=null;panelQA.sincronizar()});
 await page.waitForSelector('#myr-panel [data-tab=review]');
 assert.equal(await page.locator('#myr-panel [data-tab=review] b').innerText(),'1');
 await page.evaluate(()=>{datosQA.personas=[];panelQA.sincronizar()});
 await page.waitForSelector('#myr-panel [data-tab=review]',{state:'detached'});
 console.log('OK: Por revisar se oculta sin pendientes, reaparece al recibirlos y vuelve a Respuestas al resolver el último.');
 console.log('OK: vista inicial, pestañas completas a 320/390/1280, búsqueda, filtros, detalle, revisión, cocina, DJ, mensajes, golf, links y CSV.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
