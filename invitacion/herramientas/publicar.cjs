'use strict';
// Solo Firebase Hosting, canal temporal fijo. Sin parámetros de proyecto ni comandos libres.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const raiz = path.resolve(__dirname, '..');
const proyecto = 'casamiento-ryr';
const comandos = Object.freeze({
  version: '--version',
  cuentas: 'login:list --json --non-interactive',
  cuentasTexto: 'login:list --non-interactive',
  entrar: 'login',
  proyectos: 'projects:list --json --non-interactive',
  ensayo: 'hosting:channel:deploy ensayo-myr --expires 7d --project casamiento-ryr --no-authorized-domains --non-interactive --json'
});
const predeploy = 'node herramientas/verificar.cjs';
const acceso = 'Revisá la conexión y la cuenta de Google. Si la sesión venció, ejecutá npx.cmd -y firebase-tools@latest login --reauth y después node herramientas/publicar.cjs --comprobar.';
const resultadoIncierto = 'No se pudo verificar la URL del ensayo. Revisá Firebase Hosting en casamiento-ryr, canal ensayo-myr, antes de volver a publicar. Comprobá los permisos para Hosting.';
class Aviso extends Error {}
function exigir(ok, msg) { if (!ok) throw new Aviso(msg); }

function comprobarCarpeta(base) {
  for (const rel of ['firebase.json', 'herramientas/verificar.cjs', 'web/index.html', 'web/panel.html']) {
    const st = fs.lstatSync(path.join(base, rel), { throwIfNoEntry: false });
    exigir(st?.isFile() && st.size > 0, 'Falta ' + rel + ' o está vacío. Extraé la carpeta completa y volvé a probar.');
  }
  const config = JSON.parse(fs.readFileSync(path.join(base, 'firebase.json'), 'utf8').replace(/^\uFEFF/, ''));
  const h = config.hosting;
  exigir(h && !Array.isArray(h) && h.public === 'web' &&
    !['site','target','source','frameworksBackend','postdeploy'].some(k => Object.hasOwn(h,k)) &&
    (h.predeploy === predeploy || (Array.isArray(h.predeploy) && h.predeploy.length === 1 && h.predeploy[0] === predeploy)) &&
    (!h.rewrites || h.rewrites.every(r => typeof r.destination === 'string' && !r.function && !r.run && !r.dynamicLinks)),
    'Configuración incompatible. Este asistente solo admite el Hosting estático de web y su verificación previa.');
}

// La CLI opera en una carpeta privada sin alias, .npmrc, dependencias locales
// ni archivos de otras aplicaciones. Se descartan sus registros al terminar.
function aislar(base, trabajo) {
  const temporal = fs.realpathSync(os.tmpdir());
  const carpeta = fs.mkdtempSync(path.join(temporal, 'myr-hosting-'));
  try {
    comprobarCarpeta(base);
    for (const rel of ['web','firebase.json','herramientas/verificar.cjs']) {
      fs.cpSync(path.join(base, rel), path.join(carpeta, rel), {
        recursive: true,
        filter: origen => {
          const st = fs.lstatSync(origen);
          exigir(st.isFile() || st.isDirectory(), 'Quitá enlaces y archivos especiales de la copia antes de publicar.');
          return true;
        }
      });
    }
    return trabajo(carpeta);
  } finally {
    if (path.dirname(carpeta) === temporal && /^myr-hosting-[a-zA-Z0-9]{6}$/.test(path.basename(carpeta))) {
      fs.rmSync(carpeta, { recursive: true, force: true, maxRetries: 4 });
    }
  }
}

function ejecutar(paso, cwd) {
  exigir(process.platform === 'win32' && Number(process.versions.node.split('.')[0]) >= 24,
    'Usá Windows con Node.js 24 o posterior, instalado desde nodejs.org.');
  const directorio = path.dirname(process.execPath);
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (/^(?:PATH|NODE_OPTIONS|NODE_PATH|FIREBASE_TOKEN|GOOGLE_APPLICATION_CREDENTIALS|FIREBASE_CONFIG|FIREBASE_CLI_EXPERIMENTS|CI)$/i.test(k)) delete env[k];
  }
  env.Path = directorio + ';' + (process.env.PATH || '');
  env.NoDefaultCurrentDirectoryInExePath = '1';
  env.MYR_NPX = path.join(directorio,'npx.cmd');
  env.npm_config_logs_max = '0';
  env.npm_config_update_notifier = 'false';
  const opts = { cwd, env, shell: false, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 };
  if (paso === 'verificar') return spawnSync(process.execPath, ['herramientas/verificar.cjs','--con-llave'], opts);
  exigir(Object.hasOwn(comandos, paso) && fs.existsSync(env.MYR_NPX), 'No se encontró npx.cmd junto a Node.js. Revisá tu instalación de Node con npm.');
  // Las entradas del usuario nunca se concatenan al intérprete. Se usan
  // solo las opciones fijas de arriba. /d desactiva AutoRun de cmd.exe.
  const cmd = path.join(process.env.SystemRoot, 'System32', 'cmd.exe');
  const linea = '""%MYR_NPX%" -y firebase-tools@latest ' + comandos[paso] + '"';
  return spawnSync(cmd, ['/d', '/v:off', '/s', '/c', linea], {
    ...opts, windowsVerbatimArguments: true,
    stdio: paso === 'entrar' ? 'inherit' : 'pipe'
  });
}

