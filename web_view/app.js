import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_ROOT = '../3d model/';
const INPUT_ROOT = '../3d model/colab_inputs/';

const state = {
  catalog: null,
  activeTab: 'base',
  selectedMain: 'base/yuna_base_front.glb',
  selectedCap: null,
  capMode: 'overlay', // 'overlay' or 'solo'
  selectedSkin: 'skin_fair_warm',
  autoRotate: true,
  idleBob: true,
  crispProjection: true,
  projAxis: 0, // 0:+Z, 1:-Z, 2:+X, 3:-X
  smoothMesh: false,
  unlitColor: false,
  wireframe: false,
  extraYaw: 0,
  bgMode: 0,
  tossTime: -1,
};

const projAxes = [
  { label: '+Z', dir: new THREE.Vector3(0, 0, 1) },
  { label: '-Z', dir: new THREE.Vector3(0, 0, -1) },
  { label: '+X', dir: new THREE.Vector3(1, 0, 0) },
  { label: '-X', dir: new THREE.Vector3(-1, 0, 0) },
];
const projTexCache = new Map();

const bgPresets = [
  { label: 'Pastel', css: 'radial-gradient(circle at 50% 35%, #fff5f8 0%, #f5dce6 100%)' },
  { label: 'Light', css: 'radial-gradient(circle at 50% 35%, #ffffff 0%, #e9ebf0 100%)' },
  { label: 'Dark', css: 'radial-gradient(circle at 50% 35%, #2d2433 0%, #16111a 100%)' },
];

// DOM
const canvas = document.getElementById('scene');
const viewportWrap = document.querySelector('.viewport-wrap');
const statusPill = document.getElementById('status-pill');
const infoName = document.getElementById('info-name');
const infoStats = document.getElementById('info-stats');
const panelContent = document.getElementById('panel-content');
const capControls = document.getElementById('cap-controls');
const galleryDialog = document.getElementById('gallery-dialog');
const galleryGrid = document.getElementById('gallery-grid');

// Three.js Scene
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;

const scene = new THREE.Scene();

// Studio environment map for soft glossy chibi toy reflections & shine
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;

const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
camera.position.set(0, 1.05, 2.85);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0.58, 0);
controls.minDistance = 0.7;
controls.maxDistance = 7;

// Clean Neutral Studio Lighting (preserves true vertex colors!)
const hemi = new THREE.HemisphereLight(0xffffff, 0xe8e2ea, 1.85);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(2.5, 4.0, 3.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.radius = 4;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xf6f6ff, 0.85);
fillLight.position.set(-3.0, 2.0, 2.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.9);
rimLight.position.set(0, 2.5, -3.5);
scene.add(rimLight);

// Soft Contact Shadow Ground
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 48),
  new THREE.ShadowMaterial({ opacity: 0.16 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const stageGroup = new THREE.Group();
scene.add(stageGroup);

const mainHolder = new THREE.Group();
const capHolder = new THREE.Group();
stageGroup.add(mainHolder);
stageGroup.add(capHolder);

const loader = new GLTFLoader();

function setStatus(text, autoHide = false) {
  statusPill.textContent = text;
  statusPill.classList.remove('hidden');
  if (autoHide) {
    window.clearTimeout(setStatus._t);
    setStatus._t = window.setTimeout(() => statusPill.classList.add('hidden'), 1800);
  }
}

// Fast in-place Laplacian mesh smoother for marching-cubes GLBs
function smoothGeometryPositions(geometry, iterations = 2, factor = 0.45) {
  const posAttr = geometry.attributes.position;
  const index = geometry.index;
  if (!posAttr || !index) return;

  const vCount = posAttr.count;
  const pos = posAttr.array;
  const idx = index.array;

  // Build adjacency sums cleanly using typed arrays (no GC churn)
  const sum = new Float32Array(vCount * 3);
  const cnt = new Uint16Array(vCount);

  for (let iter = 0; iter < iterations; iter++) {
    sum.fill(0);
    cnt.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i];
      const b = idx[i + 1];
      const c = idx[i + 2];

      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2];
      const cx = pos[c * 3], cy = pos[c * 3 + 1], cz = pos[c * 3 + 2];

      sum[a * 3] += bx + cx; sum[a * 3 + 1] += by + cy; sum[a * 3 + 2] += bz + cz; cnt[a] += 2;
      sum[b * 3] += ax + cx; sum[b * 3 + 1] += ay + cy; sum[b * 3 + 2] += az + cz; cnt[b] += 2;
      sum[c * 3] += ax + bx; sum[c * 3 + 1] += ay + by; sum[c * 3 + 2] += az + bz; cnt[c] += 2;
    }

    for (let v = 0; v < vCount; v++) {
      const n = cnt[v];
      if (n === 0) continue;
      const o = v * 3;
      const avgX = sum[o] / n;
      const avgY = sum[o + 1] / n;
      const avgZ = sum[o + 2] / n;
      pos[o] += (avgX - pos[o]) * factor;
      pos[o + 1] += (avgY - pos[o + 1]) * factor;
      pos[o + 2] += (avgZ - pos[o + 2]) * factor;
    }
  }
  posAttr.needsUpdate = true;
}

