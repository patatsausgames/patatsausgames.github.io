// PatatSaus Games: a tiny Dutch-Japanese world to walk around on.
import * as THREE from 'three';

const R = 10;                 // planet radius
const SPEED = 2.6;            // walking speed in world units per second
const TURN = 2.6;             // turn speed in radians per second
const UP = new THREE.Vector3(0, 1, 0);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const C = {
  grass: 0x93bd6c, grass2: 0x84b062, grass3: 0x9fc677, path: 0xe6d6a8,
  delft: 0x1f3c88, delftLight: 0x4f7cc0, porcelain: 0xf6f7fb, sauce: 0xf2d06b,
  cream: 0xfff6dc, wood: 0xb88a5a, woodDark: 0x7a5634, vermilion: 0xd4462f,
  ink: 0x2b2d36, sakura: 0xf4bccb, sakura2: 0xeaa0b4, pine: 0x3f6d4c, pine2: 0x4f7f58,
  brick: 0x9c4a36, brick2: 0x7e3a2c, gableGreen: 0x3e5a4a, stone: 0xbdb8ac, white: 0xf4efe6,
  bark: 0x6b4a36, red: 0xc8372d, window: 0xf8f1dd, mill: 0x56705a, roof: 0x3b3d40,
};

/* ---------- cel shading (hard light steps) and ink outlines ---------- */
const toonRamp = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
toonRamp.needsUpdate = true;
function M(opts = {}) {
  const { roughness, metalness, flatShading, ...rest } = opts;
  return new THREE.MeshToonMaterial({ gradientMap: toonRamp, ...rest });
}
const INK = 0x1b1d2e;
const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const NO_OUTLINE = new Set(['PlaneGeometry', 'CircleGeometry', 'RingGeometry']);
function addOutlines(root, thickness = 0.045, material = outlineMat) {
  const list = [];
  root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !o.userData.isOutline && !o.userData.noOutline && !NO_OUTLINE.has(o.geometry.type)) list.push(o);
  });
  root.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  for (const m of list) {
    m.geometry.computeBoundingSphere();
    m.getWorldScale(ws);
    const r = Math.max(m.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z), 0.05);
    const hull = new THREE.Mesh(m.geometry, material);
    hull.scale.setScalar(1 + thickness / r);
    hull.userData = { ...m.userData, isOutline: true };
    m.add(hull);
  }
}

/* ---------- helpers ---------- */
const matCache = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) {
    matCache.set(key, M({ color, ...extra }));
  }
  return matCache.get(key);
}
function mesh(geo, color, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function sph(lat, lon) {
  const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo));
}
const _basis = new THREE.Matrix4();
// Stand obj on the planet at direction dir, with its local +z pointing toward faceDir.
function orient(obj, dir, { face = UP, yaw = 0, lift = 0 } = {}) {
  const y = dir.clone().normalize();
  let f = face.clone().sub(y.clone().multiplyScalar(y.dot(face)));
  if (f.lengthSq() < 1e-6) f = new THREE.Vector3(0, 0, 1).sub(y.clone().multiplyScalar(y.z));
  f.normalize();
  const x = new THREE.Vector3().crossVectors(y, f);
  _basis.makeBasis(x, y, f);
  obj.quaternion.setFromRotationMatrix(_basis);
  if (yaw) obj.rotateY(yaw);
  obj.position.copy(y).multiplyScalar(R + lift);
  return obj;
}
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(42);

const lanternMat = M({ color: C.cream, roughness: 1, flatShading: true, emissive: 0xffd58a, emissiveIntensity: 0.6 });
const windowMat = M({ color: C.window, roughness: 1, flatShading: true, emissive: 0xffc96a, emissiveIntensity: 0 });

/* ---------- canvas textures ---------- */
function drawEmblem(ctx, cx, cy, s, colors) {
  // fries
  ctx.fillStyle = colors.fries;
  const fries = [[-0.27, -0.1, 0.32, -0.21], [-0.13, -0.22, 0.42, -0.09], [0, -0.28, 0.48, 0], [0.13, -0.2, 0.4, 0.09], [0.27, -0.08, 0.3, 0.21]];
  for (const [x, top, h, rot] of fries) {
    ctx.save();
    ctx.translate(cx + x * s, cy + (top + h) * s * 0.5);
    ctx.rotate(rot);
    ctx.fillRect(-0.045 * s, -h * s * 0.5 - (top < -0.2 ? 0.08 * s : 0), 0.09 * s, h * s);
    ctx.restore();
  }
  // dollop
  ctx.fillStyle = colors.sauce;
  ctx.beginPath();
  ctx.ellipse(cx - 0.1 * s, cy + 0.04 * s, 0.13 * s, 0.09 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 0.08 * s, cy + 0.03 * s, 0.14 * s, 0.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // cone
  ctx.fillStyle = colors.cone;
  ctx.beginPath();
  ctx.moveTo(cx - 0.33 * s, cy + 0.1 * s);
  ctx.lineTo(cx + 0.33 * s, cy + 0.1 * s);
  ctx.lineTo(cx + 0.21 * s, cy + 0.48 * s);
  ctx.lineTo(cx - 0.21 * s, cy + 0.48 * s);
  ctx.closePath();
  ctx.fill();
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------- renderer, scene, camera ---------- */
const canvas = document.getElementById('world');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);

const hemi = new THREE.HemisphereLight(0xdfeaff, 0x8a7a5a, 1.5);
scene.add(hemi);

/* ---------- planet ---------- */
const landmarks = [];   // walk-to spots with an info card
const obstacles = [];   // { dir, rad }
const clickables = [];

const pathStops = [
  [sph(90, 0), sph(70, 180)], [sph(70, 180), sph(22, 160)],
  [sph(90, 0), sph(16, 255)], [sph(90, 0), sph(26, 78)],
];
const pathSamples = [];
for (const [a, b] of pathStops) {
  for (let i = 0; i <= 40; i++) pathSamples.push(a.clone().lerp(b, i / 40).normalize());
}

const planetGeo = new THREE.IcosahedronGeometry(R, 9);
{
  const pos = planetGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();
  const cen = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    cen.set(0, 0, 0);
    for (let k = 0; k < 3; k++) cen.add(v.fromBufferAttribute(pos, i + k));
    cen.normalize();
    let onPath = false;
    for (const p of pathSamples) { if (cen.angleTo(p) < 0.055) { onPath = true; break; } }
    const r = rand();
    col.setHex(onPath ? C.path : r < 0.5 ? C.grass : r < 0.85 ? C.grass2 : C.grass3);
    for (let k = 0; k < 3; k++) col.toArray(colors, (i + k) * 3);
  }
  planetGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
const planet = new THREE.Mesh(planetGeo, M({ vertexColors: true, roughness: 1, flatShading: true }));
planet.receiveShadow = true;
scene.add(planet);

function addObstacle(worldPos, radius) {
  obstacles.push({ dir: worldPos.clone().normalize(), rad: radius / R });
}
function addLandmark(key, group, dir, radius) {
  group.traverse((o) => { o.userData.landmark = key; });
  clickables.push(group);
  addObstacle(dir.clone().multiplyScalar(R), radius);
  landmarks.push({ key, dir: dir.clone().normalize(), rad: radius / R, near: (radius + 2.2) / R });
}

/* ---------- landmarks ---------- */
// Torii gate: the welcome spot
{
  const g = new THREE.Group();
  for (const x of [-1.05, 1.05]) {
    const p = mesh(new THREE.CylinderGeometry(0.13, 0.16, 2.5, 8), C.vermilion);
    p.position.set(x, 1.25, 0);
    g.add(p);
    const base = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 8), C.ink);
    base.position.set(x, 0.09, 0);
    g.add(base);
  }
  const kasagi = mesh(new THREE.BoxGeometry(3.1, 0.18, 0.34), C.ink);
  kasagi.position.y = 2.6;
  g.add(kasagi);
  const shimaki = mesh(new THREE.BoxGeometry(2.9, 0.16, 0.3), C.vermilion);
  shimaki.position.y = 2.45;
  g.add(shimaki);
  const nuki = mesh(new THREE.BoxGeometry(2.6, 0.13, 0.2), C.vermilion);
  nuki.position.y = 1.95;
  g.add(nuki);
  const dir = sph(70, 180);
  orient(g, dir);
  scene.add(g);
  g.traverse((o) => { o.userData.landmark = 'welcome'; });
  clickables.push(g);
  for (const x of [-1.05, 1.05]) addObstacle(g.localToWorld(new THREE.Vector3(x, 0, 0)), 0.35);
  landmarks.push({ key: 'welcome', dir, rad: 0.02, near: 4.2 / R, stop: 0.6 / R });
}

