/* MCP remoto (Streamable HTTP, sin estado) en Netlify: https://TU-SITIO/mcp?key=MCP_KEY */
'use strict';
const { manejar } = require('../../mcp/core');

exports.handler = async event => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors };

  const clave = process.env.MCP_KEY;
  const dada = (event.queryStringParameters || {}).key ||
    String((event.headers || {}).authorization || '').replace(/^Bearer\s+/i, '');
  if (!clave || clave.length < 16 || dada !== clave) {
    return { statusCode: 401, headers: cors, body: JSON.stringify({ error: 'No autorizado' }) };
  }
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: { ...cors, Allow: 'POST' }, body: '' };

  let body;
  try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body); }
  catch { return { statusCode: 400, headers: cors, body: JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } }) }; }

  const lote = Array.isArray(body);
  const res = (await Promise.all((lote ? body : [body]).map(manejar))).filter(Boolean);
  if (!res.length) return { statusCode: 202, headers: cors, body: '' };
  return { statusCode: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify(lote ? res : res[0]) };
};
