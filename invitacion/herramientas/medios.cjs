'use strict';
// node herramientas/medios.cjs. Solo material cifrado en web/privado.
// La llave NO se copia al hosting. No ejecutar dentro de funciones del cliente.
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes, createHash, createHmac, createCipheriv, createDecipheriv} = require('node:crypto');
const {gzipSync} = require('node:zlib');

const RAIZ = path.resolve(__dirname,'..');
const ORIGEN = path.join(RAIZ,'privado','fuentes');
const DESTINO = path.join(RAIZ,'web','privado');
const LLAVE = path.join(RAIZ,'privado','llave.txt');
const INDICE = path.join(DESTINO,'indice.json');
const VARIANTES = Object.freeze(['viajes','corta','confirmar']);
const BINARIO = /data:[-+\w./]+;base64,([A-Za-z0-9+/]+={0,2})/g;
const sha = b => createHash('sha256').update(b).digest('hex');
const verificar = (ok, aviso) => { if(!ok) throw new Error(aviso) };

function obtenerLlave(){
  fs.mkdirSync(path.dirname(LLAVE), {recursive:true,mode:0o700});
  fs.mkdirSync(DESTINO, {recursive:true});
  verificar(!fs.lstatSync(path.dirname(LLAVE)).isSymbolicLink() && !fs.lstatSync(DESTINO).isSymbolicLink(),
    'Las carpetas de salida deben ser directorios normales.');
  if(!fs.existsSync(LLAVE)){
    verificar(!fs.readdirSync(DESTINO).some(f=>f==='indice.json'||f.endsWith('.bin')),
      'Ya existen recursos cifrados y falta la llave. Restaurá la original antes de continuar.');
    // Exclusivo incluso si otro proceso está creando una llave en simultáneo.
    fs.writeFileSync(LLAVE, randomBytes(32).toString('base64url')+'\n', {flag:'wx',mode:0o600});
  }
  verificar(fs.lstatSync(LLAVE).isFile(), 'No se reconoce el archivo de llave.');
  const txt=fs.readFileSync(LLAVE,'utf8').trim();
  const key=Buffer.from(txt,'base64url');
  verificar(key.length===32 && key.toString('base64url')===txt, 'Llave inválida. Se conservó el archivo existente.');
  if(fs.existsSync(INDICE)){
    const preferida=JSON.parse(fs.readFileSync(INDICE,'utf8')).huella;
    verificar(preferida===sha(key), 'La llave no coincide con la del paquete existente. No se realizaron cambios.');
  }
  return key;
}

// No reemplazar las validaciones de acuse por una promesa optimista.
// Un corte deja el mismo intento disponible para el reenvío manual.
const POST = String.raw`
      let reloj;
      try {
        const limite = new Promise((_, fallo) => {
          reloj = setTimeout(() => fallo(new Error('temporal')), 20000);
        });
        const d = await Promise.race([
          window.MYRSpark.enviar(JSON.parse(cuerpo)),
          limite
        ]);
        if (d?.ok === false && ['cerrada','enlace','conflicto','intento_reutilizado','invalida'].includes(d.error)) return d;
        if (d?.ok !== true) throw new Error('temporal');
        if (typeof esPartida !== 'undefined' && esPartida) return d;
        if (!Number.isSafeInteger(d.revision) || d.revision < 0) throw new Error('temporal');
        if (d.revision && (typeof d.recibo !== 'string' || !/^[0-9A-F]{16}$/i.test(d.recibo))) throw new Error('temporal');
        return d;
      } finally {clearTimeout(reloj);}
    `;

