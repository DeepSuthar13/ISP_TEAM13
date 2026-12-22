@echo off
REM Double-click to start LoanGuard on this computer (needs Node.js and supabase\dev\.env with your database address and keys)
cd /d "%~dp0landing"
if not exist node_modules call npm install
if not exist dist\app.html call npm run build
cd /d "%~dp0supabase\dev"
if not exist node_modules call npm install
start "" http://localhost:8787/app.html
node server.mjs
pause
