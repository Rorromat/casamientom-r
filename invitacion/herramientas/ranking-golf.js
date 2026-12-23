// Se inserta dentro de iniciarJuego en ambas invitaciones. Solo usa el canal del juego.
function instalarRanking(raiz, lista, api, fmt, ultima) {
  const tabla=lista.closest('.ranking');
  const mas=tabla.querySelector('#rkMas');
  const aviso=tabla.querySelector('#rkEstado');
  let limite=10,consulta=0;
  const icono=trazo=>'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+trazo+'"/></svg>';
  const flecha=icono('m9 5 7 7-7 7');
  const reloj=icono('M3.7 6v5h5 M4 11a8.5 8.5 0 1 1 1.8 6.5 M12 7v5l3 2');
  const fecha=new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function historial(p,origen){
    const modal=document.createElement('dialog');
    modal.id='rkHistorial';
    modal.setAttribute('aria-labelledby','rkTitulo');
    modal.setAttribute('data-lenis-prevent','');
    modal.innerHTML='<div class="rk-interior"><div class="rk-cab"><div><small>'+reloj+' Historial de partidas</small><h2 id="rkTitulo"></h2></div>'+
      '<button type="button" class="rk-cerrar" aria-label="Cerrar historial" autofocus>'+icono('M5 5l14 14M19 5 5 19')+'</button></div>'+
      '<div class="rk-cuerpo" tabindex="0" role="region" aria-labelledby="rkTitulo"><p role="status"></p><ol></ol></div></div>';
    const q=s=>modal.querySelector(s);
    q('h2').textContent=p.nombre;
    q('.rk-cerrar').onclick=()=>modal.close();
    modal.addEventListener('click',e=>{if(e.target===modal)modal.close()});
    modal.addEventListener('keydown',e=>e.stopPropagation());
    modal.addEventListener('close',()=>{
      document.documentElement.classList.remove('rk-abierto');
      modal.remove();
      const volver=origen.isConnected?origen:[...lista.querySelectorAll('button')].find(b=>b.dataset.puesto===origen.dataset.puesto);
      volver?.focus({preventScroll:true});
    },{once:true});
    document.body.append(modal);
    document.documentElement.classList.add('rk-abierto');
    modal.showModal();
    const estado=q('[role=status]');
    async function cargar(){
      estado.textContent='Cargando partidas…';
      try{
        const rondas=await api.leer(10,{nombre:p.nombre,jugador:p.jugador});
        if(!modal.open)return;
        if(!rondas.length){estado.textContent='Todavía no hay partidas para mostrar.';return}
        const mejor=rondas[0];
        estado.textContent=rondas.length===1?'1 partida':rondas.length+' partidas · De la más reciente a la más antigua';
        const contenido=document.createDocumentFragment();
        for(const v of rondas.sort((a,b)=>b.creado-a.creado)){
          const li=document.createElement('li');
          if(v===mejor)li.className='rk-mejor';
          const dia=document.createElement('time');
          dia.dateTime=new Date(v.creado).toISOString();
          dia.textContent=fecha.format(v.creado);
          const golpes=document.createElement('small');
          golpes.textContent=fmt(v.golpes)+' golpes';
          const puntos=document.createElement('strong');
          puntos.innerHTML=fmt(v.puntos)+' <small>pts</small>';
          const detalle=document.createElement('div');
          detalle.append(dia,golpes);
          const marca=document.createElement('div');
          marca.append(puntos);
          if(v===mejor){
            const sello=document.createElement('small');
            sello.textContent='Mejor partida';
            marca.append(sello);
          }
          li.append(detalle,marca);
          contenido.append(li);
        }
        q('ol').replaceChildren(contenido);
      }catch{
        if(!modal.open)return;
        estado.textContent='No pudimos cargar las partidas. ';
        const boton=document.createElement('button');
        boton.type='button';boton.textContent='Reintentar';boton.onclick=cargar;
        estado.append(boton);
      }
    }
    cargar();
  }

  function fila(p,i){
    const li=document.createElement('li');
    const boton=document.createElement('button');
    boton.type='button';
    boton.className='rk-fila';
    boton.dataset.puesto=i+1;
    boton.setAttribute('aria-haspopup','dialog');
    const mia=esPropia(p,ultima());
    if(mia)li.classList.add('rk-propia');
    boton.innerHTML='<b class="rk-puesto">'+(i+1)+'</b><span class="rk-datos"><span class="rk-nombre"></span>'+
      '<small>'+(mia?'<strong>Vos · </strong>':'')+fmt(p.golpes)+' golpes</small></span>'+
      '<span class="rk-puntos">'+fmt(p.puntos)+' <small>pts</small></span>'+flecha;
    boton.querySelector('.rk-nombre').textContent=p.nombre;
    boton.setAttribute('aria-label','Puesto '+(i+1)+', '+p.nombre+(mia?', tu mejor partida':'')+', '+fmt(p.puntos)+' puntos en '+fmt(p.golpes)+' golpes. Ver historial');
    boton.onclick=()=>historial(p,boton);
    li.append(boton);
    return li;
  }
  function esPropia(p,registro){
    return p.propio||(!p.jugador&&registro&&p.nombre===registro.nombre);
  }
  async function mostrar(ampliar=false){
    const turno=++consulta;
    const hasta=limite+(ampliar?10:0);
    const seguir=ampliar&&document.activeElement===mas;
    mas.disabled=true;
    aviso.textContent=ampliar?'Cargando más jugadores…':lista.childElementCount?'':'Cargando ranking…';
    lista.setAttribute('aria-busy','true');
    try{
      const r=await api.leer(hasta+1);
      if(turno!==consulta)return null;
      const visibles=r.slice(0,hasta);
      lista.replaceChildren(...visibles.map(fila));
      aviso.textContent=r.length?'':'Todavía no hay partidas. ¡Estrená el ranking!';
      mas.hidden=r.length<=hasta;
      mas.textContent='Ver más jugadores';
      mas.onclick=()=>mostrar(true);
      if(seguir)lista.children[limite]?.querySelector('button')?.focus({preventScroll:true});
      limite=hasta;
      return visibles;
    }catch{
      if(turno!==consulta)return null;
      aviso.textContent='No pudimos actualizar el ranking.';
      mas.hidden=false;
      mas.textContent='Volver a intentar';
      mas.onclick=()=>mostrar(ampliar);
      return null;
    }finally{
      if(turno===consulta){
        lista.removeAttribute('aria-busy');
        mas.disabled=false;
      }
    }
  }
  document.addEventListener('myr:golf-recuperado',()=>mostrar());
  return {mostrar,esPropia};
}
