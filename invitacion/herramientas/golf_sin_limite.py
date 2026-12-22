"""Actualiza el golf de ambas invitaciones para jugar cada hoyo hasta embocar."""
import argparse
import base64
from pathlib import Path
import re

from golf_automatico import cambiar


def linea(js, inicio, nueva):
    original, = (l for l in js.splitlines() if l.startswith(inicio))
    return cambiar(js, original + '\n', nueva + '\n' if nueva else '')


def modulo(js):
    # La escala de puntos se agota, el contador de golpes continúa.
    js = linea(js, 'const TOPE = 4;', '')
    js = cambiar(js, 'const BASE_ARCADE=Object.freeze([0,10000,8000,6000,4000]);',
                 '''const BASE_ARCADE=Object.freeze([0,10000,8000,6000,4000,2000,0]);
const baseGolpes=g=>BASE_ARCADE[g]??0;''')
    js = cambiar(js, 'BASE_ARCADE[clamp(golpes,1,TOPE)]', 'baseGolpes(golpes)')
    js = cambiar(js, 'const g=clamp(golpes,1,TOPE);', 'const g=Math.max(1,golpes);')
    js = cambiar(js, 'base:ok?BASE_ARCADE[g]:0', 'base:ok?baseGolpes(g):0')
    js = cambiar(js, 'DT, HZ, TOPE, ARR_MIN', 'DT, HZ, baseGolpes, ARR_MIN')
    js = cambiar(js, 'clamp(resultados.reduce((a, r) => a + r.golpes, 0), 3, 12)',
                 'resultados.reduce((a, r) => a + r.golpes, 0)')

    # Tanto una caída al agua como una parada en tierra permiten otro tiro.
    js = linea(js, '      if (golpesH >= TOPE) { terminarHoyo(false);', '')
    js = linea(js, '        if (golpesH < TOPE) { golpesH++;',
               "        golpesH++; decir('¡Al agua! +1 golpe', e.x, e.y - 22, TINTA, 23);")
    js = cambiar(js, 'sumás un golpe si te quedaban intentos.', 'sumás un golpe. ¡Seguí jugando!')
    js = linea(js, '        if (golpesH >= TOPE) terminarHoyo(false);', '')
    js = linea(js, "        else { ponerFase('apuntar'); msg(`Golpe ",
               """        ponerFase('apuntar');
        const base=baseGolpes(golpesH+1);
        msg(`Golpe ${golpesH+1} · ${base ? fmt(base)+' puntos por embocar' : '0 por golpes. ¡Seguí sumando bonos!'}`);""")
    js = linea(js, "    msg(ok ? `${cartel.titulo.replace",
               "    msg(`${cartel.titulo.replace(/[¡!]/g, '')} · ${g} ${g === 1 ? 'golpe' : 'golpes'}, +${pts} puntos.`);")

    # La escala entra en dos filas en pantallas angostas. El marcador del
    # lienzo muestra los golpes del hoyo actual, el exterior cuenta la vuelta.
    js = cambiar(js, 'Ahorrá un golpe y sumás <b>2.000 puntos</b> más. Tenés cuatro intentos por hoyo.',
                 'Jugá hasta embocar, <b>sin límite de golpes</b>. Desde el sexto golpe del hoyo, la base queda en cero y los bonos siguen sumando.')
    js = cambiar(js, "'<span>'+(i+1)+(i?' golpes':' golpe')",
                 "'<span>'+(i===5?'6 o más':(i+1)+(i?' golpes':' golpe'))")
    js = cambiar(js, '.jf-escala{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));',
                 '.jf-escala{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));row-gap:8px;')
    js = cambiar(js, ' Si no embocás, conservás tus premios y ganás hasta 200 por tu mejor tiro según dónde frenó la pelota.', '')
    js = cambiar(js, '3 hoyos  ·  4 golpes por hoyo', '3 hoyos  ·  Golpes sin límite')
    js = cambiar(js, "g.textAlign = 'right'; g.fillText('GOLPES', W - 10, 8.5);",
                 "g.fillText('GOLPES', W - 36, 8.5);")
    js = linea(js, '    for (let i = 0; i < TOPE; i++) { const x = W - 16 - ',
               """    g.fillStyle = VINO; g.font = `700 18px ${FU.ui}`;
    g.fillText(String(gh), W - 36, 23, 60);""")
    js = cambiar(js, "fila(0,'Embocada',r.base);", "fila(0,'Por golpes',r.base);")
    js = cambiar(js, "txt(g,v?'+'+fmt(v):'—',x+w-31", "txt(g,v?'+'+fmt(v):i===0?'0':'—',x+w-31")
    js = cambiar(js, "'Sin embocar · 4 golpes'", "'Sin embocar'")

    # En la tarjeta general también se puede guardar una vuelta de cero.
    js = cambiar(js, "form.style.display = puntos > 0 ? '' : 'none';", "form.style.display = '';")
    js = cambiar(js, 'if (puntos > 0) Promise.resolve()', 'Promise.resolve()')
    js = cambiar(js, '(form && puntos > 0 ? form : fin)', '(form || fin)')
    js = cambiar(js, "f.puntos > 0 ? 'Guardá tu puntaje abajo' : 'Probá otra vez abajo'", "'Guardá tu puntaje abajo'")
    if re.search(r'\bTOPE\b|terminarHoyo\(false\)|cuatro intentos|4 golpes por hoyo', js):
        raise ValueError('Quedó un límite en el módulo de golf')
    return js


def transformar(html):
    match = re.search(r"import\('data:text/javascript;base64,([\w+/=]+)'\).*?iniciarJuego", html)
    if not match:
        raise ValueError('No se encontró el módulo de golf')
    js = base64.b64decode(match[1], validate=True).decode()
    if 'const baseGolpes=' in js and 'golpes>12' not in html:
        return html
    nuevo = base64.b64encode(modulo(js).encode()).decode()
    html = html[:match.start(1)] + nuevo + html[match.end(1):]
    return cambiar(html, '''!Number.isInteger(golpes) ||
            golpes<3 || golpes>12 || !Number.isInteger(puntos) || puntos<=0 ||
            puntos>35700-2000*(golpes-3)''',
                   '''!Number.isSafeInteger(golpes) ||
            golpes<3 || !Number.isInteger(puntos) || puntos<0 || (puntos===0 && golpes<18) ||
            puntos>35700-2000*Math.min(5,golpes-3)''')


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
        print(variante + ': golf sin límite de golpes preparado')
