'use strict';
// Solo los archivos públicos del organizador. Nunca publica invitacion/privado,
// fixtures de prueba ni fuentes internas aunque existan en el checkout local.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'dist');
fs.mkdirSync(out,{recursive:true});
for(const n of fs.readdirSync(out))fs.rmSync(path.join(out,n),{recursive:true,force:true});
let count=0;
for(const n of fs.readdirSync(root)){
 if(!/\.(html|css|js|json|svg|png|jpe?g|mp3|mp4|webmanifest|ico)$/.test(n)||!fs.statSync(path.join(root,n)).isFile())continue;
 fs.copyFileSync(path.join(root,n),path.join(out,n));count++;
}
fs.cpSync(path.join(root,'vendor'),path.join(out,'vendor'),{recursive:true});
for(const n of ['index.html','rsvp.js','invitaciones.js'])if(!fs.existsSync(path.join(out,n)))throw Error('Falta '+n);
console.log('Organizador listo: '+count+' archivos y dependencias públicas.');
