(() => {
  'use strict';
  // Se integra en el módulo de la tarjeta, después de construir las escenas.
  // Los identificadores nunca deben llegar al navegador como URL de origen.
  function montarGaleria(){
    const archivo=(id,prioridad)=>window.MYRSpark.archivo(id,prioridad);
    const pausadas=new Set(), pendientes=new WeakSet();
    const ahorro=!!navigator.connection?.saveData;
    const cerca=new IntersectionObserver(entradas=>{
      for(const e of entradas)if(e.isIntersecting)mostrar(e.target,2);
    },{rootMargin:ahorro?'80px 0px':'540px 0px'});

    // Solo asignar un src válido. Al fallar la descarga se conserva el espacio
    // de la foto y puede reintentarse al volver la señal o al tocar la imagen.
    function mostrar(im,prioridad,segundo=false){
      if(!im?.dataset.foto||pendientes.has(im)||im.hasAttribute('src'))return;
      pendientes.add(im);
      pausadas.delete(im);
      function fallo(){
        im.onload=im.onerror=null;
        im.style.visibility='hidden';
        im.removeAttribute('src');
        pendientes.delete(im);
        pausadas.add(im);
        if(!segundo&&navigator.onLine!==false)setTimeout(()=>mostrar(im,prioridad,true),1300);
      }
      archivo(im.dataset.foto,prioridad).then(url=>{
        im.loading='eager';
        im.decoding='async';
        im.onload=()=>{
          im.onload=im.onerror=null;
          im.style.visibility='';
          pendientes.delete(im);
          cerca.unobserve(im);
        };
        im.onerror=fallo;
        im.src=url;
      }).catch(fallo);
    }
    addEventListener('online',()=>{for(const im of [...pausadas])mostrar(im,2)});

    // Las postales se superponen en una escena fija. Su posición en pantalla
    // no dice si se están viendo, por eso se observa el cambio de escena.
    const grupo=document.querySelector('.tx.album');
    const postales=[...document.querySelectorAll('.recuerdo img[data-foto]')];
    if(grupo&&postales.length){
      const indice=GUION.findIndex(g=>g.el===grupo);
      const anterior=GUION[indice-1]?.el;
      const anticipar=()=>{
        if(grupo.classList.contains('on')){
          const i=Math.max(0,postales.findIndex(im=>im.closest('.recuerdo').classList.contains('actual')));
          mostrar(postales[i],1);
          if(!ahorro)mostrar(postales[(i+1)%postales.length],3);
        }else if(!ahorro&&anterior?.classList.contains('on'))mostrar(postales[0],2);
      };
      const cambios=new MutationObserver(anticipar);
      const clases={attributes:true,attributeFilter:['class']};
      cambios.observe(grupo,{...clases,subtree:true});
      if(anterior)cambios.observe(anterior,clases);
      anticipar();
    }else if(postales.length){
      // La versión corta incluye una sola postal en el primer tramo.
      const alMostrar=()=>postales.forEach(im=>{
        if(im.closest('.recuerdo').classList.contains('ver'))mostrar(im,1);
      });
      const cambios=new MutationObserver(alMostrar);
      postales.forEach(im=>cambios.observe(im.closest('.recuerdo'),{attributes:true,attributeFilter:['class']}));
      alMostrar();
    }

    // Cada gesto invalida la descarga anterior. Al pasar rápido entre fotos
    // una descarga lenta nunca puede reemplazar la foto actualmente elegida.
    let turno=0;
    lb.addEventListener('close',()=>{
      if(lb.open)return;
      turno++;
      lbImg.removeAttribute('src');
      lbImg.style.visibility='hidden';
    });
    async function ampliar(im,numeracion){
      const actual=++turno;
      const mini=im.getAttribute('src');
      lbImg.alt=im.alt;
      lbC.textContent=numeracion;
      if(mini){
        lbImg.src=mini;
        lbImg.style.visibility='';
      }else{
        lbImg.style.visibility='hidden';
        lbImg.removeAttribute('src');
        lbC.textContent=numeracion+' · Cargando…';
        mostrar(im,1);
      }
      try{
        const url=await archivo(im.dataset.full||im.dataset.foto,1);
        if(actual!==turno||!lb.open)return;
        if(url!==mini){
          const foto=new Image();
          foto.src=url;
          if(foto.decode)await foto.decode();
        }
        if(actual!==turno||!lb.open)return;
        lbImg.src=url;
        lbImg.style.visibility='';
        lbC.textContent=numeracion;
      }catch{
        if(actual!==turno||!lb.open)return;
        if(im.getAttribute('src')){
          lbImg.src=im.src;
          lbImg.style.visibility='';
          lbC.textContent=numeracion;
        }else lbC.textContent=numeracion+' · Revisá tu conexión y volvé a abrir la foto.';
      }
    }

    const abrirVideo=$('#verDC'),d=$('#dcv'),video=d.querySelector('video');
    const aviso=document.createElement('div');
    aviso.setAttribute('role','status');
    aviso.style.cssText='position:absolute;max-width:84%;text-align:center;color:#fffdf8';
    d.append(aviso);
    function accion(texto,fn){
      const b=document.createElement('button');
      b.type='button';
      b.style.cssText='position:static;width:auto;height:auto;min-height:46px;padding:10px 18px;margin:8px auto;font:600 16px Figtree,sans-serif;color:#fffdf8;background:#751c35;border:0;border-radius:24px;cursor:pointer';
      b.textContent=texto;
      b.onclick=fn;
      return b;
    }
    let sesion=0;
    d.addEventListener('close',()=>{if(!d.open){sesion++;aviso.replaceChildren()}});
    video.addEventListener('playing',()=>aviso.replaceChildren());
    function reproducir(){
      const id=++sesion;
      const vigente=()=>d.open&&sesion===id;
      function iniciar(url){
        if(!vigente())return;
        aviso.replaceChildren();
        if(!video.hasAttribute('src'))video.src=url;
        else video.currentTime=0;
        video.play()?.catch(()=>{
          if(vigente()&&video.paused)aviso.replaceChildren(accion('Reproducir',reproducir));
        });
      }
      if(video.hasAttribute('src')){iniciar(video.src);return}
      aviso.textContent='Cargando video…';
      archivo(video.dataset.video,1).then(iniciar).catch(()=>{
        if(vigente())aviso.replaceChildren('No se pudo cargar el video.',accion('Volver a intentar',reproducir));
      });
    }
    abrirVideo.addEventListener('click',()=>{
      d.showModal();
      trabar(true);
      const vista=abrirVideo.querySelector('img').getAttribute('src');
      if(vista)video.poster=vista;
      reproducir();
    });

    function juego(id,api){
      const destino=$('#juego'),estado=destino.querySelector('[data-msg]');
      const iniciar=async()=>{
        estado.textContent='Cargando el juego…';
        let modulo;
        try{
          const url=await archivo(id,2);
          modulo=await import(url);
        }catch{
          estado.replaceChildren('No se pudo cargar el juego.',accion('Volver a intentar',iniciar));
          return;
        }
        estado.replaceChildren();
        try{await modulo.iniciarJuego(destino,api)}
        catch{estado.textContent='No se pudo iniciar el juego en este dispositivo.'}
      };
      new IntersectionObserver((es,o)=>{
        if(es.some(e=>e.isIntersecting)){o.disconnect();iniciar()}
      },{rootMargin:ahorro?'80px 0px':'600px 0px'}).observe(destino);
    }
    function activar(){
      document.querySelectorAll('.ft img[data-foto],#verDC img[data-foto]').forEach(im=>cerca.observe(im));
    }
    return {activar,ampliar,juego};
  }

  window.MYRGaleria=(html,variante)=>{
    if(variante!=='viajes'&&variante!=='corta')return html;
    const larga=variante==='viajes';
    const posponer='style="visibility:hidden" data-foto="';
    const coleccion=larga?'coleccion':'FOTOS';
    const aplicar=(patron,texto)=>{
      const resultado=html.replace(patron,()=>texto);
      if(html===resultado)throw Error('integridad');
      html=resultado;
    };
    // Las referencias data-full y data-toma siguen disponibles para WebGL.
    html=html.replace(/<img src="(myr-m-(\d+))"(?=[^>]* loading="lazy")/g,(original,id,n)=>
      (+n>=(larga?3:4)&&+n<=(larga?30:19))?'<img '+posponer+id+'"':original);
    if(larga){
      aplicar(`<img src="'+id+'" decoding="async"`, `<img ${posponer}'+id+'" decoding="async"`);
      // Las cuatro postales de la historia avanzan en el lugar. Solo el
      // mosaico de la sección Fotos usa el visor de pantalla completa.
      aplicar('class="recuerdo" type="button" aria-label="Ampliar foto · ',
              'class="recuerdo" type="button" aria-label="Ver foto siguiente · ');
      aplicar('pointer-events:none;cursor:zoom-in}', 'pointer-events:none;cursor:pointer}');
      aplicar('.album .copias{position:absolute;', '.album .copias{cursor:pointer;touch-action:manipulation;position:absolute;');
      // La superficie fija también recibe toques durante la transición.
      // mostrar reinicia el tiempo de la postal y respeta la pausa elegida.
      aplicar(/ RECUERDOS\.forEach\(\(b,i\)=>b\.addEventListener\('click',[\s\S]*?(?= mostrar\(0,false\);)/,
        ` album.querySelector('.copias').addEventListener('click',e=>{
   if(!escena.on || (e.detail && performance.now()<ignorarHasta))return;
   mostrar(foto+1);
   if(!e.detail)RECUERDOS[foto].focus({preventScroll:true});
 });
`);
    }
    else aplicar(`src="'+fotosNuevas[nombre]+'"`, `${posponer}'+fotosNuevas[nombre]+'"`);
    aplicar('<video src="myr-m-'+(larga?32:20)+'" playsinline controls','<video data-video="myr-m-'+(larga?32:20)+'" playsinline controls');
    aplicar(/function verFoto\(i\)\{[\s\S]*?\}(?=\r?\n(?:function trabar|const tactil))/,
      'function verFoto(i){const fotos='+coleccion+';lbI=(i+fotos.length)%fotos.length;galeriaMYR.ampliar(fotos[lbI].querySelector("img"),(lbI+1)+" de "+fotos.length)}');
    aplicar(/function precargarFotos\(\)\{ FOTOS\.forEach[^\n]+/,
      'const galeriaMYR=('+montarGaleria.toString()+')();\nfunction precargarFotos(){galeriaMYR.activar()}');
    aplicar(/^\$\('#verDC'\)\.addEventListener\('click', [^\n]+/m,'');
    aplicar(/^new IntersectionObserver\(.*?import\('myr-m-\d+'\).*?iniciarJuego.*?\.observe\(\$\('#juego'\)\);/m,
      "galeriaMYR.juego('myr-m-"+(larga?53:45)+"',apiJuego);");
    return html;
  };
})();
