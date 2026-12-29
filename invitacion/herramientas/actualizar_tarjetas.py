from pathlib import Path
import re,base64
import argparse
args=argparse.ArgumentParser(description='Actualiza alias y video en las plantillas privadas recuperadas.')
args.add_argument('--video',required=True)
args.add_argument('--poster',required=True)
args=args.parse_args()
root=Path(__file__).resolve().parent.parent
video=base64.b64encode(Path(args.video).read_bytes()).decode()
poster=base64.b64encode(Path(args.poster).read_bytes()).decode()
cuentas='''<div class="fila"><div><span class="k post">Cuenta en pesos · Alias</span><span class="v" id="alias">MILI.RORRO.HMOON</span></div><button class="btn" data-copia="alias" aria-label="Copiar alias de la cuenta en pesos">Copiar</button></div>
      <div class="fila"><div><span class="k post">Cuenta en dólares · Alias</span><span class="v" id="alias-usd">MILI.RORRO.USD</span></div><button class="btn" data-copia="alias-usd" aria-label="Copiar alias de la cuenta en dólares">Copiar</button></div>
      <p class="sr" id="copiado" aria-live="polite"></p>'''
for v in ['viajes','corta']:
 p=root/'privado/fuentes'/f'{v}.html';s=p.read_text()
 patron=r'(<div class="sobre-regalo"[^>]*><div>)[\s\S]*?(</div></div>\s*</section>)'
 s,n=re.subn(patron,lambda m:m[1].replace(' hidden','')+cuentas+m[2],s,count=1);assert n==1
 if v=='viajes':
  s,n=re.subn(r'<button[^>]*class="[^"]*datos-jp[^"]*"[\s\S]*?</button>','',s,count=1)
  s=s.replace("  const boton=regalo.querySelector('.datos-jp'), datos=$('#cuenta-jp');\n",'')
  marker="  boton.addEventListener('click',()=>{\n    const abrir=datos.hidden;"
  if marker in s:
   start=s.index(marker)
   end=s.index('\n  });',s.index('\n    });',start)+1)+len('\n  });')
   s=s[:start]+s[end:]
 # Only dress-code video: other trip films stay intact.
 pat=r'(<dialog[^>]+aria-label="Video del dress code"[\s\S]*?<video src=")data:video/mp4;base64,[A-Za-z0-9+/]+=*'
 s,n=re.subn(pat,lambda m:m[1]+'data:video/mp4;base64,'+video,s,count=1);assert n==1,(v,'video')
 s,n=re.subn(r'(<button[^>]+id="verDC"[^>]*><img src=")data:[-+\w./]+;base64,[A-Za-z0-9+/]+=*',lambda m:m[1]+'data:image/jpeg;base64,'+poster,s,count=1);assert n==1
 s=s.replace('17 segundos','57 segundos').replace('Ver video · 17 s','Ver video · 57 s')
 p.write_text(s)