// Load PNG, flood-fill remove flat off-white background from borders, and crop tightly to character/item
function loadCrispProjectionTexture(pngUrl) {
  if (projTexCache.has(pngUrl)) return projTexCache.get(pngUrl);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, w, h);
      const d = id.data;

      // Sample corner background color
      const br = d[0], bg = d[1], bb = d[2];
      const visited = new Uint8Array(w * h);
      const stack = [];
      const push = (x, y) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const idx = y * w + x;
        if (visited[idx]) return;
        const o = idx * 4;
        const diff = Math.abs(d[o] - br) + Math.abs(d[o + 1] - bg) + Math.abs(d[o + 2] - bb);
        if (diff < 46) {
          visited[idx] = 1;
          stack.push(idx);
        }
      };

      for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
      for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }

      while (stack.length) {
        const idx = stack.pop();
        d[idx * 4 + 3] = 0; // transparent background
        const x = idx % w;
        const y = (idx - x) / w;
        push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
      }

      // Compute tight silhouette bounding box
      let minX = w, minY = h, maxX = 0, maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      ctx.putImageData(id, 0, 0);

      // Crop tightly into crisp texture
      const cw = Math.max(1, maxX - minX + 1);
      const ch = Math.max(1, maxY - minY + 1);
      const crop = document.createElement('canvas');
      crop.width = cw;
      crop.height = ch;
      crop.getContext('2d').drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);

      const tex = new THREE.CanvasTexture(crop);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = pngUrl;
  });
  projTexCache.set(pngUrl, p);
  return p;
}

function buildMaterial(hasVertexColors, projTex = null, localBounds = null) {
  if (state.unlitColor && !(state.crispProjection && projTex)) {
    return new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: hasVertexColors,
      wireframe: state.wireframe,
      side: THREE.DoubleSide,
    });
  }

  const mat = state.unlitColor
    ? new THREE.MeshBasicMaterial({
        color: 0xffffff,
        vertexColors: hasVertexColors,
        wireframe: state.wireframe,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        vertexColors: hasVertexColors,
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.28,
        clearcoatRoughness: 0.32,
        sheen: 0.25,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color(0xfff0f5),
        wireframe: state.wireframe,
        flatShading: false,
        side: THREE.DoubleSide,
      });

  if (state.crispProjection && projTex && localBounds) {
    const axisDir = projAxes[state.projAxis].dir.clone();
    mat.userData.projTex = projTex;
    mat.userData.localBounds = localBounds;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uProjTex = { value: projTex };
      shader.uniforms.uBoxMin = { value: localBounds.min.clone() };
      shader.uniforms.uBoxMax = { value: localBounds.max.clone() };
      shader.uniforms.uFrontDir = { value: axisDir };
      shader.uniforms.uUseXProj = { value: Math.abs(axisDir.x) > 0.5 ? 1.0 : 0.0 };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vObjPos;
          varying vec3 vObjNorm;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vObjPos = position;
          vObjNorm = normalize(normal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uProjTex;
          uniform vec3 uBoxMin;
          uniform vec3 uBoxMax;
          uniform vec3 uFrontDir;
          uniform float uUseXProj;
          varying vec3 vObjPos;
          varying vec3 vObjNorm;`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 _span = max(uBoxMax - uBoxMin, vec3(0.001));
          vec3 _rel = (vObjPos - uBoxMin) / _span;
          float _u = mix(_rel.x, _rel.z, uUseXProj);
          if (uFrontDir.z < -0.5 || uFrontDir.x > 0.5) {
            _u = 1.0 - _u;
          }
          float _v = _rel.y;
          vec4 _ptex = texture2D(uProjTex, vec2(_u, _v));
          float _facing = smoothstep(0.08, 0.48, dot(normalize(vObjNorm), uFrontDir));
          float _inBox = step(0.0, _u) * step(_u, 1.0) * step(0.0, _v) * step(_v, 1.0);
          float _mask = _facing * _inBox * smoothstep(0.15, 0.85, _ptex.a);
          diffuseColor.rgb = mix(diffuseColor.rgb, _ptex.rgb, _mask);`
        );
    };
    mat.customProgramCacheKey = () => `yuna-proj-${state.projAxis}-${state.unlitColor}`;
  }

  return mat;
}

