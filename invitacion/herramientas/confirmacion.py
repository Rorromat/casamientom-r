"""Actualiza el formulario compartido de las tres tarjetas privadas."""
from pathlib import Path
import argparse
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fuentes', nargs='?', type=Path, default=Path(__file__).resolve().parent.parent/'privado'/'fuentes')

def cambiar(s, original, nuevo):
    if s.count(original) != 1:
        raise ValueError('No se reconoce el formulario: '+original[:50])
    return s.replace(original, nuevo, 1)

def transformar(s):
    return menu_multiple(revisar_respuesta(preparar_formulario(s)))

def menu_multiple(s):
    """Casillas independientes y detalle de la respuesta confirmada en las tres tarjetas."""
    if 'id="menuRSVP"' in s:
        return s
    inicio=s.index('<fieldset class="campo caja" id="dietaSet"')
    fin=s.index('</fieldset>',inicio)
    campo=s[inicio:fin].replace('id="dietaSet"', 'id="dietaSet" aria-describedby="ayudaDieta"')
    campo=campo.replace('Contanos cuál y de quién','Contanos qué necesitás')
    campo,n=re.subn(r'(?<=data-ico="comida"></span>)[^<]+</legend>',
        'Restricciones alimentarias</legend>',campo)
    assert n==1
    campo=cambiar(campo, '<div class="chips">', """<p id="ayudaDieta">Podés marcar más de una opción.</p>
          <div class="chips">""")
    # El control nativo y su etiqueta comparten la misma fila táctil.
    campo,n=re.subn(r'(<input type="checkbox" id="d[0-5]" [^>]+><label for="d[0-5]">[^<]+</label>)',
        r'<div class="opcionDieta">\1</div>',campo)
    assert n==6
    s=s[:inicio]+campo+s[fin:]
    s=cambiar(s,"Elegí una opción o marcá «Ninguna».","Marcá tus restricciones o elegí «Ninguna».")
    s=cambiar(s,"""      if(!c.checked){
        if(!chips.some(opcion=>opcion.checked))q('d0').checked=true;
        return;
      }
      if (c.id==='d0')chips.forEach(o=>{if(o!==c)o.checked=false});
      else q('d0').checked=false;""","""      const ninguna=q('d0');
      if(c===ninguna&&c.checked){
        for(const opcion of chips)if(opcion!==ninguna)opcion.checked=false;
      }
      ninguna.checked=!chips.some(opcion=>opcion!==ninguna&&opcion.checked);""")
    s=cambiar(s,'<p id="detalleRSVP"></p>',"""<p id="detalleRSVP"></p>
      <p id="menuRSVP" hidden><strong>Restricciones alimentarias</strong><span></span></p>""")
    s=cambiar(s,'      zona.dataset.estado = tipo;',"""      zona.dataset.estado = tipo;
      q('menuRSVP').hidden=true;
      q('menuRSVP').querySelector('span').textContent='';""")
    s=cambiar(s,"        q('calendarioRSVP').href=q('agendar').href;", """        // Solo mostrar los datos de la respuesta que recibió comprobante.
        if(r.restricciones?.length){
          const menu=q('menuRSVP');
          menu.querySelector('span').textContent=r.restricciones.map(d=>d==='Otra'?r.dietaOtra:d).join(' · ');
          menu.hidden=false;
        }
        q('calendarioRSVP').href=q('agendar').href;""")
    return cambiar(s,'</head>',ESTILO_MENU+'</head>')