// Windmill: the studio
const sails = new THREE.Group();
{
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.75, 1.15, 3.2, 8), C.mill);
  base.position.y = 1.6;
  g.add(base);
  const plinth = mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.5, 8), C.brick);
  plinth.position.y = 0.25;
  g.add(plinth);
  const gallery = mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.1, 8), C.wood);
  gallery.position.y = 1.4;
  g.add(gallery);
  const cap = mesh(new THREE.ConeGeometry(0.9, 1.0, 8), C.roof);
  cap.position.y = 3.65;
  g.add(cap);
  const door = mesh(new THREE.BoxGeometry(0.42, 0.7, 0.1), C.woodDark);
  door.position.set(0, 0.85, 1.12);
  g.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.08), windowMat);
  win.position.set(0, 2.4, 0.86);
  g.add(win);
  // sails
  sails.position.set(0, 3.25, 0.95);
  const hub = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.3, 8), C.ink);
  hub.rotation.x = Math.PI / 2;
  sails.add(hub);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    const stock = mesh(new THREE.BoxGeometry(0.08, 2.5, 0.06), C.white);
    stock.position.y = 1.25;
    arm.add(stock);
    const cloth = mesh(new THREE.BoxGeometry(0.5, 1.85, 0.03), i % 2 ? C.porcelain : C.cream);
    cloth.position.set(0.3, 1.45, 0);
    arm.add(cloth);
    for (let k = 0; k < 5; k++) {
      const lath = mesh(new THREE.BoxGeometry(0.56, 0.035, 0.05), C.white);
      lath.position.set(0.3, 0.6 + k * 0.42, 0.02);
      lath.userData.noOutline = true;
      arm.add(lath);
    }
    arm.rotation.z = (i * Math.PI) / 2;
    sails.add(arm);
  }
  g.add(sails);
  const dir = sph(16, 255);
  orient(g, dir);
  scene.add(g);
  addLandmark('studio', g, dir, 1.4);
}

// Snack stand with a noren curtain: the first game
let snackStand;
{
  const g = new THREE.Group();
  const counter = mesh(new THREE.BoxGeometry(2.6, 1.0, 1.3), C.wood);
  counter.position.y = 0.5;
  g.add(counter);
  const top = mesh(new THREE.BoxGeometry(2.75, 0.1, 1.45), C.woodDark);
  top.position.y = 1.05;
  g.add(top);
  for (const [x, z] of [[-1.2, 0.6], [1.2, 0.6], [-1.2, -0.6], [1.2, -0.6]]) {
    const post = mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), C.woodDark);
    post.position.set(x, 1.8, z);
    g.add(post);
  }
  const roof = mesh(new THREE.BoxGeometry(3.1, 0.14, 1.9), C.delft);
  roof.position.set(0, 2.62, 0);
  roof.rotation.x = -0.12;
  g.add(roof);
  // sign board
  const signTex = canvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fff6dc'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f3c88';
    ctx.font = '900 70px "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PatatSaus', w / 2, h / 2 + 4);
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.08), [
    mat(C.cream), mat(C.cream), mat(C.cream), mat(C.cream),
    M({ map: signTex, roughness: 1 }), mat(C.cream),
  ]);
  sign.position.set(0, 3.05, 0.55);
  sign.castShadow = true;
  g.add(sign);
  // noren: three hanging panels sharing one emblem
  const norenTex = canvasTex(600, 300, (ctx, w, h) => {
    ctx.fillStyle = '#1f3c88'; ctx.fillRect(0, 0, w, h);
    drawEmblem(ctx, w / 2, h * 0.36, 230, { fries: '#f2d06b', sauce: '#fff6dc', cone: '#f6f7fb' });
  });
  const norenPanels = [];
  for (let i = 0; i < 3; i++) {
    const t = norenTex.clone();
    t.repeat.set(1 / 3, 1);
    t.offset.set(i / 3, 0);
    t.needsUpdate = true;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.8), M({ map: t, roughness: 1, side: THREE.DoubleSide }));
    panel.position.set((i - 1) * 0.88, 2.1, 0.68);
    panel.castShadow = true;
    norenPanels.push(panel);
    g.add(panel);
  }
  g.userData.noren = norenPanels;
  // a big fry cone on the roof
  const cone = mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.55, 8), C.porcelain);
  cone.position.set(0.95, 2.98, -0.2);
  g.add(cone);
  for (let i = 0; i < 5; i++) {
    const fry = mesh(new THREE.BoxGeometry(0.08, 0.45, 0.08), C.sauce);
    fry.position.set(0.95 + (i - 2) * 0.1, 3.35, -0.2 + ((i % 2) - 0.5) * 0.08);
    fry.rotation.z = (i - 2) * 0.15;
    g.add(fry);
  }
  // stools
  for (const x of [-0.7, 0.7]) {
    const stool = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 8), C.vermilion);
    stool.position.set(x, 0.28, 1.15);
    g.add(stool);
  }
  const dir = sph(22, 160);
  orient(g, dir);
  scene.add(g);
  addLandmark('game', g, dir, 1.6);
  snackStand = g;
}

