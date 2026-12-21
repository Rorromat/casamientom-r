(() => {
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
ok:'M4 12l5 5L20 6',no:'M6 6l12 12M6 18L18 6',wait:'M12 7v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',users:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7m1 4q4 0 4 6',cocina:'M3 3v5q0 3 4 3t4-3V3M7 3v18M20 21V3q-5 3-5 11h5',music:'M9 18V5l12-2v13M9 18a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M21 16a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M9 9l12-2',mail:'M3 5h18v14H3zM3 6l9 7 9-7',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',down:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',send:'m3 10 18-7-7 18-3-8-8-3zm8 3L21 3',undo:'M3 4v6h6M4 10a9 9 0 1 1 1 8'};
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const main=$('#main'),dialog=$('#detail');
const statuses={yes:'Asiste',no:'No asiste',wait:'Pendiente'};
const appURL='https://myrcasamiento.netlify.app/';
const appLink='<a class="org-link" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="'+appURL+'">Abrir organizador <span aria-hidden="true">↗</span></a>';
const pill=s=>'<span class="status '+s+'">'+icon(s==='yes'?'ok':s)+statuses[s]+'</span>';
const normalized=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const special=r=>r?.asiste && !r.restricciones.includes('Ninguna');
const diet=r=>!r?.asiste?'—':r.restricciones.map(d=>d==='Otra'?r.dietaOtra:d==='Ninguna'?'Sin restricciones':d).join(' · ');
const dt=new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const fecha=x=>!x||isNaN(+new Date(x))?'—':dt.format(new Date(x));
const errors={
 llave_invalida:'La llave guardada no coincide con esta publicación. Usá el paquete original antes de crear o abrir enlaces.',
 sin_acceso:'Ingresá con una cuenta autorizada para ver el panel.',
 conflicto:'Hay una versión más reciente. Actualizá el panel y revisala antes de volver a guardar.',
 invalida:'Revisá los campos. Hay datos que no se pueden guardar.',
 duplicado:'Esa persona ya tiene otra respuesta vinculada. Actualizá la lista antes de continuar.',
 temporal:'No pudimos verificar la operación. Revisá la conexión y actualizá la lista antes de repetirla.',
 cerrada:'Las confirmaciones están cerradas.',
 enlace:'Revisá el código de la invitación y el estado del enlace.',
 intento_reutilizado:'Se usó el mismo intento para datos distintos. Actualizá el panel y revisá la ficha.'
};
const explain=e=>Object.hasOwn(errors,e?.message)?errors[e.message]:errors.temporal;
const api=async data=>{
 const a=await window.MYR.api(data);
 if(!a?.ok)throw new Error(a?.error||'temporal');
 return a;
};
const perPage=40;
let page=0,actualizado=null,people=[],data=null,tab='review',filter='all',search='',busy=false,noticeTimer;
let guests=[],byId=new Map(),assigned=new Map();
function notice(text,problem=false){
 const area=$('#notice');
 clearTimeout(noticeTimer);
 area.textContent=text;area.className='wrap message '+(problem?'bad':'good');area.hidden=!text;
 if(!problem)noticeTimer=setTimeout(()=>area.hidden=true,6000);
}
function wipe(){
 page=0;people=[];data=null;filter='all';tab='review';search='';
 guests=[];byId.clear();assigned.clear();$('#mode').hidden=true;
 if(dialog.open)dialog.close();
 dialog.innerHTML='';main.innerHTML='';$('#tools').hidden=true;
 notice('');
}
function login(message=''){
 wipe();
 main.innerHTML='<section id="lock" class="card stack"><div class="eyebrow">Panel privado</div><h1>Confirmaciones</h1>'+
 '<p class="small">El panel está reservado para Mili y Rorro.</p>'+
 (message?'<p class="small err" role="alert">'+esc(message)+'</p>':'')+
 '<button class="btn primary" id="login">Ingresar con Google</button><button class="btn subtle" id="retryLogin">Volver a verificar</button></section>';
 $('#login').onclick=()=>run($('#login'),async()=>{
   try{await window.MYR.login()}catch(e){login(e.message==='sin_acceso'?errors.sin_acceso:'No se pudo iniciar la sesión. Revisá tu cuenta y probá de nuevo.');return}
   await reload()
 });
 $('#retryLogin').onclick=()=>run($('#retryLogin'),reload);
}
function opError(text){
 const el=$('#op-error');
 if(!el)return notice(text,true);
 el.textContent=text;el.hidden=false;el.scrollIntoView({block:'nearest'});
}
async function run(button,task){
 if(busy)return;
 busy=true;
 if(button){button.disabled=true;button.setAttribute('aria-busy','true')}
 if($('#op-error'))$('#op-error').hidden=true;
 try{await task()}
 catch(e){
   if(e.message==='sin_acceso')login(errors.sin_acceso);
   else if(dialog.open)opError(explain(e));
   else if(!data)login('No pudimos consultar el panel. Volvé a verificar la conexión.');
   else notice(explain(e),true)
 }finally{
   busy=false;
   if(button && button.isConnected){button.disabled=false;button.removeAttribute('aria-busy')}
 }
}
function setup(){
 wipe();
 $('#tools').hidden=false;
 main.innerHTML='<section id="setup" class="card pad stack"><div class="eyebrow">Bienvenidos · Configuración inicial</div>'+
  '<h1>Activar el cifrado</h1><p>Por única vez, seleccioná el archivo <code>privado/llave.txt</code> del paquete de la invitación. Así quedará asociado el cifrado de las respuestas a este proyecto.</p>'+
  '<form class="stack" id="init-form" autocomplete="off"><label class="field">Archivo de la llave privada<input type="file" id="llave" required accept=".txt,text/plain"></label>'+
  '<p class="message">Guardá una copia de ese archivo en un lugar seguro. No lo compartas con los invitados ni lo subas a la carpeta pública.</p>'+
  '<button type="submit" class="btn primary" id="inicializar">Activar cifrado y abrir el panel</button>'+
  '<p id="init-status" role="status" hidden></p></form></section>';
 const form=$('#init-form'),field=$('#llave'),status=$('#init-status');
 const say=(msg,bad=true)=>{status.hidden=false;status.className=bad?'message bad':'message';status.textContent=msg};
 field.onchange=()=>{status.hidden=true};
 form.onsubmit=e=>{
   e.preventDefault();
   if(busy)return;
   run($('#inicializar'),async()=>{
     const file=field.files[0];
     field.value='';
     if(!file||!file.size||file.size>65536||!/\.txt$/i.test(file.name))return say('Elegí el archivo llave.txt incluido en la carpeta privado.');
     field.disabled=true;
     say('Verificando la llave del proyecto…',false);
     try{
       await api({accion:'inicializar',llave:(await file.text()).trim()});
     }catch(err){
       if(err.message==='sin_acceso')throw err;
       if(['invalida','llave','llave_invalida'].includes(err.message))return say('No se pudo validar la llave. Revisá que sea la del paquete de este proyecto y volvé a seleccionarla.');
       return say('No pudimos confirmar la activación. Tocá Actualizar para verificar el estado antes de volver a intentarlo.');
     }finally{field.disabled=false}
     try{
       await reload();
       if(data)notice('Cifrado activado. Ya podés administrar las invitaciones.')
     }catch(err){
       if(err.message==='sin_acceso')throw err;
       say('Se activó el cifrado. Tocá Actualizar para volver a consultar la lista.')
     }
   })
 }
}

const roster=()=>!!data?.organizador;
const appId=p=>p.vinculo?.appId;
const guest=p=>byId.get(appId(p));
const written=p=>p.respuesta.nombre||p.nombre;
const vote=p=>p.respuesta.asiste?'yes':'no';
// El vínculo reserva el lugar incluso si corrigieron la respuesta. Solo cuenta si el servidor lo validó.
const current=p=>!!p && p.vinculo?.vigente===true && !!guest(p) && assigned.get(appId(p))===p;
const finalState=g=>{
 const p=assigned.get(g.id);
 return current(p)?vote(p):'wait'
};
const matchText=(value,q)=>normalized(q).split(' ').every(word=>value.includes(word));
const guestText=g=>g?[g.nombre,g.grupo,g.origen,g.id].join(' '):'';
const group=g=>[g.grupo,g.origen].filter(Boolean).join(' · ');
const info=g=>esc([group(g),g.id].filter(Boolean).join(' · '));
const stage=p=>!roster()?'Ensayo':current(p)?'Vinculada':p.vinculo?'Revisar vínculo':'Sin vincular';
async function reload(){
 const next=await api({accion:'listar'});
 if(next.inicializado===false){setup();return false}
 if(!Array.isArray(next.personas)||next.organizador&&!Array.isArray(next.organizador.invitados))throw new Error('temporal');
 const before=roster();
 data=next;
 people=next.personas.filter(p=>typeof p.respuesta?.asiste==='boolean')
  .sort((a,b)=>Date.parse(b.guardado)-Date.parse(a.guardado));
 guests=(next.organizador?.invitados||[]).slice().sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
 byId=new Map(guests.map(g=>[g.id,g]));
 assigned=new Map();
 for(const p of people){
   if(!p.vinculo)continue;
   const id=appId(p);
   assigned.set(id,assigned.has(id)?null:p)
 }
 if((!roster()&&!['all','mensajes'].includes(tab))||before!==roster()){
   tab=roster()?'review':'all';filter='all';page=0;search=''
 }
 actualizado=new Date();
 $('#tools').hidden=false;$('#mode').hidden=false;
 $('#mode').textContent=roster()?'Acceso privado':'Ensayo privado';
 notice('');panel();return true
}

const tabs={
 review:['Por revisar','wait','Vinculá cada respuesta con la persona de la lista original. Si alguien corrige su respuesta, vuelve acá para que la revisen.'],
 all:['Respuestas','mail','Todas las respuestas recibidas, incluidas las que todavía no tienen vínculo. Tocá el nombre para ver el detalle y el historial.'],
 roster:['Lista original','users','El nombre y el grupo vienen del organizador. Solo las respuestas vinculadas y vigentes definen la asistencia.'],
 cocina:['Cocina','cocina','Menús especiales e indicaciones de quienes confirmaron que vienen y ya tienen un vínculo vigente.'],
 dj:['DJ','music','Pedidos de quienes confirmaron que vienen y ya tienen un vínculo vigente. Cada tema cuenta una vez por persona.'],
 mensajes:['Mensajes','mail','Todos los mensajes, incluidos los que todavía no tienen vínculo. Tocá el nombre para ver la respuesta.']
};
const rosterFilters={all:'Toda la lista',wait:'Pendientes',verbal:'De palabra',yes:'Asisten',no:'No asisten'};
function filters(){
 if(tab==='roster')return rosterFilters;
 if(tab==='cocina'||tab==='dj')return null;
 const options={all:'Todas',yes:'Respondieron que sí',no:'Respondieron que no'};
 if(roster()&&tab!=='review')Object.assign(options,{linked:'Vinculadas',pending:'Por revisar'});
 return options
}
function summary(){
 const total=guests.length;
 const yes=guests.filter(g=>finalState(g)==='yes').length;
 const no=guests.filter(g=>finalState(g)==='no').length;
 const waiting=total-yes-no;
 const pending=people.filter(p=>!current(p)).length;
 const metric=(id,key,i,label,n,detail)=>'<button data-filter="'+key+'"><span class="name '+key+'">'+icon(i)+label+'</span><span class="num" id="'+id+'">'+n+'</span><small>'+detail+'</small></button>';
 return '<div class="summary">'+metric('countYes','yes','ok','Asisten',yes,'Sí definitivo')+
   metric('countNo','no','no','No asisten',no,'No definitivo')+
   metric('countWaiting','wait','users','Pendientes',waiting,'De '+total+' en la lista')+
   metric('countReview','review','wait','Por revisar',pending,'De '+people.length+(people.length===1?' respuesta':' respuestas'))+'</div>'
}
function panel(){
 const ended=Date.now()>=Date.parse(data.cierre),on=!!data.abierta && !ended;
 const status=ended?'Plazo finalizado':on?'Confirmaciones abiertas':'Confirmaciones en pausa';
 const verbal=guests.filter(g=>g.dePalabra).length;
 const skipped=data.organizador?.omitidos;
 const options=filters();
 const available=roster()?Object.keys(tabs):['all','mensajes'];
 main.innerHTML='<div class="hero"><div><div class="eyebrow">'+(roster()?'Panel de los novios':'Ensayo sin lista de invitados')+'</div>'+
   '<h1>'+(roster()?'¿Quién viene?':'Respuestas de prueba')+'</h1>'+
   '<p>'+(roster()?'Solo cuentan las respuestas que ustedes vinculan a la lista original. Las confirmaciones de palabra quedan como referencia.':'Este espacio está separado del casamiento. Acá pueden probar la tarjeta y revisar lo que llegó.')+'</p></div>'+
   '<div class="actions"><button id="share" class="btn primary">'+icon('send')+'Enlace para todos</button>'+
   '<button id="backup" class="btn">'+icon('down')+'Descargar respaldo</button></div></div>'+
   '<section class="card" aria-label="Asistencia definitiva">'+(roster()?summary():'')+
   '<div class="spread" id="summary-status"><div><b class="'+(on?'yes':'wait')+'">'+status+'</b><small> · Cierre el '+esc(fecha(data.cierre))+' (Argentina)</small></div>'+
   (!ended?'<button id="control" class="btn">'+(on?'Pausar confirmaciones':'Abrir confirmaciones')+'</button>':'')+'</div></section>'+
   '<div id="fresh" class="spread"><small>Última consulta · '+esc(fecha(actualizado))+' (Argentina). Tocá <b>Actualizar</b> para ver cambios.</small>'+
   (roster()?appLink:'')+'</div>'+
   (skipped?'<p class="message bad">Hay '+esc(skipped)+' registros omitidos en la lista. Revisá sus datos en el organizador.</p>':'')+
   '<section class="card list"><div class="tabs" aria-label="Vistas">'+available.map(key=>'<button data-tab="'+key+'" class="'+(key===tab?'active':'')+'" aria-pressed="'+(key===tab)+'">'+icon(tabs[key][1])+tabs[key][0]+'</button>').join('')+'</div>'+
   '<div class="explain"><p class="small">'+(roster()?tabs[tab][2]:'Tocá un nombre para ver la respuesta de prueba y su historial.')+'</p>'+
   (tab==='roster'?'<button data-filter="verbal" class="org-filter"><b id="countVerbal">'+verbal+'</b> de palabra</button>':'')+'</div>'+
   '<div class="filters"><label class="find">'+icon('search')+'<input id="search" type="search" autocomplete="off" aria-label="Buscar en esta vista" placeholder="'+(tab==='dj'?'Buscar tema o artista…':'Buscar nombre o dato…')+'" value="'+esc(search)+'"></label>'+
   (options?'<select id="state" aria-label="Filtrar">'+Object.entries(options).map(([val,label])=>'<option value="'+val+'"'+(filter===val?' selected':'')+'>'+label+'</option>').join('')+'</select>':'')+
   '<button class="btn" id="export">'+icon('down')+'Descargar CSV</button></div><div id="table"></div></section>'+
   '<p class="small" id="count" role="status"></p>';
 $('#search').oninput=e=>{search=e.target.value;page=0;table()};
 if($('#state'))$('#state').onchange=e=>{filter=e.target.value;page=0;table()};
 $('#share').onclick=e=>run(e.currentTarget,share);
 $('#export').onclick=e=>run(e.currentTarget,async()=>{
    const view=tab;
    if(!await reload()||view!==tab)return;
    const {csvHeads,lines}=rows();
    if(!lines.length)return notice('Ya no hay filas para este filtro.');
    csv(tab,[csvHeads,...lines.map(row=>row.data)]);
    notice('CSV actualizado con todas las filas del filtro.')
 });
 $('#backup').onclick=e=>run(e.currentTarget,async()=>{
    const r=await api({accion:'respaldo'});
    const raw=JSON.stringify(r,(k,v)=>/^(token|enlaceHash|huella|clave|llave|password|accessToken)$/i.test(k)?undefined:v,2);
    saveFile('Respaldo.json',raw,'application/json');
    notice('Respaldo privado preparado. Guardalo en un lugar seguro.')
 });
 if($('#control'))$('#control').onclick=e=>{
   if(!confirm(on?'¿Pausar las confirmaciones para todos? Las respuestas anteriores se van a conservar.':'¿Abrir la recepción de respuestas para todos hasta el cierre?'))return;
   run(e.currentTarget,async()=>{
      await api({accion:'control',abierta:!on});data.abierta=!on;panel();
      notice(on?'Pausaste las confirmaciones. Acordate de descargar un respaldo.':'Las confirmaciones están abiertas.')
   })
 };
 table()
}


function label(name,p,extra=''){
 const initials=esc(name.split(/\s+/).slice(0,2).map(t=>Array.from(t)[0]).join(''));
 return '<div class="by"><span aria-hidden="true">'+initials+'</span><div>'+
  (p?'<button data-person="'+esc(p.id)+'">'+esc(name)+'</button>':'<b>'+esc(name)+'</b>')+
  (extra?'<small>'+extra+'</small>':'')+'</div></div>'
}
const receipt=p=>'<div><span class="mono">'+esc(p.recibo)+'</span><small>'+esc(fecha(p.guardado))+'</small></div>';
const linkButton=p=>'<button class="btn match" data-link="'+esc(p.id)+'">'+(p.vinculo?'Revisar':'Vincular')+'</button>';
function rows(){
 const lines=[],songs=new Map();
 const heads={
   roster:['Nombre original','Grupo y origen','De palabra','Asistencia final','Respondió como'],
   cocina:['Nombre original','Restricciones o indicaciones'],
   dj:['Tema y artista','Pedidos'],
   mensajes:['Nombre escrito','Mensaje','Estado'],
   review:['Nombre escrito','Respuesta','Recibo y fecha','Revisión'],
   all:['Nombre escrito','Respuesta','Recibo y fecha','Lista original']
 }[tab];
 if(!roster())heads.pop();
 const csvHeads={
   roster:['Nombre original','ID en la app','Grupo','Origen','De palabra','Asistencia final','Nombre escrito','Estado de vínculo','Recibo','Fecha y hora (Argentina)'],
   mensajes:['Nombre escrito','Mensaje','Estado','Nombre original','Recibo','Fecha y hora (Argentina)'],
   cocina:heads,dj:heads
 }[tab]||['Nombre escrito','Respuesta recibida','Estado','Nombre original','ID en la app','Asistencia final','Menú','Canciones','Mensaje','Recibo','Versión','Fecha y hora (Argentina)','ID de respuesta'];
 if(tab==='roster'){
   for(const g of guests){
     const p=assigned.get(g.id),state=finalState(g);
     if(filter==='verbal'?!g.dePalabra:filter!=='all'&&filter!==state)continue;
     if(!matchText(normalized([guestText(g),p&&written(p),p?.recibo].join(' ')),search))continue;
     const verbal=g.dePalabra?'Sí':'';
     lines.push({
      data:[g.nombre,g.id,g.grupo,g.origen,verbal,state==='wait'?'Pendiente':statuses[state],p&&written(p),p&&stage(p),p?.recibo,p&&fecha(p.guardado)],
      view:[label(g.nombre,p,esc(g.id)),esc(group(g)||'—'),verbal?'<span class="verbal">De palabra</span>':'—',pill(state),
       p?'<div>'+esc(written(p))+(current(p)?'':'<small class="warn">Revisar vínculo</small>')+'</div>':'—']
     })
   }
   return {heads,csvHeads,lines}
 }
 for(const p of people){
   const r=p.respuesta,g=guest(p),name=written(p),done=current(p);
   if(tab==='review'&&done)continue;
   if(['cocina','dj'].includes(tab)&&(!done||!r.asiste))continue;
   if(tab==='dj'){
     const seen=new Set();
     for(const title of r.canciones){
       const k=normalized(title);if(seen.has(k)||!matchText(k,search))continue;
       seen.add(k);
       const entry=songs.get(k)||[title,0];entry[1]++;songs.set(k,entry)
     }
     continue
   }
   if(filter==='linked'?!done:filter==='pending'?done:filter!=='all'&&vote(p)!==filter)continue;
   if(!matchText(normalized([name,guestText(g),p.recibo,tab==='mensajes'?r.mensaje:'',tab==='cocina'?diet(r):''].join(' ')),search))continue;
   if(tab==='cocina'){
     if(special(r))lines.push({data:[g.nombre,diet(r)],view:[label(g.nombre,p),esc(diet(r))]});
   }else if(tab==='mensajes'){
     if(!r.mensaje)continue;
     const view=[label(name,p,done?esc(g.nombre):''),'<span class="multiline">'+esc(r.mensaje)+'</span>'];
     if(roster())view.push(esc(stage(p)));
     lines.push({data:[name,r.mensaje,stage(p),g?.nombre,p.recibo,fecha(p.guardado)],view})
   }else{
     const view=[label(name,p,!done&&p.vinculo?'<span class="warn">Revisar vínculo · '+esc(g?.nombre||appId(p))+'</span>':''),pill(vote(p)),receipt(p)];
     if(roster())view.push(done?'<div>'+esc(g.nombre)+'<small class="yes">Vinculada</small></div>':linkButton(p));
     lines.push({data:[name,statuses[vote(p)],stage(p),g?.nombre,appId(p),done?statuses[vote(p)]:'',diet(r),r.canciones.join(' / '),r.mensaje,p.recibo,p.revision,fecha(p.guardado),p.id],view})
   }
 }
 if(tab==='dj')for(const song of [...songs.values()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')))lines.push({data:song,view:song.map(esc)});
 return {heads,csvHeads,lines}
}
function table(){
 const {heads,lines}=rows();
 const pages=Math.max(1,Math.ceil(lines.length/perPage));
 page=Math.min(page,pages-1);
 const start=page*perPage,end=Math.min(lines.length,start+perPage);
 const pager=pages>1?'<div id="pager"><button class="btn" data-step="-1" '+(page===0?'disabled':'')+'>Anterior</button><small>Página '+(page+1)+' de '+pages+'</small><button class="btn" data-step="1" '+(page===pages-1?'disabled':'')+'>Siguiente</button></div>':'';
 const empty={
   review:people.length?'Todas las respuestas están revisadas':'Todavía no llegó ninguna respuesta',
   all:'Todavía no llegó ninguna respuesta',
   roster:'La lista original está vacía',
   cocina:'Todavía no hay menús especiales confirmados',
   dj:'Todavía no hay temas de asistentes confirmados',
   mensajes:'Todavía no hay mensajes'
 }[tab];
 const blank=filter!=='all'||search?'No hay resultados para esta búsqueda':empty;
 $('#table').innerHTML=lines.length?'<table class="t-'+tab+'"><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
 lines.slice(start,end).map(row=>'<tr>'+row.view.map((v,i)=>'<td data-label="'+heads[i]+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+pager:'<div class="empty">'+icon(tabs[tab][1])+'<h3>'+blank+'</h3></div>';
 $('#count').textContent=(pages>1?(start+1)+'–'+end+' de ':'')+lines.length+(lines.length===1?' fila':' filas')+' · El CSV incluye todas las páginas del filtro.';
 $('#export').disabled=!lines.length;
}
function saveFile(filename,raw,mime){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([raw],{type:mime}));
 a.download='MYR-'+new Date().toISOString().slice(0,10)+'-'+filename;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function csv(name,rows){
 const field=v=>{
   let t=String(v??'').replace(/\0/g,'');
   if(/^[\s\uFEFF]*[=+@\-＝＋＠－]|^[\r\t\n]/u.test(t))t="'"+t;
   return '"'+t.replace(/"/g,'""')+'"'
 };
 saveFile(name+'.csv','\uFEFF'+rows.map(r=>r.map(field).join(';')).join('\r\n'),'text/csv;charset=utf-8')
}
function modal(k,title,body,close=true){
 dialog.innerHTML='<div class="stack"><div class="spread"><span class="eyebrow">'+esc(k)+'</span>'+(close?'<button type="button" id="close" class="x" aria-label="Cerrar">×</button>':'')+'</div>'+
 '<h2 id="modal-title" tabindex="-1">'+esc(title)+'</h2>'+body+'<div id="op-error" class="message bad" role="alert" hidden></div></div>';
 if(!dialog.open)dialog.showModal();
 if($('#close'))$('#close').onclick=closeModal;
 $('#modal-title').focus({preventScroll:true});dialog.scrollTop=0
}
function dismiss(){dialog.close();dialog.innerHTML=''}
function closeModal(){if(!busy)dismiss()}
dialog.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
async function share(){
 const {token}=await api({accion:'compartir'});
 if(!token)throw new Error('temporal');
 modal(roster()?'Invitación':'Tarjeta de ensayo','Enlace para todos',
  '<p class="small">Cualquier persona que reciba el enlace puede abrir la tarjeta y responder. Pueden volver a copiarlo desde acá.</p>'+
  '<label class="field">Versión de la tarjeta<select id="variant"><option value="viajes">Viajes</option><option value="corta">Corta</option><option value="confirmar">Solo confirmación</option></select></label>'+
  '<label class="field">Enlace de la invitación<input class="mono" id="sharedLink" readonly autocomplete="off"></label>'+
  '<button class="btn primary" id="copyLink">Copiar enlace</button><p id="link-info" class="small" role="status"></p>');
 const input=$('#sharedLink'),variant=$('#variant'),feedback=$('#link-info');
 variant.onchange=()=>{
   input.value=location.origin+'/'+(variant.value==='viajes'?'':variant.value+'.html')+'#i='+token;
   feedback.textContent=''
 };
 variant.onchange();
 input.onclick=()=>input.select();
 $('#copyLink').onclick=async()=>{
   const address=input.value;
   try{
     await navigator.clipboard.writeText(address);
     if(input.value===address)feedback.textContent='Enlace copiado.'
   }catch{
     input.focus();input.select();feedback.textContent='El navegador bloqueó la copia. Copiá el enlace seleccionado.'
   }
 }
}
function record(entry){
 const r=entry.respuesta;
 if(!r)return '<div class="record">'+pill('wait')+'<p>Todavía no recibimos una respuesta.</p></div>';
 return '<div class="record"><div class="spread">'+pill(r.asiste?'yes':'no')+'<span class="mono">'+esc(entry.recibo)+' · v'+esc(entry.revision)+'</span></div>'+
  '<p><b>'+esc(r.nombre)+'</b></p>'+(r.asiste?'<p><b>Menú</b> · '+esc(diet(r))+'</p><p><b>DJ</b> · '+(r.canciones.map(esc).join(' / ')||'Sin sugerencias')+'</p>':'')+
  (r.mensaje?'<p class="multiline"><i>“'+esc(r.mensaje)+'”</i></p>':'')+
  '<small>'+esc(fecha(entry.guardado))+(entry.origen==='manual'?' · Carga manual':entry.origen==='tarjeta'?' · Tarjeta':'')+'</small></div>'
}

const currentName=p=>guest(p)?.nombre||appId(p);
const actionName=p=>!p.vinculo?'Vincular':current(p)?'Cambiar vínculo':'Revisar vínculo';
function unlinkButton(p){
 return p.vinculo?'<button class="btn danger" id="unlink">Desvincular</button>':''
}
function binding(p){
 if(!p.vinculo)return '<p class="small">Esta respuesta todavía no cuenta para la asistencia.</p>';
 return '<div class="message '+(current(p)?'good':'bad')+'"><b>'+esc(currentName(p))+'</b>'+
  (current(p)?'Vínculo vigente · '+esc(fecha(p.vinculo.fecha)):'El vínculo necesita una revisión. Esta respuesta no cuenta hasta que la validen otra vez.')+'</div>'
}
async function details(p){
 const {historial,vinculo}=await api({accion:'historial',id:p.id});
 const history=historial.slice().sort((a,b)=>b.revision-a.revision);
 const changed=roster()&&vinculo!==undefined&&['appId','revision','recibo','vigente'].some(k=>vinculo?.[k]!==p.vinculo?.[k]);
 if(changed||history[0]?.revision!==p.revision||history[0]?.recibo!==p.recibo){
   if(await reload())notice('Cambió la respuesta o el vínculo. Volvé a abrir el detalle para revisar la versión más reciente.',true);
   return
 }
 modal(stage(p),written(p),
   '<div>'+record(history[0])+
   (history.length>1?'<details id="history"><summary>Versiones anteriores ('+(history.length-1)+')</summary>'+history.slice(1).map(record).join('')+'</details>':'')+'</div>'+
   (roster()?binding(p)+'<div class="actions"><button class="btn primary" data-link="'+esc(p.id)+'">'+actionName(p)+'</button>'+unlinkButton(p)+'</div>':''));
 if(roster())$('#detail [data-link]').onclick=()=>choose(p);
 if($('#unlink'))$('#unlink').onclick=()=>confirmChange(p,null)
}
function choose(p,q=''){
 if(busy||!roster())return;
 modal('Lista original · Paso 1 de 2',actionName(p),
  '<div class="spread written"><div><b>'+esc(written(p))+'</b><small>'+esc(p.recibo)+' · '+esc(fecha(p.guardado))+'</small></div>'+pill(vote(p))+'</div>'+
  (p.vinculo?binding(p):'')+
  '<label class="field">Buscá y elegí a la persona que respondió<input type="search" id="matchSearch" autocomplete="off" placeholder="Nombre, apellido, grupo o ID" value="'+esc(q)+'"></label>'+
  '<div id="matches"></div><div class="spread"><small id="matchCount" role="status"></small>'+unlinkButton(p)+'</div>');
 const searchBox=$('#matchSearch'),list=$('#matches');
 function find(){
   const available=guests.filter(g=>matchText(normalized(guestText(g)),searchBox.value));
   $('#matchCount').textContent=available.length+(available.length===1?' persona':' personas')+' de '+guests.length;
   list.innerHTML=available.map(g=>{
     const taken=assigned.has(g.id)&&assigned.get(g.id)!==p;
     const same=assigned.get(g.id)===p;
     const action=taken?'Ocupado':same?(current(p)?'Actual':'Revalidar'):'Elegir';
     return '<button data-guest="'+esc(g.id)+'"'+(taken||same&&current(p)?' disabled':'')+'>'+
       '<span><b>'+esc(g.nombre)+'</b><small>'+info(g)+'</small>'+
       (taken?'<small class="warn">Ya tiene otra respuesta vinculada.</small>':'')+'</span><span>'+action+'</span></button>'
   }).join('')||'<p class="small">Sin coincidencias. Probá con menos palabras o buscá por grupo.</p>';
   list.scrollTop=0
 }
 searchBox.oninput=find;find();
 list.onclick=e=>{
   const b=e.target.closest('[data-guest]');
   if(!b||b.disabled||busy)return;
   const g=guests.find(g=>String(g.id)===b.dataset.guest);
   if(g)confirmChange(p,g,searchBox.value)
 };
 if($('#unlink'))$('#unlink').onclick=()=>confirmChange(p,null);
 searchBox.focus({preventScroll:true})
}
function confirmChange(p,g,q=''){
 if(busy)return;
 const same=g&&g.id===appId(p);
 const title=!g?'¿Desvincular esta respuesta?':same?'¿Revalidar el vínculo?':p.vinculo?'¿Cambiar el vínculo?':'¿Confirmar el vínculo?';
 const next=g||guest(p);
 const consequence=!g?'Se conserva la respuesta y vuelve a quedar por revisar. La persona deja de tener asistencia definitiva.':
   (p.vinculo&&!same?'Se quita el vínculo anterior con '+esc(currentName(p))+' y esa persona vuelve a quedar pendiente. ':'')+
   'En la lista original, '+esc(g.nombre)+' quedará como <strong>'+statuses[vote(p)]+'</strong>.';
 modal(g?'Lista original · Paso 2 de 2':'Lista original',title,
  '<div class="pair"><div><small>Nombre escrito</small><b>'+esc(written(p))+'</b>'+pill(vote(p))+
  '<small>'+esc(p.recibo)+' · '+esc(fecha(p.guardado))+'</small></div>'+
  '<div><small>Nombre original</small><b>'+esc(next?.nombre||appId(p))+'</b><small>'+(next?info(next):'Fuera de la lista')+'</small></div></div>'+
  '<p class="small">'+consequence+'</p><div class="actions"><button id="back" class="btn">'+(g?'Volver a buscar':'Cancelar')+'</button>'+
  (g?'<button id="confirmMatch" class="btn primary">'+(same?'Revalidar vínculo':'Confirmar vínculo')+'</button>':'<button id="confirmUnlink" class="btn primary">Confirmar desvinculación</button>')+'</div>');
 $('#back').onclick=()=>g?choose(p,q):closeModal();
 $(g?'#confirmMatch':'#confirmUnlink').onclick=e=>run(e.currentTarget,()=>saveMatch(p,g))
}
async function saveMatch(p,g){
 const request={id:p.id,revision:p.revision,recibo:p.recibo,anterior:appId(p)||null};
 if(g)Object.assign(request,{accion:'vincular',appId:g.id,nombreApp:g.nombre});
 else request.accion='desvincular';
 let failure=null;
 try{await api(request)}
 catch(e){if(e.message==='sin_acceso')throw e;failure=e}
 dismiss();
 // Si se perdió la respuesta de la red, volver a leer antes de ofrecer otro cambio.
 try{
   // Verificar el cambio puntual desde el servidor. Una lectura completa
   // por persona agotaria la cuota si revisan toda la lista en un dia.
   let revisarTodo=!!failure;
   if(!failure){
     try{
       const {historial,vinculo}=await api({accion:'historial',id:p.id});
       const coincide=g?vinculo?.vigente&&vinculo.appId===g.id:vinculo===null;
       if(!coincide||historial[0]?.revision!==p.revision||historial[0]?.recibo!==p.recibo){
         revisarTodo=true;
       }else{
         if(p.vinculo)assigned.delete(appId(p));
         p.vinculo=vinculo;
         if(vinculo)assigned.set(vinculo.appId,p);
         panel();
       }
     }catch(e){
       if(e.message==='sin_acceso')throw e;
       revisarTodo=true;
     }
   }
   if(revisarTodo&&!(await reload()))return;
 }
 catch(e){
   if(e.message==='sin_acceso')throw e;
   login('No se pudo actualizar la lista. Volvé a verificarla antes de hacer otro cambio.');return
 }
 if(failure){
   const conflict=['conflicto','duplicado','ocupado','vinculado'].includes(failure.message);
   notice(conflict?'Cambió la respuesta o el vínculo. Actualizamos la lista. Revisala antes de volver a elegir.':'No pudimos verificar el cambio. Revisá el vínculo en la lista actualizada.',true);
   return
 }
 const latest=people.find(v=>v.id===p.id);
 if(!latest||(g?(!current(latest)||appId(latest)!==g.id||latest.recibo!==p.recibo):latest.vinculo)){
   notice('Hubo otro cambio. Revisá la respuesta en la lista actualizada.',true);return
 }
 notice(g?'Respuesta vinculada a '+g.nombre+' · '+statuses[vote(p)]+'.':'Respuesta desvinculada. Volvió a la lista por revisar.')
}
function navigate(view,option='all'){
 page=0;tab=view;filter=option;search='';panel();
 $('.tabs .active').scrollIntoView({block:'nearest',inline:'nearest'})
}
main.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||busy||b.disabled)return;
 const d=b.dataset;
 if(d.step){page+=Number(d.step);table();$('.list').scrollIntoView({block:'start'})}
 else if(d.filter){if(d.filter==='review')navigate('review');else navigate('roster',d.filter)}
 else if(d.tab)navigate(d.tab);
 else if(d.person){const p=people.find(p=>p.id===d.person);if(p)run(b,()=>details(p))}
 else if(d.link){const p=people.find(p=>p.id===d.link);if(p)choose(p)}
});
$('#refresh').onclick=e=>run(e.currentTarget,reload);
$('#logout').onclick=e=>run(e.currentTarget,async()=>{
 wipe();
 try{await window.MYR.logout();login('')}
 catch{login('No pudimos confirmar el cierre de sesión. Cerrá esta ventana y verificá tu acceso.')}
});
window.addEventListener('pageshow',e=>{if(e.persisted){wipe();run(null,reload)}});
window.addEventListener('DOMContentLoaded',()=>{
 if(!window.MYR){$('#initial').textContent='No se pudo cargar el acceso al panel. Probá recargar la página.';return}
 run(null,reload)
});
})();
