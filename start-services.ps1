# Starts AI Wedding Moments backend (port 8001) and ngrok tunnel silently in the background.
$ErrorActionPreference = "SilentlyContinue"

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir  = Join-Path $projectRoot "backend"
$logsDir     = Join-Path $projectRoot "logs"
$pythonExe   = "C:\Users\raghu\AppData\Local\Programs\Python\Python310\python.exe"
$ngrokExe    = "C:\Users\raghu\AppData\Local\Microsoft\WindowsApps\ngrok.exe"

New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

# 1. Start FastAPI backend only if port 8001 is not already listening
$portListening = Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue
if (-not $portListening) {
    $backendOut = Join-Path $logsDir "backend.out.log"
    $backendErr = Join-Path $logsDir "backend.err.log"
    Start-Process -FilePath $pythonExe `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8001" `
        -WorkingDirectory $backendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $backendOut `
        -RedirectStandardError $backendErr
}

# 2. Start ngrok tunnel only if ngrok.exe is not already running
$ngrokRunning = Get-Process -Name "ngrok" -ErrorAction SilentlyContinue
if (-not $ngrokRunning) {
    $ngrokLog = Join-Path $logsDir "ngrok.log"
    Start-Process -FilePath $ngrokExe `
        -ArgumentList "http", "127.0.0.1:8001", "--log=$ngrokLog" `
        -WorkingDirectory $projectRoot `
        -WindowStyle Hidden
}
