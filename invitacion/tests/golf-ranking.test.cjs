'use strict';
// Ensayo sin red del adaptador de consultas. Se expone ranking solo en la
// copia aislada, sin cargar el SDK ni autenticar a nadie.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const {memoria}=require('./memoria.cjs');
const fuente=readFileSync(path.resolve(__dirname,'../web/firebase.js'),'utf8');
const {clasificarGolf}=require('../web/motor.js');
const window={};
const huellaPrueba=createHash('sha256').update('ágata prueba').digest('hex');
const simulada=fuente.replace(/const huellaExcluida='[a-f0-9]{64}'/,"const huellaExcluida='"+huellaPrueba+"'");
assert(simulada.includes(huellaPrueba),'Falta la huella sintética de la prueba');
vm.runInNewContext(simulada.replace('window.MYRFirebase=', 'window.ranking=(fs,q,o)=>ranking(fs,q,o,clasificarGolf);window.MYRFirebase='),
 {location:{hostname:'localhost'},window,crypto:webcrypto,TextEncoder,clasificarGolf});

function simulador(filas,fallo){
 const consultas=[];
 const fs={
   where:(k,op,value)=>{assert.equal(op,'==');return {filtro:{k,value}}},
   orderBy:(campo,dir)=>({campo,dir}),limit:limite=>({limite}),
   startAfter:desde=>({desde}),endAt:hasta=>({hasta}),
   query:(coleccion,...opciones)=>({coleccion,opciones}),
   async getDocsFromServer({coleccion,opciones}){
     assert.equal(coleccion,'myrGolf');
     const {limite,desde,hasta,filtro}=Object.assign({},...opciones);
     assert.equal(limite,10);
     const orden=opciones.filter(o=>o.campo).map(o=>[o.campo,o.dir]);
     consultas.push({orden,desde,hasta,filtro});
     if(orden.length>1&&fallo)throw Object.assign(Error('consulta'),{code:fallo});
     const serie=filas.filter(x=>!filtro||x[filtro.k]===filtro.value).sort((a,b)=>{
       for(const [campo,dir] of orden){
         const signo=dir==='asc'?1:-1;
         if(a[campo]!==b[campo])return signo*(a[campo]-b[campo]);
       }
       return 0;
     });
     const inicio=desde?serie.indexOf(desde.fila)+1:0;
     if(desde)assert(inicio>0,'El cursor debe ser un documento de la página anterior');
     const datos=serie.slice(inicio).filter(d=>hasta===undefined||d.puntos>=hasta).slice(0,limite);
     return {docs:datos.map(fila=>({fila,id:String(filas.indexOf(fila)),data:()=>({...fila,creado:{toMillis:()=>fila.creado}})}))};
   }
 };
 return {consultas,fs};
}
const partidas=Array.from({length:30},(_,i)=>({
  nombre:'Partida '+i,puntos:i<2?23000:i>=27?15000:20000,
  golpes:i===26?8:9,creado:100-i
}));
const esperado=['Partida 1','Partida 0','Partida 26','Partida 25','Partida 24',
  'Partida 23','Partida 22','Partida 21','Partida 20','Partida 19'];

test('Desempata por golpes y por hora antes del límite en Firestore y en memoria',async()=>{
 const {consultas,fs}=simulador(partidas);
 const ranking=await window.ranking(fs,'myrGolf');
 assert.deepEqual(ranking.map(p=>p.nombre),esperado);
 assert.equal(consultas.length,1);
 assert.deepEqual(consultas[0].orden,[['puntos','desc'],['golpes','asc'],['creado','asc']]);
 const db=memoria();
 for(const p of partidas)await db.set('myrGolf/'+p.nombre,p);
 assert.deepEqual((await db.list('myrGolf',true)).map(p=>p.nombre),esperado);
});
test('Mientras se crea el índice, recorre solo empates del corte y entrega diez puestos',async()=>{
 const {consultas,fs}=simulador(partidas,'failed-precondition');
 const ranking=await window.ranking(fs,'myrGolf');
 assert.deepEqual(ranking.map(p=>p.nombre),esperado);
 assert.equal(consultas.length,4);
 for(const c of consultas.slice(2)){
   assert(c.desde);
   assert.equal(c.hasta,20000);
 }
});
test('Un ranking corto no necesita otra página y un rechazo de permisos no se reintenta',async()=>{
 const {consultas,fs}=simulador(partidas.slice(0,4),'failed-precondition');
 assert.equal((await window.ranking(fs,'myrGolf')).length,4);
 assert.equal(consultas.length,2);
 const denegado=simulador(partidas,'permission-denied');
 await assert.rejects(window.ranking(denegado.fs,'myrGolf'),{code:'permission-denied'});
 assert.equal(denegado.consultas.length,1);
});