function adaptarPost(h){
  if(h.includes("window.MYRSpark.enviar(JSON.parse(cuerpo))")&&!h.includes('/api/rsvp'))return h;
  const patron = /async function post\(cuerpo(?:,\s*esPartida\s*=\s*false)?\)\{([\s\S]*?)\r?\n    \}(?=\r?\n)/g;
  const matches = [...h.matchAll(patron)];
  verificar(matches.length===1 && matches[0][1].includes("fetch('/api/rsvp'"),
    'No se reconoce el bloque original de transporte de la tarjeta.');
  const inicio = matches[0].index + matches[0][0].indexOf('{')+1;
  const fin = matches[0].index+matches[0][0].length-1;
  const adaptada = h.slice(0,inicio)+POST+h.slice(fin);
  verificar(!adaptada.includes('/api/rsvp'), 'Quedó otra referencia al transporte anterior.');
  return adaptada;
}

function preparar(){
  const recursos=new Map(), paginas=new Map();
  let original=0, binarios=0, apariciones=0;
  for(const nombre of VARIANTES){
    const h=adaptarPost(fs.readFileSync(path.join(ORIGEN,nombre+'.html'),'utf8'));
    const partes=[], ids=[];
    let cursor=0;
    for(const m of h.matchAll(BINARIO)){
      const b=Buffer.from(m[1],'base64');
      verificar(b.toString('base64')===m[1],'El origen contiene un recurso con codificación no canónica.');
      const id=sha(b);
      if(!recursos.has(id)) recursos.set(id, {id,b,uso:new Set(),tipo:m[0].startsWith('data:text/javascript;')?'js':'datos'});
      const recurso=recursos.get(id);
      recurso.uso.add(nombre);
      const fin=m.index+m[0].length;
      partes.push(h.slice(cursor,fin-m[1].length));
      ids.push(id);
      cursor=fin;
      apariciones++;
      binarios+=b.length;
    }
    partes.push(h.slice(cursor));
    paginas.set(nombre,{partes,ids});
    original+=Buffer.byteLength(h);
  }
  return {recursos,paginas,original,binarios,apariciones};
}

// Nombre estable por contenido con HMAC para no publicar el hash de ningún
// archivo privado. Los blobs idénticos se reutilizan sin volver a cifrarlos.
// Un IV independiente de 96 bits se genera al crear cada nuevo blob.
function empaquetador(key){
  const claveNombres=createHmac('sha256',key).update('myr/nombre/v1').digest();
  const activos = new Map();
  function guardar(bytes, formato){
    const id=createHmac('sha256',claveNombres).update(formato).update(bytes).digest('hex');
    const aad=Buffer.from('myr/v1/'+formato+'/'+id);
    const file=path.join(DESTINO,id+'.bin');
    if(!fs.existsSync(file)){
      const iv=randomBytes(12);
      const aes=createCipheriv('aes-256-gcm',key,iv);
      aes.setAAD(aad);
      const blob=Buffer.concat([iv,aes.update(bytes),aes.final(),aes.getAuthTag()]);
      fs.writeFileSync(file,blob,{flag:'wx'});
    }
    // No publicar un índice nuevo que apunte a un archivo dañado.
    const almacenado=fs.readFileSync(file);
    const aes=createDecipheriv('aes-256-gcm',key,almacenado.subarray(0,12));
    aes.setAAD(aad);
    aes.setAuthTag(almacenado.subarray(-16));
    verificar(Buffer.concat([aes.update(almacenado.subarray(12,-16)),aes.final()]).equals(bytes),
      'Un recurso no pasó la verificación antes de publicar el índice.');
    activos.set(id,almacenado.length);
    return id;
  }
  function paquete(bytes){
    const comprimido=gzipSync(bytes,{level:9});
    const d={n:bytes.length,raw:guardar(bytes,'raw')};
    // Comprimir plantillas, código u otros grupos con ganancia real.
    // Para navegadores sin DecompressionStream hay un respaldo cifrado raw.
    // JPEG, WebP, MP3 y MP4 ya están comprimidos. Evitar duplicarlos.
    if(comprimido.length<bytes.length*0.96) d.gz=guardar(comprimido,'gz');
    return d;
  }
  return {paquete,activos};
}