ESTILO_MENU="""<style>
#f #soloSi #dietaSet #ayudaDieta{margin:0 0 12px;text-align:left;color:#394c6b;font:500 15px/1.4 Figtree,system-ui,sans-serif}
#f #soloSi #dietaSet .chips{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(133px,48%)),1fr));gap:8px;align-items:stretch;margin:0}
#f #dietaSet .opcionDieta{position:relative;display:grid;min-width:0;scroll-margin-block:80px}
#f #dietaSet .opcionDieta input{position:absolute;right:10px;top:50%;transform:translateY(-50%);margin:0;padding:0;opacity:1;pointer-events:auto;accent-color:#22385f;width:18px;height:18px;min-height:0;cursor:pointer;appearance:auto}
#f #soloSi #dietaSet .opcionDieta label{display:flex;align-items:center;justify-content:flex-start;min-height:50px;margin:0;padding:8px 36px 8px 11px;text-align:left;text-wrap:balance;-webkit-tap-highlight-color:transparent;font:500 15px/1.25 Figtree,system-ui,sans-serif;border-radius:12px;cursor:pointer;touch-action:manipulation;border:1px solid #c9cbd0;background:#fffefa;color:#22385f;overflow-wrap:anywhere}
#f #soloSi #dietaSet input:checked+label{border-color:#22385f;background:#ebf0f8;box-shadow:inset 0 0 0 .5px #22385f}
#f #dietaSet input:focus-visible+label{outline:3px solid #7a1f38;outline-offset:2px}
#estadoRSVP #menuRSVP:not([hidden]){display:grid;gap:4px;line-height:1.4;color:#21395a;border-block:1px solid #c4d9cf;padding:12px 0;margin:4px 0;font-size:16px;overflow-wrap:anywhere}
#estadoRSVP #menuRSVP strong{font:600 14px/1.4 Figtree,system-ui,sans-serif;color:#1d5a46}
</style>"""


