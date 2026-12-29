"""Activa el guardado de golf en las dos tarjetas personales, conservando el enlace general."""
import argparse
import base64
from pathlib import Path
import re


def cambiar(texto, original, nuevo):
    if texto.count(original) != 1:
        raise ValueError('No se reconoció el bloque de golf esperado: ' + original[:48])
    return texto.replace(original, nuevo, 1)


# En el mismo cierre que el transporte de la invitación. El módulo de dibujo
# recibe solo el nombre público y los métodos de ranking, nunca el enlace.
CANAL = r"""
      const jugador = {nombre: () => '',};
      const nombreGolf = jugador.nombre();
      const automatico = !!perfilGolf;
      if (automatico) {
        const estado = document.createElement('div');
        estado.className = 'guardar';
        estado.append(resultado);
        partida.replaceWith(estado);
        otra.classList.add('lleno');
      }

      // Una clave por ronda evita duplicados si se perdió la respuesta del
      // servidor. El navegador solo conserva puntos, golpes e intento, separados
      // por invitación. Ningún nombre, token o dato del RSVP va a esta cola.
      const cola = new Map();
      const prefijo = perfilGolf && perfilGolf.then(id => 'myr:golf:' + id + ':');
      function reanudar(){
        if (!document.hidden) for (const item of cola.values()) enviarPartida(item);
      }
      async function enviarPartida(item){
        if (item.enCurso || !cola.has(item.intento)) return;
        item.enCurso = true;
        clearTimeout(item.reloj);
        const {intento, puntos, golpes} = item;
        let error = null, creado;
        try {
          const d = await post(JSON.stringify({accion:'golf_guardar',token,intento,nombre:nombreGolf,puntos,golpes}), true);
          if (!d.ok) throw Error(d.error || 'temporal');
          creado = d.creado;
        } catch (e) { error = e; }
        item.enCurso = false;
        if (error && !['cerrada','enlace','invalida','intento_reutilizado'].includes(error.message)) {
          item.esperar?.();
          item.reloj = setTimeout(() => enviarPartida(item),item.demora);
          item.demora = Math.min(item.demora*2,60000);
          return;
        }
        cola.delete(intento);
        try { localStorage.removeItem(item.clave); } catch {}
        if (error) {
          if (['cerrada','enlace'].includes(error.message)) inaccesible(error.message);
          item.fallar?.(error);
        } else {
          if (item.listo) item.listo(creado);
          else document.dispatchEvent(new Event('myr:golf-recuperado'));
        }
      }
      function encolar(datos,clave,avisos={}){
        const item = {...datos,...avisos,clave,demora:2000};
        cola.set(item.intento,item);
        enviarPartida(item);
      }
      async function guardarPersonal(marca,esperar){
        if (!token || !automatico || !nombreGolf) throw Error('enlace');
        const datos = {intento:nuevaClave(),puntos:marca.puntos,golpes:marca.golpes};
        const clave = await prefijo + datos.intento;
        try { localStorage.setItem(clave,JSON.stringify(datos)); } catch {}
        const creado = await new Promise((listo,fallar) => encolar(datos,clave,{listo,fallar,esperar}));
        if (Number.isSafeInteger(creado)) marca.creado = creado;
      }
      if (automatico && token) {
        window.addEventListener('online',reanudar);
        document.addEventListener('visibilitychange',reanudar);
        prefijo.then(inicio => {
          let claves;
          try { claves = Object.keys(localStorage).filter(k => k.startsWith(inicio)); } catch { return; }
          for (const clave of claves) {
            try {
              const {intento,puntos,golpes} = JSON.parse(localStorage.getItem(clave));
              if (clave !== inicio+intento || cola.has(intento) || !Number.isInteger(puntos) || !Number.isInteger(golpes)) continue;
              encolar({intento,puntos,golpes},clave);
            } catch {}
          }
        });
      }
      evento.detail(Object.freeze({leer,guardar:automatico?guardarPersonal:guardar,automatico,nombre:nombreGolf}));"""


# El cierre de una vuelta no bloquea el reinicio. Una respuesta atrasada de
# Firebase puede refrescar el ranking pero no pisa la vuelta que está en curso.
FINAL = r"""    if (api.automatico) {
      const vuelta = final;
      const registro = {nombre:api.nombre(), puntos, golpes};
      const estado = raiz.querySelector('#rkRespuesta');
      const avisar = (texto,tipo) => {
        if (final !== vuelta) return;
        estado.textContent = texto;
        estado.dataset.estado = tipo;
        vuelta.estado = tipo;
      };
      avisar('Guardando tu puntaje…','guardando');
      api.guardar(registro,() => avisar('Tu puntaje está pendiente. Vamos a reintentar automáticamente.','pendiente')).then(async () => {
        if (final === vuelta) mio = registro;
        avisar('Puntaje guardado para ' + registro.nombre + '.','guardado');
        const r = await ranking();
        if (final !== vuelta || !r || !Number.isSafeInteger(registro.creado)) return;
        const i = r.findIndex(x => x.creado === registro.creado && x.nombre === registro.nombre && x.puntos === puntos && x.golpes === golpes);
        if (i >= 0) extra.textContent = marca + '¡Quedaste ' + (i+1) + '.º en el ranking!';
      },err => {
        avisar(err.message === 'cerrada' ? 'El ranking está cerrado. Podés seguir jugando.' : 'No se pudo registrar este puntaje.','error');
      });
      setTimeout(() => {
        if (final === vuelta && enVista) btnOtra.scrollIntoView({block:'nearest',behavior:quieto?'auto':'smooth'});
      },quieto ? 0 : 2200);
      return;
    }
"""


