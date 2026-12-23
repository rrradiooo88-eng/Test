@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js가 없습니다. https://nodejs.org 에서 설치한 뒤 다시 실행해 주세요. & pause & exit /b)
node start.mjs
pause