// Postbox: contact
{
  const g = new THREE.Group();
  const base = mesh(new THREE.BoxGeometry(0.8, 0.25, 0.8), C.stone);
  base.position.y = 0.12;
  g.add(base);
  const body = mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.2, 14), C.red);
  body.position.y = 0.85;
  g.add(body);
  const capTop = mesh(new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.red);
  capTop.position.y = 1.45;
  g.add(capTop);
  const slot = mesh(new THREE.BoxGeometry(0.34, 0.06, 0.06), C.ink);
  slot.position.set(0, 1.2, 0.34);
  slot.userData.noOutline = true;
  g.add(slot);
  const plate = mesh(new THREE.BoxGeometry(0.3, 0.22, 0.04), C.white);
  plate.position.set(0, 0.85, 0.36);
  plate.userData.noOutline = true;
  g.add(plate);
  // bench next to it
  const seat = mesh(new THREE.BoxGeometry(1.4, 0.1, 0.45), C.wood);
  seat.position.set(-1.3, 0.45, 0);
  g.add(seat);
  for (const x of [-1.85, -0.75]) {
    const leg = mesh(new THREE.BoxGeometry(0.1, 0.45, 0.4), C.woodDark);
    leg.position.set(x, 0.22, 0);
    g.add(leg);
  }
  const dir = sph(26, 78);
  orient(g, dir);
  scene.add(g);
  addLandmark('contact', g, dir, 0.7);
  addObstacle(g.localToWorld(new THREE.Vector3(-1.3, 0, 0)), 0.7);
}

/* ---------- scenery ---------- */
function canalHouse(color, gable, h) {
  const g = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(1.0, h, 0.9), color);
  body.position.y = h / 2;
  g.add(body);
  for (let s = 0; s < 3; s++) {
    const step = mesh(new THREE.BoxGeometry(0.8 - s * 0.25, 0.22, 0.9), color);
    step.position.y = h + 0.11 + s * 0.22;
    g.add(step);
  }
  const trim = mesh(new THREE.BoxGeometry(0.3, 0.12, 0.92), C.white);
  trim.position.y = h + 0.72;
  g.add(trim);
  for (let r = 0; r < Math.floor(h / 0.7); r++) {
    for (const x of [-0.24, 0.24]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.04), windowMat);
      w.position.set(x, 0.55 + r * 0.7, 0.46);
      w.userData.noOutline = true;
      g.add(w);
    }
  }
  const door = mesh(new THREE.BoxGeometry(0.3, 0.5, 0.04), gable);
  door.position.set(0, 0.25, 0.47);
  g.add(door);
  return g;
}
[[-18, 203, C.brick, C.gableGreen, 2.3], [-17, 210, C.delft, C.ink, 2.9], [-16, 217, C.brick2, C.gableGreen, 2.5], [-15, 224, 0x5b6f5d, C.ink, 2.1]]
  .forEach(([lat, lon, color, door, h]) => {
    const g = canalHouse(color, door, h);
    const dir = sph(lat, lon);
    orient(g, dir);
    scene.add(g);
    addObstacle(dir.clone().multiplyScalar(R), 0.7);
  });
function sakuraTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 6), C.bark);
  trunk.position.y = 0.7;
  trunk.rotation.z = 0.08;
  g.add(trunk);
  const blobs = [[0, 1.75, 0, 0.75], [0.55, 1.55, 0.2, 0.55], [-0.5, 1.6, -0.15, 0.6], [0.1, 2.15, -0.2, 0.5]];
  blobs.forEach(([x, y, z, r], i) => {
    const b = mesh(new THREE.IcosahedronGeometry(r, 0), i % 2 ? C.sakura2 : C.sakura);
    b.position.set(x, y, z);
    g.add(b);
  });
  g.scale.setScalar(scale);
  return g;
}
function pineTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.1, 0.17, 1.6, 6), C.bark);
  trunk.position.y = 0.8;
  trunk.rotation.z = -0.15;
  g.add(trunk);
  [[0.15, 1.5, 0, 0.7], [-0.35, 1.9, 0.1, 0.55], [0.3, 2.2, -0.1, 0.45]].forEach(([x, y, z, r], i) => {
    const b = mesh(new THREE.IcosahedronGeometry(r, 0), i % 2 ? C.pine2 : C.pine);
    b.position.set(x, y, z);
    b.scale.y = 0.45;
    g.add(b);
  });
  g.scale.setScalar(scale);
  return g;
}
function bush() {
  const b = mesh(new THREE.IcosahedronGeometry(0.35 + rand() * 0.2, 0), rand() < 0.5 ? C.pine2 : 0x6e9b58);
  b.position.y = 0.2;
  const g = new THREE.Group();
  g.add(b);
  return g;
}
function lantern() {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.15, 6), C.stone);
  base.position.y = 0.08;
  g.add(base);
  const post = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.7, 6), C.stone);
  post.position.y = 0.5;
  g.add(post);
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.36), lanternMat);
  light.castShadow = true;
  light.position.y = 1.0;
  g.add(light);
  const roof = mesh(new THREE.ConeGeometry(0.42, 0.3, 4), C.stone);
  roof.position.y = 1.3;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  return g;
}

const sakuraSpots = [[52, 140, 1], [38, 212, 1.1], [32, 118, 0.9], [-35, 30, 1.2], [58, 300, 1], [-55, 180, 1.1]];
const sakuraDirs = [];
for (const [lat, lon, s] of sakuraSpots) {
  const dir = sph(lat, lon);
  const t = sakuraTree(s);
  orient(t, dir, { yaw: rand() * 6 });
  scene.add(t);
  addObstacle(dir.clone().multiplyScalar(R), 0.45);
  sakuraDirs.push({ dir, s });
}
for (const [lat, lon, s] of [[48, 55, 1], [34, 305, 1.1], [-25, 140, 1], [-50, 250, 1.2], [6, 15, 0.9], [-5, 110, 1], [60, 222, 0.9]]) {
  const dir = sph(lat, lon);
  const t = pineTree(s);
  orient(t, dir, { yaw: rand() * 6 });
  scene.add(t);
  addObstacle(dir.clone().multiplyScalar(R), 0.4);
}
for (const [lat, lon] of [[64, 168], [64, 192], [30, 70]]) {
  const l = lantern();
  orient(l, sph(lat, lon));
  scene.add(l);
  addObstacle(sph(lat, lon).multiplyScalar(R), 0.3);
}
// scattered bushes, kept away from paths and landmarks
for (let i = 0; i < 60; i++) {
  const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
  if (pathSamples.some((p) => p.angleTo(dir) < 0.12)) continue;
  if (obstacles.some((o) => o.dir.angleTo(dir) < o.rad + 0.12)) continue;
  const b = bush();
  orient(b, dir, { yaw: rand() * 6 });
  scene.add(b);
}

