/* Links del organizador: i abre la tarjeta; p identifica la respuesta; n es el nombre. */
(function(root){
 'use strict';
 const hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
 const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function leer(hash){
   const m=/^#i=([\w-]{43})(?:&p=([\w-]{22})&n=([\w-]{1,640}))?$/.exec(hash);
   if(!m)return null;
   if(!m[2])return {clave:m[1],hash,personal:null};
   try{
     const dec=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
     const bytes=dec(m[2]);
     if(bytes.length!==16||btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')!==m[2])return null;
     const nombre=new TextDecoder('utf-8',{fatal:true}).decode(dec(m[3])).trim().normalize('NFC');
     if(nombre.length<2||nombre.length>120||/[\x00-\x1f\x7f]/.test(nombre))return null;
     return {clave:m[1],hash,personal:{id:hex(bytes),nombre}};
   }catch{return null}
 }
 // Para recargar sin volver a poner la invitación en la URL, un proceso del
 // mismo origen conserva el fragmento solo en memoria. Cada entrada tiene
 // su propia referencia opaca. Si el navegador lo termina, se pide el link.
 if(typeof SharedWorkerGlobalScope!=='undefined'&&root instanceof SharedWorkerGlobalScope){
   const enlaces=new Map();
   root.onconnect=({ports:[puerto]})=>{
     puerto.onmessage=({data})=>{
       const {ref,hash}=data;
       if(!/^[a-f0-9]{32}$/.test(ref))return;
       const previo=enlaces.get(ref);
       if(hash&&leer(hash)){
         clearTimeout(previo?.reloj);
         const plazo=15*60*1000;
         enlaces.set(ref,{hash,vence:Date.now()+plazo,reloj:setTimeout(()=>enlaces.delete(ref),plazo)});
       }else{
         puerto.postMessage(previo?.vence>Date.now()?previo.hash:'');
       }
     };
   };
   return;
 }
 let memoria;
 function puerto(){
   memoria??=new SharedWorker('/personal.js',{name:'myr-recarga',extendedLifetime:true});
   return memoria.port;
 }
 function recordar(hash){
   try{
     const ref=hex(crypto.getRandomValues(new Uint8Array(16)));
     puerto().postMessage({ref,hash});
     history.replaceState({...history.state,myrRef:ref},'');
   }catch{/* Visor privado o sin SharedWorker. El enlace original sigue disponible. */}
 }
 function retomar(){
   const ref=history.state?.myrRef;
   if(location.hash||!ref||performance.getEntriesByType('navigation')[0]?.type!=='reload')return '';
   return new Promise(resolve=>{
     try{
       const canal=puerto();
       const limite=setTimeout(()=>resolve(''),1500);
       canal.onmessage=({data})=>{clearTimeout(limite);resolve(data)};
       canal.postMessage({ref});
     }catch{resolve('')}
   });
 }
 function formulario(html,persona){
   if(!persona)return html;
   const nombre=escape(persona.nombre);
   const alias=persona.nombre.replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,120);
   const aliasJS=JSON.stringify(alias).replace(/</g,'\\u003c').replace(/>/g,'\\u003e');
   const campo='<label>Tu nombre y apellido<input name="nombre" id="nombre" autocomplete="name" maxlength="120" required></label>';
   if(!html.includes(campo))throw Error('integridad');
   const saludo='<p class="invitado-personal" tabindex="-1"><small>Esta invitación es para</small><strong>'+nombre+'</strong></p>';
   return html.replace("nombre: () => '',",()=>"nombre: () => "+aliasJS+",")
     .replace(campo,()=>'<input type="hidden" name="nombre" id="nombre" value="'+nombre+'">')
     .replace('<div id="estadoRSVP"',()=>saludo+'<div id="estadoRSVP"')
     .replace('<div class="sobre-pie">',()=>'<div class="sobre-pie">'+saludo)
     .replace('</head>','<style>.invitado-personal{margin:16px auto 24px;text-align:center;max-width:100%;overflow-wrap:anywhere}.invitado-personal small{display:block;font:500 14px/1.5 Figtree,system-ui,sans-serif}.invitado-personal strong{display:block;font:600 clamp(24px,6vw,36px)/1.2 Figtree,system-ui,sans-serif}.sobre-pie .invitado-personal{margin:0 12px 12px}.sobre-pie .invitado-personal strong{font-size:clamp(19px,5vw,26px)}</style></head>')
     .replace("zona.hidden ? q('nombre') : zona","zona.hidden ? q('a-si') : zona")
     .replaceAll("'cerrada','enlace','conflicto','intento_reutilizado','invalida'","'cerrada','enlace','conflicto','intento_reutilizado','invalida','otra_sesion'")
     .replace("if(error === 'cerrada'){", "if(error === 'otra_sesion'){pantalla('error','No pudimos verificar tu respuesta','Volvé a consultar con señal. Si el problema sigue, escribinos por privado.');return}\n      if(error === 'cerrada'){")
     .replaceAll("if(!d.ok && d.error==='enlace')", "if(!d.ok && d.error==='otra_sesion'){pantalla('error','No pudimos verificar tu respuesta','Volvé a consultar con señal. Si el problema sigue, escribinos por privado.');return}\n        if(!d.ok && d.error==='enlace')");
 }
 // Solo se conserva el primer envío pendiente. El servidor tiene prioridad:
 // un recibo existente siempre abre la respuesta vigente, aun en otro equipo.
 async function copiaPendiente(persona,token){
   const bytes=s=>new TextEncoder().encode(s);
   const derivar=label=>crypto.subtle.digest('SHA-256',bytes(JSON.stringify([label,token,persona.id])));
   const registro='myr:pendiente:'+hex(new Uint8Array(await derivar('indice')));
   const clave=await crypto.subtle.importKey('raw',await derivar('borrador'),'AES-GCM',false,['encrypt','decrypt']);
   return {
     async guardar(respuesta){
       const iv=crypto.getRandomValues(new Uint8Array(12));
       const texto=JSON.stringify({vence:Date.now()+86400000,respuesta});
       const datos=await crypto.subtle.encrypt({name:'AES-GCM',iv},clave,bytes(texto));
       localStorage.setItem(registro,btoa(String.fromCharCode(...iv,...new Uint8Array(datos))));
     },
     quitar(){localStorage.removeItem(registro)},
     async leer(){
       const valor=localStorage.getItem(registro);
       if(!valor)return;
       const datos=Uint8Array.from(atob(valor),c=>c.charCodeAt(0));
       const texto=await crypto.subtle.decrypt({name:'AES-GCM',iv:datos.slice(0,12)},clave,datos.slice(12));
       const d=JSON.parse(new TextDecoder().decode(texto));
       if(d.vence>Date.now())return d.respuesta;
       this.quitar();
     }
   };
 }
 function respuestas(motor,persona){
   async function enviar(b){
     const guardar=b.accion==='guardar';
     const pedido=guardar?{...b,respuesta:{...b.respuesta,nombre:persona.nombre}}:b;
     let copia;
     try{
       copia=await copiaPendiente(persona,b.token);
       if(guardar&&!b.revision)await copia.guardar(pedido.respuesta);
     }catch{/* Almacenamiento opcional en visores privados. */}
     const d=await motor.comun(pedido,persona.id,true);
     if(d.ok&&copia){
       try{
         if(d.revision)copia.quitar();
         else if(!guardar)d.borrador=await copia.leer();
       }catch{/* El estado confirmado nunca depende de la copia local. */}
     }
     return d;
   }
   return Object.freeze({enviar});
 }
 const api=Object.freeze({leer,formulario,respuestas,recordar,retomar});
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MYRPersonal=api;
})(globalThis);
