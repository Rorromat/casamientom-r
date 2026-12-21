"""Mantiene el recorrido por vestimenta y regalos antes de la confirmación."""
from pathlib import Path
import re
import argparse
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fuentes', nargs='?', type=Path, default=Path(__file__).resolve().parent.parent / 'privado' / 'fuentes')
base = parser.parse_args().fuentes
for variante in ('viajes', 'corta'):
    archivo = base / (variante + '.html')
    texto = archivo.read_text()
    texto = re.sub(r'<a\b[^>]*href="#confirmar"[^>]*>[\s\S]*?</a>', '', texto)
    if variante == 'corta':
        inicio = texto.find("const cta = $('#ctaFija'), secDia = $('#dia'), secConf = $('#confirmar');")
        if inicio >= 0:
            fin = texto.index("addEventListener('scroll', () => { lineaProg(); ctaVer(); pegar(); }", inicio)
            texto = texto[:inicio] + texto[fin:]
        texto = texto.replace('ctaVer();', '')
    assert not re.search(r'<a\b[^>]*href="#confirmar"', texto)
    assert texto.index('id="dress"') < texto.index('id="regalo"') < texto.index('id="confirmar"')
    assert 'id="enviar"' in texto and 'id="estadoRSVP"' in texto
    archivo.write_text(texto)
    print(variante + ': recorrido sin accesos directos al formulario')
