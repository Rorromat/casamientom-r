# Invitación de Mili y Rorro

Paquete de la tarjeta Firebase integrado desde `MYR-Spark (5).zip`. El organizador sigue en la raíz del repositorio. El sitio de la invitación es `casamiento-mili-y-rorro.web.app`, proyecto `casamiento-ryr`.

## Cambios

- La lista y la ficha de cada invitado tienen un botón «Enviar invitación por WhatsApp». Abre WhatsApp con su mensaje y link personal, sin número prefijado, para elegir el contacto. No marca automáticamente el envío como realizado.
- El organizador (Confirmaciones → Enlaces) genera un enlace por invitado y permite copiarlo o exportarlo. Las variantes larga, corta y confirmación aceptan `#i=…&p=…&n=…`.
- La tarjeta muestra el nombre en el sobre y sobre el formulario. No pide escribirlo. El código del enlace determina el documento de respuesta, compatible con la vinculación automática del organizador. El nombre se trata como texto y se conserva al corregir.
- Los enlaces generales anteriores siguen funcionando. Un enlace personal no permite responder por otra persona. Si ya se respondió desde otro navegador, se indica cómo corregir desde el original o contactar a los novios; no se genera una respuesta duplicada ni se amplían los permisos de Firestore.
- Alias siempre visibles con botones para copiar: pesos `MILI.RORRO.HMOON`; dólares `MILI.RORRO.USD`. Se retiraron los datos bancarios de ejemplo y el botón para expandir.
- Video de vestimenta de 57 segundos, con ejemplos más pausados y textos más claros. Fuente editable: `herramientas/video-vestimenta/`.

- Música: primero suena la canción original y después la segunda, unidas en un solo archivo sin pausa añadida.

## Edición y publicación

`privado/` está excluido de Git. La llave original debe conservarse por separado: no se publica ni se reemplaza. `web/privado/` contiene únicamente los recursos cifrados necesarios para la tarjeta.

Para recuperar las plantillas editables, colocar la llave original en `privado/llave.txt` y ejecutar `node herramientas/recuperar.cjs`. No sobrescribe fuentes existentes. Después de editar `privado/fuentes/*.html`, ejecutar:

```
node herramientas/medios.cjs > tests/integridad.json
node herramientas/verificar.cjs --con-llave
```

`herramientas/actualizar_tarjetas.py --video ruta/dress-code.mp4 --poster ruta/dress-code-poster.jpg` aplica los alias y el video a esas plantillas antes de empaquetarlas. El render editable requiere Python, Playwright/Chromium y FFmpeg.

Para publicar la invitación con una cuenta autorizada del proyecto:

```
firebase deploy --project casamiento-ryr --config firebase.boda.json --only hosting
```

El Hosting sirve solamente `web/`. El organizador conserva su despliegue Netlify independiente. Crear o actualizar `main` no equivale a desplegar Firebase. No se modificaron las reglas de Firestore.

## Verificación

```
node --test --test-concurrency=1 tests/motor.test.cjs tests/medios.test.cjs tests/portada.test.cjs tests/publicar.test.cjs tests/personal.test.cjs
CHROME_PATH=/usr/bin/chromium node tests/personal-recorrido.cjs
CHROME_PATH=/usr/bin/chromium node tests/recorrido.cjs
```

Las pruebas de navegador usan Firebase simulado y datos ficticios; no escriben respuestas reales. Las pruebas de reglas separadas requieren dependencias y emulador de Firestore.

Para reemplazar la segunda canción: `python herramientas/encadenar_musica.py --segunda ruta/cancion.mp3`, seguido del empaquetado habitual. Los originales y la secuencia MP3 permanecen en `privado/`; en Git se guardan solamente los recursos cifrados. La herramienta no reproduce ni transcribe audio.