function refreshAllMaterials() {
  stageGroup.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      const hasCol = Boolean(obj.geometry.attributes?.color);
      const tex = obj.userData.projTex || null;
      const bounds = obj.userData.localBounds || null;
      obj.material?.dispose();
      obj.material = buildMaterial(hasCol, tex, bounds);
    }
  });
}

// Lift crushed dark TripoSR vertex colors so skin, eyes, hair & outfit pop vividly
function enhanceVertexColors(geometry) {
  const colAttr = geometry.attributes.color;
  if (!colAttr) return;
  const isByte = colAttr.array instanceof Uint8Array || colAttr.array instanceof Uint16Array;
  const maxVal = colAttr.array instanceof Uint16Array ? 65535 : (colAttr.array instanceof Uint8Array ? 255 : 1);
  if (!geometry.userData.rawColors) {
    geometry.userData.rawColors = colAttr.array.slice();
  }
  const src = geometry.userData.rawColors;
  const dst = colAttr.array;
  const itemSize = colAttr.itemSize;
  for (let i = 0; i < colAttr.count; i++) {
    const o = i * itemSize;
    for (let c = 0; c < 3; c++) {
      const v = Math.max(0, Math.min(1, src[o + c] / maxVal));
      const lifted = Math.min(1, Math.pow(v, 0.58) * 1.12);
      dst[o + c] = isByte ? Math.round(lifted * maxVal) : lifted;
    }
  }
  colAttr.needsUpdate = true;
}

function normalizeAndOrientModel(root, targetHeight = 1.18, projTex = null) {
  // Ultra-HD 320 / HD 224 GLBs are already exported upright (Y-up) and Laplacian-smoothed!
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);

  let verts = 0;
  let tris = 0;

  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      const geo = obj.geometry;

      // Save pristine raw positions for toggling Extra Smooth on/off
      if (!geo.userData.rawPositions && geo.attributes.position) {
        geo.userData.rawPositions = new Float32Array(geo.attributes.position.array);
      }

      if (state.smoothMesh) {
        smoothGeometryPositions(geo, 2, 0.45);
      }

      geo.computeVertexNormals();
      geo.computeBoundingBox();
      const localBounds = geo.boundingBox ? geo.boundingBox.clone() : null;

      obj.userData.projTex = projTex;
      obj.userData.localBounds = localBounds;

      const hasCol = Boolean(geo.attributes?.color);
      obj.material?.dispose();
      obj.material = buildMaterial(hasCol, projTex, localBounds);
      obj.castShadow = true;
      obj.receiveShadow = true;

      const pos = geo.attributes.position;
      if (pos) verts += pos.count;
      tris += geo.index ? geo.index.count / 3 : (pos ? pos.count / 3 : 0);
    }
  });

  // Compute upright bounding box and normalize height + sit feet on y = 0
  const wrap = new THREE.Group();
  wrap.add(root);
  wrap.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrap);
  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDim = Math.max(size.y, size.x, size.z, 0.001);
  const scale = targetHeight / maxDim;
  wrap.scale.setScalar(scale);
  wrap.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(wrap);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  wrap.position.x -= scaledCenter.x;
  wrap.position.z -= scaledCenter.z;
  wrap.position.y -= scaledBox.min.y;

  // Center front-facing yaw
  wrap.rotation.y = state.extraYaw;

  return { wrap, verts, tris: Math.round(tris) };
}

function disposeGroup(group) {
  while (group.children.length > 0) {
    const child = group.children.pop();
    child.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
  }
}

function applySkinTint() {
  if (!state.catalog) return;
  if (state.selectedSkin === 'skin_fair_warm') {
    // Keep neutral white studio lighting by default so model colors stay accurate
    hemi.color.set(0xffffff);
    hemi.groundColor.set(0xe8e2ea);
    keyLight.color.set(0xffffff);
    return;
  }
  const preset = state.catalog.skinTones.find((s) => s.id === state.selectedSkin);
  if (!preset) return;
  keyLight.color.set(preset.hex);
  hemi.groundColor.set(preset.shadowHex);
}

