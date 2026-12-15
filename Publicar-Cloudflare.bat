@echo off
rem Coloca o MineStrapt na internet, de graca e com https, no Cloudflare.
rem Precisa do Node.js e de uma conta gratis no Cloudflare (peca ajuda de um adulto).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo [ERRO] Instale o Node.js primeiro: https://nodejs.org
    pause
    exit /b 1
)
title MineStrapt Web - publicar no Cloudflare
echo.
echo === 1/2  Entrar na conta do Cloudflare (abre o navegador) ===
call npx --yes wrangler@4 login
if errorlevel 1 goto erro
echo.
echo === 2/2  Mandar o jogo para a internet ===
call npx --yes wrangler@4 deploy
if errorlevel 1 goto erro
echo.
echo ==================================================
echo  PRONTO! Procure acima o endereco que termina em
echo  .workers.dev  e mande para os amigos.
echo ==================================================
pause
exit /b 0
:erro
echo.
echo Deu erro! Tire um print desta janela e mande pro Claude.
pause
exit /b 1