// Pond with lily pads
{
  const dir = sph(44, 12);
  const g = new THREE.Group();
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.6, 18), M({ color: C.delftLight, roughness: 0.35 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.06;
  water.receiveShadow = true;
  g.add(water);
  const rim = mesh(new THREE.TorusGeometry(1.62, 0.12, 4, 18), C.stone);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.06;
  g.add(rim);
  for (const [x, z] of [[0.5, 0.3], [-0.6, -0.4], [0.1, -0.8]]) {
    const pad = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 8), 0x5f9a4e);
    pad.position.set(x, 0.09, z);
    pad.userData.noOutline = true;
    g.add(pad);
  }
  orient(g, dir);
  scene.add(g);
  addObstacle(dir.clone().multiplyScalar(R), 1.7);
}

// Tulip field in Dutch stripes
{
  const spots = [];
  const rowColors = [0xe0453a, 0xf08a24, 0xf2c84b, 0xee8fb0, 0xf6f2ea, 0xb03a6f];
  let row = 0;
  for (let lat = -10; lat <= 9; lat += 2.4, row++) {
    for (let lon = 298; lon <= 344; lon += 2.2) {
      spots.push({ dir: sph(lat + (rand() - 0.5) * 0.6, lon + (rand() - 0.5) * 0.6), color: rowColors[row % rowColors.length] });
    }
  }
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4), mat(0x4f8a3c), spots.length);
  const heads = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.06, 0.2, 6), M({ roughness: 1, flatShading: true }), spots.length);
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  spots.forEach((s, i) => {
    orient(o, s.dir, { lift: 0.25 });
    o.updateMatrix();
    stems.setMatrixAt(i, o.matrix);
    orient(o, s.dir, { lift: 0.55 });
    o.updateMatrix();
    heads.setMatrixAt(i, o.matrix);
    heads.setColorAt(i, col.setHex(s.color));
  });
  stems.castShadow = heads.castShadow = true;
  scene.add(stems, heads);
}

// Clouds drifting around the planet
const cloudMat = M({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.92 });
function makeCloud(size = 1) {
  const g = new THREE.Group();
  const puffs = 4 + Math.floor(rand() * 4);
  const width = puffs * 0.62;
  // flat-bottomed base
  const base = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), cloudMat);
  base.scale.set(width * 0.62, 0.42, 0.75);
  g.add(base);
  // round puffs on top, biggest in the middle
  for (let k = 0; k < puffs; k++) {
    const t = puffs === 1 ? 0.5 : k / (puffs - 1);
    const r = 0.45 + Math.sin(t * Math.PI) * 0.55 + rand() * 0.2;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), cloudMat);
    puff.position.set((t - 0.5) * width * 0.95, r * 0.45 + rand() * 0.15, (rand() - 0.5) * 0.4);
    g.add(puff);
  }
  g.scale.setScalar(size);
  return g;
}
const cloudRig = new THREE.Group();
scene.add(cloudRig);
for (let i = 0; i < 12; i++) {
  const g = makeCloud(0.7 + rand() * 0.5);
  const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
  orient(g, dir, { lift: 10.5 + rand() * 2.5, yaw: rand() * 6 });
  cloudRig.add(g);
}

/* ---------- far-away planets: room to grow ---------- */
const farPlanets = [];
const skyRing = new THREE.Group(); // centred on the camera, yaw follows the player's turning
scene.add(skyRing);
const cloudBand = new THREE.Group();
skyRing.add(cloudBand);
let skyYaw = 0;
{
  const palette = [[0xf4bccb, 0xeaa0b4], [0xf2d06b, 0xe8c25a], [0x9fc0ea, 0x86ade0], [0xb9d39a, 0xa5c584], [0xd9c8f0, 0xc7b2e8], [0xf5d2b0, 0xeec09a]];
  const extras = ['trees', 'ring', 'moon', 'houses', 'ring', 'moon', 'trees', 'houses', 'ring', 'moon', 'trees'];
  const defs = extras.map((extra, i) => {
    const az = (i / extras.length) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const el = -0.3 + rand() * 0.27;
    const dist = 150 + rand() * 50;
    const [a, b] = palette[i % palette.length];
    return [Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, -Math.cos(az) * Math.cos(el) * dist, 2.6 + rand() * 3, a, b, extra];
  });
  for (let i = 0; i < 16; i++) {
    const az = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const el = -0.34 + rand() * 0.36;
    const dist = 70 + rand() * 55;
    const c = makeCloud(3.2 + rand() * 3.5);
    c.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, -Math.cos(az) * Math.cos(el) * dist);
    c.lookAt(0, c.position.y, 0);
    cloudBand.add(c);
  }
  for (const [x, y, z, r, a, bCol, extra] of defs) {
    const g = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(r, 1);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    const col = new THREE.Color();
    for (let i = 0; i < colors.length; i += 9) {
      col.setHex(rand() < 0.6 ? a : bCol);
      for (let k = 0; k < 3; k++) col.toArray(colors, i + k * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const body = new THREE.Mesh(geo, M({ vertexColors: true, roughness: 1, flatShading: true, emissive: a, emissiveIntensity: 0.45 }));
    g.add(body);
    if (extra === 'ring') {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 1.75, 40), M({ color: 0xf6f7fb, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.6, emissive: 0xf6f7fb, emissiveIntensity: 0.4 }));
      ring.rotation.set(Math.PI / 2.4, 0.3, 0);
      g.add(ring);
    }
    if (extra === 'moon') {
      const moonPivot = new THREE.Group();
      const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.28, 0), mat(0xf6f7fb, { emissive: 0xffffff, emissiveIntensity: 0.15 }));
      moon.position.set(r * 1.9, 0, 0);
      moonPivot.add(moon);
      moonPivot.rotation.z = 0.4;
      g.add(moonPivot);
      g.userData.moon = moonPivot;
    }
    if (extra === 'trees' || extra === 'houses') {
      for (let i = 0; i < 7; i++) {
        const d = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
        const bit = extra === 'trees'
          ? new THREE.Mesh(new THREE.ConeGeometry(r * 0.12, r * 0.35, 5), mat(0x3f6d4c))
          : new THREE.Mesh(new THREE.BoxGeometry(r * 0.18, r * 0.22, r * 0.18), mat(i % 2 ? C.brick : C.porcelain));
        bit.position.copy(d).multiplyScalar(r * 1.02);
        bit.quaternion.setFromUnitVectors(UP, d);
        bit.translateY(r * 0.1);
        g.add(bit);
      }
    }
    g.position.set(x, y, z);
    g.rotation.set(rand() * 3, rand() * 3, 0);
    g.userData.spin = (rand() - 0.5) * 0.08;
    skyRing.add(g);
    farPlanets.push(g);
  }
}

