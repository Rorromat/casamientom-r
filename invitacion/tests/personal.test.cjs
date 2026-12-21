'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {leer,formulario,respuestas}=require('../web/personal.js');
const clave='a'.repeat(43),codigo=Buffer.alloc(16,1).toString('base64url');
const enlace=(n,c=codigo)=>'#i='+clave+'&p='+c+'&n='+Buffer.from(n).toString('base64url');
test('El link conserva nombres Unicode y separa homónimos por código',()=>{
 const a=leer(enlace('María Muñoz')),b=leer(enlace('María Muñoz',Buffer.alloc(16,2).toString('base64url')));
 assert.equal(a.personal.nombre,'María Muñoz');assert.notEqual(a.personal.id,b.personal.id);
 assert.equal(a.personal.id,Buffer.alloc(16,1).toString('hex'));
 assert.equal(leer('#i='+clave).personal,null);
 for(const hash of [enlace('A'),enlace('Ana\nTest'),enlace('x'.repeat(121)),enlace('Ana')+'&p=otro','#i='+clave+'&p='+codigo,enlace('Ana').replace('&n=','&n=%')])assert.equal(leer(hash),null);
});
test('El nombre es texto, no HTML ni un patrón de reemplazo, y el campo es oculto',()=>{
 const html='<head></head><div class="sobre-pie"></div><div id="estadoRSVP"></div><label>Tu nombre y apellido<input name="nombre" id="nombre" autocomplete="name" maxlength="120" required></label>';
 const s=formulario(html,{nombre:'Ana <img src=x onerror=alert(1)> $& "Prueba"'});
 assert(!s.includes('<img'));assert(s.includes('&lt;img'));assert(s.includes('$&amp;'));
 assert(s.includes('type="hidden"'));assert(!s.includes('Tu nombre y apellido'));
 assert(s.includes('&quot;Prueba&quot;'));
});
test('Cada envío usa el id y nombre del link, sin elegir otra persona al recuperar',async()=>{
 const llamadas=[],motor={comun:async(b,id)=>{llamadas.push({b,id});return {ok:false,error:'otra_sesion'}}};
 const a=respuestas(motor,{id:'01'.repeat(16),nombre:'María Muñoz'}),b=respuestas(motor,{id:'02'.repeat(16),nombre:'Juan Pérez'});
 assert.equal((await a.enviar({accion:'estado'})).error,'otra_sesion');
 await a.enviar({accion:'guardar',respuesta:{nombre:'Otro',asiste:true}});
 await b.enviar({accion:'estado'});
 assert.equal(llamadas[0].id,llamadas[1].id);assert.notEqual(llamadas[0].id,llamadas[2].id);
 assert.equal(llamadas[1].b.respuesta.nombre,'María Muñoz');
});
test('El juego precarga el nombre y mantiene el límite compatible del ranking',()=>{
 const html='<head></head><input id="rk-nombre"><script>const api={nombre: () => \'\',};</script><label>Tu nombre y apellido<input name="nombre" id="nombre" autocomplete="name" maxlength="120" required></label>';
 const s=formulario(html,{nombre:'Ana Muñoz'});
 assert(s.includes('id="rk-nombre" value="Ana Muñoz"'));
 assert(s.includes('nombre: () => "Ana Muñoz",'));
 const larga=formulario(html,{nombre:'María '.repeat(14).trim()});
 assert.equal(larga.match(/id="rk-nombre" value="([^"]+)"/)[1].length,40);
});