def preparar_formulario(s):
    if 'function mostrarRespuesta(' in s:
        return aclarar(s)
    s = cambiar(s, "      if(asiste&&!canciones.length)return error('Recomendanos un tema para la pista.',q('c1'));", "")
    s = cambiar(s, 'Canción 1 (obligatoria)', 'Canción 1 (opcional)')
    s = cambiar(s, 'id="c1" maxlength="120" aria-label="Canción 1 (opcional)" placeholder="Tema · artista"', 'id="c1" maxlength="120" aria-label="Canción 1 (opcional)" placeholder="Tema · artista (opcional)"')
    s, n = re.subn(r'<p>Recomendanos <b>al menos un[^<]*</b>[^<]*</p>', '<p>Si querés, sugerinos hasta tres canciones.</p>', s)
    assert n == 1
    s = s.replace('Las que no pueden faltar</legend>', '¿Qué tema te saca a bailar?</legend>')
    s = cambiar(s, '<fieldset class="campo caja pista" id="pistaSet">', '<details id="opcionesDJ" class="extras"><summary>Sugerir canciones <small>(opcional)</small></summary><fieldset class="campo caja pista" id="pistaSet">')
    i = s.index('</fieldset>', s.index('id="pistaSet"'))+len('</fieldset>')
    s = s[:i]+'</details>'+s[i:]
    s = cambiar(s, '<label class="lbl-ico"><span><span data-ico="mensaje"></span>Un mensaje para nosotros <span class="ayuda">(opcional)</span></span>', '<details id="opcionesMensaje" class="extras"><summary>Dejarnos un mensaje <small>(opcional)</small></summary><label class="lbl-ico"><span class="sr">Tu mensaje</span>')
    s = cambiar(s, '</textarea></label>','</textarea></label></details>')
    s = cambiar(s, '<p class="aviso" id="aviso"', '<div class="pie-confirmacion"><p id="faltaEnviar" aria-live="polite"></p><p class="aviso" id="aviso"')
    s = cambiar(s, '</form>\n    <div id="agendaRSVP"', '</div></form>\n    <div id="agendaRSVP"')
    s = cambiar(s, "    let conflicto = false;", """    let conflicto = false, ultima = null, proximoIntento, demora = 2500;
    function accion(){
      const opcion=campos.namedItem('asiste').value;
      paso.textContent=revision?'Actualizar confirmación':opcion==='no'?'Confirmar que no voy':'Confirmar asistencia';
      q('faltaEnviar').textContent=!opcion?'Elegí si vas a poder venir.':revision?'Guardá los cambios para actualizar tu respuesta.':'Falta un paso. Tocá el botón para enviar tu respuesta.';
    }
    function completar(r){
      if(!r)return;
      if(q('nombre').type!=='hidden')q('nombre').value=r.nombre;
      q(r.asiste?'a-si':'a-no').checked=true;
      chips.forEach(c=>c.checked=r.asiste?r.restricciones.includes(c.value):c.id==='d0');
      q('dietaOtra').value=r.dietaOtra;
      ['c1','c2','c3'].forEach((n,i)=>campos.namedItem(n).value=r.canciones[i]||'');
      campos.namedItem('mensaje').value=r.mensaje;
      q('opcionesDJ').open=!!r.canciones.length;
      q('opcionesMensaje').open=!!r.mensaje;
      actualizar();
    }
    function mostrarRespuesta(r){
      ultima=r;
      pantalla('recibido',r.asiste?'¡Asistencia confirmada!':'Recibimos tu respuesta',
        r.asiste?'Ya estás en la lista. ¡Nos vemos el 5 de marzo!':'Anotamos que no vas a poder venir. Gracias por avisarnos.',actual);
      zona.dataset.asiste=r.asiste?'si':'no';
      if(r.asiste){
        q('calendarioRSVP').href=q('agendar').href;
        q('agendaRSVP').hidden=false;
      }
    }""")
    s = cambiar(s, "      paso.textContent = revision ? 'Enviar corrección' : 'Enviar respuesta';", "      accion();")
    s = cambiar(s, "    function actualizar(){", "    function actualizar(){\n      accion();")
    s = cambiar(s, "      form.reset();", "      form.reset();\n      q('opcionesDJ').open=q('opcionesMensaje').open=false;")
    s = cambiar(s, "        if(!d.abierta){sinAcceso('cerrada');return}", """        ultima=d.respuesta||null;
        if(!d.abierta){
          if(ultima){
            mostrarRespuesta(ultima);
            editar.hidden=true;
            texto.textContent+=' Las confirmaciones están cerradas.';
          }else sinAcceso('cerrada');
          return;
        }""")
    s = cambiar(s, "          pantalla('listo');", """          pantalla('listo');
          if(d.borrador){
            completar(d.borrador);
            aviso.textContent='Recuperamos tus datos. Todavía falta enviar tu respuesta.';
          }""")
    s = cambiar(s, "        }else{\n          pantalla('recibido','Ya recibimos una respuesta',","""        }else if(ultima){
          mostrarRespuesta(ultima);
        }else{
          pantalla('recibido','Ya recibimos una respuesta',""")
    a=s.index("      pantalla('recibido',respuesta.asiste?")
    b=s.index('      mostrar(zona);',a)
    s=s[:a]+"""      mostrarRespuesta(respuesta);
"""+s[b:]
    s=cambiar(s, "      ocupado=true;\n      bloquear(true);", """      ocupado=true;
      clearTimeout(proximoIntento);
      bloquear(true);
      q('faltaEnviar').textContent='Esperá la confirmación antes de cerrar esta página.';""")
    s=cambiar(s, "        aviso.textContent='Todavía no pudimos confirmar la recepción. Dejá esta página abierta y reintentá con señal. '+contacto;", """        q('faltaEnviar').textContent='';
        aviso.textContent='Todavía no pudimos verificar el envío. Dejá esta página abierta, vamos a reintentar automáticamente.';
        proximoIntento=setTimeout(guardar,demora);
        demora=Math.min(30000,demora*2);""")
    s=cambiar(s, '      if(d.ok && d.revisionActual===d.revision)', '      demora=2500;\n      if(d.ok && d.revisionActual===d.revision)')
    s=cambiar(s, "    reintentar.addEventListener('click',guardar);", """    reintentar.addEventListener('click',guardar);
    window.addEventListener('online',guardar);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)guardar()});""")
    s=cambiar(s, "      if(!conflicto)limpiar();", "      limpiar();\n      completar(ultima);")
    s=cambiar(s, "        'Completá todos los datos. La nueva respuesta reemplazará la anterior cuando recibas el comprobante.',actual);", """        ultima?'Revisá tus datos y guardá los cambios. Hasta entonces sigue vigente tu respuesta anterior.':
        'Completá todos los datos. La nueva respuesta reemplazará la anterior cuando recibas el comprobante.',actual);""")
    s=cambiar(s, "      mostrar(zona);\n    });\n    cancelar.addEventListener", "      mostrar(q('asisteSet'));\n    });\n    cancelar.addEventListener")
    s=cambiar(s, "      editar.textContent = tipo === 'conflicto' ? 'Revisar y corregir' : 'Corregir mi respuesta';","      editar.textContent = tipo === 'conflicto' ? 'Revisar y corregir' : ultima?'Actualizar confirmación':'Corregir mi respuesta';")
    s=cambiar(s, '</head>', ESTILO+'</head>')
    return aclarar(s)

