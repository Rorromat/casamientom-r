'use strict';
// Requiere la llave original en privado/llave.txt; nunca crea ni reemplaza llaves.
const fs=require('node:fs'),path=require('node:path');
const {leer}=require('../tests/leer.cjs');
async function recuperar(){
 const dir=path.resolve(__dirname,'../privado/fuentes');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 for(const variante of ['viajes','corta','confirmar']){
   const archivo=path.join(dir,variante+'.html');
   if(fs.existsSync(archivo))throw Error('Ya existen fuentes locales. No se sobrescribieron.');
   fs.writeFileSync(archivo,await leer(variante),{flag:'wx',mode:0o600});
 }
}
if(require.main===module)recuperar().then(()=>console.log('Plantillas recuperadas en privado/fuentes.')).catch(()=>{console.error('No se pudieron recuperar las plantillas. Revisá la llave original y la carpeta privada.');process.exitCode=1});
module.exports={recuperar};
