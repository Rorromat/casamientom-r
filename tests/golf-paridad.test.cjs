'use strict';
// El organizador y la tarjeta se sirven en dos hosts independientes.
// Si cambia el cálculo de uno, la prueba exige actualizar el otro también.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const fuente=r=>fs.readFileSync(path.join(__dirname,'..',r),'utf8');
const panel=fuente('rsvp.js');
function entre(texto,inicio,fin){
 const a=texto.indexOf(inicio);
 const b=texto.indexOf(fin,a);
 assert(a>=0&&b>a,'Bloque de ranking ausente: '+inicio);
 return texto.slice(a,b).trim();
}
test('Organizador e invitación usan el mismo agrupamiento, desempate e historial',()=>{
 const juego=fuente('invitacion/web/motor.js');
 const calculo=entre(juego,'const aliasGolf=', 'function crearMYR(a)');
 assert(panel.includes(calculo),'Sincronizar la clasificación de rsvp.js con la del minigolf.');
});
test('El alias oculto y el filtro de las partidas se mantienen iguales',()=>{
 const juego=fuente('invitacion/web/firebase.js');
 const filtro=entre(juego,'const huellaExcluida=', 'async function visibles(docs)');
 assert(panel.includes(filtro),'Sincronizar el filtro del organizador con el de la invitación.');
});