def aclarar(s):
    if 'id="eleccionRSVP"' in s:
        return s
    s = cambiar(s, '      zona.dataset.estado = tipo;', """      zona.dataset.estado = tipo;
      const tituloSeccion=zona.closest('#confirmar')?.querySelector('.tit');
      if(tituloSeccion)tituloSeccion.hidden=tipo==='recibido';
      const avisoGolf=q('asistenciaGolf');
      if(avisoGolf)avisoGolf.hidden=tipo!=='listo';
      else if(tipo==='listo')document.addEventListener('DOMContentLoaded',()=>{const aviso=q('asistenciaGolf');if(aviso)aviso.hidden=zona.dataset.estado!=='listo'},{once:true});""")
    s = cambiar(s, "      const asiste = campos.namedItem('asiste').value !== 'no';", """      const asiste = campos.namedItem('asiste').value === 'si';""")
    s = cambiar(s, "      q('faltaEnviar').textContent=!opcion?'Elegí si vas a poder venir.':revision?'Guardá los cambios para actualizar tu respuesta.':'Falta un paso. Tocá el botón para enviar tu respuesta.';", """      q('eleccionRSVP').textContent=!opcion?'':revision?'Guardá los cambios al final del formulario.':'Falta un paso. Tocá «'+paso.textContent+'» al final del formulario.';
      q('faltaEnviar').textContent=opcion?'':'Elegí si vas a poder venir.';""")
    s = cambiar(s, "      q('faltaEnviar').textContent='Esperá", "      q('eleccionRSVP').textContent='';\n      q('faltaEnviar').textContent='Esperá")
    i=s.index('</fieldset>',s.index('id="asisteSet"'))
    s=s[:i]+'<p id="eleccionRSVP" aria-live="polite"></p>'+s[i:]
    a=s.index('<p class="privacidad-rsvp">')
    b=s.index('</p>',a)+4
    aviso=s[a:b]
    s=s[:a]+s[b:]
    s=cambiar(s, '</div></form>\n    <div id="agendaRSVP"', '</div>'+aviso+'</form>\n    <div id="agendaRSVP"')
    if 'id="juego"' in s:
        a=s.index('id="juego"')
        b=s.index('</h2>',a)+len('</h2>')
        s=s[:b]+'<div id="asistenciaGolf" role="note" hidden>Tu asistencia sigue pendiente. Para avisarnos si venís, completá la confirmación más arriba.</div>'+s[b:]
    s=cambiar(s, '#f .pie-confirmacion{', """#f #eleccionRSVP,#juego #asistenciaGolf:not([hidden]){margin:12px auto 0;padding:10px 12px;background:#f8eceb;color:#731e36;border-radius:12px;text-align:center;text-wrap:balance;font:500 15px/1.4 Figtree,system-ui,sans-serif}
#f #eleccionRSVP:empty,#juego #asistenciaGolf[hidden]{display:none!important}
#f .pie-confirmacion{""")
    s=cambiar(s, "      zona.dataset.estado='enviando';", "      zona.dataset.estado='enviando';\n      if(q('asistenciaGolf'))q('asistenciaGolf').hidden=true;")
    return s