const variantes=['Ágata Prueba','  ÁGATA   prueba ','A\u0301gata\tPRUEBA','ágata\u00a0prueba'];
const excluidas=Array.from({length:12},(_,i)=>({
  nombre:variantes[i%variantes.length],puntos:30000-i,golpes:4,creado:i
}));
for(const fallo of [undefined,'failed-precondition']){
 const modo=fallo?'sin índice':'con índice';
 test('Completa los diez puestos tras varias páginas de alias excluidos '+modo,async()=>{
   const filas=[...excluidas,...partidas];
   const {consultas,fs}=simulador(filas,fallo);
   const resultado=await window.ranking(fs,'myrGolf');
   assert.deepEqual(resultado.map(p=>p.nombre),esperado);
   const paginas=consultas.slice(fallo?1:0);
   assert.equal(paginas.length,fallo?4:3);
   assert.equal(paginas[1].desde.fila,excluidas[9]);
   assert(paginas.slice(0,3).every(c=>c.hasta===undefined),'No cortar antes de completar diez visibles');
   if(fallo)assert.equal(paginas[3].hasta,20000);
   else assert(paginas.every(c=>c.orden.length===3));
   filas.push({...excluidas[0],puntos:31000});
   assert.deepEqual((await window.ranking(fs,'myrGolf')).map(p=>p.nombre),esperado);
   assert.equal(filas.length,43,'No se borran partidas');
 });
 test('Solo excluye el alias exacto, conserva acentos y desempata una página corta '+modo,async()=>{
   const similares=['Ágata Prueba Sur','Agata Prueba','ÁgataPrueba'].map((nombre,i)=>({
     nombre,puntos:18000,golpes:8,creado:3-i
   }));
   const {fs}=simulador([...excluidas.slice(0,4),...similares],fallo);
   assert.deepEqual((await window.ranking(fs,'myrGolf')).map(p=>p.nombre),['ÁgataPrueba','Agata Prueba','Ágata Prueba Sur']);
   assert.equal((await window.ranking(simulador(excluidas,fallo).fs,'myrGolf')).length,0);
 });
}
test('Sin índice se detiene al pasar el puntaje de corte aunque la página esté llena',async()=>{
 const visibles=Array.from({length:40},(_,i)=>({nombre:'Alias '+i,puntos:24000-i,golpes:7,creado:i}));
 const {consultas,fs}=simulador([excluidas[0],...visibles],'failed-precondition');
 assert.deepEqual((await window.ranking(fs,'myrGolf')).map(p=>p.nombre),visibles.slice(0,10).map(p=>p.nombre));
 assert.equal(consultas.length,3);
});

const perfil=n=>createHash('sha256').update('jugador de prueba '+n).digest('hex');
const ronda=(nombre,puntos,creado,jugador,golpes=5)=>({nombre,puntos,creado,golpes,...(jugador?{jugador}:{})});
const historial=(fs,nombre,jugador)=>window.ranking(fs,'myrGolf',{historial:{nombre,jugador}});
const puntajes=filas=>filas.map(r=>r.puntos);

for(const fallo of [undefined,'failed-precondition']){
 const modo=fallo?'sin índice':'con índice';
 test('Más de dos páginas de un solo perfil no desplazan a los demás, incluso al ampliar la tabla '+modo,async()=>{
   const jugador=perfil(1);
   const repetidas=Array.from({length:22},(_,i)=>ronda('Sol',25500-i,60-i,jugador,4));
   // Misma puntuación al inicio y en otra página. Ganan menos golpes y luego menor hora.
   repetidas[8]=ronda('Sol',25500,52,jugador,3);
   repetidas[17]=ronda('Sol',25500,43,jugador,3);
   const {fs,consultas}=simulador([...repetidas,...partidas],fallo);
   const diez=await window.ranking(fs,'myrGolf');
   assert.deepEqual(diez.map(r=>r.nombre),['Sol',...esperado.slice(0,9)]);
   assert.equal(diez[0].creado.toMillis(),43);
   assert.equal(diez[0].golpes,3);
   const paginas=consultas.slice(fallo?1:0);
   assert.equal(paginas.length,fallo?5:4);
   assert(paginas.slice(0,4).every(c=>c.hasta===undefined));
   if(fallo)assert.equal(paginas[4].hasta,20000);
   const veinte=await window.ranking(fs,'myrGolf',{cantidad:20});
   assert.deepEqual(veinte.map(r=>r.nombre),['Sol',...esperado,...Array.from({length:9},(_,i)=>'Partida '+(18-i))]);
 });
}

