'use strict';
// node tests/ancho-confirmaciones.cjs. Sin conexiones externas ni invitados reales.
// MYR_CAPTURAS permite guardar vistas de la prueba en una carpeta local.
// MYR_WEBKIT=1 usa WebKit en vez de Chromium para probar también el motor de iOS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const {adaptador}=require('./integracion-vivo.cjs');
const {memoria}=require('../invitacion/tests/memoria.cjs');
const {operaciones}=require('../invitacion/tests/recorrido.cjs');
const {createHash,randomBytes}=require('node:crypto');
const leer=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const fecha='2026-12-23T22:00:00Z';

function datos(){
 const largo='Ana María de los Ángeles Guzmán de la Vega y Montenegro';
 const invitados=Array.from({length:215},(_,i)=>({id:'demo_'+i,nombre:i===0?largo:'Invitado de prueba '+i,grupo:'Familia y amigos',origen:'Ro',dePalabra:false}));
 const personas=invitados.slice(0,78).map((g,i)=>{
   const recibo='0123456789'+String(i).padStart(6,'0'),asiste=i<77;
   return {id:String(i+1).padStart(32,'0'),nombre:g.nombre,revision:1,recibo,guardado:fecha,origen:'tarjeta',
     respuesta:{nombre:g.nombre,asiste,cantidad:asiste?1:0,restricciones:i===0?['Celíaca','Vegetariana']:asiste?['Ninguna']:[],
       dietaOtra:'',canciones:i===0?['Un tema de prueba con un nombre bastante largo para el panel del DJ']:[],mensaje:i===0?'¡Felicitaciones!'.repeat(12):''},
     vinculo:{appId:g.id,revision:1,recibo,fecha,vigente:true}};
 });
 return {ok:true,inicializado:true,abierta:true,cierre:'2027-02-05T03:00:00.000Z',organizador:{invitados,total:215,omitidos:0},
   personas,porEnlace:personas.map(x=>x.id),partidas:[{nombre:largo,puntos:24505,golpes:7,creado:Date.parse(fecha)}]};
}
async function cargar(p){
 const origen='http://127.0.0.1:47858';
 const html=leer('index.html').replace(/<script defer src="vendor\/firebase[^"]+"><\/script>/g,'')
   .replace('<script defer src="rsvp.js"></script>','<script defer src="rsvp.js"></script><script defer src="qa.js"></script>')
   .replace("setSync('busy','Conectando…');fbInit();","setSync('on','Prueba local');window.iniciarQA();");
 const db=memoria('organizador'),llave=randomBytes(32);
 const motor=globalThis.crearMYR({...db,modo:'boda'});
 assert((await motor.admin({accion:'inicializar',llave:llave.toString('base64url')})).ok);
 const huella=createHash('sha256').update(llave).digest('hex');
 const archivos={'/':html,'/rsvp.js':leer('rsvp.js').replace(/fingerprint='[a-f0-9]{64}'/,"fingerprint='"+huella+"'"),
   '/rsvp.css':leer('rsvp.css'),'/invitaciones.js':leer('invitaciones.js'),'/qa.js':'('+adaptador.toString()+')();'};
 await p.route('**/*',r=>{
   const {origin,pathname}=new URL(r.request().url());
   if(origin!==origen||!Object.hasOwn(archivos,pathname))return r.abort();
   const tipo=pathname==='/'?'text/html':pathname.endsWith('.css')?'text/css':'text/javascript';
   return r.fulfill({body:archivos[pathname],contentType:tipo+'; charset=utf-8'});
 });
 await p.exposeFunction('almacenQA',operaciones(db));
 await p.addInitScript(t=>{
   Date.now=()=>t;
   HTMLMediaElement.prototype.play=async()=>{};
   window.AudioContext=window.webkitAudioContext=undefined;
 },Date.parse(fecha));
 await p.goto(origen);
 await p.locator('#splashSobre').evaluate(el=>el.click());
 await p.waitForSelector('#splashGo:not([hidden])');
 await p.locator('#splashGo').evaluate(el=>el.click());
 await p.waitForSelector('#splash',{state:'detached'});
 await p.click('[data-iv=confirmaciones]');
 await p.waitForSelector('#myr-panel .list');
 await p.evaluate(d=>{
   window.datosQA=d;
   const api=async b=>{
     if(b.accion==='compartir')return {ok:true,token:'a'.repeat(43)};
     if(b.accion==='personales')return {ok:true,token:'a'.repeat(43),invitados:d.organizador.invitados.map((g,i)=>({...g,codigo:String(i+1).padStart(22,'0')}))};
     if(b.accion==='historial'){
       const persona=d.personas.find(q=>q.id===b.id);
       return {ok:true,historial:[persona],vinculo:persona.vinculo};
     }
     return d;
   };
   window.panelQA=window.montarConfirmaciones(document.querySelector('#myr-panel').shadowRoot,{mostrarVolver:false,irLista:()=>{},api});
 },datos());
 await p.waitForSelector('#myr-panel .cuenta');
}
function medir(){
 const panel=document.querySelector('#myr-panel'),root=panel.shadowRoot,faltas=new Set();
 const ancho=document.documentElement.clientWidth;
 if(Math.abs(ancho-visualViewport.width)>1||Math.abs(visualViewport.offsetLeft)>1)faltas.add('ancho o desplazamiento del área visible');

 const rol=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].join('.');
 if(document.documentElement.scrollWidth>ancho||window.scrollX||Math.abs(visualViewport.scale-1)>.01)faltas.add('documento '+document.documentElement.scrollWidth+' / '+ancho+' zoom '+visualViewport.scale);
 const elementos=[panel,...document.querySelectorAll('#segInvView, #segInvView button, #bar, #bar button, main'),...root.querySelectorAll('*')];
 for(const e of elementos){
   const r=e.getBoundingClientRect();
   if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')continue;
   // Las etiquetas de estos dos iconos están recortadas para lectores de pantalla.
   if(e.matches('#refresh>span,#export>span')&&r.width<=1)continue;
   const id=rol(e);
   if(r.left<-1||r.right>ancho+1)faltas.add(id+' fuera de pantalla');
   if(e.matches('input,textarea,select')&&parseFloat(getComputedStyle(e).fontSize)<16)faltas.add(id+' fuente '+getComputedStyle(e).fontSize);
   if(!e.matches('input,textarea,select')&&e.clientWidth&&e.scrollWidth>e.clientWidth+1)faltas.add(id+' desborde '+(e.scrollWidth-e.clientWidth));
 }
 return [...faltas];
}
async function capturar(p,motor,nombre){
 if(!process.env.MYR_CAPTURAS)return;
 const carpeta=process.env.MYR_CAPTURAS;
 fs.mkdirSync(carpeta,{recursive:true});
 await p.screenshot({path:path.join(carpeta,motor+'-'+nombre+'-'+p.viewportSize().width+'.png'),animations:'disabled',scale:'css'});
}
async function revisar(browser,motor){
 const errores=[];
 const p=await browser.newPage({...(motor==='webkit'?devices['iPhone 13']:{}),viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 p.on('pageerror',e=>errores.push(e.message));
 p.setDefaultTimeout(10000);
 try{
   await cargar(p);
   const q=s=>p.locator('#myr-panel').locator(s);
   assert.deepEqual(await q('.cuenta .num').allTextContents(),['77','1','137']);
   for(const ancho of [320,375,390,430]){
     await p.setViewportSize({width:ancho,height:844});
     const faltas=new Set();
     const medirVista=async nombre=>{
       for(const error of await p.evaluate(medir))faltas.add(nombre+' '+error);
     };
     const tab=async clave=>q('[data-tab='+clave+']').click();
     await tab('all');
     await p.evaluate(()=>scrollTo(0,0));
     await medirVista('respuestas');
     await capturar(p,motor,'respuestas');
     await q('#search').fill('Ana María');
     await medirVista('búsqueda');
     await q('#state').selectOption('yes');
     await medirVista('filtrar');
     await q('.ver-respuesta').first().click();
     await q('#detail[open]').waitFor();
     await medirVista('detalle');
     await q('#detail .gestion-vinculo summary').click();
     await q('#detail [data-link]').click();
     await q('#matchSearch').focus();
     await medirVista('vincular');
     await q('#close').click();
     for(const t of ['cocina','dj','mensajes','enlaces','golf']){
       await tab(t);
       if(t==='enlaces')await q('[data-enviar]').first().waitFor();
       await medirVista(t);
       if(t==='enlaces'){
         await q('#variante').selectOption('confirmar');
         await medirVista('versión');
         await q('#share').click();
         await q('#sharedLink').waitFor();
         await medirVista('enlace');
         await q('#close').click();
       }
       if(t==='golf'){
         await q('#search').tap();
         await medirVista('buscar Golf');
         await p.evaluate(()=>document.querySelector('#myr-panel').shadowRoot.querySelector('.toolbar').scrollIntoView({block:'start'}));
         await capturar(p,motor,'golf');
         await q('[data-golf]').first().click();
         await q('.golf-historial').waitFor();
         await medirVista('historial');
         await q('#close').click();
       }
     }
     // La tercera pestaña reduce el ancho disponible cuando existe una respuesta sin vincular.
     await p.evaluate(()=>{window.datosQA.personas[0].vinculo=null});
     await q('#refresh').click();
     await tab('review');
     await medirVista('por revisar');
     await p.evaluate(()=>{
       const d=window.datosQA,primero=d.personas[0];
       primero.vinculo={appId:d.organizador.invitados[0].id,revision:1,recibo:primero.recibo,fecha:primero.guardado,vigente:true};
     });
     await q('#refresh').click();
     await q('[data-tab=review]').waitFor({state:'detached'});
     console.log(motor,ancho,[...faltas].slice(0,8).join(', ')||'OK');
     errores.push(...[...faltas].map(x=>ancho+' '+x));
   }
   assert.equal(errores.length,0,errores.slice(0,5).join(', '));
 }finally{await p.close()}
}
(async()=>{
 const ios=process.env.MYR_WEBKIT==='1';
 const browser=ios?await webkit.launch({headless:true,executablePath:webkit.executablePath()}):
   await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox','--mute-audio','--disable-background-networking']});
 try{await revisar(browser,ios?'webkit':'chromium')}finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1});
