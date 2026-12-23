# Vista de prueba

## Ancho de la app en celulares

Desde la raíz del repositorio, `node tests/viewport-organizador.cjs` simula gestos táctiles en Chromium y comprueba los controles de las seis secciones con y sin conexión. `node tests/ancho-confirmaciones.cjs` revisa el panel a distintos anchos con 215 invitados de prueba. Se puede usar `MYR_WEBKIT=1` para verificar las vistas en WebKit si está instalado. El gesto de dos dedos se simula solo en Chromium.

## Golf del organizador

En Invitados → Confirmaciones → Golf se muestra el mejor puntaje por jugador, con su historial al tocar la fila. El CSV incluye todo el ranking filtrado. El respaldo privado conserva todas las partidas. Las actualizaciones de golf usan la suscripción que ya recibe el panel.

- `node --test tests/golf-paridad.test.cjs` compara la clasificación y el filtro de `rsvp.js` con los de la invitación. Si se actualiza alguno de esos dos bloques, sincronizarlo en ambos paquetes.
- `node tests/golf-organizador.cjs` prueba el historial y los cambios de puesto con datos ficticios en celular y escritorio.
- `node tests/organizador-emulador.cjs` comprueba el guardado desde la tarjeta, la actualización en vivo y el respaldo. Requiere un emulador de Firestore vacío en `FIRESTORE_EMULATOR_HOST=127.0.0.1:PUERTO` y la configuración local de pruebas de la invitación.

## Vista local de la invitación y el organizador

Sirve la invitación en `/ver` y el organizador en `/organizador`, con dos invitados ficticios y un almacén ficticio en el navegador. No usa Firebase real ni requiere llamadas a una API para abrir la invitación. El estado inicial y los links de prueba se conservan entre reinicios del servidor. Los links de WhatsApp de esta vista apuntan a la propia vista de prueba.

Con las fuentes privadas disponibles, preparar los medios de prueba una vez:

```
node -e "require('./invitacion/tests/recorrido.cjs').preparar(require('node:path').resolve('dev/.preview'))"
```

Desde la raíz, iniciar `node dev/preview.cjs` (puerto 3000 por defecto) y ejecutar `node tests/whatsapp-recorrido.cjs`. Las pruebas interceptan la apertura de WhatsApp: no envían mensajes.

`.preview/` se ignora en Git. Contiene medios cifrados con una llave ficticia, independiente de la invitación de producción. La vista de prueba no reemplaza el despliegue de Firebase.

El preview privado conserva las cookies del mismo origen al descargar medios. El Hosting Firebase conserva su configuración original. `node tests/preview-acceso.cjs` verifica la carga con una cookie de prueba obligatoria, sin usar una sesión real ni reproducir audio.