function loadGlb(relPath, label, { asOverlay = false } = {}) {
  const url = encodeURI(MODEL_ROOT + relPath);
  const pngUrl = thumbFor(relPath);
  setStatus(`Loading ${label}…`);

  const projPromise = loadCrispProjectionTexture(pngUrl);

  loader.load(
    url,
    async (gltf) => {
      const projTex = await projPromise;
      const target = asOverlay ? capHolder : mainHolder;
      disposeGroup(target);
      const { wrap, verts, tris } = normalizeAndOrientModel(gltf.scene, asOverlay ? 0.55 : 1.18, projTex);
      target.add(wrap);

      if (asOverlay) {
        applyCapTransform();
        capControls.hidden = false;
      } else {
        state.selectedMain = relPath;
        infoName.textContent = label;
        infoStats.textContent = `${verts.toLocaleString()} verts • ${tris.toLocaleString()} tris`;
      }
      applySkinTint();
      setStatus(`Loaded ${label}`, true);
    },
    undefined,
    (err) => {
      console.error(err);
      setStatus(`Could not load ${relPath}`);
    }
  );
}

function applyCapTransform() {
  const y = parseFloat(document.getElementById('cap-y').value);
  const z = parseFloat(document.getElementById('cap-z').value);
  const s = parseFloat(document.getElementById('cap-scale').value);
  capHolder.position.set(0, y, z);
  capHolder.scale.setScalar(s);
  document.getElementById('cap-y-val').textContent = y.toFixed(2);
  document.getElementById('cap-z-val').textContent = z.toFixed(2);
  document.getElementById('cap-scale-val').textContent = s.toFixed(2);
}

function thumbFor(filePath) {
  return encodeURI(INPUT_ROOT + filePath.replace(/\.glb$/i, '.png'));
}

function renderPanel() {
  if (!state.catalog) return;
  panelContent.innerHTML = '';

  if (state.activeTab === 'base') {
    const grid = document.createElement('div');
    grid.className = 'card-grid';
    grid.appendChild(makeCard({
      label: 'Yuna Base (Full Body)',
      meta: 'Full body w/ legs',
      thumb: thumbFor('base/yuna_base_front.glb'),
      selected: state.selectedMain === 'base/yuna_base_front.glb',
      onClick: () => {
        loadGlb('base/yuna_base_front.glb', 'Yuna Base (Full Body)');
        renderPanel();
      },
    }));
    panelContent.appendChild(grid);

    const refBox = document.createElement('div');
    refBox.className = 'ref-box';
    refBox.innerHTML = `<h3>Turnaround Sheet</h3><img class="ref-img" src="${encodeURI(MODEL_ROOT + 'base/yuna_base_turnaround.jpg')}" alt="Yuna turnaround reference" />`;
    panelContent.appendChild(refBox);
    return;
  }

  if (state.activeTab === 'hairs') {
    const hint = document.createElement('div');
    hint.className = 'ref-box';
    hint.style.marginTop = '0';
    hint.style.marginBottom = '10px';
    hint.innerHTML = `<p style="margin:0;font-size:12px;color:#7b616e;">Hair models are <strong>head-and-shoulders busts</strong> (no legs). Check the <strong>Base</strong> or <strong>Dress</strong> tab for full-body models.</p>`;
    panelContent.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    state.catalog.hairs.forEach((h) => {
      grid.appendChild(makeCard({
        label: h.label,
        meta: 'Bust • ' + h.color,
        thumb: thumbFor(h.file),
        selected: state.selectedMain === h.file,
        onClick: () => {
          disposeGroup(capHolder);
          state.selectedCap = null;
          capControls.hidden = true;
          loadGlb(h.file, h.label);
          renderPanel();
        },
      }));
    });
    panelContent.appendChild(grid);
    return;
  }

  if (state.activeTab === 'dress') {
    const grid = document.createElement('div');
    grid.className = 'card-grid';
    state.catalog.dresses.forEach((d) => {
      grid.appendChild(makeCard({
        label: d.label,
        meta: 'Full body • ' + d.category,
        thumb: thumbFor(d.file),
        selected: state.selectedMain === d.file,
        onClick: () => {
          loadGlb(d.file, d.label);
          renderPanel();
        },
      }));
    });
    panelContent.appendChild(grid);
    return;
  }

  if (state.activeTab === 'caps') {
    const modeRow = document.createElement('div');
    modeRow.className = 'mode-toggle';
    ['overlay', 'solo'].forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `chip ${state.capMode === m ? 'active' : ''}`;
      b.textContent = m === 'overlay' ? 'Attach on Head' : 'Inspect Solo';
      b.addEventListener('click', () => {
        state.capMode = m;
        renderPanel();
      });
      modeRow.appendChild(b);
    });
    panelContent.appendChild(modeRow);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    state.catalog.caps.filter((c) => c.file).forEach((c) => {
      const selected = state.capMode === 'overlay' ? state.selectedCap === c.file : state.selectedMain === c.file;
      grid.appendChild(makeCard({
        label: c.label,
        meta: state.capMode === 'overlay' ? 'Overlay fit' : 'Solo view',
        thumb: thumbFor(c.file),
        selected,
        onClick: () => {
          if (state.capMode === 'overlay') {
            state.selectedCap = c.file;
            loadGlb(c.file, c.label, { asOverlay: true });
          } else {
            disposeGroup(capHolder);
            state.selectedCap = null;
            capControls.hidden = true;
            loadGlb(c.file, c.label);
          }
          renderPanel();
        },
      }));
    });
    panelContent.appendChild(grid);
    return;
  }

  if (state.activeTab === 'skin') {
    const list = document.createElement('div');
    list.className = 'skin-grid';
    state.catalog.skinTones.forEach((s) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `skin-card ${state.selectedSkin === s.id ? 'selected' : ''}`;
      card.innerHTML = `
        <span class="swatch" style="background: ${s.hex}"></span>
        <div>
          <div class="card-label">${s.label}</div>
          <div class="card-meta">Base ${s.hex} • Blush ${s.blushHex}</div>
        </div>`;
      card.addEventListener('click', () => {
        state.selectedSkin = s.id;
        applySkinTint();
        setStatus(`Skin tone lighting: ${s.label}`, true);
        renderPanel();
      });
      list.appendChild(card);
    });
    panelContent.appendChild(list);
  }
}