function resultado(res) {
  if (res.status !== 0) return null;
  try {
    const out = JSON.parse(res.stdout);
    if (out.status === 'success') return out.result;
  } catch {}
  return null;
}
function sesion(res) {
  const r = resultado(res);
  const cuentas = Array.isArray(r) ? r : r?.accounts;
  if (!Array.isArray(cuentas)) return null;
  return cuentas.some(c => Boolean(c?.email || c?.user?.email || (typeof c === 'string' && c.includes('@'))));
}
function urlEnsayo(res) {
  const datos = resultado(res);
  const buscar = valor => {
    if (typeof valor === 'string' && /^https:\/\/casamiento-ryr--ensayo-myr-[a-z0-9-]+\.web\.app\/?$/i.test(valor)) return valor.replace(/\/$/, '');
    if (valor && typeof valor === 'object') for (const item of Object.values(valor)) {
      const url = buscar(item);
      if (url) return url;
    }
  };
  return buscar(datos);
}
function iniciar(args, { base = raiz, ejecutarPaso = ejecutar, informar = console.log } = {}) {
  let enviado = false;
  try {
    exigir(args.length === 1 && ['--comprobar','--publicar'].includes(args[0]),
      'Uso · node herramientas/publicar.cjs --comprobar o node herramientas/publicar.cjs --publicar');
    comprobarCarpeta(base);
    informar('Verificando el paquete de la invitación…');
    exigir(ejecutarPaso('verificar',base).status === 0,
      'Falló la verificación local. No se publicó nada. Revisá el paquete con node herramientas/verificar.cjs.');
    return aislar(base, carpeta => {
      const correr = paso => ejecutarPaso(paso, carpeta);
      const activa = () => {
        const autenticado = sesion(correr('cuentas'));
        if (autenticado !== null) return autenticado;
        const plano = correr('cuentasTexto');
        return plano.status === 0 && /[^\s@]+@[^\s@]+\.[^\s@]+/.test(plano.stdout);
      };
      exigir(correr('version').status === 0, 'No se pudo iniciar Firebase CLI. Revisá tu conexión a npm y la instalación de Node.js 24.');
      if (!activa()) {
        informar('Iniciá sesión con la cuenta de Google que tiene acceso a casamiento-ryr. El navegador va a pedir autorización.');
        exigir(correr('entrar').status === 0 && activa(), acceso);
      }
      const r = resultado(correr('proyectos'));
      const lista = Array.isArray(r) ? r : r?.projects;
      exigir(Array.isArray(lista), acceso);
      exigir(lista.some(p => p?.projectId === proyecto && (!p.state || p.state === 'ACTIVE')),
        'La cuenta activa no tiene acceso al proyecto casamiento-ryr. ' + acceso);
      informar('Sesión y proyecto casamiento-ryr verificados.');
      if (args[0] === '--comprobar') {
        informar('Comprobación completa. No se publicó el sitio ni se modificaron sus reglas.');
        return true;
      }
      informar('Se publicará solo la vista previa de Hosting por 7 días. La URL será accesible para quien la tenga. Usá datos ficticios porque el sitio consulta recursos reales del proyecto.');
      enviado = true;
      const url = urlEnsayo(correr('ensayo'));
      exigir(url, resultadoIncierto);
      informar('Ensayo temporal de Hosting · ' + url);
      informar('Panel de administración · ' + url + '/panel.html');
      informar('Para acceder con Google, revisá en Firebase Authentication → Configuración → Dominios autorizados. Si falta, agregá solo el dominio de esta prueba, sin https ni rutas · ' + new URL(url).hostname);
      informar('Al terminar el ensayo, retirá ese dominio si lo agregaste. No envíes este enlace temporal a tus invitados.');
      return true;
    });
  } catch (e) {
    // No imprimir errores crudos, datos de login, contenido de archivos ni tokens.
    informar(e instanceof Aviso ? e.message : enviado ? resultadoIncierto :
      'Falló la preparación del ensayo. Revisá la carpeta extraída, el archivo firebase.json y los permisos de la carpeta temporal.');
    return false;
  }
}
if (require.main === module) process.exitCode = iniciar(process.argv.slice(2)) ? 0 : 1;
module.exports = { iniciar, comandos, urlEnsayo };
