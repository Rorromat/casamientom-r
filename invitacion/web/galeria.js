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

    // El álbum de la historia y el mosaico son independientes. Cada miniatura
    // del mosaico tiene su propio segmento y se abre en su posición original.
    const progreso=document.createElement('div'),cabecera=document.createElement('div');
    progreso.className='lb-progreso';
    progreso.setAttribute('aria-hidden','true');
    const segmentos=FOTOS.map(()=>progreso.appendChild(document.createElement('span')));
    cabecera.className='lb-encabezado';
    cabecera.innerHTML='<span>Mili <i>&amp;</i> Rorro</span>';
    lbC.setAttribute('aria-live','polite');
    lbC.setAttribute('aria-atomic','true');
    cabecera.append(lbC);
    const mensaje=document.createElement('div');
    mensaje.className='lb-aviso';
    mensaje.setAttribute('role','status');
    lb.append(progreso,cabecera,mensaje);
    lbImg.draggable=false;
    for(const [selector,trazo] of [['.lb-x','M5 5l14 14M19 5L5 19'],['.lb-p','M15 5l-7 7 7 7'],['.lb-n','M9 5l7 7-7 7']]){
      lb.querySelector(selector).innerHTML='<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+trazo+'"/></svg>';
    }

    // Usar un solo gesto por foto. Si el navegador sintetiza un clic después
    // del deslizamiento, se descarta hasta que empiece un gesto nuevo.
    let dedo=null,deslizado=false;
    const conZoom=()=>window.visualViewport?.scale>1.02;
    function tocar(x){
      const r=lb.getBoundingClientRect();
      verFoto(lbI+(x<r.left+r.width/2?-1:1));
    }
    lb.addEventListener('pointerdown',()=>{deslizado=false});
    lb.addEventListener('touchstart',e=>{
      deslizado=false;
      dedo=e.touches.length===1?e.touches[0]:null;
    },{passive:true});
    lb.addEventListener('touchcancel',()=>{dedo=null},{passive:true});
    lb.addEventListener('touchend',e=>{
      const inicio=dedo;
      dedo=null;
      if(!inicio||e.touches.length||conZoom())return;
      const dx=e.changedTouches[0].clientX-inicio.clientX;
      const dy=e.changedTouches[0].clientY-inicio.clientY;
      // Algunos navegadores omiten el clic inmediatamente después de un
      // swipe. Resolver el toque al levantar el dedo y cancelar su clic nativo.
      if(Math.hypot(dx,dy)<12&&e.cancelable){
        e.preventDefault();
        const boton=e.target.closest('button');
        if(boton)boton.click();
        else if(!e.target.closest('.lb-progreso'))tocar(inicio.clientX);
        return;
      }
      if(e.target.closest('.lb-x')||Math.abs(dx)<=Math.max(42,Math.abs(dy)*1.3))return;
      deslizado=true;
      if(e.cancelable)e.preventDefault();
      verFoto(lbI+(dx<0?1:-1));
    },{passive:false});
    lb.addEventListener('click',e=>{
      if(deslizado&&e.detail){e.stopPropagation();return}
      if(e.target.closest('button,.lb-progreso')||conZoom())return;
      tocar(e.clientX);
    },true);
    lb.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      e.preventDefault();
      verFoto(lbI+(e.key==='ArrowRight'?1:-1));
    });

    // Una descarga lenta nunca puede reemplazar una foto elegida después.
    let turno=0,origen=null;
    lb.addEventListener('close',()=>{
      if(lb.open)return;
      turno++;
      dedo=null;
      deslizado=false;
      lbImg.removeAttribute('src');
      lbImg.style.visibility='hidden';
      lb.style.removeProperty('--fondo-foto');
      origen?.focus({preventScroll:true});
      origen=null;
    });
    async function ampliar(indice){
      const actual=++turno;
      if(!lb.open)origen=FOTOS[indice];
      const im=FOTOS[indice].querySelector('img'),mini=im.getAttribute('src');
      segmentos.forEach((s,i)=>{
        s.classList.toggle('vista',i<indice);
        if(i===indice)s.setAttribute('aria-current','true');
        else s.removeAttribute('aria-current');
      });
      lbC.textContent=(indice+1)+' de '+segmentos.length;
      lbImg.alt=im.alt;
      const presentar=url=>{
        if(lbImg.getAttribute('src')!==url)lbImg.src=url;
        lbImg.style.visibility='';
        lb.style.setProperty('--fondo-foto','url("'+(mini||url)+'")');
        mensaje.textContent='';
      };
      if(mini)presentar(mini);
      else{
        lbImg.style.visibility='hidden';
        lbImg.removeAttribute('src');
        lb.style.removeProperty('--fondo-foto');
        mensaje.textContent='Cargando…';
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
        presentar(url);
        if(!ahorro){
          mostrar(FOTOS[(indice+1)%FOTOS.length].querySelector('img'),3);
          mostrar(FOTOS[(indice+FOTOS.length-1)%FOTOS.length].querySelector('img'),3);
        }
      }catch{
        if(actual!==turno||!lb.open)return;
        if(im.getAttribute('src'))presentar(im.src);
        else mensaje.textContent='Revisá tu conexión y volvé a abrir la foto.';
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
        try{await modulo.iniciarJuego(destino,{...api,perfil:await api.perfil})}
        catch{estado.textContent='No se pudo iniciar el juego en este dispositivo.';return}
        const acciones=document.createElement('div');
        acciones.className='jf-acciones';
        const cancha=destino.querySelector('.cancha');
        cancha.prepend(acciones);
        // La guía y el modo ampliado son independientes. Cada intento usa
        // otro fragmento para que import() no reutilice un fallo anterior.
        function control(ruta,montar){
          let intento=0,reloj,enCurso=false;
          async function cargar(){
            if(enCurso)return;
            clearTimeout(reloj);
            enCurso=true;
            try{
              const modulo=await import(ruta+(intento?'#reintento-'+intento:''));
              montar(modulo);
              removeEventListener('online',cargar);
            }catch{
              if(++intento<=3)reloj=setTimeout(cargar,1000*intento);
            }finally{enCurso=false}
          }
          addEventListener('online',cargar);
          cargar();
        }
        control('/pantalla-golf.js',m=>m.instalarPantalla(destino));
        control('/guia-golf.js',()=>window.MYRGuiaGolf(destino));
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

  // Visor del mosaico. La foto completa va sobre una copia difusa de la
  // miniatura, sin recortar los bordes ni hacer otra petición de red.
  const estiloVisor=`<style id="myr-visor">
    #juego .jf-acciones{display:flex;align-items:center;justify-content:space-between;gap:4px;margin:-5px 0 10px;border-bottom:1px solid #23386728}
    #juego .jf-acciones:empty,#juego .cancha:has(.fin:not([hidden])) .jf-acciones{display:none}
    #juego canvas:focus-visible{outline:3px solid #ad7024;outline-offset:2px}
    #lb[open]{
      --arriba:max(12px,env(safe-area-inset-top,0px));
      --izq:max(14px,env(safe-area-inset-left,0px));
      --der:max(14px,env(safe-area-inset-right,0px));
      --abajo:max(12px,env(safe-area-inset-bottom,0px));
      position:fixed;inset:0;margin:0;width:100%;height:100vh;height:100dvh;
      box-sizing:border-box;display:grid;grid-template: minmax(0,1fr) / minmax(0,1fr);
      padding:calc(var(--arriba) + 61px) 0 var(--abajo);isolation:isolate;
      overflow:hidden;overscroll-behavior:contain;touch-action:pan-y pinch-zoom;
      user-select:none;-webkit-user-select:none;background:#0a1120;color:#fffbf2
    }
    #lb[open]::before,#lb[open]::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
    #lb[open]::before{
      background:var(--fondo-foto,none) center / cover no-repeat;
      inset:-45px;filter:blur(28px);opacity:.54
    }
    #lb[open]::after{background:linear-gradient(180deg,#060b18c9,transparent 27%,transparent 72%,#060b1866)}
    #lb[open] img{
      display:block;object-fit:contain;max-width:100%;max-height:100%;width:100%;height:100%;
      min-width:0;min-height:0;border-radius:0;box-shadow:none;-webkit-touch-callout:none;cursor:pointer
    }
    #lb .lb-progreso{
      position:absolute;top:var(--arriba);left:var(--izq);right:var(--der);
      display:flex;align-items:center;gap:clamp(3px,.75vw,6px);height:4px
    }
    #lb .lb-progreso span{height:3px;border-radius:3px;flex:1;background:#fff9ed52}
    #lb .lb-progreso .vista{background:#fff9ede6}
    #lb .lb-progreso [aria-current=true]{flex:1.7;height:4px;background:#ffda91;box-shadow:0 0 8px #ffda9155}
    #lb .lb-encabezado{
      position:absolute;top:calc(var(--arriba) + 10px);left:calc(var(--izq) + 3px);
      display:flex;align-items:center;gap:12px;height:44px;pointer-events:none;
      font:italic 500 clamp(19px,4vw,23px)/1.2 Lora,Georgia,serif;color:#fffaf0
    }
    #lb .lb-encabezado i{color:#ffda91}
    #lb .lb-encabezado .lb-c{
      position:static;display:flex;align-items:center;gap:12px;letter-spacing:.035em;
      font:500 13px/1.2 Figtree,sans-serif;font-variant-numeric:tabular-nums;color:#fffbf2e6
    }
    #lb .lb-c::before{content:"";width:3px;height:3px;border-radius:50%;background:currentColor}
    #lb[open] button{
      display:grid;place-items:center;position:absolute;width:46px;height:46px;
      padding:0;margin:0;border:0;background:transparent;color:inherit;
      touch-action:pan-y pinch-zoom;outline-offset:1px;-webkit-tap-highlight-color:transparent
    }
    #lb[open] button svg{display:block;pointer-events:none;filter:drop-shadow(0 1px 3px #0008)}
    #lb[open] .lb-x{top:calc(var(--arriba) + 9px);right:calc(var(--der) - 7px)}
    #lb[open] .lb-p,#lb[open] .lb-n{top:calc(50% - 23px);bottom:auto;background:#09122361;border:1px solid #ffffff38}
    #lb[open] .lb-p{left:var(--izq)}
    #lb[open] .lb-n{right:var(--der)}
    #lb[open] button:focus-visible{outline:2px solid #ffda91}
    #lb[open] button:active{background:#fff3}
    #lb .lb-aviso{position:absolute;top:50%;left:10%;right:10%;text-align:center;font:500 16px Figtree,sans-serif;pointer-events:none}
    @media (hover:hover){#lb[open] button:hover{background:#fff3}}
    @media (pointer:coarse),(max-width:660px){
      #lb[open] .lb-p,#lb[open] .lb-n{background:none;border:0}
      #lb[open] .lb-p{left:calc(var(--izq) - 12px)}
      #lb[open] .lb-n{right:calc(var(--der) - 12px)}
      #lb[open] .lb-p svg,#lb[open] .lb-n svg{width:20px;opacity:.8}
    }
    @media (prefers-reduced-motion:no-preference) and (pointer:coarse){
      #lb[open] :is(.lb-p,.lb-n):not(:focus-visible):not(:active) svg{animation:ocultarFlechas 2.4s both}
      @keyframes ocultarFlechas{0%,65%{opacity:.86}100%{opacity:0}}
    }
    @media (max-height:500px) and (orientation:landscape){
      #lb[open]{padding:calc(var(--arriba) + 10px) calc(var(--der) + 38px) var(--abajo) calc(var(--izq) + 38px)}
      #lb .lb-encabezado>span:first-child,#lb .lb-c::before{display:none}
      #lb .lb-encabezado .lb-c{font-size:12px;text-shadow:0 1px 3px #000}
    }
  </style>`;

  window.MYRGaleria=(html,variante)=>{
    if(variante!=='viajes'&&variante!=='corta')return html;
    const larga=variante==='viajes';
    const posponer='style="visibility:hidden" data-foto="';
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
    aplicar('<dialog id="lb"',estiloVisor+'<dialog id="lb"');
    // Ambos relatos comparten el mismo visor. El video conserva su gesto
    // de cerrar al tocar el fondo, mientras que en las fotos se navega.
    aplicar('if (e.target === d) d.close();','if (d!==lb && e.target===d) d.close();');
    aplicar(/let (?:gestoFoto|tx0) = null;\s*lb\.addEventListener\('touchstart'[\s\S]*?(?=\/\* fotos: se bajan)/,'');
    aplicar(/function verFoto\(i\)\{[\s\S]*?\}(?=\r?\n(?:function trabar|const tactil))/,
      'function verFoto(i){lbI=(i+FOTOS.length)%FOTOS.length;galeriaMYR.ampliar(lbI)}');
    aplicar(/function precargarFotos\(\)\{ FOTOS\.forEach[^\n]+/,
      'const galeriaMYR=('+montarGaleria.toString()+')();\nfunction precargarFotos(){galeriaMYR.activar()}');
    aplicar(/^\$\('#verDC'\)\.addEventListener\('click', [^\n]+/m,'');
    aplicar(/^new IntersectionObserver\(.*?import\('myr-m-\d+'\).*?iniciarJuego.*?\.observe\(\$\('#juego'\)\);/m,
      "galeriaMYR.juego('myr-m-"+(larga?53:45)+"',apiJuego);");
    return html;
  };
})();
