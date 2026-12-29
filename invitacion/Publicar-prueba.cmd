@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "MYR_NODE="
for %%I in (node.exe) do set "MYR_NODE=%%~$PATH:I"
if not defined MYR_NODE (
  echo Falta Node.js. Instala Node.js 24 con npm desde https://nodejs.org/ y reabri esta ventana.
  pause
  popd
  exit /b 1
)
echo Mili y Rorro - Firebase Hosting - casamiento-ryr
echo.
echo [1] Comprobar archivos y sesion, sin publicar
echo [2] Publicar solamente la prueba de 7 dias en ensayo-myr
echo [3] Salir
echo.
echo La URL de prueba sera temporal y publica. Usa datos de prueba.
"%SystemRoot%\System32\choice.exe" /c 123 /n /m "Elegi 1, 2 o 3: "
if errorlevel 3 goto salir
if errorlevel 2 goto publicar
if not errorlevel 1 goto salir
"%MYR_NODE%" "herramientas\publicar.cjs" --comprobar
goto terminar
:publicar
"%MYR_NODE%" "herramientas\publicar.cjs" --publicar
:terminar
set "MYR_CODIGO=%ERRORLEVEL%"
echo.
pause
popd
exit /b %MYR_CODIGO%
:salir
popd
exit /b 0
