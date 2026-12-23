# Invitación de Mili y Rorro

Paquete de la tarjeta Firebase integrado desde `MYR-Spark (5).zip`. El organizador sigue en la raíz del repositorio. El sitio de la invitación es `casamiento-mili-y-rorro.web.app`, proyecto `casamiento-ryr`.

## Cambios

- La lista y la ficha de cada invitado tienen un botón «Enviar invitación por WhatsApp». Abre WhatsApp con su mensaje y link personal, sin número prefijado, para elegir el contacto. Al abrir WhatsApp se registra «Esperando respuesta». Si se canceló el envío, se puede desmarcar en la ficha. WhatsApp no confirma la entrega.
- El organizador (Confirmaciones → Invitaciones) genera un enlace por invitado y permite copiarlo o exportarlo. Las variantes larga, corta y confirmación aceptan `#i=…&p=…&n=…`.
- La tarjeta muestra el nombre en el sobre y sobre el formulario. No pide escribirlo. El código del enlace determina el documento de respuesta, compatible con la vinculación automática del organizador. El nombre se trata como texto y se conserva al corregir.
- Las canciones son opcionales. La asistencia se muestra como confirmada solo tras recibir el comprobante. El envío se reintenta con el mismo identificador. Si se interrumpió el primer envío, se puede recuperar un borrador local cifrado durante 24 horas.
- Cada link personal permite consultar y actualizar la última respuesta desde otro dispositivo. Es privado, no se debe reenviar a otro invitado. La marca inmutable en myrPersonales se crea al guardar junto con la respuesta. El enlace general mantiene los recibos ligados a la sesión, sin acceso a respuestas de otros navegadores.
- El golf de las tarjetas personales guarda los puntos con el nombre del invitado al terminar la vuelta. Cada hoyo se juega hasta embocar. La base baja de 10.000 a 0 en pasos de 2.000 y a partir del sexto golpe solo suman los bonos de ese hoyo. El ranking de invitados muestra una fila por jugador con su mejor partida. Se amplía de a diez personas. Al tocar una fila se abre el historial de esa persona, con la mejor partida destacada. El link general mantiene el alias manual.
- Alias siempre visibles con botones para copiar: pesos `MILI.RORRO.HMOON`; dólares `MILI.RORRO.USD`. Se retiraron los datos bancarios de ejemplo y el botón para expandir.
- Video de vestimenta de 57 segundos, con ejemplos más pausados y textos más claros. Fuente editable: `herramientas/video-vestimenta/`.

- Música: primero suena la canción original y después la segunda, unidas en un solo archivo sin pausa añadida.

## Confirmaciones, privacidad y golf

- Las casillas de restricciones alimentarias permiten marcar varias opciones. El comprobante personal muestra la lista guardada y Cocina reúne las indicaciones de cada invitado en una sola fila.
- La tarjeta deja marcada «Ninguna» cuando se quita la última restricción y señala en el mismo campo si falta aclarar «Otra». Al volver a una tarjeta con comprobante, comprueba si hubo cambios desde otro dispositivo.
- Al volver de un enlace externo, las dos versiones recuperan el botón a la misma altura con el sobre abierto. Por si el navegador vuelve a crear la página, la entrada del historial guarda el acceso y el borrador cifrados. La clave de sesión se guarda en la pestaña al salir y se elimina al regresar. Si se descartan tanto esa sesión como la memoria, hace falta volver al enlace original.
- La recarga de una pestaña conserva el acceso en memoria hasta 15 minutos mediante SharedWorker. Si el navegador no lo admite o finaliza el proceso, se puede usar el enlace original. El comprobante guardado sigue disponible.
- El organizador actualiza el padrón cuando el servidor confirma un alta. Una respuesta personal desvinculada manualmente conserva la marca de revisión hasta que la asocien de nuevo. La configuración privada de los enlaces queda fuera de la sincronización general y de la exportación JSON.
- El ranking usa el índice de puntos, golpes y fecha definido en `firestore.indexes.json`. Se ordena por mayor puntaje, menos golpes y fecha más temprana. Cada tarjeta personal usa una huella de juego propia. Para las partidas anteriores se usa el nombre y se evita adjudicar un resultado a un perfil si se detectan varios con ese nombre. El respaldo privado conserva todas las partidas. En la cancha se puede jugar con las flechas, Espacio y Enter.

