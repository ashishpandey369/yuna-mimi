import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
  wireframe: false,
  bgMode: 0, // 0 pastel, 1 studio light, 2 dark
  tossTime: -1,
};

const bgPresets = [
  { label: 'Pastel', css: 'radial-gradient(circle at 50% 35%, #fff5f8 0%, #f5dce6 100%)', fog: 0xf7e3eb },
  { label: 'Light', css: 'radial-gradient(circle at 50% 35%, #ffffff 0%, #e9ebf0 100%)', fog: 0xedeff3 },
  { label: 'Dark', css: 'radial-gradient(circle at 50% 35%, #2d2433 0%, #16111a 100%)', fog: 0x1e1824 },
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
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
camera.position.set(0, 1.05, 2.9);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0.58, 0);
controls.minDistance = 0.8;
controls.maxDistance = 7;

// Soft Pastel Studio Lighting
const hemi = new THREE.HemisphereLight(0xfff4f8, 0xdfc3d0, 1.35);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xfff7f2, 1.45);
keyLight.position.set(2.5, 4, 3);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.radius = 4;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xf6c1d7, 0.9);
rimLight.position.set(-2.5, 2.2, -2.5);
scene.add(rimLight);

const skinFill = new THREE.PointLight(0xffe2d1, 0.8, 8);
skinFill.position.set(0, 1.4, 2.2);
scene.add(skinFill);

// Soft Contact Shadow Ground
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(1.5, 48),
  new THREE.ShadowMaterial({ opacity: 0.18 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Root character group for idle bob + toss physics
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

function normalizeModel(root, targetHeight = 1.18) {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.y, size.x, size.z, 0.001);
  const scale = targetHeight / maxDim;
  root.scale.setScalar(scale);

  // Recompute bounds after scaling so feet sit cleanly on y = 0
  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;

  let verts = 0;
  let tris = 0;
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.geometry) {
        const pos = obj.geometry.attributes.position;
        if (pos) verts += pos.count;
        tris += obj.geometry.index ? obj.geometry.index.count / 3 : (pos ? pos.count / 3 : 0);
      }
      // Enable vertex colors nicely if TripoSR exported them
      if (obj.material) {
        obj.material.wireframe = state.wireframe;
        if (obj.geometry?.attributes?.color) {
          obj.material.vertexColors = true;
        }
        obj.material.needsUpdate = true;
      }
    }
  });
  return { verts, tris: Math.round(tris) };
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
  const preset = state.catalog.skinTones.find((s) => s.id === state.selectedSkin);
  if (!preset) return;
  skinFill.color.set(preset.hex);
  rimLight.color.set(preset.blushHex);
  hemi.groundColor.set(preset.shadowHex);
}

function loadGlb(relPath, label, { asOverlay = false } = {}) {
  const url = encodeURI(MODEL_ROOT + relPath);
  setStatus(`Loading ${label}…`);

  loader.load(
    url,
    (gltf) => {
      const target = asOverlay ? capHolder : mainHolder;
      disposeGroup(target);
      const model = gltf.scene;
      // TripoSR sometimes exports facing sideways; keep neutral front orientation
      const stats = normalizeModel(model, asOverlay ? 0.55 : 1.18);
      target.add(model);

      if (asOverlay) {
        applyCapTransform();
        capControls.hidden = false;
      } else {
        state.selectedMain = relPath;
        infoName.textContent = label;
        infoStats.textContent = `${stats.verts.toLocaleString()} verts • ${stats.tris.toLocaleString()} tris`;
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
      label: 'Yuna Base (Front)',
      meta: 'Shared base .glb',
      thumb: thumbFor('base/yuna_base_front.glb'),
      selected: state.selectedMain === 'base/yuna_base_front.glb',
      onClick: () => {
        loadGlb('base/yuna_base_front.glb', 'Yuna Base (Front)');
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
    const grid = document.createElement('div');
    grid.className = 'card-grid';
    state.catalog.hairs.forEach((h) => {
      grid.appendChild(makeCard({
        label: h.label,
        meta: h.color,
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
        meta: d.category,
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

    const note = document.createElement('div');
    note.className = 'ref-box';
    note.innerHTML = `<h3>Note</h3><p style="margin:0;font-size:12px;color:#7b616e;line-height:1.45;">Adjusts warm key/blush lighting live for preview. Once rigged as a <code>.vrm</code>, these presets directly tint <code>Body_Skin</code> &amp; <code>Face_Skin</code> textures.</p>`;
    panelContent.appendChild(note);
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
    { label: 'Yuna Base', file: 'base/yuna_base_front.glb', meta: 'Base' },
    ...state.catalog.hairs.map((x) => ({ label: x.label, file: x.file, meta: 'Hair' })),
    ...state.catalog.dresses.map((x) => ({ label: x.label, file: x.file, meta: 'Dress' })),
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

document.getElementById('btn-wireframe').addEventListener('click', (e) => {
  state.wireframe = !state.wireframe;
  e.currentTarget.classList.toggle('active', state.wireframe);
  e.currentTarget.setAttribute('aria-pressed', String(state.wireframe));
  scene.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      obj.material.wireframe = state.wireframe;
    }
  });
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
  camera.position.set(0, 1.05, 2.9);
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

// Init
async function init() {
  resize();
  animate();
  try {
    const res = await fetch(MODEL_ROOT + 'catalog.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.catalog = await res.json();
    renderPanel();
    loadGlb(state.catalog.character.baseModel, 'Yuna Base (Front)');
  } catch (err) {
    console.error(err);
    setStatus('Serve via HTTP (run start_viewer.bat) to load GLB files');
  }
}

init();
