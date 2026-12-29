'use strict';
// Vista local con datos ficticios. No carga las credenciales ni el SDK de Firebase.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{createHash,randomBytes}=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=path.join(__dirname,'.preview/spark');
const {memoria}=require('../invitacion/tests/memoria.cjs');
require('../invitacion/web/motor.js');
const key=fs.readFileSync(path.join(base,'privado/llave.txt'),'utf8').trim();
const fingerprint=createHash('sha256').update(Buffer.from(key,'base64url')).digest('hex');
const invitados=[{id:'demo_maria',nombre:'María Prueba',grupo:'Amigos',origen:'Mi',enviado:false,confirmado:false,d:false,u:1},{id:'demo_juan',nombre:'Juan Prueba',grupo:'Familia',origen:'Ro',enviado:false,confirmado:false,d:false,u:1}];
const db=memoria('demo'),normal=r=>r.replace(/^myrEventos\/boda\//,'');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.mp3':'audio/mpeg','.bin':'application/octet-stream'};
const webFiles=new Set(fs.readdirSync(path.join(root,'invitacion/web')).filter(n=>n!=='privado'));
const appFiles=new Set(fs.readdirSync(root).filter(n=>/\.(js|css|png|jpg|svg|mp4|mp3)$/.test(n)));
function cliente(inicial){
 const docs=new Map(inicial),normal=r=>r.replace(/^myrEventos\/boda\//,'');
 const op=async(accion,...args)=>{
  const r=accion==='commit'?'':normal(args[0]);
  if(accion==='get')return structuredClone(docs.get(r)??null);
  if(accion==='list')return [...docs].filter(([p])=>p.startsWith(r+'/')&&!p.slice(r.length+1).includes('/')).map(([,d])=>structuredClone(d));
  if(accion==='commit'){
   for(const [metodo,ruta,d] of args[0]){
    const p=normal(ruta);
    if(metodo==='delete')docs.delete(p);
    else docs.set(p,structuredClone(metodo==='update'?{...docs.get(p),...d}:d));
   }return true;
  }throw Error('invalida');
 };
 const snap=(r,d)=>({id:r.split('/').pop(),exists:d!=null,data:()=>d,metadata:{fromCache:false,hasPendingWrites:false}});
 const ref=r=>({ruta:r,get:async()=>snap(r,await op('get',r)),update:d=>op('commit',[['update',r,d]])});
 const coleccion=r=>({doc:id=>ref(r+'/'+id),get:async()=>({docs:(await op('list',r)).map(d=>snap(r+'/'+d.id,d))}),onSnapshot(...args){const cb=args.find(x=>typeof x==='function');this.get().then(s=>cb({...s,metadata:{fromCache:false,hasPendingWrites:false}}));return ()=>{}}});
 const compat={doc:ref,collection:coleccion,runTransaction:async fn=>{
  const cambios=[];const result=await fn({get:async x=>snap(x.ruta,await op('get',x.ruta)),set:(r,d)=>cambios.push(['set',r.ruta,d]),update:(r,d)=>cambios.push(['update',r.ruta,d]),delete:r=>cambios.push(['delete',r.ruta])});
  if(cambios.length)await op('commit',cambios);return result;
 }};
 window.iniciarDemo=async()=>{
  window.firebase={firestore:{FieldValue:{serverTimestamp:()=>Date.now()}}};
  const user={uid:'demo',isAnonymous:false,emailVerified:true,getIdTokenResult:async()=>({signInProvider:'google.com'})};
  FB.auth={currentUser:user};FB.db=compat;FB.user=user;
  S=blank();S.invitados=await op('list','invitados');
  await RsvpApp.sesion(user);renderAll();go('invitados');
  const banner=document.createElement('p');banner.textContent='Vista de prueba · Invitados ficticios';banner.style.cssText='text-align:center;background:#e3efe8;color:#18583c;padding:8px;margin:0;font:600 14px system-ui';document.querySelector('main').prepend(banner);
 };
 let uid;try{uid=sessionStorage.demoUid||(sessionStorage.demoUid=crypto.randomUUID())}catch{uid=crypto.randomUUID()}
 const almacen={modo:'boda',uid,ahoraMs:()=>Date.parse('2026-12-20T12:00:00Z'),now:()=>Date.now(),millis:n=>n,get:r=>op('get',r),list:(r)=>op('list',r),set:(r,d)=>op('commit',[['set',r,d]]),tx:async fn=>{
  const cambios=[];const r=await fn({get:r=>op('get',r),set:(r,d)=>cambios.push(['set',r,d]),update:(r,d)=>cambios.push(['update',r,d]),delete:r=>cambios.push(['delete',r])});if(cambios.length)await op('commit',cambios);return r;
 }};
 window.MYRFirebase={modo:'boda',invitado:async()=>almacen};
}
(async()=>{
 const estado=path.join(base,'privado/demo-estado.json');
 if(fs.existsSync(estado))for(const [r,d] of JSON.parse(fs.readFileSync(estado,'utf8')))await db.set(r,d);
 for(const g of invitados)await db.set('invitados/'+g.id,g);
 const motor=globalThis.crearMYR({...db,modo:'boda',ahoraMs:()=>Date.parse('2026-12-20T12:00:00Z')});
 await motor.admin({accion:'inicializar',llave:key});await motor.admin({accion:'control',abierta:true});
 const {token}=await motor.admin({accion:'compartir'});
 if(!await db.get('config/myrEnlacePersonal'))await db.set('config/myrEnlacePersonal',{v:randomBytes(32).toString('base64url'),u:1});
 fs.writeFileSync(estado,JSON.stringify(db.instantanea()));
 const hash='#i='+token+'&p='+randomBytes(16).toString('base64url')+'&n='+Buffer.from('Invitado de prueba').toString('base64url');
 const servidor=http.createServer(async(req,res)=>{
  try{
   const ruta=new URL(req.url,'http://demo').pathname;let datos,tipo='.js';
   res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
   if(ruta==='/ver'){res.writeHead(302,{Location:'/'+hash});return res.end()}
   if(ruta==='/demo-organizador.js'||ruta==='/firebase.js')datos='('+cliente.toString()+')('+JSON.stringify(db.instantanea())+');';
   else if(ruta==='/organizador'){
    tipo='.html';datos=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<script defer src="vendor\/firebase[^\"]+"><\/script>/g,'').replace('<script defer src="rsvp.js"></script>','<script defer src="rsvp.js"></script><script defer src="/demo-organizador.js"></script>').replace("setSync('busy','Conectando…');fbInit();","setSync('busy','Conectando…');window.iniciarDemo();");
   }else if(ruta==='/rsvp.js')datos=fs.readFileSync(path.join(root,'rsvp.js'),'utf8').replace(/fingerprint='[a-f0-9]{64}'/,'fingerprint='+JSON.stringify(fingerprint));
   else if(ruta==='/invitaciones.js')datos=fs.readFileSync(path.join(root,'invitaciones.js'),'utf8').replace("'https://casamiento-mili-y-rorro.web.app/'","(location.origin+'/')");
   else if(ruta==='/medios.js')datos=fs.readFileSync(path.join(root,'invitacion/web/medios.js'),'utf8').replace("credentials:'omit'","credentials:'same-origin'");
   else if(/^\/privado\/(indice\.json|[a-f0-9]{64}\.bin)$/.test(ruta)) {tipo=path.extname(ruta);datos=fs.readFileSync(path.join(base,'web',ruta))}
   else{const n=ruta==='/'?'index.html':ruta.slice(1);tipo=path.extname(n);
    if(webFiles.has(n))datos=fs.readFileSync(path.join(root,'invitacion/web',n));
    else if(appFiles.has(n))datos=fs.readFileSync(path.join(root,n));
    else {res.writeHead(404);return res.end('No disponible')}
   }
   res.writeHead(200,{'Content-Type':mime[tipo]||'application/octet-stream'});res.end(datos);
  }catch{res.writeHead(500);res.end('No se pudo cargar la vista de prueba')}
 });
 servidor.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Vista de prueba lista en puerto '+(Number(process.env.PORT)||3000)));
})();