def revisar_respuesta(s):
    """Se aplica también a las tarjetas que ya tenían canciones opcionales."""
    if 'id="avisoDieta"' in s:
        return s
    # Al recargar, tomar el enlace solo en la clausura inicial de la tarjeta.
    # No se vuelve a escribir en la URL ni se incluye en el HTML generado.
    s=cambiar(s, '  const clave = /^#i=', """  const fragmento = window.MYRInicio || location.hash;
  delete window.MYRInicio;
  const clave = /^#i=""")
    s=cambiar(s, '$/.exec(location.hash);', '$/.exec(fragmento);')
    if 'id="juego"' in s:
        s=cambiar(s, 'new URLSearchParams(location.hash.slice(1))', 'new URLSearchParams(fragmento.slice(1))')
    s=cambiar(s, 'id="dietaOtra" maxlength=', 'id="dietaOtra" aria-describedby="avisoDieta" maxlength=')
    i=s.index('</fieldset>',s.index('id="dietaSet"'))
    s=s[:i]+'<p class="aviso" id="avisoDieta" role="alert"></p>'+s[i:]
    s=cambiar(s, '#f #faltaEnviar:empty,#f #aviso:empty', """#f #avisoDieta{margin:6px 0 0;color:#7a1f38;font:600 15px/1.4 Figtree,system-ui,sans-serif}
#f #avisoDieta:empty,#f #faltaEnviar:empty,#f #aviso:empty""")
    s=cambiar(s, "      aviso.textContent=mensaje;", """      if(campo===q('dietaOtra'))q('avisoDieta').textContent=mensaje;
      else aviso.textContent=mensaje;""")
    s=cambiar(s, "      q('dietaL').style.display = q('d5').checked ? 'grid' : 'none';", """      q('dietaL').style.display = q('d5').checked ? 'grid' : 'none';
      if(!asiste||!q('d5').checked)limpiarErrorDieta();""")
    s=cambiar(s, "    function limpiar(){", """    function limpiarErrorDieta(){
      q('avisoDieta').textContent='';
      q('dietaOtra').removeAttribute('aria-invalid');
    }
    q('dietaOtra').addEventListener('input',limpiarErrorDieta);
    function limpiar(){""")
    s=cambiar(s, "      if(!c.checked)return;", """      if(!c.checked){
        if(!chips.some(opcion=>opcion.checked))q('d0').checked=true;
        return;
      }""")
    s=cambiar(s, "      mostrar(q('asisteSet'));", """      mostrar(form.querySelector('input[name="asiste"]:checked')||q('a-si'));""")
    s=cambiar(s, "        zona.dataset.estado='sin-red';", """        zona.dataset.estado='sin-red';
        const alertaGolf=q('asistenciaGolf');
        if(alertaGolf){
          alertaGolf.textContent='Todavía no pudimos verificar tu respuesta. Dejá esta página abierta mientras reintentamos el envío.';
          alertaGolf.hidden=false;
        }""")
    s=cambiar(s, "      if(avisoGolf)avisoGolf.hidden=tipo!=='listo';", """      if(avisoGolf){
        avisoGolf.hidden=tipo!=='listo';
        if(tipo==='listo')avisoGolf.textContent='Tu asistencia sigue pendiente. Para avisarnos si venís, completá la confirmación más arriba.';
      }""")
    s=cambiar(s, """      }else{
        sinAcceso(d.error);
        mostrar(zona);""", """      }else if(d.error==='cerrada'&&ultima){
        // No se guardó la corrección. Mostrar qué respuesta continúa vigente.
        mostrarRespuesta(ultima);
        editar.hidden=true;
        texto.textContent+=' Las confirmaciones están cerradas. No pudimos guardar el cambio. Escribinos por privado.';
        mostrar(zona);
        refrescarRecibo();
      }else{
        sinAcceso(d.error);
        mostrar(zona);""")
    s=cambiar(s, """    window.addEventListener('online',guardar);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)guardar()});""", """    // La consulta en segundo plano nunca oculta el comprobante ni interrumpe
    // una edición. Otra pestaña o teléfono pudo actualizar esta invitación.
    let verificando=false;
    async function refrescarRecibo(){
      const anterior=actual;
      const vigente=()=>!ocupado&&!pendiente&&actual===anterior&&zona.dataset.estado==='recibido';
      if(verificando||!vigente()||q('nombre').type!=='hidden')return;
      verificando=true;
      try{
        const d=await post(JSON.stringify({accion:'estado',token}));
        if(!vigente()||!d.ok||!d.respuesta||typeof d.abierta!=='boolean'||d.revision<revision)return;
        if(d.revision===revision&&editar.hidden===!d.abierta)return;
        revision=d.revision;
        actual=d.recibo;
        mostrarRespuesta(d.respuesta);
        editar.hidden=!d.abierta;
        if(!d.abierta)texto.textContent+=' Las confirmaciones están cerradas.';
      }catch{/* Sin conexión sigue visible el último comprobante verificado. */}
      finally{verificando=false}
    }
    function volver(){
      if(document.hidden)return;
      if(pendiente)guardar();
      else refrescarRecibo();
    }
    window.addEventListener('online',guardar);
    window.addEventListener('focus',volver);
    window.addEventListener('pageshow',e=>{if(e.persisted)volver()});
    document.addEventListener('visibilitychange',volver);""")
    return s