/* ---------- fries: the player and the locals ---------- */
function makeFry({ band = C.delft, sauce = C.cream, sauce2 = null } = {}) {
  const body = new THREE.Group();
  const cone = mesh(new THREE.CylinderGeometry(0.4, 0.2, 0.72, 10), C.porcelain);
  cone.position.y = 0.42;
  body.add(cone);
  const bandMesh = mesh(new THREE.CylinderGeometry(0.405, 0.37, 0.12, 10), band);
  bandMesh.position.y = 0.72;
  bandMesh.userData.noOutline = true;
  body.add(bandMesh);
  const friesPos = [[-0.2, 0.05, -0.18], [-0.08, -0.12, -0.05], [0.06, 0.1, 0.05], [0.18, -0.05, 0.15], [0, 0.15, 0.2], [-0.15, 0.12, 0.2]];
  friesPos.forEach(([x, z, rot]) => {
    const f = mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), C.sauce);
    f.position.set(x, 0.95, z);
    f.rotation.z = rot;
    body.add(f);
  });
  const dollop = mesh(new THREE.IcosahedronGeometry(0.2, 1), sauce);
  dollop.scale.set(1.2, 0.7, 1);
  dollop.position.set(0.05, 0.86, -0.12);
  body.add(dollop);
  if (sauce2 !== null) {
    const d2 = mesh(new THREE.IcosahedronGeometry(0.15, 1), sauce2);
    d2.scale.set(1.2, 0.7, 1);
    d2.position.set(-0.14, 0.88, 0.02);
    body.add(d2);
  }
  for (const x of [-0.13, 0.13]) {
    const eye = mesh(new THREE.SphereGeometry(0.05, 8, 6), C.ink);
    eye.position.set(x, 0.5, -0.34);
    eye.userData.noOutline = true;
    body.add(eye);
  }
  const blush = mat(0xf2a7a0);
  for (const x of [-0.24, 0.24]) {
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), blush);
    b.position.set(x, 0.42, -0.33);
    b.rotation.y = Math.PI + (x > 0 ? -0.6 : 0.6);
    body.add(b);
  }
  return body;
}
const buddy = new THREE.Group();
const buddyBody = makeFry();
buddy.add(buddyBody);
const pivot = new THREE.Object3D();
scene.add(pivot);
buddy.position.set(0, R, 0);
pivot.add(buddy);


/* ---------- the locals: fries who wander and talk ---------- */
// Their names, sauces and lines are read from index.html, so they can be edited without a rebuild.
const npcs = [];
const npcHomes = [sph(58, 120), sph(40, 232), sph(30, 40), sph(5, 175), sph(-8, 318), sph(-30, 95)];
const bubbleTex = canvasTex(128, 96, (ctx) => {
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1b1d2e'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.roundRect(8, 8, 112, 60, 26); ctx.moveTo(48, 66); ctx.lineTo(40, 90); ctx.lineTo(66, 66);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(44, 60, 20, 10);
  ctx.fillStyle = '#1b1d2e';
  for (const x of [42, 64, 86]) { ctx.beginPath(); ctx.arc(x, 38, 7, 0, Math.PI * 2); ctx.fill(); }
});
document.querySelectorAll('[data-npc]').forEach((el, i) => {
  const lines = [...el.querySelectorAll('p')].map((p) => p.innerHTML.trim()).filter(Boolean);
  if (!lines.length) return;
  const hex = (v, d) => (v ? parseInt(v.replace('#', ''), 16) : d);
  const npcPivot = new THREE.Object3D();
  const holder = new THREE.Group();
  const body = makeFry({ band: hex(el.dataset.band, C.delft), sauce: hex(el.dataset.sauce, C.cream), sauce2: el.dataset.sauce2 ? hex(el.dataset.sauce2) : null });
  holder.add(body);
  holder.position.set(0, R, 0);
  holder.scale.setScalar(0.9);
  npcPivot.add(holder);
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false }));
  bubble.scale.set(0.62, 0.46, 1);
  bubble.position.set(0.25, R + 1.75, 0);
  bubble.visible = false;
  npcPivot.add(bubble);
  const home = npcHomes[i % npcHomes.length];
  npcPivot.quaternion.setFromUnitVectors(UP, home);
  npcPivot.rotateY(rand() * 6);
  scene.add(npcPivot);
  const npc = { name: el.dataset.npc, dot: el.dataset.sauce || '#FFF6DC', lines, line: 0, pivot: npcPivot, body, bubble, home, target: null, wait: 1 + rand() * 3, walking: false, cooldown: false };
  holder.traverse((o) => { o.userData.npc = npcs.length; });
  clickables.push(holder);
  npcs.push(npc);
});

const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
shadowBlob.rotation.x = -Math.PI / 2;
shadowBlob.position.set(0, R + 0.03, 0);
pivot.add(shadowBlob);

// ink outlines on everything except the ground, petals and the tulip field
scene.children.slice().forEach((child) => {
  if (child === planet || child.isInstancedMesh || child === skyRing) return;
  addOutlines(child, child === cloudRig ? 0.06 : 0.045);
});
addOutlines(skyRing, 0.45);
{
  const rim = new THREE.Mesh(planet.geometry, outlineMat);
  rim.scale.setScalar((R + 0.07) / R);
  rim.userData.isOutline = true;
  planet.add(rim);
}

/* ---------- camera rig and light follow the player ---------- */
const camRig = new THREE.Object3D();
scene.add(camRig);
camRig.add(camera);
const CAM_FINAL = new THREE.Vector3(0, R + 4.4, 7.6);
const CAM_START = new THREE.Vector3(0, R + 16, 22);
camera.position.copy(reduceMotion ? CAM_FINAL : CAM_START);
camera.rotation.x = -0.34;

