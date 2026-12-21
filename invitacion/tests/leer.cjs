'use strict';
// Recupera un HTML en memoria para los ensayos locales del paquete distribuido.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..');
async function leer(variante){
 const window={};
 const fetch=async u=>{
   if(!/^\/privado\/(indice\.json|[a-f0-9]{64}\.bin)$/.test(u))throw Error('Archivo inesperado');
   return new Response(fs.readFileSync(path.join(root,'web',u)));
 };
 vm.runInNewContext(fs.readFileSync(path.join(root,'web','medios.js'),'utf8'),{
   window,Response,TextDecoder,TextEncoder,fetch,crypto:webcrypto,atob,btoa,DOMException,DecompressionStream
 });
 const k=fs.readFileSync(path.join(root,'privado','llave.txt'),'utf8').trim();
 return window.MYRMedios.abrir(variante,k);
}
module.exports={leer};