function makeCard({ label, meta, thumb, selected, onClick }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `asset-card ${selected ? 'selected' : ''}`;
  btn.innerHTML = `
    <img class="thumb" src="${thumb}" alt="${label}" loading="lazy" />
    <div class="card-label">${label}</div>
    <div class="card-meta">${meta}</div>`;
  btn.addEventListener('click', onClick);
  return btn;
}

function openGallery() {
  if (!state.catalog) return;
  galleryGrid.innerHTML = '';
  const all = [
    { label: 'Yuna Base', file: 'base/yuna_base_front.glb', meta: 'Full Body' },
    ...state.catalog.dresses.map((x) => ({ label: x.label, file: x.file, meta: 'Dress' })),
    ...state.catalog.hairs.map((x) => ({ label: x.label, file: x.file, meta: 'Hair Bust' })),
    ...state.catalog.caps.filter((c) => c.file).map((x) => ({ label: x.label, file: x.file, meta: 'Cap' })),
  ];
  all.forEach((item) => {
    galleryGrid.appendChild(makeCard({
      label: item.label,
      meta: item.meta,
      thumb: thumbFor(item.file),
      selected: state.selectedMain === item.file,
      onClick: () => {
        disposeGroup(capHolder);
        state.selectedCap = null;
        capControls.hidden = true;
        loadGlb(item.file, item.label);
        galleryDialog.close();
      },
    }));
  });
  galleryDialog.showModal();
}

// Wire UI
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    state.activeTab = tab.dataset.tab;
    renderPanel();
  });
});

document.getElementById('btn-rotate').addEventListener('click', (e) => {
  state.autoRotate = !state.autoRotate;
  e.currentTarget.classList.toggle('active', state.autoRotate);
  e.currentTarget.setAttribute('aria-pressed', String(state.autoRotate));
});

document.getElementById('btn-float').addEventListener('click', (e) => {
  state.idleBob = !state.idleBob;
  e.currentTarget.classList.toggle('active', state.idleBob);
  e.currentTarget.setAttribute('aria-pressed', String(state.idleBob));
});

document.getElementById('btn-crisp').addEventListener('click', (e) => {
  state.crispProjection = !state.crispProjection;
  e.currentTarget.classList.toggle('active', state.crispProjection);
  e.currentTarget.setAttribute('aria-pressed', String(state.crispProjection));
  refreshAllMaterials();
});

