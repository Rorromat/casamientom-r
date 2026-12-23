'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const base=path.resolve(__dirname,'..'),web=path.join(base,'web'),priv=path.join(web,'privado');
const ok=(x,msg)=>{if(!x)throw Error(msg)};
const leer=p=>fs.readFileSync(p,'utf8');
const normal=p=>fs.lstatSync(p).isFile();
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const config=JSON.parse(leer(path.join(base,'firebase.json')));
const habilitados=['index.html','viajes.html','corta.html','confirmar.html','panel.html','panel.js','panel.css','firebase.js','auth.js','motor.js','medios.js','fluidez.js','galeria.js','movil.js','pantalla-golf.js','guia-golf.js','entrada.js','personal.js','marca.svg','portada.jpg','privado'];
function verificar(){
 ok(Object.keys(config).join()==='hosting'&&config.hosting.public==='web'&&!config.hosting.rewrites&&!config.hosting.target&&!config.hosting.site,'Solo se admite Hosting con la carpeta web.');
 ok(fs.lstatSync(web).isDirectory()&&fs.lstatSync(priv).isDirectory(),'Las carpetas deben ser locales.');
 const raiz=fs.readdirSync(web).sort();
 ok(raiz.join('|')===habilitados.sort().join('|'),'Faltan archivos o hay archivos adicionales en web.');
 const llave=path.join(base,'privado','llave.txt');
 const existe=fs.existsSync(llave);
 if(existe)ok(normal(llave),'La llave debe ser un archivo local.');
 const texto=existe?leer(llave).trim():'';
 const key=Buffer.from(texto,'base64url');
 const ind=path.join(priv,'indice.json');
 ok(normal(ind),'Índice incorrecto.');
 const i=JSON.parse(leer(ind));
 ok(i.version===1&&/^[a-f0-9]{64}$/.test(i.huella)&&Object.keys(i.paginas).sort().join()==='confirmar,corta,viajes','Índice desconocido.');
 if(existe)ok(key.length===32&&key.toString('base64url')===texto&&sha(key)===i.huella,'No coincide la llave de la invitación.');
 for(const n of raiz.filter(n=>n!=='privado').concat('privado/indice.json')){
   const f=path.join(web,n);
   ok(normal(f)&&fs.statSync(f).size>0&&fs.statSync(f).size<200000,'Archivo público incompatible.');
   const s=leer(f);
   ok(!/data:(audio|video)\/|-----BEGIN .*PRIVATE KEY|#i=[\w-]{43}|\/api\/(admin|tarjeta|rsvp)/.test(s)&&(!existe||!s.includes(texto)),'Revisá el contenido publicado.');
 }
 const ficheros=fs.readdirSync(priv).filter(n=>n!=='indice.json');
 ok(ficheros.length>0,'Faltan los archivos cifrados.');
 for(const n of ficheros){
   const f=path.join(priv,n);
   ok(/^[a-f0-9]{64}\.bin$/.test(n)&&normal(f)&&fs.statSync(f).size>28,'Elemento inesperado en web/privado.');
 }
 const usados=new Set();
 function bloque(d){
   ok(Number.isSafeInteger(d.n)&&d.n>0&&d.n<=16*1024*1024,'Tamaño de bloque inválido.');
   let datos;
   for(const formato of d.gz?['raw','gz']:['raw']){
     const id=d[formato];
     ok(/^[a-f0-9]{64}$/.test(id)&&ficheros.includes(id+'.bin'),'Falta un bloque cifrado.');
     usados.add(id+'.bin');
     if(!existe)continue;
     const b=fs.readFileSync(path.join(priv,id+'.bin'));
     const aes=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
     aes.setAAD(Buffer.from('myr/v1/'+formato+'/'+id));
     aes.setAuthTag(b.subarray(-16));
     const crudo=Buffer.concat([aes.update(b.subarray(12,-16)),aes.final()]);
     const contenido=formato==='raw'?crudo:zlib.gunzipSync(crudo,{maxOutputLength:d.n});
     ok(contenido.length===d.n&&(!datos||datos.equals(contenido)),'El bloque no coincide con el original.');
     datos=contenido;
   }
   return datos;
 }
 for(const [v,d] of Object.entries(i.paginas)){
   const bytes=bloque(d);
   if(!existe)continue;
   const doc=JSON.parse(bytes.toString('utf8'));
   ok(doc.nombre===v&&doc.partes.join('').includes('window.MYRSpark.enviar')&&doc.partes.length===doc.trozos.length+1,'No se reconoce el formulario.');
   for(const r of doc.ficheros)bloque(r);
   for(const [pos,ini,n] of doc.trozos)ok(doc.ficheros[pos]&&ini>=0&&n>0&&ini+n<=doc.ficheros[pos].n,'Referencias de medios inválidas.');
 }
 const reserva=path.join(__dirname,'golf-anterior.json');
 if(fs.existsSync(reserva)){
   for(const [n,huella] of Object.entries(JSON.parse(leer(reserva)))){
     ok(ficheros.includes(n)&&sha(fs.readFileSync(path.join(priv,n)))===huella,'Falta un bloque de la versión anterior o cambió su contenido.');
     usados.add(n);
   }
 }
 if(existe)ok(ficheros.length===usados.size,'Hay bloques fuera del índice.');
 return existe;
}
if(require.main===module){
 try{
   const completa=verificar();
   if(process.argv.includes('--con-llave'))ok(completa,'Falta privado/llave.txt.');
   console.log(completa?'Contenido, llave y cifrado verificados.':'Carpeta pública aislada verificada sin llave.');
 }catch{console.error('Paquete incompleto o modificado. Revisá los archivos de la invitación antes de publicar.');process.exitCode=1}
}
module.exports={verificar};
