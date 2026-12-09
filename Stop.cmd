@echo off
cd /d "%~dp0"
"%~dp0runtime\node.exe" "%~dp0scripts\control.cjs" stop
pause
