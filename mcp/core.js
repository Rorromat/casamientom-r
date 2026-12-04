/* Núcleo del MCP de la boda: habla con Firebase por REST (sin dependencias)
   usando la misma cuenta que la app, así que respeta firestore.rules. */
'use strict';

const API_KEY = 'AIzaSyDIqMQIh3a5l0vEBE7C-P9vHpCOJOV1EKE';
const PROJECT = 'casamiento-ryr';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const COLS = ['pagos', 'invitados', 'checklist', 'timeline', 'ideas', 'fotos', 'cuotas', 'config'];

const DESCR = {
  pagos: 'Gastos y cotizaciones: cat, concepto, prov, moneda (ARS/USD), total, pagado, estado, fecha, proximo, contratado (false = cotización), nota',
  invitados: 'Invitados: nombre, origen (Mi/Ro), grupo, enviado, confirmado, civil, civilConf, nota',
  checklist: 'Tareas: seccion, tarea, hecho, resp, limite, nota, links, pagoId',
  timeline: 'Momentos del día: hora, actividad, nota',
  ideas: 'Ideas: titulo, nota, links',
  fotos: 'Fotos: col y ref (a qué item pertenecen), data (imagen en base64, pesada)',
  cuotas: 'Cuotas de un pago: pagoId, fecha, monto, pagada',
  config: 'Ajustes de la app: cada doc es {id, v (valor en texto), u}',
};

/* ───── Sesión ───── */
let sesion = null; // {idToken, refreshToken, vence}
async function token() {
  if (sesion && Date.now() < sesion.vence) return sesion.idToken;
  let r;
  if (sesion && sesion.refreshToken) {
    r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(sesion.refreshToken)}`,
    }).then(x => x.json());
    if (r.id_token) {
      sesion = { idToken: r.id_token, refreshToken: r.refresh_token, vence: Date.now() + (r.expires_in - 120) * 1000 };
      return sesion.idToken;
    }
  }
  const email = process.env.BODA_EMAIL, password = process.env.BODA_PASSWORD;
  if (!email || !password) throw new Error('Faltan BODA_EMAIL y BODA_PASSWORD (la cuenta con la que entrás a la app)');
  r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  }).then(x => x.json());
  if (!r.idToken) throw new Error('No pude entrar a Firebase: ' + ((r.error && r.error.message) || 'error'));
  sesion = { idToken: r.idToken, refreshToken: r.refreshToken, vence: Date.now() + (Number(r.expiresIn) - 120) * 1000 };
  return sesion.idToken;
}

async function fs(path, opt = {}) {
  const res = await fetch(BASE + path, {
    ...opt, headers: { Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error('Firestore ' + res.status + ': ' + ((j.error && j.error.message) || ''));
  }
  return j;
}

/* ───── Conversión de valores Firestore ↔ JSON ───── */
function desde(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(desde);
  if ('mapValue' in v) return campos(v.mapValue.fields || {});
  return null;
}
function campos(f) { const o = {}; for (const k in f) o[k] = desde(f[k]); return o; }
function hacia(x) {
  if (x === null || x === undefined) return { nullValue: null };
  if (typeof x === 'boolean') return { booleanValue: x };
  if (typeof x === 'number') return Number.isInteger(x) ? { integerValue: String(x) } : { doubleValue: x };
  if (typeof x === 'string') return { stringValue: x };
  if (Array.isArray(x)) return { arrayValue: { values: x.map(hacia) } };
  const f = {}; for (const k in x) f[k] = hacia(x[k]);
  return { mapValue: { fields: f } };
}
const docId = id => encodeURIComponent(String(id));

function aItem(col, d) {
  const o = campos(d.fields || {});
  if (col === 'config' || o.id == null) o.id = decodeURIComponent(d.name.split('/').pop());
  return o;
}

/* ───── Operaciones ───── */
function chequear(col) {
  if (!COLS.includes(col)) throw new Error(`Colección desconocida "${col}". Válidas: ${COLS.join(', ')}`);
}

async function listar(col, { incluirBorrados = false, conImagenes = false } = {}) {
  chequear(col);
  const out = []; let page = '';
  do {
    const j = await fs(`/${col}?pageSize=300${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
    if (!j) break;
    (j.documents || []).forEach(d => out.push(aItem(col, d)));
    page = j.nextPageToken || '';
  } while (page);
  return out
    .filter(o => incluirBorrados || !o.d)
    .map(o => {
      if (col === 'fotos' && !conImagenes && typeof o.data === 'string') {
        o.data = `[imagen ${Math.round(o.data.length / 1024)} KB omitida: pedí obtener con esta id para verla]`;
      }
      return o;
    });
}

