@echo off
echo Stopping AI Wedding Moments background services...

taskkill /F /IM ngrok.exe >nul 2>&1

for /f "tokens=5" %%p in ('netstat -aon ^| findstr ":8001 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%p >nul 2>&1
)

echo Done. Backend (port 8001) and ngrok have been stopped.
pause
