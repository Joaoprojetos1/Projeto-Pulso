@echo off
chcp 65001 >nul
title Ivo - WhatsApp de teste
cd /d "%~dp0"
node ponte.mjs
pause
