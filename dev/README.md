# Vista de prueba

Sirve la invitación en `/ver` y el organizador en `/organizador`, con dos invitados ficticios y un almacén en memoria. No usa Firebase real. Los links de WhatsApp de esta vista apuntan a la propia vista de prueba.

Con las fuentes privadas disponibles, preparar los medios de prueba una vez:

```
node -e "require('./invitacion/tests/recorrido.cjs').preparar(require('node:path').resolve('dev/.preview'))"
```

Desde la raíz, iniciar `node dev/preview.cjs` (puerto 3000 por defecto) y ejecutar `node tests/whatsapp-recorrido.cjs`. Las pruebas interceptan la apertura de WhatsApp: no envían mensajes.

`.preview/` se ignora en Git. Contiene medios cifrados con una llave ficticia, independiente de la invitación de producción. La vista de prueba no reemplaza el despliegue de Firebase.