document.getElementById('btn-flip-proj').addEventListener('click', (e) => {
  state.projAxis = (state.projAxis + 1) % projAxes.length;
  e.currentTarget.textContent = `Proj: ${projAxes[state.projAxis].label}`;
  refreshAllMaterials();
});

document.getElementById('btn-smooth').addEventListener('click', (e) => {
  state.smoothMesh = !state.smoothMesh;
  e.currentTarget.classList.toggle('active', state.smoothMesh);
  e.currentTarget.setAttribute('aria-pressed', String(state.smoothMesh));
  stageGroup.traverse((obj) => {
    if (obj.isMesh && obj.geometry?.userData?.rawPositions) {
      obj.geometry.attributes.position.array.set(obj.geometry.userData.rawPositions);
      if (state.smoothMesh) smoothGeometryPositions(obj.geometry, 2, 0.45);
      obj.geometry.attributes.position.needsUpdate = true;
      obj.geometry.computeVertexNormals();
    }
  });
});

document.getElementById('btn-unlit').addEventListener('click', (e) => {
  state.unlitColor = !state.unlitColor;
  e.currentTarget.classList.toggle('active', state.unlitColor);
  e.currentTarget.setAttribute('aria-pressed', String(state.unlitColor));
  refreshAllMaterials();
});

document.getElementById('btn-wireframe').addEventListener('click', (e) => {
  state.wireframe = !state.wireframe;
  e.currentTarget.classList.toggle('active', state.wireframe);
  e.currentTarget.setAttribute('aria-pressed', String(state.wireframe));
  refreshAllMaterials();
});

document.getElementById('btn-turn').addEventListener('click', () => {
  state.extraYaw = (state.extraYaw + Math.PI / 2) % (Math.PI * 2);
  mainHolder.children.forEach((c) => { c.rotation.y = state.extraYaw; });
});

document.getElementById('btn-bg').addEventListener('click', (e) => {
  state.bgMode = (state.bgMode + 1) % bgPresets.length;
  const preset = bgPresets[state.bgMode];
  viewportWrap.style.background = preset.css;
  e.currentTarget.textContent = `BG: ${preset.label}`;
});

document.getElementById('btn-toss').addEventListener('click', () => {
  state.tossTime = 0;
  setStatus('Wheee! ♡', true);
});

document.getElementById('btn-reset').addEventListener('click', () => {
  camera.position.set(0, 1.05, 2.85);
  controls.target.set(0, 0.58, 0);
  stageGroup.rotation.set(0, 0, 0);
  controls.update();
});

document.getElementById('btn-gallery').addEventListener('click', openGallery);
document.getElementById('btn-close-gallery').addEventListener('click', () => galleryDialog.close());

document.getElementById('btn-clear-cap').addEventListener('click', () => {
  disposeGroup(capHolder);
  state.selectedCap = null;
  capControls.hidden = true;
  renderPanel();
});

['cap-y', 'cap-z', 'cap-scale'].forEach((id) => {
  document.getElementById(id).addEventListener('input', applyCapTransform);
});

function resize() {
  const w = viewportWrap.clientWidth || 1;
  const h = viewportWrap.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// Animation Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const t = clock.elapsedTime;

  if (state.autoRotate) {
    stageGroup.rotation.y += dt * 0.45;
  }

  let yOffset = state.idleBob ? Math.sin(t * 2.2) * 0.025 : 0;
  let tilt = 0;

  if (state.tossTime >= 0) {
    state.tossTime += dt;
    const p = state.tossTime / 0.85;
    if (p >= 1) {
      state.tossTime = -1;
    } else {
      yOffset += Math.sin(p * Math.PI) * 0.58;
      tilt = Math.sin(p * Math.PI * 2) * 0.16;
      stageGroup.rotation.y += dt * 6.5 * (1 - p);
    }
  }

  stageGroup.position.y = yOffset;
  stageGroup.rotation.z = tilt;

  controls.update();
  renderer.render(scene, camera);
}

async function init() {
  resize();
  animate();
  try {
    const res = await fetch(MODEL_ROOT + 'catalog.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.catalog = await res.json();
    renderPanel();
    loadGlb(state.catalog.character.baseModel, 'Yuna Base (Full Body)');
  } catch (err) {
    console.error(err);
    setStatus('Serve via HTTP (run start_viewer.bat) to load GLB files');
  }
}

init();
