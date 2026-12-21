# Vista de prueba

Sirve la invitación en `/ver` y el organizador en `/organizador`, con dos invitados ficticios y un almacén ficticio en el navegador. No usa Firebase real ni requiere llamadas a una API para abrir la invitación. El estado inicial y los links de prueba se conservan entre reinicios del servidor. Los links de WhatsApp de esta vista apuntan a la propia vista de prueba.

Con las fuentes privadas disponibles, preparar los medios de prueba una vez:

```
node -e "require('./invitacion/tests/recorrido.cjs').preparar(require('node:path').resolve('dev/.preview'))"
```

Desde la raíz, iniciar `node dev/preview.cjs` (puerto 3000 por defecto) y ejecutar `node tests/whatsapp-recorrido.cjs`. Las pruebas interceptan la apertura de WhatsApp: no envían mensajes.

`.preview/` se ignora en Git. Contiene medios cifrados con una llave ficticia, independiente de la invitación de producción. La vista de prueba no reemplaza el despliegue de Firebase.

El preview privado conserva las cookies del mismo origen al descargar medios. El Hosting Firebase conserva su configuración original. `node tests/preview-acceso.cjs` verifica la carga con una cookie de prueba obligatoria, sin usar una sesión real ni reproducir audio.