## Edición y publicación

`privado/` está excluido de Git. La llave original debe conservarse por separado: no se publica ni se reemplaza. `web/privado/` contiene únicamente los recursos cifrados necesarios para la tarjeta. La lista de huellas en `herramientas/golf-anterior.json` conserva los bloques de la versión previa para quienes tienen el juego abierto. Al retirarlos, volver a empaquetar y verificar.

Para recuperar las plantillas editables, colocar la llave original en `privado/llave.txt` y ejecutar `node herramientas/recuperar.cjs`. No sobrescribe fuentes existentes. Después de editar `privado/fuentes/*.html`, ejecutar:

```
python3 -B herramientas/confirmacion.py
python3 -B herramientas/golf_accesible.py
python3 -B herramientas/ranking_golf.py
node herramientas/sobre.cjs
node herramientas/medios.cjs > tests/integridad.json
node herramientas/verificar.cjs --con-llave
```

`herramientas/actualizar_tarjetas.py --video ruta/dress-code.mp4 --poster ruta/dress-code-poster.jpg` aplica los alias y el video a esas plantillas antes de empaquetarlas. El render editable requiere Python, Playwright/Chromium y FFmpeg.

Para publicar la invitación con una cuenta autorizada del proyecto:

```
firebase deploy --project casamiento-ryr --config firebase.boda.json --only hosting
```

El Hosting sirve solamente `web/`. El organizador conserva su despliegue Netlify independiente. Crear o actualizar `main` no equivale a desplegar Firebase. Las reglas de la invitación están en myr.fragment.rules. Se integran con las reglas privadas del organizador en privado/firestore-propuesto.rules antes de publicar los cambios de acceso.

El despliegue de reglas usa `firebase.reglas.json`. Hay que integrar `myr.fragment.rules` en las reglas vigentes del proyecto y guardar el resultado en `privado/firestore-propuesto.rules`. La versión de la raíz por sí sola solo contempla el organizador. Verificar la composición con el emulador y comparar la base con la versión remota antes de publicar con `--only firestore:rules`. El índice se publica por separado con `--only firestore:indexes`.

## Verificación

```
node --test --test-concurrency=1 tests/motor.test.cjs tests/medios.test.cjs tests/portada.test.cjs tests/publicar.test.cjs tests/personal.test.cjs tests/golf-ranking.test.cjs
CHROME_PATH=/usr/bin/chromium node tests/personal-recorrido.cjs
CHROME_PATH=/usr/bin/chromium node tests/regreso.cjs
CHROME_PATH=/usr/bin/chromium node tests/recorrido.cjs
CHROME_PATH=/usr/bin/chromium node tests/golf-recorrido.cjs
CHROME_PATH=/usr/bin/chromium node tests/ranking-recorrido.cjs
```

Desde la raíz del repositorio, `node tests/organizador-recorrido.cjs` prueba el cierre de sesión, las copias locales, los pagos y el calendario. `node tests/integracion-vivo.cjs` recorre la integración entre tarjeta y organizador. Para comprobar los eventos de sincronización del SDK con reglas, usar `node tests/organizador-emulador.cjs` con `FIRESTORE_EMULATOR_HOST` apuntando a un emulador vacío en 127.0.0.1.

Las demás pruebas de navegador usan Firebase simulado y datos ficticios; no escriben respuestas reales. Las pruebas de reglas separadas requieren dependencias y emulador de Firestore.

Para reemplazar la segunda canción: `python herramientas/encadenar_musica.py --segunda ruta/cancion.mp3`, seguido del empaquetado habitual. Los originales y la secuencia MP3 permanecen en `privado/`; en Git se guardan solamente los recursos cifrados. La herramienta no reproduce ni transcribe audio.
