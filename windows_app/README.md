# Yuna — `windows_app` (Windows Desktop Companion)

Wraps `../web_view/` in a **frameless, always-on-top, transparent desktop companion window** (modeled after TOFU).

## Files
- `tauri.conf.json` — Tauri v2 window config (transparent, frameless, always-on-top, non-taskbar companion).
- `launch_windows_viewer.ps1` — Zero-install launcher that serves the repo locally and opens Yuna in a clean standalone app window (Edge/Chrome `--app` mode).

## Quick Launch (Right Now)
```powershell
.\windows_app\launch_windows_viewer.ps1
```

## Full Native Desktop Build (Next Step)
Initialize Tauri v2 in `windows_app/`, copy `tauri.conf.json`, add Win32 click-through pixel masking + active window-edge tracking so Yuna perches on top of windows and gets tossed around your taskbar.
