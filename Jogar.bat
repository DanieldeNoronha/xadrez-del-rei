@echo off
chcp 65001 >nul
title Xadrez Jacaranda
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo O jogo precisa do Node.js. Instale em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Preparando o jogo pela primeira vez. Isso pode levar um minuto...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)
curl -s -o nul http://localhost:4173/
if not errorlevel 1 (
  start "" http://localhost:4173/
  exit /b 0
)
echo Abrindo o jogo no navegador. Deixe esta janela aberta enquanto joga.
call npm run jogar
pause