def modulo(js):
    js = cambiar(js, "if (form) fin.insertBefore(extra, form); else fin.appendChild(extra);",
                 "fin.insertBefore(extra, form || raiz.querySelector('.guardar') || btnOtra);")
    js = cambiar(js, "if (bajada) bajada.textContent = ",
                 "if (bajada) bajada.textContent = api.automatico ? 'Tres hoyos. Guardamos tu puntaje con tu nombre. Las diez mejores partidas se ven en el ranking.' : ")
    js = cambiar(js, "function ponerFase(f){ fase = f;",
                 "function ponerFase(f){ fase = f; barra.style.display = api.automatico && f === 'fin' ? 'none' : '';")
    # Guardar al completar el tercer hoyo, sin depender de tocar la tarjeta
    # final ni esperar la transición de once segundos del juego original.
    js = cambiar(js, "    resultados.push(r);",
                 "    resultados.push(r);\n    if (api.automatico && resultados.length === HOYOS.length) { finalizar(); return; }")
    js = cambiar(js, "msg('¡Terminaste la vuelta! Guardá tu puntaje o jugá de nuevo para mejorarlo.');",
                 "msg(api.automatico ? '¡Terminaste la vuelta!' : '¡Terminaste la vuelta! Guardá tu puntaje o jugá de nuevo para mejorarlo.');")
    js = cambiar(js, "    const url='';", FINAL + "    const url='';")
    js = cambiar(js, "f.puntos > 0 ? 'Guardá tu puntaje abajo' : 'Probá otra vez abajo'",
                 "api.automatico ? ({guardado:'Puntaje guardado',pendiente:'Guardado pendiente',error:'Puntaje sin guardar'}[f.estado] || 'Guardando puntaje…') : f.puntos > 0 ? 'Guardá tu puntaje abajo' : 'Probá otra vez abajo'")
    js = cambiar(js, "  async function ranking(){", """  let consultaRanking = 0;
  document.addEventListener('myr:golf-recuperado',ranking);
  async function ranking(){
    const consulta = ++consultaRanking;""")
    js = cambiar(js, "      const r = await api.leer();", "      const r = await api.leer();\n      if (consulta !== consultaRanking) return null;")
    return cambiar(js, "catch (e) { lista.innerHTML =", "catch (e) { if (consulta !== consultaRanking) return null; lista.innerHTML =")


def transformar(html):
    if 'function guardarPersonal(marca,esperar)' in html:
        return html
    # Tomar el identificador antes de que la tarjeta limpie el fragmento.
    html = cambiar(html, "  const token = clave ? clave[1] : null;", r"""  const token = clave ? clave[1] : null;
  const codigoGolf = new URLSearchParams(location.hash.slice(1)).get('p');
  const perfilGolf = codigoGolf && crypto.subtle.digest('SHA-256',new TextEncoder().encode('golf:'+codigoGolf))
    .then(bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join(''));""")
    html = cambiar(html, "x.nombre.length>40", "x.nombre.length>120")
    html = cambiar(html, "    nombre: () => '',", "    nombre: () => ranking.nombre,\n    automatico: ranking.automatico,")
    html = cambiar(html, 'async guardar(marca){return ranking.guardar(marca)}',
                   'async guardar(marca,esperar){return ranking.guardar(marca,esperar)}')
    html = cambiar(html, "      evento.detail(Object.freeze({leer,guardar}));", CANAL)
    html = cambiar(html, '#juego #rk-nombre:read-only{opacity:.82}',
                   '''#juego #rk-nombre:read-only{opacity:.82}
#juego .guardar #rkRespuesta[data-estado]{padding:12px 14px;border-radius:12px;overflow-wrap:anywhere;background:#f6ede3}
#juego .guardar #rkRespuesta[data-estado="guardado"]{background:#e3f0e8;color:#205844}''')
    match = re.search(r"import\('data:text/javascript;base64,([\w+/=]+)'\).*?iniciarJuego", html)
    if not match:
        raise ValueError('No se encontró el módulo de golf')
    js = base64.b64decode(match[1], validate=True).decode()
    nuevo = base64.b64encode(modulo(js).encode()).decode()
    return html[:match.start(1)] + nuevo + html[match.end(1):]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fuentes', nargs='?', type=Path, default=Path(__file__).resolve().parent.parent/'privado'/'fuentes')
    carpeta = parser.parse_args().fuentes
    for variante in ('viajes','corta'):
        ruta = carpeta / (variante + '.html')
        original = ruta.read_text()
        nuevo = transformar(original)
        if original != nuevo:
            ruta.write_text(nuevo)
        print(variante + ': golf automático preparado')
