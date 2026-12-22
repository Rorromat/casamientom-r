'use strict';
// Ensayo sin red del adaptador de consultas. Se expone ranking solo en la
// copia aislada, sin cargar el SDK ni autenticar a nadie.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {memoria}=require('./memoria.cjs');
const fuente=readFileSync(path.resolve(__dirname,'../web/firebase.js'),'utf8');
const window={};
vm.runInNewContext(fuente.replace('window.MYRFirebase=', 'window.ranking=ranking;window.MYRFirebase='),
 {location:{hostname:'localhost'},window});

function simulador(filas,fallo){
 const consultas=[];
 const fs={
   orderBy:(campo,dir)=>({campo,dir}),limit:limite=>({limite}),
   startAfter:desde=>({desde}),endAt:hasta=>({hasta}),
   query:(coleccion,...opciones)=>({coleccion,opciones}),
   async getDocsFromServer({coleccion,opciones}){
     assert.equal(coleccion,'myrGolf');
     const {limite,desde,hasta}=Object.assign({},...opciones);
     assert.equal(limite,10);
     const orden=opciones.filter(o=>o.campo).map(o=>[o.campo,o.dir]);
     consultas.push({orden,desde,hasta});
     if(orden.length>1&&fallo)throw Object.assign(Error('consulta'),{code:fallo});
     const serie=filas.slice().sort((a,b)=>{
       for(const [campo,dir] of orden){
         const signo=dir==='asc'?1:-1;
         if(a[campo]!==b[campo])return signo*(a[campo]-b[campo]);
       }
       return 0;
     });
     const inicio=desde?serie.indexOf(desde.fila)+1:0;
     if(desde)assert(inicio>0,'El cursor debe ser un documento de la página anterior');
     const datos=serie.slice(inicio).filter(d=>hasta===undefined||d.puntos>=hasta).slice(0,limite);
     return {docs:datos.map(fila=>({fila,data:()=>({...fila,creado:{toMillis:()=>fila.creado}})}))};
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
