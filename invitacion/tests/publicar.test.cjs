'use strict';
// Solo dobles de la CLI. No hay inicio de sesión ni conexión con Firebase.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { iniciar, comandos, urlEnsayo } = require('../herramientas/publicar.cjs');
const url = 'https://casamiento-ryr--ensayo-myr-a4t9x7.web.app';
const ok = result => ({ status: 0, stdout: JSON.stringify({status:'success', result}) });
const fallo = { status:1, stdout:'DATO_PRIVADO', stderr:'DATO_PRIVADO' };
const pasos = {
  verificar: {status:0}, version: {status:0, stdout:'15.0.0'},
  cuentas: ok([{ email:'ejemplo@example.invalid', tokens:'DATO_PRIVADO' }]),
  entrar: { status:0 },
  proyectos: ok([{ projectId:'casamiento-ryr', state:'ACTIVE' }]),
  ensayo: ok({ 'casamiento-ryr': { url } })
};
function prueba(t) {
  const padre = fs.realpathSync(os.tmpdir());
  const base = fs.mkdtempSync(path.join(padre, 'myr-prueba-'));
  t.after(() => {
    if (path.dirname(base) === padre && /^myr-prueba-[a-zA-Z0-9]{6}$/.test(path.basename(base))) {
      fs.rmSync(base,{recursive:true,force:true});
    }
  });
  const archivo = (rel, datos) => {
    fs.mkdirSync(path.dirname(path.join(base,rel)),{recursive:true});
    fs.writeFileSync(path.join(base,rel),datos);
  };
  const config = extra => archivo('firebase.json',JSON.stringify({hosting:{
    public:'web',predeploy:'node herramientas/verificar.cjs', ...extra
  }}));
  config();
  archivo('web/index.html','<p>Portada de prueba</p>');
  archivo('web/panel.html','<p>Panel de prueba</p>');
  archivo('herramientas/verificar.cjs','// Simulado');
  archivo('.firebaserc','DATO_PRIVADO');
  archivo('privado/base.json','DATO_PRIVADO');
  function correr(args, cambios={}) {
    const orden = [], mensajes = [];
    let carpeta, aislada = true;
    const resultado = iniciar(args, {
      base, informar: s => mensajes.push(s),
      ejecutarPaso(paso,cwd) {
        orden.push(paso);
        if (paso === 'verificar') aislada &&= cwd === base && fs.existsSync(path.join(cwd,'privado/base.json'));
        else {
          carpeta = cwd;
          aislada &&= cwd !== base && !fs.existsSync(path.join(cwd,'.firebaserc')) &&
            !fs.existsSync(path.join(cwd,'privado')) && fs.existsSync(path.join(cwd,'web/index.html'));
        }
        if (typeof cambios[paso]==='function') return cambios[paso]();
        return cambios[paso] ?? pasos[paso] ?? fallo;
      }
    });
    assert(aislada);
    if (carpeta) {
      assert.notEqual(carpeta,base);
      assert(!fs.existsSync(carpeta));
    }
    const salida=mensajes.join('\n');
    assert.doesNotMatch(salida,/DATO_PRIVADO|ejemplo@example/);
    return { resultado, orden, salida };
  }
  return { correr, config, archivo };
}
test('Comprobar nunca despliega y solo valida el proyecto exacto', t => {
  const {correr}=prueba(t);
  const r=correr(['--comprobar']);
  assert.equal(r.resultado,true);
  assert.deepEqual(r.orden,['verificar','version','cuentas','proyectos']);
  for(const p of [{projectId:'casamiento-ryr-otro'}, {projectId:'casamiento-ryr',state:'DELETED'}]) {
    const rechazo=correr(['--publicar'],{proyectos:ok([p])});
    assert(!rechazo.resultado && !rechazo.orden.includes('ensayo'));
  }
});
test('La única publicación posible es el canal de ensayo, sin sincronizar dominios de Auth', t => {
  const {correr}=prueba(t);
  assert.equal(comandos.ensayo,'hosting:channel:deploy ensayo-myr --expires 7d --project casamiento-ryr --no-authorized-domains --non-interactive --json');
  let n=0;
  const r=correr(['--publicar'],{cuentas:()=>n++===0?ok([]):pasos.cuentas});
  assert.equal(r.resultado,true);
  assert.deepEqual(r.orden,['verificar','version','cuentas','entrar','cuentas','proyectos','ensayo']);
  assert(r.salida.includes(url+'/panel.html'));
  assert.match(r.salida,/Dominios autorizados/);
  for(const args of [[],['--publicar','--project','otro'],['--publicar & echo DATO_PRIVADO']]){
    const f=correr(args);assert(!f.resultado);assert.deepEqual(f.orden,[]);
  }
});
test('Rechaza configuraciones fuera del Hosting estático antes de empezar', t => {
  const {correr,config,archivo}=prueba(t);
  for(const extra of [{site:'otro'},{target:'otro'},{public:'.'},{predeploy:'otro'},{postdeploy:'otro'},
    {rewrites:[{source:'**',function:{functionId:'otra',pinTag:true}}]}]){
    config(extra);
    const r=correr(['--publicar']);
    assert(!r.resultado);assert.deepEqual(r.orden,[]);
  }
  config();archivo('web/panel.html','');
  assert.deepEqual(correr(['--publicar']).orden,[]);
});
test('Los fallos de verificación, conexión y sesión no filtran contenidos ni inician el ensayo',t=>{
  const {correr}=prueba(t);
  for(const e of [{verificar:fallo},{version:fallo},{cuentas:ok([]),entrar:fallo},
    {cuentas:fallo},{proyectos:fallo},{proyectos:()=>{throw Error('DATO_PRIVADO')}}]) {
    const r=correr(['--publicar'],e);
    assert(!r.resultado && !r.orden.includes('ensayo'));
  }
});
test('Un despliegue incierto no se repite y nunca anuncia una URL ajena o de producción', t=>{
  const {correr}=prueba(t);
  for(const v of ['https://otro--ensayo-myr-abc.web.app','https://casamiento-ryr.web.app',
    url+'/DATO_PRIVADO',url+'.example.invalid'])assert(!urlEnsayo(ok({url:v})));
  const r=correr(['--publicar'],{ensayo:fallo});
  assert.equal(r.resultado,false);
  assert.equal(r.orden.filter(s=>s==='ensayo').length,1);
  assert.match(r.salida,/antes de volver/);
});
