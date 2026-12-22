'use strict';
// Ejecutar desde la raíz. Todos los servicios y los datos de la boda son ficticios.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--mute-audio','--no-sandbox']});
 const errores=[];
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'America/Argentina/Buenos_Aires'});
  const root='http://127.0.0.1:47858';
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errores.push(e.message.slice(0,90)));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==root)return route.abort();
    const name=url.pathname.slice(1)||'index.html';
    if(['index.html','rsvp.js','rsvp.css','invitaciones.js'].includes(name))return route.fulfill({path:name});
    if(name.startsWith('vendor/'))return route.fulfill({body:'',contentType:'application/javascript'});
    return route.abort();
  });
  await p.addInitScript(()=>{
    HTMLMediaElement.prototype.play=async()=>{};
    const auth={onAuthStateChanged(fn){this.cb=fn},signOut(){this.currentUser=null;this.cb(null);return Promise.resolve()},useEmulator(){}};
    window.writes=[];
    const db={useEmulator(){},waitForPendingWrites:async()=>{},batch(){return {set:(ref,v)=>writes.push([ref,v]),commit:async()=>{}}},
      collection(col){return {doc:key=>col+'/'+key,onSnapshot(options,fn){
        const docs=col==='config'?[{id:'myrEnlacePersonal',data:()=>({u:2,v:'DATO_PRIVADO'})}]:[];
        queueMicrotask(()=>fn({metadata:{fromCache:false},docs,forEach:f=>docs.forEach(f)}));
        return ()=>{};
      }}}
    };
    window.firebase={initializeApp(){},auth:()=>auth,firestore:()=>db};
    window.loginQA=async(uid='demo')=>{
      const user={uid,email:'prueba@example.invalid',getIdTokenResult:async()=>({signInProvider:'password'})};
      CFG.fbMigrado=true;
      auth.currentUser=user;auth.cb(user);
    };
  });
  const abrir=async()=>{await p.goto(root);await p.click('#splashSobre');await p.click('#splashGo');await p.waitForSelector('#splash',{state:'detached'});};
  await abrir();
  const login=async(uid='demo')=>{
    await p.evaluate(uid=>loginQA(uid),uid);
    await p.waitForFunction(()=>FB.ready);
  };
  await p.evaluate(()=>{
    localStorage.setItem(LS_ANTERIOR,JSON.stringify({...blank(),pagos:[{id:'p0',concepto:'Cuenta anterior',u:1}],config:{myrEnlacePersonal:{u:1,v:'DATO_PRIVADO'}}}));
    FB.auth.cb(null);
  });
  await p.click('#sheet [data-close]:has-text("Después")');
  assert.equal(await p.locator('main').isVisible(),false);
  assert.equal(await p.evaluate(()=>S.pagos.length),0);
  await login();
  assert.equal(await p.evaluate(()=>S.pagos[0].concepto),'Cuenta anterior');
  assert.equal(await p.evaluate(()=>JSON.stringify([S,FB.ultimo,localStorage,writes]).includes('DATO_PRIVADO')),false);
  const inyectar=()=>p.evaluate(()=>{
   S=blank();localStorage.setItem('mr_linkv','2');
   S.invitados=[{id:'g1',nombre:'Persona Ficticia 1',grupo:'Prueba',origen:'Mi',enviado:true,u:2,d:false}];
   S.pagos=[{id:'p1',concepto:'Flores ficticias',cat:'Otros',moneda:'ARS',total:100000,pagado:30000,fecha:'2026-10-20',proximo:'2027-02-04',estado:'Señado',contratado:true,d:false,u:3}];
   S.cuotas=[{id:'q1',pagoId:'p1',fecha:'2026-10-20',monto:30000,pagada:true,d:false,u:3},{id:'q2',pagoId:'p1',fecha:'2027-02-04',monto:70000,pagada:false,d:false,u:3}];
   S.checklist=[{id:'t1',tarea:'Flores ficticias',seccion:'Esenciales',hecho:false,pagoId:'p1',d:false,u:3}];
   saveLocal();go('plata');
  });
  const datos=()=>p.evaluate(()=>({pagos:list('pagos').map(x=>[x.concepto,x.total,x.pagado,x.proximo,x.estado]),cuotas:list('cuotas').map(x=>[x.fecha,x.monto,x.pagada,x.pagoId]),resumen:rPlata()}));
  const editarGasto=()=>p.click('#listPagos [data-id=p1]');
  await inyectar();
  await p.evaluate(()=>go('invitados'));
  assert.match(await p.locator('#listInv').textContent(),/Persona Ficticia/);
  await p.click('#btnSync');
  assert.equal(await p.evaluate(()=>{
    let respaldo;window.dl=blob=>respaldo=blob;
    S.config.myrEnlacePersonal={v:'DATO_PRIVADO'};
    document.getElementById('c_exp').click();return respaldo.text().then(t=>t.includes('DATO_PRIVADO'));
  }),false);
  await p.click('#c_out');await p.click('#sheet [data-close]:has-text("Después")');
  assert.equal(await p.evaluate(()=>JSON.stringify([S,FB.ultimo,localStorage,document.body.textContent]).includes('Persona Ficticia')),false);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('DATO_PRIVADO')),false);
  assert.equal(await p.locator('main').isVisible(),false);
  await abrir();await p.evaluate(()=>FB.auth.cb(null));
  await p.click('#sheet .x');assert.equal(await p.locator('main').isVisible(),false);
  await login('otra');
  assert.equal(await p.evaluate(()=>list('invitados').length),0);
  console.log('OK · Aislamiento, importación anterior, exportación y cierre de sesión');

  await inyectar();await editarGasto();
  await p.fill('.planrow .pm >> nth=0','10000');await p.click('#e_save');
  assert.equal((await datos()).resumen.saldo,90000);
  await inyectar();await p.evaluate(()=>S.pagos[0].pagado=35000);await editarGasto();
  await p.fill('.planrow .pm >> nth=0','10000');await p.click('#e_save');
  assert.equal((await datos()).resumen.pag,15000);
  await inyectar();await editarGasto();await p.click('[data-del=pagos]');
  await p.evaluate(()=>{go('tareas');editChk('t1')});
  assert.equal(await p.locator('#e_cost').isVisible(),false);
  await p.fill('#e_n2','Solo una observación');await p.click('#e_save');
  assert.equal((await datos()).resumen.tot,0);
  await inyectar();await p.evaluate(()=>{go('tareas');editChk('t1')});
  await p.selectOption('#e_pl','');
  assert.equal(await p.inputValue('#e_pt'),'');assert.equal(await p.locator('#planBox .planrow').count(),0);
  await p.fill('#e_pt','5000');await p.click('#e_save');
  let r=await datos();assert.equal(r.resumen.tot,105000);assert.equal(r.resumen.pag,30000);
  assert.deepEqual(r.cuotas.map(c=>c[3]),['p1','p1']);
  await inyectar();await editarGasto();await p.click('[data-q="100"]');await p.click('#e_save');
  r=await datos();assert.equal(r.resumen.saldo,0);assert.equal(r.pagos[0][3],'');assert(r.cuotas.every(c=>c[2]));
  await p.evaluate(()=>{go('tareas');setChkView('cal');renderCal()});
  assert.match(await p.locator('#calMes .tot .mv').textContent(),/\D0$/);
  await p.evaluate(()=>go('plata'));await editarGasto();await p.click('[data-q="0"]');await p.click('#e_save');
  r=await datos();assert.equal(r.resumen.saldo,100000);assert.equal(r.pagos[0][4],'Pendiente');assert(r.cuotas.every(c=>!c[2]));
  await inyectar();await editarGasto();await p.fill('#e_g','160000');await p.click('#e_save');
  await p.evaluate(()=>{go('plata');addPago()});
  await p.fill('#e_c','DJ ficticio');await p.fill('#e_t','50000');await p.click('#e_save');
  r=await datos();assert.equal(r.resumen.saldo,50000);assert.equal(r.resumen.credito,60000);
  await inyectar();await editarGasto();
  await p.fill('#planBox .planrow .pf >> nth=1','2027-01-31');await p.click('#planAdd');await p.click('#planAdd');
  assert.deepEqual(await p.locator('#planBox .planrow .pf').evaluateAll(es=>es.slice(-2).map(x=>x.value)),['2027-02-28','2027-03-31']);
  assert.equal(await p.evaluate(()=>mesMas('2028-01-31',1)),'2028-02-29');
  await p.click('#sheet .x');await p.evaluate(()=>addPago());await p.fill('#e_c','Borrador');
  await abrir();await login('otra');assert.equal((await datos()).pagos.length,1);
  console.log('OK · Cuotas, calendario, gastos, tareas y borradores');
  await p.tap('#bar [data-s="ideas"]');await p.tap('#bar [data-s="dia"]');
  assert.equal(await p.evaluate(()=>vista()),'dia');
  await p.evaluate(()=>{S.timeline=['17:30','18:00','00:45','03:00','05:00'].map((h,i)=>({id:'x'+i,actividad:'Evento '+i,hora:h}));go('dia')});
  assert.equal(await p.locator('#tlRango').innerText(),'17:30 → 05:00');
  await p.click('[data-edit="timeline"][data-id="x4"]');
  await p.selectOption('#e_dia','Día del casamiento');await p.click('#e_save');
  assert.equal(await p.locator('#tlRango').innerText(),'05:00 → 03:00');
  assert.deepEqual(errores,[]);
  console.log('Errores JS',errores);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,480));process.exitCode=1});
