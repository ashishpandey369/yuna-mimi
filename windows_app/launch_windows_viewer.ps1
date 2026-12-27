$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$port = 4173
$url = "http://localhost:$port/web_view/"

# Start local static server if port not already listening
$listening = Test-NetConnection -ComputerName "localhost" -Port $port -WarningAction SilentlyContinue
if (-not $listening.TcpTestSucceeded) {
  Start-Process -FilePath "python" -ArgumentList "-m http.server $port" -WorkingDirectory $root -WindowStyle Minimized
  Start-Sleep -Milliseconds 800
}

# Launch frameless app window using Edge or Chrome
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
if (Test-Path $edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$url --window-size=1180,760"
} else {
  Start-Process $url
}
