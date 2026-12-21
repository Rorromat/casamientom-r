# Mili y Rorro · Invitaciones personales

**5 de marzo de 2027 · Estación Fátima**

La app principal está en https://myrcasamiento.netlify.app/. Entrá con la cuenta de Google del casamiento. En **Invitados**, cada persona tiene el botón **Enviar invitación por WhatsApp**; también está en su ficha y en la pestaña **Links** de las respuestas.

El botón abre WhatsApp con el mensaje y el link de esa persona. Elegí el destinatario y enviá el mensaje. El botón no marca el envío como realizado: abrir WhatsApp no permite comprobar que efectivamente lo mandaste.

Cada link muestra el nombre y lo completa automáticamente. Las confirmaciones positivas y negativas, las restricciones alimentarias, canciones y mensajes quedan guardados en Firebase. Con la app abierta y conectada, las respuestas personales se vinculan y actualizan automáticamente: asistencia en Inicio/Invitados/Día D, detalles en Respuestas y listas en Cocina y DJ. Al volver a abrir la app se recupera lo recibido mientras estuvo cerrada. Si estabas escribiendo en un filtro o consultando un diálogo, la actualización visual se aplica al salir para no interrumpirte.

El juego precarga el nombre, permite elegir un alias y muestra cada partida guardada en **Golf**. El ranking público usa alias y puntajes; no expone dietas, canciones, mensajes ni confirmaciones. Las partidas se guardan al tocar **Guardar en el ranking**. Los alias pueden repetirse; el ranking no modifica la asistencia.

## Antes de enviar

1. Verificá que los nombres de Invitados sean correctos y estén guardados.
2. En el panel de respuestas, comprobá que diga **Confirmaciones abiertas**.
3. Usá el botón de la persona correspondiente. No compartas el link personal de alguien con otro invitado.
4. Si necesitás cambiar la versión, elegí Viajes, Corta o Solo confirmación en **Links**; las tres conservan la identidad del invitado.

El enlace general anterior sigue disponible para casos excepcionales. Sus respuestas requieren vinculación manual en **Por revisar**. También se revisan manualmente los conflictos con una respuesta ya asociada, invitados eliminados o datos inconsistentes. El sistema no sobrescribe esas asociaciones.

## Cambios y ayuda

- Para corregir una respuesta personal, abrí su link en el mismo navegador y tocá **Corregir mi respuesta**. La nueva versión actualiza la app sin duplicar al invitado.
- Si se abre desde otro navegador después de responder, se informa que la respuesta ya fue recibida. Consultá el comprobante y ayudá a la persona desde el organizador; no le pidas crear una identidad nueva.
- En un mismo teléfono, abrí el link propio de cada invitado. El nombre y la respuesta de cada uno quedan separados.
- Si se corta la conexión, esperá el comprobante o reintentá desde la misma pestaña. No se cuentan borradores sin enviar ni se duplica una operación reintentada.
- Si hay poca señal, **Confirmar sin fotos** conserva el link personal y abre el formulario liviano.

La recepción termina al comenzar el **5 de febrero de 2027, hora argentina**. Pausar confirmaciones conserva los datos anteriores. El panel permite exportar Cocina, DJ, asistencia y respaldos privados.

## Publicación

`main` contiene el organizador y la invitación. Son dos publicaciones distintas: Netlify construye solo los archivos públicos del organizador con `node scripts/build-organizador.cjs`; Firebase Hosting publica `invitacion/web` en el sitio `casamiento-mili-y-rorro` del proyecto `casamiento-ryr`, usando `firebase.boda.json`.

Las fuentes y canciones privadas sin cifrar y la llave permanecen fuera de Git y de los directorios públicos. Nunca publiques la carpeta de trabajo completa.
