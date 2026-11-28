$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
Write-Host "FinCore setup - Windows PowerShell" -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 22 is required." }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker Desktop is required." }
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host "Created .env. Replace JWT secrets before continuing." -ForegroundColor Yellow }
if (-not (Test-Path "analytics-service/.venv")) { py -3.11 -m venv analytics-service/.venv }
& "analytics-service/.venv/Scripts/python.exe" -m pip install --upgrade pip
& "analytics-service/.venv/Scripts/python.exe" -m pip install -r analytics-service/requirements.txt
npm install
docker compose up -d postgres redis analytics
npm run db:generate
Write-Host "Setup dependencies installed. Next run: npm run db:migrate, npm run db:seed" -ForegroundColor Green
