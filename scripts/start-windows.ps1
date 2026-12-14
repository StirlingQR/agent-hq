# Agent HQ starter for Windows.
# Double-click "start-windows.cmd" next to this file (or right-click this file > Run with PowerShell).
# It installs what is needed the first time, builds Agent HQ if needed, starts it on your own computer only
# (127.0.0.1, port 3000) and opens it in your browser. Close this window to stop Agent HQ.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$port = 3000
$url = "http://localhost:$port/chat"

function Stop-WithMessage($text) {
  Write-Host ""
  Write-Host $text -ForegroundColor Red
  Write-Host ""
  Read-Host "Press Enter to close"
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Stop-WithMessage "Node.js is not installed. Get the LTS version from https://nodejs.org, then try again."
}
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Host "Note: Claude Code was not found. Agent HQ will open, but agents cannot answer until you install it" -ForegroundColor Yellow
  Write-Host "from https://claude.com/claude-code and sign in once by typing 'claude' in a terminal." -ForegroundColor Yellow
}

# Already running? Just open it.
$busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host "Something is already running on port $port. Opening $url"
  Start-Process $url
  exit 0
}

if (-not (Test-Path (Join-Path $root "node_modules"))) {
  Write-Host "First run: installing (this takes a few minutes)..."
  npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Stop-WithMessage "npm install failed. See the messages above." }
}

if (-not (Test-Path (Join-Path $root ".next\BUILD_ID"))) {
  Write-Host "Building Agent HQ (only needed once, or after an update)..."
  npm run build
  if ($LASTEXITCODE -ne 0) { Stop-WithMessage "The build failed. See the messages above." }
}

# Open the browser once the server answers.
Start-Job -ScriptBlock {
  param($u)
  for ($i = 0; $i -lt 60; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -Uri $u -TimeoutSec 2 | Out-Null; Start-Process $u; return } catch { Start-Sleep -Seconds 1 }
  }
} -ArgumentList $url | Out-Null

Write-Host ""
Write-Host "Agent HQ is starting at $url" -ForegroundColor Green
Write-Host "Keep this window open while you use it. Close it to stop Agent HQ."
Write-Host ""
npx next start -H 127.0.0.1 -p $port
