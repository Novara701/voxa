@echo off
cd /d "%~dp0"
set "PACK=Voxa-Turbo.voxa"
if not exist "%PACK%" set "PACK=..\Voxa-Turbo.voxa"
node desktop\live.bundle.mjs "%PACK%" app
if errorlevel 1 pause
