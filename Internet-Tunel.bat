@echo off
rem Cria um endereco https://....trycloudflare.com para amigos de OUTRAS casas,
rem usando o servidor deste computador (sem criar conta).
rem O Iniciar-Servidor.bat precisa estar ligado em outra janela!
cd /d "%~dp0"
where cloudflared >nul 2>nul
if errorlevel 1 if not exist cloudflared.exe (
    echo.
    echo [ERRO] Nao achei o cloudflared.
    echo Baixe o "cloudflared-windows-amd64.exe" em
    echo   https://github.com/cloudflare/cloudflared/releases/latest
    echo renomeie para cloudflared.exe e coloque nesta pasta.
    echo.
    pause
    exit /b 1
)
title MineStrapt Web - tunel
echo Procure abaixo uma linha com https://algumacoisa.trycloudflare.com
echo Mande esse endereco para os amigos. Feche esta janela para parar.
echo.
if exist cloudflared.exe (cloudflared.exe tunnel --url http://localhost:8080) else (cloudflared tunnel --url http://localhost:8080)
pause
