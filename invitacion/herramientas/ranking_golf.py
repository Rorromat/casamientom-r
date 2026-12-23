"""Instala la clasificación por jugador en los dos módulos privados de minigolf."""
from pathlib import Path
import argparse
import base64
import re
from golf_automatico import cambiar

BASE = Path(__file__).resolve().parent


def modulo(js):
    a = js.index('  /* ── Ranking ── */')
    b = js.index("  if (form) form.addEventListener('submit'", a)
    nuevo = (BASE / 'ranking-golf.js').read_text()
    js = js[:a] + "  /* ── Ranking ── */\n" + nuevo + """
  const tablaGolf=instalarRanking(raiz,lista,api,fmt,()=>mio);
  const ranking=tablaGolf.mostrar;
""" + js[b:]
    actualizado = 'tablaGolf.esPropia' in js
    if not actualizado:
        js = cambiar(js, 'Las diez mejores partidas se ven en el ranking.',
                     'En el ranking aparece tu mejor puntaje y se pueden consultar tus partidas.')
    a = js.index('        if (final !== vuelta || !r')
    b = js.index('      },err => {', a)
    js = js[:a] + """        if (final !== vuelta || !r) return;
        const i = r.findIndex(x=>tablaGolf.esPropia(x,registro));
        if(i>=0){
          const record=r[i].puntos;
          const mensaje=record===puntos&&puntos>mejorAntes?marca:'Tu mejor puntaje es de '+fmt(record)+' puntos. ';
          extra.textContent=mensaje+'Vas en el puesto '+(i+1)+'.';
        }
""" + js[b:]
    if actualizado:
        return js
    a = js.index('    Promise.resolve().then(() => api.leer()).then(r => {')
    b = js.index('    setTimeout(() => { if (fase',a)
    js = js[:a] + js[b:]
    a = js.index('      const r = await ranking(), i = r ?')
    b = js.index('      const yo = lista',a)
    return js[:a] + """      const r=await ranking(), i=r?r.findIndex(x=>tablaGolf.esPropia(x,reg)):-1;
      extra.textContent=i>=0?'Tu mejor puntaje está en el puesto '+(i+1)+'.':'¡Partida guardada!';
""" + js[b:]


def transformar(html):
    m = re.search(r"import\('data:text/javascript;base64,([\w+/=]+)'\).*?iniciarJuego", html)
    js = base64.b64decode(m[1], validate=True).decode()
    nuevo = base64.b64encode(modulo(js).encode()).decode()
    html = html[:m.start(1)] + nuevo + html[m.end(1):]
    estilo = '<style id="rkEstilo">\n' + (BASE / 'ranking-golf.css').read_text() + '</style>'
    html = html.replace('persona.<br>Tocá un nombre', 'persona. <br>Tocá un nombre')
    if 'id="rkEstilo"' in html:
        a = html.index('<style id="rkEstilo">')
        return html[:a] + estilo + html[html.index('</style>',a)+8:]
    html = cambiar(html, '</head>', estilo+'</head>')
    html = cambiar(html, "async function leer(){\n        if (!token)", "async function leer(cantidad=10,historial){\n        if (!token)")
    html = cambiar(html, "{accion:'golf_leer',token}", "{accion:'golf_leer',token,cantidad,historial}")
    html = cambiar(html, "d.partidas.slice(0,10).map", "d.partidas.map")
    html = cambiar(html, 'return {nombre:x.nombre,puntos:x.puntos,golpes:x.golpes,creado:x.creado};',
                   'return {nombre:x.nombre,puntos:x.puntos,golpes:x.golpes,creado:x.creado,jugador:x.jugador,propio:x.propio};')
    html = cambiar(html, 'async leer(){return ranking.leer()}', 'async leer(cantidad,historial){return ranking.leer(cantidad,historial)}')
    html = cambiar(html, 'Si guardás tu partida, los invitados podrán ver tu alias, tu puntaje y tus golpes entre los diez mejores.',
                   'Los invitados podrán ver tu mejor puntaje y el historial de partidas de ese alias.')
    return cambiar(html, '<ol></ol><p class="nota" id="rkNota">Las diez mejores partidas de los invitados.</p>',
                   """<p class="nota" id="rkNota">El mejor puntaje de cada persona. <br>Tocá un nombre para ver sus partidas.</p>
      <ol aria-label="Mejores puntajes"></ol><p id="rkEstado" role="status"></p>
      <button type="button" id="rkMas" hidden>Ver más jugadores</button>""")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fuentes', nargs='?', type=Path, default=BASE.parent/'privado'/'fuentes')
    carpeta = parser.parse_args().fuentes
    for variante in ('viajes','corta'):
        ruta = carpeta / (variante + '.html')
        original = ruta.read_text()
        nuevo = transformar(original)
        if original != nuevo:
            ruta.write_text(nuevo)
        print(variante + ' con ranking individual e historial')
