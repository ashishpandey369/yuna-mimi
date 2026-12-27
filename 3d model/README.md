# Yuna — 3D Model Library

All character assets live inside this folder and share **one base model skeleton** (`base/yuna_base.vrm`) so every hairstyle, dress, cap/accessory, and skin tone fits the exact same girl seamlessly on both **Windows** and **Android**.

## Folder Structure

```text
3d model/
├── catalog.json          # Master manifest linking base model, hairs, dress, caps, skin tone & props
├── README.md             # This guide
├── base/
│   ├── yuna_base.vrm             # Shared rigged base character (drop final VRM here)
│   ├── yuna_base_turnaround.jpg  # Clean A-pose front/side/back reference for 3D generation
│   └── references/               # Original uploaded reference sheets
├── hairs/                # Modular hairstyle meshes (.glb) + hairstyle catalog sheet
├── dress/                # Modular outfit/dress meshes (.glb) + outfits catalog sheet
├── caps/                 # Hats, headphones, sunglasses, bows, crowns, visors (.glb) + sheet
├── skin tone/            # Material tint presets (JSON) applied dynamically to the base skin mesh
└── props/                # Companion items (.glb): kitty, plushies, controller, laptop, blanket
```

## Keeping the Same Model Across Everything

1. **One base rig (`base/yuna_base.vrm`)**: Export the body in **A-pose** with VRM Humanoid bones, standard facial blendshapes (`neutral`, `happy`, `blush`, `pout`, `angry`, `dizzy`, `sleepy`, `blink`, `aa/ih/ou/ee/oh`), and skin mesh named clearly (e.g. `Body_Skin`, `Face_Skin`).
2. **Hairs (`hairs/*.glb`)**: Parented/weighted to the `head` bone with spring bones for natural bounce when dragged or tossed.
3. **Dresses (`dress/*.glb`)**: Weighted to the exact same humanoid armature as `yuna_base.vrm` so every idle, sit, dance, and toss animation works automatically on every outfit.
4. **Caps & Headgear (`caps/*.glb`)**: Rigid accessories attached to the `head` bone (local origin at head center for instant swapping).
5. **Skin Tones (`skin tone/*.json`)**: Instead of duplicating the whole 3D model 6 times, the app tints `Body_Skin` and `Face_Skin` using these hex color + shadow + blush presets.

## Converting Reference Sheets to `.vrm` / `.glb`

1. Upload `base/yuna_base_turnaround.jpg` to an image-to-3D tool (**Tripo 3D**, **Meshy**, **Hyper3D Rodin**, or **Hunyuan3D**) and export `.glb`.
2. Open in **Blender** with the **VRM Add-on for Blender**:
   - Check scale (~0.8m–1.0m chibi unit or normalized in app) and facing (`+Z` forward / VRM standard).
   - Auto-rig to VRM Humanoid bones, add blendshapes & spring bones, and export `base/yuna_base.vrm`.
3. Alternatively, build the modular base directly in **VRoid Studio** (free) to get built-in expressions, hair physics, and clean `.vrm` exports out of the box.
4. Name exported files exactly as listed in `catalog.json` and drop them into their matching folder.
