@echo off
cd /d "%~dp0\.."
echo Starting Yuna 3D Web Viewer at http://localhost:4173/web_view/
start "" "http://localhost:4173/web_view/"
python -m http.server 4173
