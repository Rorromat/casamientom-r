// El índice se revalida en cada apertura. Los bloques cifrados e inmutables
// se reutilizan entre versiones de la invitación. Ninguna clave viaja en URL.
(() => {
  'use strict';
  const base='/privado/';
  const texto=new TextDecoder('utf-8',{fatal:true}), bytes=new TextEncoder();
  const archivoValido=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
  const validar=(ok,motivo='integridad')=>{if(!ok)throw new Error(motivo)};
  const abortar=s=>{if(s?.aborted)throw new DOMException('Carga cancelada','AbortError')};
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
  const b64=b=>{
    if(typeof b.toBase64==='function')return b.toBase64();
    // El paso es múltiplo de 3. Solo el último bloque puede contener relleno.
    const paso=3*4096, grupos=[];
    for(let i=0;i<b.length;i+=paso){
      grupos.push(btoa(String.fromCharCode(...b.subarray(i,i+paso))));
    }
    return grupos.join('');
  };
  function llave(s){
    if(typeof s!=='string'||!/^[\w-]{43}$/.test(s))return null;
    const b=Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='),x=>x.charCodeAt(0));
    if(b.length!==32||b64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=$/,'')!==s)return null;
    return b;
  }
  async function descargar(url,cache,signal){
    abortar(signal);
    const r=await fetch(base+url,{
      cache,redirect:'error',credentials:'omit',mode:'same-origin',
      referrerPolicy:'no-referrer',signal
    });
    validar(r.ok,'descarga');
    return r;
  }
  async function indice(signal){
    const d=await (await descargar('indice.json','no-store',signal)).json();
    validar(d?.version===1 && archivoValido(d.huella) && d.paginas,'indice');
    return d;
  }
  async function contexto(s,signal){
    abortar(signal);
    const b=llave(s);
    if(!b)return null;
    validar(typeof crypto!=='undefined' && crypto.subtle,'https');
    const [d,huella]=await Promise.all([indice(signal),crypto.subtle.digest('SHA-256',b)]);
    abortar(signal);
    if(hex(huella)!==d.huella)return null;
    return {d,b};
  }
  async function verificar(claveBase64url,signal){
    return !!(await contexto(claveBase64url,signal));
  }
  async function leer(info,key,signal,cache='force-cache'){
    abortar(signal);
    validar(info&&archivoValido(info.raw)&&Number.isSafeInteger(info.n)&&info.n>0&&info.n<=16*1024*1024);
    let flujo;
    if(info.gz && typeof DecompressionStream==='function'){
      try{flujo=new DecompressionStream('gzip')}catch{}
    }
    const formato=flujo?'gz':'raw', id=info[formato];
    validar(archivoValido(id));
    const sobre=new Uint8Array(await (await descargar(id+'.bin',cache,signal)).arrayBuffer());
    abortar(signal);
    validar(sobre.length>28 && sobre.length<=info.n+28);
    const plano=await crypto.subtle.decrypt({
      name:'AES-GCM',iv:sobre.subarray(0,12),additionalData:bytes.encode('myr/v1/'+formato+'/'+id),tagLength:128
    },key,sobre.subarray(12));
    abortar(signal);
    const data=flujo
      ? await new Response(new Response(plano).body.pipeThrough(flujo,{signal})).arrayBuffer()
      : plano;
    abortar(signal);
    validar(data.byteLength===info.n);
    return new Uint8Array(data);
  }

  async function abrir(variante,claveBase64url,signal){
    const nombre=String(variante).replace(/\.html$/,'');
    validar(['viajes','corta','confirmar'].includes(nombre),'variante');
    const c=await contexto(claveBase64url,signal);
    validar(c,'llave');
    const key=await crypto.subtle.importKey('raw',c.b,'AES-GCM',false,['decrypt']);
    const doc=JSON.parse(texto.decode(await leer(c.d.paginas[nombre],key,signal)));
    validar(doc.version===1 && doc.nombre===nombre && Array.isArray(doc.ficheros)
      && Array.isArray(doc.partes) && Array.isArray(doc.trozos)
      && doc.partes.length===doc.trozos.length+1);
    const salida=new Array(2*doc.trozos.length+1);
    const usos=doc.ficheros.map(()=>[]);
    doc.partes.forEach((p,i)=>{salida[2*i]=p});
    doc.trozos.forEach(([id,offset,n],i)=>{
      validar(Number.isSafeInteger(id)&&usos[id] && Number.isSafeInteger(offset)&&offset>=0
        && Number.isSafeInteger(n)&&n>0 && offset+n<=doc.ficheros[id].n);
      usos[id].push({offset,n,i});
    });
    // Como máximo tres descargas simultáneas. Se descarta cada binario tras
    // convertirlo, sin mantener en memoria otra copia de toda la página.
    let proximo=0;
    async function tarea(){
      while(proximo<doc.ficheros.length){
        const id=proximo++;
        const bloque=await leer(doc.ficheros[id],key,signal);
        const repetidos=new Map();
        for(const {offset,n,i} of usos[id]){
          abortar(signal);
          if(!repetidos.has(offset))repetidos.set(offset,b64(bloque.subarray(offset,offset+n)));
          salida[2*i+1]=repetidos.get(offset);
        }
      }
    }
    await Promise.all(Array.from({length:Math.min(3,doc.ficheros.length)},tarea));
    abortar(signal);
    return salida.join('');
  }
  // La vista móvil descifra sólo la plantilla y sus dependencias de inicio.
  // Los adjuntos son referencias opacas hasta que la sección los solicita.
  async function progresiva(nombre,secreto,signal,pendiente){
    validar(nombre==='viajes'||nombre==='corta','variante');
    const b=llave(secreto);
    validar(b,'llave');
    const [d,suma,key]=await Promise.all([pendiente||indice(signal),crypto.subtle.digest('SHA-256',b),
      crypto.subtle.importKey('raw',b,'AES-GCM',false,['decrypt'])]);
    validar(d&&hex(suma)===d.huella,'llave');
    const doc=JSON.parse(texto.decode(await leer(d.paginas[nombre],key,signal)));
    validar(doc.version===1&&doc.nombre===nombre&&doc.partes.length===doc.trozos.length+1);
    const tipos=[],partes=doc.partes.map((s,i)=>{
      if(i===doc.trozos.length)return s;
      const m=/data:([-+\w./]+);base64,$/.exec(s);
      validar(m&&/^(?:image\/(?:jpeg|webp|png|svg\+xml)|video\/mp4|audio\/(?:mpeg|wav)|text\/javascript)$/.test(m[1]));
      tipos.push(m[1]);
      return s.slice(0,m.index);
    });
    const {trozos,ficheros}=doc;
    const cola=[],enCurso=new Map(),urls=new Map();
    let activas=0;
    const red=navigator.connection;
    const max=red?.saveData||/2g/.test(red?.effectiveType||'')?2:4;
    // El navegador puede desalojar del caché un archivo entre visitas. El
    // reintento evita volver a consumir una respuesta dañada del caché.
    async function bloque(meta){
      for(let n=0;n<2;n++){
        abortar(signal);
        const abort=new AbortController(),fin=()=>abort.abort();
        signal?.addEventListener('abort',fin,{once:true});
        const limite=setTimeout(fin,25000);
        try{return await leer(meta,key,abort.signal,n?'reload':'force-cache')}
        catch(err){
          if(n||signal?.aborted||navigator.onLine===false)throw err;
          await new Promise(done=>setTimeout(done,220));
        }finally{clearTimeout(limite);signal?.removeEventListener('abort',fin)}
      }
    }
    function despachar(){
      cola.sort((a,b)=>a.prioridad-b.prioridad);
      while(activas<max&&cola.length){
        const n=cola.shift();
        activas++;
        bloque(ficheros[n.idx]).then(datos=>{
          const nuevos=[];
          for(let i=0;i<trozos.length;i++){
            const [id,pos,largo]=trozos[i];
            if(id!==n.idx)continue;
            validar(Number.isInteger(pos)&&pos>=0&&Number.isInteger(largo)&&largo>0&&pos+largo<=datos.length);
            nuevos.push([i,new Blob([datos.subarray(pos,pos+largo)],{type:tipos[i]})]);
          }
          for(const [i,blob] of nuevos)urls.set(i,URL.createObjectURL(blob));
          n.ok();
        }).catch(n.ko).finally(()=>{activas--;enCurso.delete(n.idx);despachar()});
      }
    }
    async function archivo(id,prioridad=2){
      if(typeof id==='string'&&id.startsWith('blob:'))return id;
      const m=/^myr-m-(\d{1,3})$/.exec(id);
      validar(m&&trozos[+m[1]]);
      const i=+m[1],idx=trozos[i][0];
      if(urls.has(i))return urls.get(i);
      abortar(signal);
      let trabajo=enCurso.get(idx);
      if(!trabajo){
        trabajo={idx,prioridad};
        trabajo.promesa=new Promise((ok,ko)=>Object.assign(trabajo,{ok,ko}));
        enCurso.set(idx,trabajo);
        cola.push(trabajo);
      }else trabajo.prioridad=Math.min(trabajo.prioridad,prioridad);
      despachar();
      await trabajo.promesa;
      validar(urls.has(i));
      return urls.get(i);
    }
    const ids=tipos.map((_,i)=>'myr-m-'+i);
    const js=tipos.flatMap((t,i)=>t==='text/javascript'?[i]:[]);
    validar(js.length===3);
    const inicio=[js[0],js[1],tipos.indexOf('image/svg+xml')];
    await Promise.all(inicio.map(async i=>{ids[i]=await archivo(ids[i],0)}));
    const html=partes.map((p,i)=>p+(ids[i]||'')).join('');
    const soltar=()=>{for(const url of urls.values())URL.revokeObjectURL(url);urls.clear()};
    signal?.addEventListener('abort',soltar,{once:true});
    return {html,archivo,soltar};
  }
  window.MYRMedios=Object.freeze({abrir,verificar,indice,progresiva});
})();