const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(7, R + 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
sun.shadow.camera.top = 13; sun.shadow.camera.bottom = -13;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 0.03;
const sunTarget = new THREE.Object3D();
sunTarget.position.set(0, R, 0);
camRig.add(sun, sunTarget);
sun.target = sunTarget;


/* ---------- day, sunset and night, following the visitor's clock ---------- */
const hourParam = parseFloat(new URLSearchParams(location.search).get('hour'));
function currentHour() {
  if (!Number.isNaN(hourParam)) return ((hourParam % 24) + 24) % 24;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}
// Sunrise and sunset roughly as in the Netherlands, shifting with the seasons
function sunTimes() {
  const now = new Date();
  const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
  const c = Math.cos((2 * Math.PI * (doy - 172)) / 365);
  return { rise: 7.05 - 1.7 * c, set: 19.25 + 2.75 * c };
}
// [hour, sky top, sky middle, horizon, sun colour, sun strength, ambient colour, ambient strength, night 0..1, warm 0..1]
function skyKeys() {
  const { rise, set } = sunTimes();
  const night = ['#070d26', '#111b45', '#1f2a5c', 0x9fb4ff, 0.7, 0x5563a8, 0.9, 1, 0];
  return [
    [0, ...night],
    [rise - 1.5, '#0e1638', '#2b3066', '#5c4d80', 0x9fb0ff, 0.45, 0x4a4f86, 0.55, 0.85, 0.2],
    [rise, '#6d95d6', '#f2a7a2', '#ffd08c', 0xffc98f, 1.4, 0xd8c8e8, 1.1, 0.1, 0.9],
    [rise + 1.5, '#4f9be8', '#a3cdf5', '#f0f8ff', 0xfff4dc, 2.5, 0xe6f0ff, 1.55, 0, 0],
    [set - 1.6, '#4f9be8', '#a3cdf5', '#f7f2e2', 0xfff1d6, 2.3, 0xe6f0ff, 1.5, 0, 0.1],
    [set - 0.4, '#5a73b8', '#f09a8e', '#ffb56b', 0xffb070, 1.7, 0xf0c8b8, 1.2, 0.05, 1],
    [set + 0.5, '#28336d', '#8a5a8c', '#e27b5a', 0xff8a5c, 0.9, 0x8a6a96, 0.8, 0.45, 0.8],
    [set + 1.5, '#0b1330', '#18224d', '#2b2f62', 0x9fb4ff, 0.7, 0x5563a8, 0.9, 1, 0.1],
    [24, ...night],
  ];
}
const _ca = new THREE.Color(), _cb = new THREE.Color();
function mixHex(a, b, t) { return _ca.set(a).lerp(_cb.set(b), t).getStyle(); }
function mixNum(a, b, t) { return a + (b - a) * t; }

// stars and a sun/moon disc live in the sky ring
const starGeo = new THREE.BufferGeometry();
{
  const pts = [];
  for (let i = 0; i < 500; i++) {
    const az = rand() * Math.PI * 2, el = -0.4 + Math.pow(rand(), 0.7) * 1.9;
    pts.push(Math.sin(az) * Math.cos(el) * 190, Math.sin(el) * 190, -Math.cos(az) * Math.cos(el) * 190);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xfff8e8, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false });
skyRing.add(new THREE.Points(starGeo, starMat));
const orb = new THREE.Group();
const orbDisc = new THREE.Mesh(new THREE.CircleGeometry(7, 32), new THREE.MeshBasicMaterial({ color: 0xffe3a3, fog: false }));
const orbGlow = new THREE.Mesh(new THREE.CircleGeometry(14, 32), new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.25, depthWrite: false }));
orbGlow.position.z = -0.5;
orb.add(orbGlow, orbDisc);
skyRing.add(orb);

let isNight = false;
function updateSky() {
  const h = currentHour();
  const keys = skyKeys();
  let i = 0;
  while (i < keys.length - 2 && h >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const t = THREE.MathUtils.clamp((h - a[0]) / Math.max(b[0] - a[0], 0.001), 0, 1);
  const root = document.documentElement.style;
  root.setProperty('--sky-top', mixHex(a[1], b[1], t));
  root.setProperty('--sky-mid', mixHex(a[2], b[2], t));
  root.setProperty('--sky-bottom', mixHex(a[3], b[3], t));
  sun.color.set(a[4]).lerp(_cb.set(b[4]), t);
  sun.intensity = mixNum(a[5], b[5], t);
  hemi.color.set(a[6]).lerp(_cb.set(b[6]), t);
  hemi.intensity = mixNum(a[7], b[7], t);
  const night = mixNum(a[8], b[8], t);
  const warm = mixNum(a[9], b[9], t);

  starMat.opacity = Math.max(0, (night - 0.3) / 0.7);
  lanternMat.emissiveIntensity = 0.5 + night * 2.2;
  windowMat.emissiveIntensity = Math.max(0, night - 0.2) * 1.4;
  cloudMat.color.set(0xffffff).lerp(_cb.set(0xffc2a8), warm * 0.7).lerp(_cb.set(0x55618f), night * 0.75);
  cloudMat.opacity = 0.92 - night * 0.35;

  // the sun crosses the sky by day, the moon by night, both setting behind the planet's edge
  const { rise, set } = sunTimes();
  const day = h >= rise - 0.3 && h <= set + 0.3;
  let p;
  if (day) p = (h - rise + 0.3) / (set - rise + 0.6);
  else p = ((h - set - 0.3 + 24) % 24) / (24 - (set - rise + 0.6));
  const el = -0.46 + Math.sin(Math.PI * p) * 1.3;
  const az = -0.9 + p * 1.8;
  orb.position.set(Math.sin(az) * Math.cos(el) * 175, Math.sin(el) * 175, -Math.cos(az) * Math.cos(el) * 175);
  orb.lookAt(0, 0, 0);
  orbDisc.material.color.set(day ? (warm > 0.5 ? 0xffb36b : 0xfff1c4) : 0xf3f1e6);
  orbGlow.material.color.set(day ? (warm > 0.5 ? 0xff9a5c : 0xffe7a8) : 0xc9d4ff);
  orbDisc.scale.setScalar(day ? 1 : 0.6);
  orbGlow.scale.setScalar(day ? 1 + warm * 0.6 : 0.7);

  if ((night > 0.35) !== isNight) {
    isNight = night > 0.35;
    document.body.classList.toggle('is-night', isNight);
  }
}
updateSky();
setInterval(updateSky, 20000);

/* ---------- falling petals ---------- */
const PETALS = reduceMotion ? 0 : 70;
const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.06), new THREE.MeshBasicMaterial({ color: 0xf7c6d3, side: THREE.DoubleSide }), Math.max(PETALS, 1));
petals.count = PETALS;
scene.add(petals);
const petalState = [];
for (let i = 0; i < PETALS; i++) {
  const tree = sakuraDirs[i % sakuraDirs.length];
  const y = tree.dir;
  const t1 = new THREE.Vector3().crossVectors(y, Math.abs(y.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
  const t2 = new THREE.Vector3().crossVectors(y, t1);
  petalState.push({ y, t1, t2, s: tree.s, h: rand() * 2.2, ox: (rand() - 0.5) * 2, oz: (rand() - 0.5) * 2, speed: 0.25 + rand() * 0.25, phase: rand() * 6 });
}
const _p = new THREE.Object3D();
function updatePetals(dt, time) {
  for (let i = 0; i < PETALS; i++) {
    const p = petalState[i];
    p.h -= p.speed * dt;
    if (p.h < 0.02) { p.h = 2.2 * p.s; p.ox = (rand() - 0.5) * 2; p.oz = (rand() - 0.5) * 2; }
    const sway = Math.sin(time * 1.3 + p.phase) * 0.35;
    _p.position.copy(p.y).multiplyScalar(R + p.h)
      .addScaledVector(p.t1, (p.ox + sway) * p.s)
      .addScaledVector(p.t2, p.oz * p.s);
    _p.rotation.set(time * 2 + p.phase, time + p.phase, 0);
    _p.updateMatrix();
    petals.setMatrixAt(i, _p.matrix);
  }
  petals.instanceMatrix.needsUpdate = true;
}

/* ---------- input ---------- */
const keys = new Set();
const keyMap = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
window.addEventListener('keydown', (e) => {
  if (document.body.classList.contains('plain')) return;
  if (talking && (e.code === 'KeyE' || (['Enter', 'Space'].includes(e.code) && !(e.target.closest && e.target.closest('a, button'))))) {
    e.preventDefault();
    nextLine();
    return;
  }
  const k = keyMap[e.code];
  if (!k) return;
  if (e.target.closest && e.target.closest('a, button, input, textarea')) return;
  keys.add(k);
  e.preventDefault();
  hideHint();
});
window.addEventListener('keyup', (e) => { const k = keyMap[e.code]; if (k) keys.delete(k); });
window.addEventListener('blur', () => keys.clear());

let target = null; // { dir, stop }
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const marker = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
scene.add(marker);
let markerLife = 0;

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([planet, ...clickables], true);
  if (!hits.length) return;
  hideHint();
  const key = hits[0].object.userData.landmark;
  if (key) { goTo(key); return; }
  const who = hits[0].object.userData.npc;
  if (who !== undefined) {
    npcs[who].cooldown = false;
    target = { npc: who, dir: npcUp(npcs[who]), stop: 0.2 };
    return;
  }
  const dir = hits[0].point.clone().normalize();
  target = { dir, stop: 0.02 };
  orient(marker, dir, { lift: 0.06 });
  marker.rotateX(-Math.PI / 2);
  markerLife = 1;
});

