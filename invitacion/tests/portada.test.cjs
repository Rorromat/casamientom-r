'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'..');
const dominio='casamiento-mili-y-rorro.web.app',raiz='https://'+dominio+'/';
const leer=(n)=>fs.readFileSync(path.join(base,n),'utf8');
test('Los enlaces de las cuatro entradas muestran la misma portada sin el código personal',()=>{
  for(const n of ['index','viajes','corta','confirmar']){
    const html=leer('web/'+n+'.html');
    const head=html.split('</head>')[0];
    assert.match(head,/<title>Mili y Rorro · (?:¡Nos casamos!|Confirmá tu asistencia)<\/title>/);
    assert.ok(head.includes('property="og:url" content="'+raiz+(n==='index'?'':n+'.html')+'"'));
    for(const p of ['property="og:image"','name="twitter:image"'])assert.ok(head.includes(p+' content="'+raiz+'portada.jpg"'));
    assert.match(head,/property="og:description" content="[^"]*5 de marzo de 2027/);
    assert.doesNotMatch(head,/#i=|@gmail|https?:\/\/[^/]+\.netlify\.app|data:audio/);
  }
  const foto=fs.readFileSync(path.join(base,'web/portada.jpg'));
  assert.equal(foto.readUInt16BE(),0xffd8);
  let pos=2;
  while(pos<foto.length-10 && ![0xffc0,0xffc2].includes(foto.readUInt16BE(pos))){
    assert.equal(foto[pos],255);
    pos+=2+foto.readUInt16BE(pos+2);
  }
  assert.deepEqual([foto.readUInt16BE(pos+7),foto.readUInt16BE(pos+5)],[1200,630]);
  assert.ok(foto.length<200000);
});
test('El sitio seleccionado en el despliegue coincide con el dominio definitivo y separa el ensayo',()=>{
 const boda=JSON.parse(leer('firebase.boda.json'));
 assert.equal(boda.hosting.site+'.web.app',dominio);
 delete boda.hosting.site;
 assert.deepEqual(boda,JSON.parse(leer('firebase.json')));
 for(const [hostname,modo] of [[dominio,'boda'],[dominio.replace('.web.app','.firebaseapp.com'),'boda'],[dominio.replace('.web','--ensayo-myr-a1b2.web'),'ensayo'],['casamiento-ryr.web.app','ensayo'],['localhost','ensayo']]){
   const win={};
   require('node:vm').runInNewContext(leer('web/firebase.js'),{location:{hostname},window:win});
   assert.equal(win.MYRFirebase.modo,modo);
 }
});