function armar(){
  const {recursos,paginas,original,binarios,apariciones}=preparar();
  const key=obtenerLlave();
  const {paquete,activos}=empaquetador(key);
  const grupos=new Map();
  // El primer render usa Lenis y Three juntos en ambas tarjetas. El juego y
  // cada medio se descargan por separado cuando su sección los necesita.
  // El id por contenido mantiene la deduplicación entre tarjetas y escenas.
  for(const item of recursos.values()){
    const inicial=item.tipo==='js' && item.uso.has('viajes') && item.uso.has('corta');
    const clave=inicial?'js-inicial':item.id;
    if(!grupos.has(clave)) grupos.set(clave,[]);
    grupos.get(clave).push(item);
  }
  const refs=new Map();
  for(const lista of grupos.values()){
    let paqueteActual=[], longitud=0;
    const emitir=()=>{
      if(!longitud)return;
      const d=paquete(paqueteActual.length===1?paqueteActual[0].b:Buffer.concat(paqueteActual.map(it=>it.b)));
      let inicio=0;
      for(const it of paqueteActual){
        refs.set(it.id,{d,inicio,longitud:it.b.length});
        inicio+=it.b.length;
      }
      paqueteActual=[]; longitud=0;
    };
    // Limitar el tamaño del grupo de scripts si se agregan más en el futuro.
    for(const it of lista.sort((a,b)=>a.b.length-b.b.length || a.id.localeCompare(b.id))){
      if(longitud+it.b.length>1536*1024)emitir();
      paqueteActual.push(it); longitud+=it.b.length;
    }
    emitir();
  }
  const indice={version:1,huella:sha(key),paginas:{}};
  const informe={html:original,apariciones,recursos:recursos.size,bytes_binarios:binarios,
    bytes_unicos:[...recursos.values()].reduce((n,s)=>n+s.b.length,0),
    compartidos:[...recursos.values()].filter(s=>s.uso.size>1).length,
    por_pagina:{}};
  for(const [nombre,{partes,ids}] of paginas){
    const ficheros=[], indices=new Map();
    const trozos=ids.map(id=>{
      const {d,inicio,longitud}=refs.get(id);
      if(!indices.has(d.raw)){
        indices.set(d.raw,ficheros.length);
        ficheros.push(d);
      }
      return [indices.get(d.raw),inicio,longitud];
    });
    const doc={version:1,nombre,partes,trozos,ficheros};
    const plantilla=paquete(Buffer.from(JSON.stringify(doc),'utf8'));
    indice.paginas[nombre]=plantilla;
    const recursosPagina=[plantilla,...ficheros];
    informe.por_pagina[nombre]={
      ficheros:recursosPagina.length,
      descarga:recursosPagina.reduce((n,d)=>n+activos.get(d.gz||d.raw),0),
      sin_gzip:recursosPagina.reduce((n,d)=>n+activos.get(d.raw),0)
    };
  }
  const temporal=INDICE+'.'+randomBytes(6).toString('hex')+'.tmp';
  fs.writeFileSync(temporal,JSON.stringify(indice)+'\n',{flag:'wx'});
  fs.renameSync(temporal,INDICE);
  informe.ahorro_dedupe=binarios-informe.bytes_unicos;
  // También pueden pedirse bloques del índice anterior desde una pestaña abierta.
  const reserva=path.join(__dirname,'golf-anterior.json');
  const anteriores=fs.existsSync(reserva)?JSON.parse(fs.readFileSync(reserva,'utf8')):{};
  for(const n of fs.readdirSync(DESTINO)){
    if(/^[a-f0-9]{64}\.bin$/.test(n)&&!activos.has(n.slice(0,-4))&&!Object.hasOwn(anteriores,n))fs.unlinkSync(path.join(DESTINO,n));
  }
  informe.activos=activos.size;
  informe.cifrados_total=[...activos.values()].reduce((s,n)=>s+n,0);
  return informe;
}

if(require.main===module){
  try{console.log(JSON.stringify(armar(),null,2))}
  catch(e){console.error('No se pudo preparar la invitación.',e.code||e.message.slice(0,150));process.exitCode=1}
}
module.exports={armar,adaptarPost};
