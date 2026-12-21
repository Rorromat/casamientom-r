@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
echo Mili y Rorro - Prueba de reglas Firestore
echo Solo emulador local, sin publicar ni usar la base del evento.
where.exe node.exe >nul 2>&1 || goto falta
where.exe java.exe >nul 2>&1 || goto falta
where.exe npm.cmd >nul 2>&1 || goto falta
set "GCLOUD_PROJECT=demo-myr-reglas"
set "GOOGLE_APPLICATION_CREDENTIALS="
set "FIREBASE_TOKEN="
set "FIRESTORE_EMULATOR_HOST="
node herramientas\verificar.cjs --con-llave || goto fallo
call npm.cmd install --ignore-scripts --no-audit --no-fund || goto fallo
call npx.cmd -y firebase-tools@latest emulators:exec --only firestore --config "prueba.json" --project demo-myr-reglas "node --test tests/reglas.test.mjs" || goto fallo
call npx.cmd -y firebase-tools@latest emulators:exec --only firestore --config "prueba.json" --project demo-myr-reglas "node --test tests/organizador-reglas.test.mjs" || goto fallo
echo Pruebas del emulador correctas. No se modifico el proyecto.
popd
pause
exit /b 0
:falta
echo Se requiere Java 21 o superior y Node.js 24 con npm.
:fallo
echo No se pudo confirmar la prueba. Conserva las reglas actuales.
popd
pause
exit /b 1