async function obtener(col, id) {
  chequear(col);
  const d = await fs(`/${col}/${docId(id)}`);
  return d ? aItem(col, d) : null;
}

const PREFIJO = { pagos: 'p', invitados: 'g', checklist: 'k', timeline: 't', ideas: 'i', fotos: 'f', cuotas: 'q' };
function uid(p) { return p + '_' + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4); }

/* Crea o actualiza (merge con lo que había). Pone u=ahora para que la app lo tome como lo más nuevo. */
async function guardar(col, item) {
  chequear(col);
  if (!item || typeof item !== 'object') throw new Error('item tiene que ser un objeto');
  let o;
  if (col === 'config') {
    if (!item.id) throw new Error('config necesita id');
    o = { v: item.v === undefined ? '' : String(item.v), u: Date.now() };
  } else {
    const previo = item.id ? await obtener(col, item.id) : null;
    o = { ...(previo || { d: false }), ...item, id: item.id || uid(PREFIJO[col]), u: Date.now() };
  }
  const id = col === 'config' ? item.id : o.id;
  await fs(`/${col}/${docId(id)}`, { method: 'PATCH', body: JSON.stringify({ fields: campos2(o) }) });
  return col === 'config' ? { id, ...o } : o;
}
function campos2(o) { const f = {}; for (const k in o) f[k] = hacia(o[k]); return f; }

/* Borrado igual que la app: marca d=true (y sus fotos/cuotas si es un pago). */
async function borrar(col, id) {
  chequear(col);
  const o = await obtener(col, id);
  if (!o) throw new Error(`No existe ${col}/${id}`);
  const hechos = [await guardar(col, { ...o, d: true })];
  for (const f of await listar('fotos', { conImagenes: true })) if (f.ref === id) hechos.push(await guardar('fotos', { ...f, d: true }));
  if (col === 'pagos') for (const c of await listar('cuotas')) if (c.pagoId === id) hechos.push(await guardar('cuotas', { ...c, d: true }));
  return { borrados: hechos.map(h => h.id) };
}

async function todo() {
  const r = {};
  for (const c of COLS) r[c] = await listar(c);
  return r;
}

async function resumen() {
  const t = await todo();
  const inv = t.invitados;
  const suma = (arr, k, mon) => arr.filter(p => (p.moneda || 'ARS') === mon).reduce((s, p) => s + (Number(p[k]) || 0), 0);
  const contratados = t.pagos.filter(p => p.contratado !== false);
  return {
    invitados: {
      total: inv.length, enviados: inv.filter(g => g.enviado).length, confirmados: inv.filter(g => g.confirmado).length,
      civil: inv.filter(g => g.civil).length, civilConfirmados: inv.filter(g => g.civilConf).length,
      porOrigen: inv.reduce((a, g) => (a[g.origen || '?'] = (a[g.origen || '?'] || 0) + 1, a), {}),
    },
    pagos: {
      contratados: contratados.length, cotizaciones: t.pagos.length - contratados.length,
      ARS: { total: suma(contratados, 'total', 'ARS'), pagado: suma(contratados, 'pagado', 'ARS') },
      USD: { total: suma(contratados, 'total', 'USD'), pagado: suma(contratados, 'pagado', 'USD') },
    },
    cuotasPendientes: t.cuotas.filter(q => !q.pagada).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))),
    checklist: { total: t.checklist.length, hechas: t.checklist.filter(k => k.hecho).length },
    timeline: t.timeline.length, ideas: t.ideas.length, fotos: t.fotos.length,
    config: Object.fromEntries(t.config.map(c => [c.id, c.v])),
  };
}