function goTo(key) {
  const l = landmarks.find((x) => x.key === key);
  if (!l) return;
  target = { dir: l.dir, stop: l.stop ?? l.rad + 0.08 };
}
document.querySelectorAll('[data-go]').forEach((btn) => {
  btn.addEventListener('click', () => { hideHint(); goTo(btn.dataset.go); });
});

/* ---------- movement ---------- */
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
function playerUp(out = new THREE.Vector3()) { return out.copy(UP).applyQuaternion(pivot.quaternion); }
const _bo = new THREE.Vector3();
function blockedMove(prevUp, nextUp, self = null) {
  for (const o of obstacles) {
    const a = nextUp.angleTo(o.dir);
    if (a < o.rad + 0.035 && a < prevUp.angleTo(o.dir)) return true;
  }
  for (const n of npcs) {
    if (n === self) continue;
    _bo.copy(UP).applyQuaternion(n.pivot.quaternion);
    const a = nextUp.angleTo(_bo);
    if (a < 0.085 && a < prevUp.angleTo(_bo)) return true;
  }
  return false;
}
let walking = false;
const prevUp = new THREE.Vector3();
const nextUp = new THREE.Vector3();
function move(dt) {
  let fwd = 0, turn = 0;
  if (keys.has('f')) fwd += 1;
  if (keys.has('b')) fwd -= 0.6;
  if (keys.has('l')) turn += 1;
  if (keys.has('r')) turn -= 1;
  if (fwd || turn) target = null;

  if (target && target.npc !== undefined) target.dir = npcUp(npcs[target.npc], target.dir || new THREE.Vector3());
  if (target) {
    _v.copy(target.dir).applyQuaternion(_q.copy(pivot.quaternion).invert());
    const ang = Math.acos(THREE.MathUtils.clamp(_v.y, -1, 1));
    if (ang < target.stop) {
      target = null;
    } else {
      const err = Math.atan2(-_v.x, -_v.z);
      turn = THREE.MathUtils.clamp(err * 3, -1, 1);
      fwd = Math.abs(err) < 0.5 ? Math.min(1, ang * R * 1.5 + 0.25) : 0.1;
    }
  }
  if (turn) {
    pivot.rotateY(turn * TURN * dt);
    skyYaw -= turn * TURN * dt;
  }
  walking = false;
  if (fwd) {
    playerUp(prevUp);
    _q.copy(pivot.quaternion);
    const step = (-fwd * SPEED * dt) / R;
    let moved = false;
    // try straight ahead first, then slide diagonally around whatever is in the way
    for (const off of [0, 0.6, -0.6, 1.2, -1.2]) {
      pivot.quaternion.copy(_q);
      if (off) pivot.rotateY(off);
      pivot.rotateX(off ? step * 0.8 : step);
      if (off) pivot.rotateY(-off);
      playerUp(nextUp);
      if (!blockedMove(prevUp, nextUp)) { moved = true; break; }
    }
    if (moved) {
      walking = true;
      stuck = 0;
    } else {
      pivot.quaternion.copy(_q);
      stuck += dt;
      if (stuck > 1.2) target = null;
    }
  }
}
let stuck = 0;


