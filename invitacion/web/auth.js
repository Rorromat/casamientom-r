(() => {
 'use strict';
 const cliente=()=>window.MYRFirebase.panel();
 // Empezar la carga antes del gesto que abrirá el selector de cuentas de Google.
 cliente().catch(()=>{});
 if(window.MYRFirebase.modo==='ensayo'){
   const aviso=document.createElement('div');
   aviso.className='wrap message';
   aviso.textContent='Ensayo privado · Usá datos ficticios. Los enlaces de esta prueba son temporales y no se envían a invitados.';
   document.querySelector('header').after(aviso);
 }
 async function login(){
   const {auth,sesion}=await cliente();
   const g=new auth.GoogleAuthProvider();
   g.setCustomParameters({prompt:'select_account'});
   await auth.signInWithPopup(sesion,g);
 }
 async function logout(){
   const {auth,sesion}=await cliente();
   await auth.signOut(sesion);
 }
 async function realizar(b){
   const {sesion,almacen}=await cliente();
   if(!sesion.currentUser)throw Error('sin_acceso');
   if(b.accion==='inicializar'&&!await window.MYRMedios.verificar(b.llave))throw Error('llave_invalida');
   if(['compartir','control'].includes(b.accion)&&b.abierta!==false){
     const k=await almacen.get('myrAdmin/llave');
     if(!k||!await window.MYRMedios.verificar(k.llave))throw Error('llave_invalida');
   }
   const d=await window.crearMYR(almacen).admin(b);
   if(!d.ok){
     if(d.error==='sin_acceso')await logout().catch(()=>{});
     throw Error(d.error);
   }
   return d;
 }
 async function api(b){
   let timer;
   try{return await Promise.race([realizar(b),new Promise((_,ko)=>{
     timer=setTimeout(()=>ko(Error('temporal')),b.accion==='respaldo'?110000:35000)
   })])}finally{clearTimeout(timer)}
 }
 window.MYR=Object.freeze({login,logout,api,local:false});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