/* ───── Definición MCP ───── */
const colProp = { type: 'string', enum: COLS, description: Object.entries(DESCR).map(([k, v]) => `${k}: ${v}`).join('\n') };
const TOOLS = [
  { name: 'resumen', description: 'Panorama de la boda: invitados, plata (ARS/USD), cuotas pendientes, tareas y ajustes.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'ver_todo', description: 'Devuelve TODOS los datos de la app (todas las colecciones, sin borrados; las imágenes van resumidas).',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'listar', description: 'Lista los items de una colección.',
    inputSchema: { type: 'object', required: ['coleccion'], properties: {
      coleccion: colProp,
      incluir_borrados: { type: 'boolean', description: 'También los marcados como borrados (d=true)' },
      con_imagenes: { type: 'boolean', description: 'Solo fotos: incluir el base64 completo (pesado)' },
    } } },
  { name: 'obtener', description: 'Trae un item completo por id (en fotos incluye la imagen).',
    inputSchema: { type: 'object', required: ['coleccion', 'id'], properties: { coleccion: colProp, id: { type: 'string' } } } },
  { name: 'guardar', description: 'Crea un item (sin id) o actualiza uno existente (con id; solo cambia los campos que mandes). Se ve al instante en la app.',
    inputSchema: { type: 'object', required: ['coleccion', 'item'], properties: {
      coleccion: colProp, item: { type: 'object', description: 'Campos del item. En config: {id, v}.' },
    } } },
  { name: 'borrar', description: 'Borra un item como lo hace la app (queda marcado d=true, recuperable). Si es un pago, también sus cuotas y fotos.',
    inputSchema: { type: 'object', required: ['coleccion', 'id'], properties: { coleccion: colProp, id: { type: 'string' } } } },
];

async function llamar(nombre, a = {}) {
  switch (nombre) {
    case 'resumen': return resumen();
    case 'ver_todo': return todo();
    case 'listar': return listar(a.coleccion, { incluirBorrados: !!a.incluir_borrados, conImagenes: !!a.con_imagenes });
    case 'obtener': return (await obtener(a.coleccion, a.id)) || { error: 'No existe' };
    case 'guardar': return guardar(a.coleccion, a.item);
    case 'borrar': return borrar(a.coleccion, a.id);
    default: throw new Error('Herramienta desconocida: ' + nombre);
  }
}

/* Maneja un mensaje JSON-RPC de MCP. Devuelve la respuesta, o null si era una notificación. */
async function manejar(msg) {
  const { id, method, params = {} } = msg || {};
  const ok = result => ({ jsonrpc: '2.0', id, result });
  if (id === undefined || id === null) return null;
  try {
    switch (method) {
      case 'initialize':
        return ok({
          protocolVersion: params.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'casamiento-ryr', version: '1.0.0' },
          instructions: 'Datos de la app del casamiento de Ro y Mi (Firebase). Empezá con "resumen" o "ver_todo". ' +
            'Para cambiar algo usá "guardar"; para borrar, "borrar". Los cambios aparecen en vivo en la app.',
        });
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools: TOOLS });
      case 'tools/call': {
        try {
          const r = await llamar(params.name, params.arguments || {});
          return ok({ content: [{ type: 'text', text: JSON.stringify(r, null, 1) }] });
        } catch (e) {
          return ok({ content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true });
        }
      }
      default:
        return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Método no soportado: ' + method } };
    }
  } catch (e) {
    return { jsonrpc: '2.0', id, error: { code: -32603, message: e.message } };
  }
}

module.exports = { manejar, llamar, TOOLS };
