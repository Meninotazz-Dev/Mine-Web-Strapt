@echo off
rem Liga o servidor do MineStrapt Web neste computador. Precisa do Node.js (nodejs.org, versao LTS).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo [ERRO] Nao achei o Node.js neste computador.
    echo Baixe a versao LTS em https://nodejs.org , instale e abra este .bat de novo.
    echo.
    pause
    exit /b 1
)
title MineStrapt Web - servidor
echo Na primeira vez o Windows pergunta sobre o Firewall:
echo marque "Redes privadas" e clique em "Permitir acesso".
node servidor.js %1
pause
