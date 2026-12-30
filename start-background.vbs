' Double-click to start AI Wedding Moments backend + ngrok silently with NO terminal window.
Dim shell, fso, scriptDir, psCmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
psCmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & scriptDir & "\start-services.ps1"""
shell.Run psCmd, 0, False
