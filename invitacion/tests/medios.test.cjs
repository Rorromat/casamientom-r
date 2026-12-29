'use strict';
// Ensayo offline del descifrado, la reconstrucción y el transporte de datos.
// No reproduce medios, no ejecuta la tarjeta y no imprime llaves ni datos privados.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,createHash}=require('node:crypto');
const {armar,adaptarPost}=require('../herramientas/medios.cjs');
const base=path.resolve(__dirname,'..');
const web=path.join(base,'web'), raiz=path.join(web,'privado');
const ler=nombre=>fs.readFileSync(path.join(raiz,nombre));
const script=fs.readFileSync(path.join(web,'medios.js'),'utf8');
const original=v=>fs.readFileSync(path.resolve(base,'privado/fuentes',v+'.html'),'utf8');
const digest=b=>createHash('sha256').update(b).digest('hex');

function navegador({gzip=true,alterar=false}={}){
  const rutas=[];
  const fetch=async(url,{cache,credentials,signal})=>{
    if(signal?.aborted)throw new DOMException('Cancelado','AbortError');
    assert(/^\/privado\/(indice\.json|[a-f0-9]{64}\.bin)$/.test(url));
    const nombre=path.basename(url);
    assert.equal(credentials,'omit');
    assert.equal(cache,nombre==='indice.json'?'no-store':'force-cache');
    rutas.push(nombre);
    const data=ler(nombre);
    if(alterar&&nombre.endsWith('.bin'))data[data.length-1]^=1;
    return new Response(data);
  };
  const ventana={};
  vm.runInNewContext(script,{window:ventana,crypto:webcrypto,TextDecoder,TextEncoder,
    fetch,Response,DOMException,atob,btoa,DecompressionStream:gzip?DecompressionStream:undefined});
  return {...ventana.MYRMedios,rutas};
}

function mismosMedios(a,b){
  const pat=/data:[-+\w./]+;base64,([A-Za-z0-9+/]+={0,2})/g;
  const ita=a.matchAll(pat),itb=b.matchAll(pat);
  let n=0;
  for(;;){
    const ma=ita.next(),mb=itb.next();
    assert.equal(ma.done,mb.done);
    if(ma.done)return n;
    assert(Buffer.from(ma.value[1],'base64').equals(Buffer.from(mb.value[1],'base64')),'Diferencia en recurso '+n);
    ++n;
  }
}

test('La reconstrucción conserva las tres tarjetas y todos los recursos byte por byte',async t=>{
  const fuente=fs.existsSync(path.resolve(base,'privado/fuentes/viajes.html'));
  const informe=fuente?armar():JSON.parse(fs.readFileSync(path.join(base,'tests','integridad.json'),'utf8'));
  const llave=fs.readFileSync(path.join(base,'privado/llave.txt'),'utf8').trim();
  const indice=JSON.parse(ler('indice.json'));
  assert.equal(indice.huella,digest(Buffer.from(llave,'base64url')));
  assert.equal(informe.apariciones,100);
  assert(informe.ahorro_dedupe>0 && informe.compartidos>0);
  t.diagnostic(JSON.stringify(informe));
  const webFiles=fs.readdirSync(web,{recursive:true,withFileTypes:true});
  for(const item of webFiles.filter(e=>e.isFile())){
    const data=fs.readFileSync(path.join(item.parentPath,item.name));
    assert(!data.includes(llave) && !data.includes(Buffer.from(llave,'base64url')),'Una clave privada quedó en archivos de hosting.');
  }
  const ruta=path.join(base,'privado/llave.txt');
  const claveAntes=digest(fs.readFileSync(ruta)),indiceAntes=digest(ler('indice.json'));
  const estado=()=>fs.readdirSync(raiz).sort().map(x=>digest(ler(x)));
  const previo=estado();
  if(fuente)armar();
  assert.equal(claveAntes,digest(fs.readFileSync(ruta)));
  assert.equal(indiceAntes,digest(ler('indice.json')));
  assert.deepEqual(estado(),previo);
  const api=navegador();
  assert(await api.verificar(llave));
  const mala=llave[0]==='A'?'B'+llave.slice(1):'A'+llave.slice(1);
  assert(!(await api.verificar(mala)));
  assert(!(await api.verificar('')));
  await assert.rejects(api.abrir('viajes',mala),/llave/);
  assert(api.rutas.every(x=>x==='indice.json'));
  const c=new AbortController();c.abort();
  await assert.rejects(api.abrir('viajes',llave,c.signal),{name:'AbortError'});
  await assert.rejects(api.abrir('../../algo',llave),/variante/);
  await assert.rejects(navegador({alterar:true}).abrir('confirmar',llave),{name:'OperationError'});

  for(const gzip of [true,false]){
    const compartidos=[];
    for(const v of ['viajes','corta','confirmar']){
      const sim=navegador({gzip});
      const h=await sim.abrir(v+'.html',llave,new AbortController().signal);
      const origen=fuente?original(v):h;
      if(!fuente)assert.equal(digest(h),informe.huellaHTML[v]);
      assert(Buffer.from(h).equals(Buffer.from(adaptarPost(origen))),'No coincide la tarjeta '+v);
      assert(!h.includes(llave) && !h.includes('/api/rsvp'));
      const n=mismosMedios(origen,h);
      assert.equal(n,v==='viajes'?54:v==='corta'?46:0);
      const partes=sim.rutas.filter(x=>x.endsWith('.bin'));
      assert.equal(partes.length,new Set(partes).size);
      if(v!=='confirmar')compartidos.push(partes);
      const tam=partes.reduce((s,p)=>s+fs.statSync(path.join(raiz,p)).size,0);
      assert.equal(tam,informe.por_pagina[v][gzip?'descarga':'sin_gzip']);
    }
    assert(compartidos[0].some(x=>compartidos[1].includes(x)));
  }
});

test('El POST delega sin tocar el intento, distingue errores de red y conserva el límite de 20 segundos',async()=>{
  for(const nombre of ['viajes','corta','confirmar']){
    const h=fs.existsSync(path.resolve(base,'privado/fuentes',nombre+'.html'))?adaptarPost(original(nombre)):await require('./leer.cjs').leer(nombre);
    const scriptPost=h.match(/async function post\(cuerpo[\s\S]*?\n    \}/)[0];
    const esperado={accion:'guardar',intento:'intento-de-prueba',revision:0};
    const enviar=(respuesta,quedaPendiente=false,esPartida=false)=>{
      const contexto={window:{MYRSpark:{enviar:d=>{
        assert.equal(JSON.stringify(d),JSON.stringify(esperado));
        return quedaPendiente?new Promise(()=>{}):Promise.resolve(respuesta);
      }}},setTimeout:(fn,ms)=>{assert.equal(ms,20000);return setTimeout(fn,quedaPendiente?1:ms)},clearTimeout};
      return vm.runInNewContext('('+scriptPost+')',contexto)(JSON.stringify(esperado),esPartida);
    };
    const ok={ok:true,revision:1,revisionActual:1,recibo:'1234567890abcdef'};
    assert.deepEqual(await enviar(ok),ok);
    for(const error of ['cerrada','enlace','conflicto','intento_reutilizado','invalida']){
      assert.equal((await enviar({ok:false,error})).error,error);
    }
    await assert.rejects(enviar({ok:false,error:'temporal'}),/temporal/);
    await assert.rejects(enviar(null,true),/temporal/);
    await assert.rejects(enviar({ok:true}),/temporal/);
    if(nombre!=='confirmar')assert((await enviar({ok:true,partidas:[]},false,true)).ok);
  }
});
