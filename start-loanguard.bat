@echo off
REM Double-click to start LoanGuard (needs Node.js and agent\.env with your key)
cd /d "%~dp0landing"
if not exist node_modules call npm install
if not exist dist\app.html call npm run build
cd /d "%~dp0agent"
start "" http://localhost:8787/app.html
node src/server.js
pause
