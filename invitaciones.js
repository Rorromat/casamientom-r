(function(root){
 'use strict';
 function nombreValido(valor){
  const nombre=String(valor||'').trim().normalize('NFC');
  return nombre.length>=2&&nombre.length<=120&&!/[\x00-\x1f\x7f]/.test(nombre)?nombre:'';
 }
 function link(invitado,token,codigo,variante='viajes'){
  const nombre=nombreValido(invitado.nombre);
  if(!nombre)throw Error('nombre');
  if(!/^[\w-]{43}$/.test(token)||!/^[\w-]{22}$/.test(codigo)||!['viajes','corta','confirmar'].includes(variante))throw Error('invalida');
  const n=btoa(String.fromCharCode(...new TextEncoder().encode(nombre))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return 'https://casamiento-mili-y-rorro.web.app/'+(variante==='viajes'?'':variante+'.html')+'#i='+token+'&p='+codigo+'&n='+n;
 }
 function whatsapp(invitado,url){
  const saludo='¡Hola '+String(invitado.nombre).trim().split(/\s+/)[0]+'! Con mucha alegría te invitamos a nuestro casamiento. Esta es tu invitación personal. Abrila y confirmanos acá:';
  return 'https://wa.me/?text='+encodeURIComponent(saludo+'\n'+url);
 }
 // Reservar la ventana durante el clic evita bloqueos mientras se consulta el link.
 async function abrir(obtener,{abrirVentana=()=>window.open('about:blank','_blank'),avisar=()=>{}}={}){
  const ventana=abrirVentana();
  if(!ventana){avisar('Permití abrir WhatsApp en una nueva ventana y volvé a tocar el botón.');return false}
  try{
   ventana.opener=null;
   ventana.document.title='Preparando invitación';
   ventana.document.body.textContent='Estamos preparando tu invitación para WhatsApp…';
   const {invitado,url}=await obtener();
   if(ventana.closed)return false;
   ventana.location.replace(whatsapp(invitado,url));
   return true;
  }catch(e){
   if(!ventana.closed)ventana.close();
   avisar(e.message==='sin_acceso'?'Entrá con la cuenta de Google del casamiento para enviar invitaciones.':
    e.message==='nombre'?'Corregí el nombre en la ficha. Debe tener de 2 a 120 caracteres.':
    e.message==='sin_invitado'?'No encontramos a esa persona en la lista guardada. Revisá su ficha antes de invitarla.':
    'No pudimos preparar su invitación. Revisá la conexión y volvé a intentarlo.');
   return false;
  }
 }
 const api=Object.freeze({link,whatsapp,abrir,nombreValido});
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.MYRInvitaciones=api;
})(globalThis);
