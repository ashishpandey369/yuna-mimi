# Yuna — `web_view` (3D Wardrobe & Companion Viewer)

Interactive Three.js viewer for inspecting all **26 generated `.glb` models** inside `../3d model/`, plus skin tone lighting presets, cap overlay fitting, idle bob, and toss physics.

## How to Run Locally
Double-click `start_viewer.bat` or run from `d:\projects\Yuna`:

```powershell
python -m http.server 4173
```

Then open: **http://localhost:4173/web_view/**

*(Browsers require an HTTP server to load local `.glb` and `catalog.json` files.)*
