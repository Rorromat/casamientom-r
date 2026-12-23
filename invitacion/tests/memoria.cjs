'use strict';

// Doble de pruebas. Serializa transacciones y publica juntas todas las
// escrituras. No simula las reglas de seguridad ni la red de Firestore.
function memoria(uid = 'idusuario') {
  const docs = new Map();
  let cola = Promise.resolve(), falla = null;
  const copia = structuredClone;
  const leer = ruta => copia(docs.get(ruta) ?? null);
  function tx(fn) {
    const trabajo = cola.then(async () => {
      const pendientes = new Map();
      const t = {
        async get(ruta) {
          if (pendientes.size) throw Error('Lectura posterior a escritura');
          return leer(ruta);
        },
        set(ruta, datos) { pendientes.set(ruta, copia(datos)); },
        update(ruta, datos) {
          const anterior = pendientes.has(ruta) ? pendientes.get(ruta) : docs.get(ruta);
          if (anterior == null) throw Error('Documento inexistente');
          pendientes.set(ruta, {...anterior, ...copia(datos)});
        },
        delete(ruta) { pendientes.set(ruta, null); }
      };
      const respuesta = await fn(t);
      if (pendientes.size) {
        const tipo = falla;
        falla = null;
        if (tipo === 'antes') throw Error('Falla previa al guardado');
        for (const [ruta, datos] of pendientes) {
          if (datos === null) docs.delete(ruta);
          else docs.set(ruta, datos);
        }
        if (tipo === 'despues') throw Error('Se perdió el acuse');
      }
      return respuesta;
    });
    cola = trabajo.catch(() => {});
    return trabajo;
  }
  return {
    uid, tx,
    now: () => Date.now(),
    millis: valor => valor,
    get: async ruta => leer(ruta),
    async rankingGolf({historial},clasificar){return clasificar(await this.list('myrGolf'),historial);},
    list: async (ruta, top = false) => {
      const prefijo = ruta + '/';
      const filas = [];
      for (const [path, valor] of docs) {
        if (path.startsWith(prefijo) && !path.slice(prefijo.length).includes('/')) filas.push(copia(valor));
      }
      return top ? filas.sort((a,b)=>b.puntos-a.puntos||a.golpes-b.golpes||a.creado-b.creado).slice(0,10) : filas;
    },
    set: (ruta, datos) => tx(t => t.set(ruta, datos)),
    fallar(tipo) { falla = tipo; },
    instantanea: () => copia([...docs])
  };
}

module.exports = { memoria };
