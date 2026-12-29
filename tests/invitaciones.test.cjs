const test=require('node:test'),assert=require('node:assert/strict');
const api=require('../invitaciones.js');
const token='a'.repeat(43),codigo=n=>Buffer.alloc(16,n).toString('base64url');
test('El nombre se valida igual al guardar la ficha y armar el enlace',()=>{
 for(const nombre of ['','   ',' X ','x'.repeat(121),'Ana\tA']){
  assert.equal(api.nombreValido(nombre),'');
  assert.throws(()=>api.link({nombre},token,codigo(1)),/nombre/);
 }
 assert.equal(api.nombreValido('  Mari\u0301a Nuñez '),'María Nuñez');
 assert.equal(api.nombreValido('Al'),'Al');
 assert.equal(api.nombreValido('x'.repeat(120)).length,120);
});
test('WhatsApp abre el selector de contacto con el link de cada invitado, también con nombres iguales',()=>{
 const a={nombre:'María Muñoz'},b={nombre:'María Muñoz'};
 const la=api.link(a,token,codigo(1)),lb=api.link(b,token,codigo(2));
 assert.notEqual(la,lb);
 const wa=new URL(api.whatsapp(a,la));assert.equal(wa.origin,'https://wa.me');assert.equal(wa.pathname,'/');
 assert.equal(wa.searchParams.size,1);assert(wa.searchParams.get('text').endsWith(la));assert.match(wa.searchParams.get('text'),/¡Hola María!/);
 const h=new URLSearchParams(new URL(la).hash.slice(1));assert.equal(Buffer.from(h.get('n'),'base64url').toString(),'María Muñoz');
 for(const v of ['corta','confirmar'])assert(new URL(api.link(a,token,codigo(1),v)).pathname.endsWith(v+'.html'));
});
test('Reserva la ventana antes de esperar la red e informa que abrió WhatsApp sin modificar el Save the date',async()=>{
 const acciones=[],invitado={nombre:'Juan Prueba',enviado:false};
 const ventana={document:{body:{}},location:{replace:url=>acciones.push(url)},closed:false};
 const abierta=await api.abrir(async()=>{acciones.push('consulta');await Promise.resolve();return {invitado,url:api.link(invitado,token,codigo(2))}}, {abrirVentana:()=>{acciones.push('abrir');return ventana}});
 assert.equal(abierta,true);assert.deepEqual(acciones.slice(0,2),['abrir','consulta']);assert.match(acciones[2],/^https:\/\/wa.me\//);assert.equal(invitado.enviado,false);assert.equal(ventana.opener,null);
});
test('Un bloqueo o error de sesión no envía otro link ni deja una ventana vacía',async()=>{
 let consulto=false,aviso='',cerrada=false;
 assert.equal(await api.abrir(()=>{consulto=true},{abrirVentana:()=>null,avisar:s=>aviso=s}),false);assert(!consulto);assert.match(aviso,/Permití/);
 const ventana={document:{body:{}},close:()=>cerrada=true,location:{replace:()=>assert.fail('No debe navegar')}};
 assert.equal(await api.abrir(()=>{throw Error('sin_acceso')},{abrirVentana:()=>ventana,avisar:s=>aviso=s}),false);
 assert(cerrada);assert.match(aviso,/Google/);
});