ESTILO = """<style>
#f .extras{border:1px solid #22386a28;border-radius:16px;background:#fffcf7;min-width:0;max-width:100%;color:#22385f}
#f .extras summary{display:flex;align-items:center;gap:5px;cursor:pointer;min-height:52px;padding:12px 16px;font:600 16px/1.35 Figtree,system-ui,sans-serif;list-style:none;flex-wrap:wrap}
#f .extras summary::-webkit-details-marker{display:none}
#f .extras summary::after{content:'+';margin-left:auto;font-size:21px;line-height:1;color:#7a1f38}
#f .extras[open] summary::after{content:'−'}
#f .extras summary small{font-size:13px;font-weight:400}
#f .extras #pistaSet,#f .extras label.lbl-ico{margin:6px 0 0;padding:0 14px 16px;border:0;display:grid;gap:8px;text-align:left}
#f .extras #pistaSet legend{display:none}
#f .extras #pistaSet p{margin:0;font-size:15px}
#f .privacidad-rsvp{font-size:13px;line-height:1.45;text-align:center;margin:0}
#f .pie-confirmacion{display:grid;justify-items:center;gap:10px;width:100%;text-align:center}
#f #faltaEnviar{font:500 15px/1.4 Figtree,system-ui,sans-serif;color:#22385f;text-wrap:balance;margin:0}
#f #faltaEnviar:empty,#f #aviso:empty{display:none}
#f #enviar,#f #reintentarRSVP{width:100%;max-width:420px;min-height:60px;display:flex;align-items:center;justify-content:center;gap:10px;font:600 19px/1.25 Figtree,system-ui,sans-serif;border:0;border-radius:40px;background:#7a1f38;color:#fffdf8;padding:14px 18px;box-shadow:0 5px 13px #66122d22;margin:0;cursor:pointer}
#f #enviar:not([disabled]):hover,#f #reintentarRSVP:hover{background:#65142d;color:white}
#f #enviar[hidden],#f #reintentarRSVP[hidden]{display:none!important}
#estadoRSVP[data-estado="recibido"]{border-radius:20px;padding:28px 18px;border:1px solid #c4d9cf;background:#f2f8f3;text-align:center}
#estadoRSVP[data-estado="recibido"] #tituloRSVP{margin:0;color:#1d5a46;text-wrap:balance;font:500 clamp(26px,6vw,34px)/1.17 Lora,Georgia,serif}
#estadoRSVP[data-estado="recibido"] #tituloRSVP::before{content:'✓';display:grid;place-items:center;margin:0 auto 16px;background:#22644c;color:white;width:46px;height:46px;border-radius:50%;font:600 25px system-ui,sans-serif}
#estadoRSVP[data-estado="recibido"] #selloRSVP{display:none}
#estadoRSVP[data-estado="recibido"] #detalleRSVP{color:#21395a;font-size:17px;line-height:1.44}
#estadoRSVP #comprobanteRSVP,#estadoRSVP #reciboRSVP{font-size:13px;color:#55677a;overflow-wrap:anywhere}
#estadoRSVP #editarRSVP{background:transparent;border:1px solid #7a1f3866;color:#7a1f38;padding:12px 18px;min-height:46px;font:600 16px/1.25 Figtree,system-ui,sans-serif}
#estadoRSVP #editarRSVP:not([hidden]){display:inline-flex;align-items:center;justify-content:center}
#estadoRSVP #editarRSVP:hover{background:#7a1f3812}
@media(max-width:380px){#f .extras summary{font-size:14px;padding:11px 10px}#f .extras summary small{font-size:12px}}
</style>"""

fuentes = parser.parse_args().fuentes
for variante in ('viajes', 'corta', 'confirmar'):
    p=fuentes/(variante+'.html')
    p.write_text(transformar(p.read_text()))
    print(variante+': confirmación actualizada')
