"""Une las dos canciones sin reproducirlas; guarda el resultado solo en privado/."""
import argparse, base64, pathlib, re, subprocess
args=argparse.ArgumentParser(description='Primero la música original; luego la segunda canción, sin pausa añadida.')
args.add_argument('--segunda',required=True)
args=args.parse_args()
root=pathlib.Path(__file__).resolve().parent.parent
privado=root/'privado'
pat=re.compile(r'(<audio\b[^>]*\bid="pistaFondo"[^>]*\bsrc=")data:audio/mpeg;base64,([A-Za-z0-9+/]+=*)')
fuentes=[privado/'fuentes'/f'{v}.html' for v in ['viajes','corta']]
textos=[p.read_text() for p in fuentes]
medios=[pat.search(t) for t in textos]
if not all(medios): raise SystemExit('No se reconoce la música de las tarjetas.')
if medios[0][2]!=medios[1][2]: raise SystemExit('Las tarjetas tienen pistas diferentes; no se modificaron.')
original=privado/'musica-original.mp3'
if not original.exists(): original.write_bytes(base64.b64decode(medios[0][2],validate=True))
segunda=pathlib.Path(args.segunda).resolve(strict=True)
salida=privado/'musica-secuencia.mp3'
if segunda in [original.resolve(),salida.resolve()]: raise SystemExit('La segunda canción debe ser un archivo independiente.')
# Un único flujo codificado evita la pausa de cambiar de src en el navegador.
# No se recorta contenido, no se normaliza el volumen y no se reproduce el audio.
filtro='[0:a:0]aresample=44100,aformat=channel_layouts=stereo[a];[1:a:0]aresample=44100,aformat=channel_layouts=stereo[b];[a][b]concat=n=2:v=0:a=1[out]'
subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-i',str(original),'-i',str(segunda),'-filter_complex',filtro,'-map','[out]','-map_metadata','-1','-c:a','libmp3lame','-b:a','160k',str(salida)],check=True)
if salida.stat().st_size>16*1024*1024: raise SystemExit('La secuencia supera el límite del paquete; no se modificaron las tarjetas.')
contenido=base64.b64encode(salida.read_bytes()).decode('ascii')
for p,t in zip(fuentes,textos):
 p.write_text(pat.sub(lambda m:m[1]+'data:audio/mpeg;base64,'+contenido,t,count=1))
print('Secuencia preparada: canción original y segunda canción. Audio no reproducido.')