/* ---------- the locals: behaviour and conversations ---------- */
const _su = new THREE.Vector3();
function npcUp(n, out = new THREE.Vector3()) { return out.copy(UP).applyQuaternion(n.pivot.quaternion); }
const _tq = new THREE.Quaternion(), _tv = new THREE.Vector3();
function turnToward(pv, dir, dt, speed) {
  _tv.copy(dir).applyQuaternion(_tq.copy(pv.quaternion).invert());
  const err = Math.atan2(-_tv.x, -_tv.z);
  pv.rotateY(THREE.MathUtils.clamp(err * 3, -1, 1) * speed * dt);
  return { err, ang: Math.acos(THREE.MathUtils.clamp(_tv.y, -1, 1)) };
}
const _nq = new THREE.Quaternion(), _nu = new THREE.Vector3(), _nn = new THREE.Vector3(), _pu = new THREE.Vector3();
function updateNpcs(dt, time) {
  playerUp(_pu);
  for (const n of npcs) {
    npcUp(n, _nu);
    const dPlayer = _nu.angleTo(_pu);
    n.bubble.visible = talking !== n && dPlayer < 0.75 && dPlayer > 0.2;
    n.walking = false;
    if (talking === n || dPlayer < 0.26) {
      turnToward(n.pivot, _pu, dt, 2);
    } else if (!reduceMotion) {
      if (!n.target) {
        n.wait -= dt;
        if (n.wait <= 0) {
          const t1 = new THREE.Vector3().crossVectors(n.home, Math.abs(n.home.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
          const t2 = new THREE.Vector3().crossVectors(n.home, t1);
          n.target = n.home.clone().addScaledVector(t1, (rand() - 0.5) * 0.9).addScaledVector(t2, (rand() - 0.5) * 0.9).normalize();
        }
      } else {
        const { err, ang } = turnToward(n.pivot, n.target, dt, 1.6);
        if (ang < 0.03) {
          n.target = null;
          n.wait = 1.5 + rand() * 3.5;
        } else if (Math.abs(err) < 0.5) {
          _nq.copy(n.pivot.quaternion);
          n.pivot.rotateX((-0.9 * dt) / R);
          npcUp(n, _nn);
          if (blockedMove(_nu, _nn, n) || _nn.angleTo(_pu) < 0.12) {
            n.pivot.quaternion.copy(_nq);
            n.target = null;
            n.wait = 0.5 + rand() * 1.5;
          } else {
            n.walking = true;
          }
        }
      }
    }
    n.body.position.y = n.walking ? Math.abs(Math.sin(time * 9 + n.name.length)) * 0.1 : Math.sin(time * 2 + n.name.length) * 0.02;
    n.body.rotation.z = n.walking ? Math.sin(time * 9 + n.name.length) * 0.1 : 0;
    n.bubble.position.y = R + 1.75 + Math.sin(time * 3 + n.name.length) * 0.05;
  }
}

let talking = null;
const talkName = document.getElementById('talk-name');
const talkLine = document.getElementById('talk-line');
const talkNext = document.getElementById('talk-next');
const talkBye = document.getElementById('talk-bye');
function showLine() {
  const n = talking;
  const i = n.line % n.lines.length;
  talkName.textContent = n.name;
  talkName.style.setProperty('--dot', n.dot);
  talkLine.innerHTML = n.lines[i];
  talkNext.textContent = i === n.lines.length - 1 ? 'Start over' : 'Next';
}
function startTalk(n) {
  if (n.talked) n.line++;
  n.talked = true;
  talking = n;
  target = null;
  showLine();
  setSpot('talk');
}
function nextLine() {
  if (!talking) return;
  talking.line++;
  showLine();
}
function endTalk() {
  if (talking) talking.cooldown = true;
  talking = null;
  setSpot(null);
}
talkNext?.addEventListener('click', nextLine);
talkBye?.addEventListener('click', () => { endTalk(); canvas.focus?.(); });

/* ---------- info cards ---------- */
const cards = new Map([...document.querySelectorAll('[data-spot]')].map((el) => [el.dataset.spot, el]));
let activeSpot = null;
function setSpot(key) {
  if (key === activeSpot) return;
  activeSpot = key;
  for (const [k, el] of cards) el.classList.toggle('active', k === key);
  document.querySelectorAll('[data-go]').forEach((b) => b.setAttribute('aria-current', b.dataset.go === key ? 'true' : 'false'));
}
const upNow = new THREE.Vector3();
function updateSpot() {
  playerUp(upNow);
  let nearest = null, nearestA = Infinity;
  for (const n of npcs) {
    const a = upNow.angleTo(npcUp(n, _su));
    if (a > 0.45) n.cooldown = false;
    if (a < nearestA) { nearest = n; nearestA = a; }
  }
  if (talking) {
    if (upNow.angleTo(npcUp(talking, _su)) > 0.38) endTalk();
    else return;
  }
  if (nearest && nearestA < 0.24 && !nearest.cooldown) { startTalk(nearest); return; }
  let best = null, bestA = Infinity;
  for (const l of landmarks) {
    const a = upNow.angleTo(l.dir);
    if (a < l.near && a < bestA) { best = l.key; bestA = a; }
  }
  setSpot(best);
}

/* ---------- hint ---------- */
const hint = document.getElementById('hint');
let hintHidden = false;
function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  hint?.classList.add('gone');
}

/* ---------- resize and loop ---------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // pull the camera back a little on tall phone screens
  CAM_FINAL.set(0, R + (w < h ? 5.6 : 4.4), w < h ? 10 : 7.6);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
timer.connect(document);
let intro = reduceMotion ? 1 : 0;
camRig.quaternion.copy(pivot.quaternion);
const norenPanels = snackStand.userData.noren;

const _skyQ = new THREE.Quaternion();
let camYaw = 0;
const _camGoal = new THREE.Quaternion(), _camYawQ = new THREE.Quaternion();
// camRig lags the pivot a little; compensate so the sky doesn't wobble while turning
const _lagQ = new THREE.Quaternion();
function headingLag() {
  _lagQ.copy(camRig.quaternion).invert().multiply(pivot.quaternion);
  return 2 * Math.atan2(_lagQ.y, _lagQ.w);
}
function frame() {
  requestAnimationFrame(frame);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  const time = timer.getElapsed();

  if (intro < 1) {
    intro = Math.min(1, intro + dt / 2.4);
  }
  const e = 1 - Math.pow(1 - intro, 3);
  camera.position.lerpVectors(CAM_START, CAM_FINAL, e);

  move(dt);
  updateNpcs(dt, time);
  // during a chat the camera swings a little to the side so both fries are in view
  camYaw += ((talking ? 0.85 : 0) - camYaw) * (1 - Math.pow(0.05, dt));
  _camGoal.copy(pivot.quaternion).multiply(_camYawQ.setFromAxisAngle(UP, camYaw));
  camRig.quaternion.slerp(_camGoal, 1 - Math.pow(0.002, dt));
  camera.getWorldPosition(skyRing.position);
  skyRing.quaternion.copy(camRig.quaternion).multiply(_skyQ.setFromAxisAngle(UP, skyYaw + headingLag()));
  updateSpot();

  // buddy waddle
  const w = walking ? 1 : 0;
  buddyBody.position.y = w * Math.abs(Math.sin(time * 11)) * 0.12 + (1 - w) * Math.sin(time * 2) * 0.02;
  buddyBody.rotation.z = w * Math.sin(time * 11) * 0.12;

  if (!reduceMotion) {
    sails.rotation.z -= dt * 0.6;
    cloudRig.rotation.y += dt * 0.01;
    cloudBand.rotation.y += dt * 0.006;
    for (const fp of farPlanets) {
      fp.rotation.y += fp.userData.spin * dt;
      if (fp.userData.moon) fp.userData.moon.rotation.y += dt * 0.25;
    }
    cloudRig.rotation.x += dt * 0.004;
    norenPanels.forEach((p, i) => { p.rotation.x = Math.sin(time * 1.4 + i) * 0.05; });
    updatePetals(dt, time);
  }
  if (markerLife > 0) {
    markerLife = Math.max(0, markerLife - dt * 1.2);
    marker.material.opacity = markerLife * 0.9;
    marker.scale.setScalar(1 + (1 - markerLife) * 0.6);
  }
  renderer.render(scene, camera);
}

document.body.classList.remove('plain');
document.body.classList.add('world-ready');
setSpot('welcome');
requestAnimationFrame(frame);

window.__patatsaus = { goTo, pivot, landmarks, npcs, walkToNpc: (i) => { npcs[i].cooldown = false; target = { npc: i, dir: npcUp(npcs[i]), stop: 0.2 }; } };