test('Los homónimos con perfiles distintos conservan historiales separados del legado ambiguo',async()=>{
 const a=perfil(1),b=perfil(2),nombre='Luz Ejemplo';
 const {fs}=simulador([
   ronda(nombre,8000,10,a),ronda(nombre,7000,11,b),ronda(nombre,5000,12),
   ronda(nombre,9000,13,b),ronda(nombre,6000,14),ronda(nombre,4000,15,a)
 ]);
 const tabla=await window.ranking(fs,'myrGolf');
 assert.deepEqual(tabla.map(r=>[r.jugador,r.puntos]),[[b,9000],[a,8000],[undefined,6000]]);
 assert.deepEqual(puntajes(await historial(fs,nombre,a)),[8000,4000]);
 assert.deepEqual(puntajes(await historial(fs,nombre,b)),[9000,7000]);
 assert.deepEqual(puntajes(await historial(fs,nombre)),[6000,5000]);
});

test('El legado se agrupa por nombre y se asocia solo al perfil único aun cuando su mejor marca sea antigua',async()=>{
 const jugador=perfil(3),nombre='Luna Ejemplo',alias='Alias histórico';
 const {fs}=simulador([
   ronda(nombre,14000,10),ronda(nombre,10000,11,jugador),ronda(alias,4000,12),
   ronda(alias,9000,13),ronda(nombre,6000,14,jugador)
 ]);
 const tabla=await window.ranking(fs,'myrGolf');
 assert.deepEqual(tabla.map(r=>[r.jugador,r.puntos]),[[jugador,14000],[undefined,9000]]);
 assert.deepEqual(puntajes(await historial(fs,nombre,jugador)),[14000,10000,6000]);
 assert.deepEqual(puntajes(await historial(fs,alias)),[9000,4000]);
});

test('El historial une todas las páginas de alias y perfil sin duplicar documentos ni consultar la tabla completa',async()=>{
 const jugador=perfil(4),nombre='Pilar Ejemplo';
 const filas=Array.from({length:33},(_,i)=>ronda(i<23?nombre:'Alias anterior',12000+i,100-i,i<9?undefined:jugador));
 const {fs,consultas}=simulador([...filas,...partidas]);
 const vueltas=await historial(fs,nombre,jugador);
 assert.deepEqual(puntajes(vueltas),puntajes(filas).reverse());
 assert.equal(consultas.length,8);
 for(const [k,value,total] of [['nombre',nombre,3],['jugador',jugador,3],['nombre','Alias anterior',2]]){
   const paginas=consultas.filter(c=>c.filtro?.k===k&&c.filtro.value===value);
   assert.equal(paginas.length,total);
   assert(paginas.every(c=>c.filtro.value===value));
   assert(paginas.slice(1).every(c=>c.desde));
 }
});

test('El historial recupera distintas grafías y rondas anteriores a un cambio de nombre',async()=>{
 const jugador=perfil(7),nombre='Ana Prueba';
 const {fs}=simulador([
   ronda(nombre,25000,1),ronda('ANA   PRUEBA',22000,2),ronda(nombre,19000,3,jugador),
   ronda('Ana Nueva',15000,4,jugador),ronda('Ana Nueva',16000,5),ronda('Otra',10000,6)
 ]);
 assert.deepEqual(puntajes(await window.ranking(fs,'myrGolf')),[25000,10000]);
 assert.deepEqual(puntajes(await historial(fs,nombre,jugador)),[25000,22000,19000,16000,15000]);
 assert.deepEqual(puntajes(await historial(fs,nombre)),[25000,22000,19000,16000,15000]);
});

test('Un alias oculto queda fuera de su historial con o sin perfil, sin ocultar alias similares',async()=>{
 const jugador=perfil(5);
 const filas=excluidas.map(p=>({...p,jugador}));
 const {fs}=simulador([...filas,ronda('Agata Prueba',3000,12,perfil(6))]);
 assert.deepEqual(await historial(fs,variantes[0],jugador),[]);
 assert.deepEqual(await historial(fs,variantes[0]),[]);
 assert.deepEqual(puntajes(await historial(fs,'Agata Prueba',perfil(6))),[3000]);
});
