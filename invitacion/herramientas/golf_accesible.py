"""Incorpora el teclado y separa los récords después de golf_sin_limite.py."""
import argparse
import base64
from pathlib import Path
import re

from golf_automatico import cambiar


TECLADO = r"""
  // La previsualización usa la misma dirección y fuerza que un arrastre.
  // El golpe real, los premios y la física pasan por el mismo código.
  cv.tabIndex=0;
  cv.setAttribute('role','application');
  cv.setAttribute('aria-keyshortcuts','Enter Space ArrowLeft ArrowRight ArrowUp ArrowDown');
  cv.setAttribute('aria-label',cv.getAttribute('aria-label')+
    '. Con teclado, Enter para empezar o tirar, izquierda y derecha para apuntar, arriba y abajo para ajustar la fuerza.');
  let grados=0,fuerza=50;
  function apuntarConTeclas(){
    if(fase!=='apuntar'||pausaUsuario||arr&&!arr.teclado)return;
    const rad=grados*Math.PI/180,d=ARR_MIN+(ARR_MAX-ARR_MIN)*fuerza/100;
    arr={teclado:true,x0:S.x,y0:S.y,x:S.x-Math.sin(rad)*d,y:S.y+Math.cos(rad)*d};
    msg('Dirección '+grados+'° desde arriba en sentido horario. Fuerza '+fuerza+'%. Enter para tirar.');
  }
  cv.addEventListener('blur',()=>{if(arr?.teclado){arr=null;msg('')}});
  cv.addEventListener('keydown',e=>{
    const tirar=e.key==='Enter'||e.key===' ';
    if(e.altKey||e.ctrlKey||e.metaKey||(!tirar&&!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)))return;
    e.preventDefault();
    e.stopPropagation();
    if((tirar&&e.repeat)||(arr&&!arr.teclado)||fase==='fin')return;
    if(fase==='portada'||fase==='entre'||pausaUsuario){
      if(tirar){cv.click();apuntarConTeclas()}
      return;
    }
    if(fase!=='apuntar'||oculto)return;
    const paso=e.shiftKey?1:5;
    if(e.key==='ArrowLeft')grados=(grados+360-paso)%360;
    if(e.key==='ArrowRight')grados=(grados+paso)%360;
    if(e.key==='ArrowUp')fuerza=Math.min(100,fuerza+paso);
    if(e.key==='ArrowDown')fuerza=Math.max(1,fuerza-paso);
    apuntarConTeclas();
    if(tirar&&arr?.teclado){
      sonido.desbloquear();
      ejecutarGolpe();
    }
  });
"""


def modulo(js):
    js = cambiar(js, "const claveMarca='jf-arcade-v1',mejorLocal=",
                 """const claveMarca=api.automatico?(api.perfil?'jf-arcade-v1:'+api.perfil:null):'jf-arcade-v1';
  const mejorLocal=""")
    js = cambiar(js, "marcaVisible=mejorLocal(claveMarca);", "marcaVisible=claveMarca?mejorLocal(claveMarca):0;")
    js = cambiar(js, "guardaLocal(claveMarca,String(puntos));", "if(claveMarca)guardaLocal(claveMarca,String(puntos));")
    js = cambiar(js, "    hi = i; def = HOYOS[i];", "    grados=0; fuerza=50;\n    hi = i; def = HOYOS[i];")
    js = cambiar(js, "  cv.addEventListener('pointerdown', e => {",
                 TECLADO + "  cv.addEventListener('pointerdown', e => {\n    if(arr?.teclado)arr=null;")
    js = cambiar(js, "    const a = arr; arr = null;",
                 "    ejecutarGolpe();\n  });\n  function ejecutarGolpe(){\n    const a = arr; arr = null;")
    js = cambiar(js, "dur = performance.now() - a.t0;", "dur = a.teclado ? Infinity : performance.now() - a.t0;")
    js = cambiar(js, "  });\n  const cancelar = e =>", "  }\n  const cancelar = e =>")
    js = cambiar(js, "    // el dedo: de dónde arrancó hasta dónde está",
                 "    // el dedo: de dónde arrancó hasta dónde está\n    if(!arr.teclado){")
    js = cambiar(js, "    if (d < ARR_MIN) return;\n    const {p, v}", "    }\n    if (d < ARR_MIN) return;\n    const {p, v}")
    js = cambiar(js, "  function asegurarVista(){", "  function asegurarVista(){\n    if(cv.closest('.jf-grande'))return;")
    return cambiar(js, "btnOtra.addEventListener('click', () => { sonido.desbloquear(); empezar(); asegurarVista(); });",
                   """btnOtra.addEventListener('click', e => {
    sonido.desbloquear(); empezar(); asegurarVista();
    if(!e.detail){cv.focus({preventScroll:true});apuntarConTeclas()}
  });""")


def transformar(html):
    match = re.search(r"import\('data:text/javascript;base64,([\w+/=]+)'\).*?iniciarJuego", html)
    if not match:
        raise ValueError('No se encontró el módulo de golf')
    js = base64.b64decode(match[1], validate=True).decode()
    if 'function apuntarConTeclas()' in js:
        return html
    if 'const baseGolpes=' not in js:
        raise ValueError('Ejecutá antes golf_automatico.py y golf_sin_limite.py')
    nuevo = base64.b64encode(modulo(js).encode()).decode()
    html = html[:match.start(1)] + nuevo + html[match.end(1):]
    # El identificador ya está separado por enlace y anonimizado por el canal de golf.
    html = cambiar(html, 'automatico,nombre:nombreGolf', 'automatico,nombre:nombreGolf,perfil:perfilGolf')
    return cambiar(html, 'automatico: ranking.automatico,', 'automatico: ranking.automatico,\n    perfil: ranking.perfil,')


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
        print(variante + ': golf con teclado y récord personal')
