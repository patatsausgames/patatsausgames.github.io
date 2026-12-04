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
function orient(obj, dir, { face = UP, yaw = 0, lift = 0, ground = true } = {}) {
  const y = dir.clone().normalize();
  let f = face.clone().sub(y.clone().multiplyScalar(y.dot(face)));
  if (f.lengthSq() < 1e-6) f = new THREE.Vector3(0, 0, 1).sub(y.clone().multiplyScalar(y.z));
  f.normalize();
  const x = new THREE.Vector3().crossVectors(y, f);
  _basis.makeBasis(x, y, f);
  obj.quaternion.setFromRotationMatrix(_basis);
  if (yaw) obj.rotateY(yaw);
  obj.position.copy(y).multiplyScalar(R + lift + (ground ? groundHeight(y) : 0));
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


/* ---------- terrain: rolling hills, a meandering river with banks, bridges ---------- */
const WATER_H = -0.2;             // water surface, relative to the base radius
const RIVER_BED = -0.5;
const DEG = Math.PI / 180;
function latLon(d) { return [Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)), Math.atan2(d.x, d.z)]; }
function riverLat(lon) { return (-30 + 6 * Math.sin(2 * lon)) * DEG; }
function riverDist(d) { const [la, lo] = latLon(d); return Math.abs(la - riverLat(lo)); }
function smooth(a, b, x) { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
// spots that stay flat: landmarks, the start, the pond, the canal houses, bridges
const FLAT = [
  [sph(90, 0), 0.28], [sph(70, 180), 0.22], [sph(22, 160), 0.25], [sph(16, 255), 0.24], [sph(26, 78), 0.22],
  [sph(44, 12), 0.26], [sph(-17, 213), 0.2], [sph(0, 321), 0.3],
];
// bridges sit across the river; [lon in degrees]
const BRIDGES = [160, 330].map((lonDeg) => {
  const lo = lonDeg * DEG, la = riverLat(lo);
  return { lon: lo, lat: la, dir: sph(la / DEG, lonDeg), half: 0.14, width: 0.05 };
});
BRIDGES.forEach((b) => FLAT.push([b.dir, 0.2]));
const HILL_DIRS = [new THREE.Vector3(0.3, 0.8, 0.5).normalize(), new THREE.Vector3(-0.7, 0.2, 0.6).normalize(), new THREE.Vector3(0.5, -0.4, -0.75).normalize()];
function terrainHeight(d) {
  let h = 0.32 * Math.sin(3.1 * d.dot(HILL_DIRS[0]) * Math.PI + 1.3)
        + 0.22 * Math.sin(4.7 * d.dot(HILL_DIRS[1]) * Math.PI + 0.4)
        + 0.14 * Math.sin(7.3 * d.dot(HILL_DIRS[2]) * Math.PI + 2.1);
  h = Math.max(h, -0.15) * 0.9;
  for (const [c, r] of FLAT) h *= smooth(r * 0.6, r + 0.12, d.angleTo(c));
  const dr = riverDist(d);
  return THREE.MathUtils.lerp(RIVER_BED, h, smooth(0.05, 0.13, dr));
}
// arched Japanese bridge deck: t runs from -1 (one bank) to 1 (the other)
function bridgeAt(d) {
  const [la, lo] = latLon(d);
  for (const b of BRIDGES) {
    let dl = lo - b.lon;
    dl = Math.atan2(Math.sin(dl), Math.cos(dl));
    if (Math.abs(dl * Math.cos(la)) > b.width) continue;
    const t = (la - b.lat) / b.half;
    if (Math.abs(t) <= 1) return { b, t, h: 0.55 * (1 - t * t) };
  }
  return null;
}
function isWater(d) { return terrainHeight(d) < WATER_H - 0.02 && !bridgeAt(d); }
// things to stand on: { dir, rad (radians), top }
const platforms = [];
function platformAt(d) {
  for (const p of platforms) if (d.angleTo(p.dir) < p.rad) return p;
  return null;
}
// Height of the walkable surface under direction d, for something currently at height h
function groundHeight(d, h = Infinity) {
  let g = terrainHeight(d);
  const br = bridgeAt(d);
  if (br) g = Math.max(g, br.h);
  const p = platformAt(d);
  if (p && h >= p.top - 0.25) g = Math.max(g, p.top);
  if (!br && !p && g < WATER_H) g = WATER_H; // standing "on" the water means falling in
  return g;
}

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

const pathSamples = []; // filled once the walkable paths are known

const planetGeo = new THREE.IcosahedronGeometry(R, 12);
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
    const r = rand();
    const th = terrainHeight(cen);
    if (th < WATER_H - 0.05) col.setHex(0x7d8f6a);
    else if (th < -0.03 && riverDist(cen) < 0.14) col.setHex(r < 0.5 ? C.path : 0xd9c896);
    else col.setHex(r < 0.5 ? C.grass : r < 0.85 ? C.grass2 : C.grass3);
    for (let k = 0; k < 3; k++) col.toArray(colors, (i + k) * 3);
  }
  planetGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const h = terrainHeight(v);
    v.multiplyScalar(R + h);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  planetGeo.computeVertexNormals();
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
const trees = [];
for (const [lat, lon, s] of sakuraSpots) {
  const dir = sph(lat, lon);
  const inner = sakuraTree(s);
  const t = new THREE.Group();
  t.add(inner);
  orient(t, dir, { yaw: rand() * 6 });
  scene.add(t);
  addObstacle(dir.clone().multiplyScalar(R), 0.45);
  trees.push({ inner, shake: 0, sakura: sakuraDirs.length });
  t.traverse((o) => { o.userData.tree = trees.length - 1; });
  clickables.push(t);
  sakuraDirs.push({ dir, s });
}
for (const [lat, lon, s] of [[48, 55, 1], [34, 305, 1.1], [-25, 140, 1], [-50, 250, 1.2], [6, 15, 0.9], [-5, 110, 1], [60, 222, 0.9]]) {
  const dir = sph(lat, lon);
  const inner = pineTree(s);
  const t = new THREE.Group();
  t.add(inner);
  orient(t, dir, { yaw: rand() * 6 });
  scene.add(t);
  addObstacle(dir.clone().multiplyScalar(R), 0.4);
  trees.push({ inner, shake: 0, sakura: -1 });
  t.traverse((o) => { o.userData.tree = trees.length - 1; });
  clickables.push(t);
}
for (const [lat, lon] of [[64, 168], [64, 192], [30, 70]]) {
  const l = lantern();
  orient(l, sph(lat, lon));
  scene.add(l);
  addObstacle(sph(lat, lon).multiplyScalar(R), 0.3);
}

// Pond with lily pads and koi
const koi = [];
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
  for (let i = 0; i < 3; i++) {
    const fish = new THREE.Group();
    const body = mesh(new THREE.IcosahedronGeometry(0.16, 1), i === 1 ? C.white : 0xf08a24);
    body.scale.set(0.7, 0.45, 1.4);
    fish.add(body);
    const spot = mesh(new THREE.IcosahedronGeometry(0.08, 0), i === 1 ? 0xf08a24 : C.white);
    spot.position.set(0, 0.05, 0.05);
    spot.userData.noOutline = true;
    fish.add(spot);
    const tail = mesh(new THREE.ConeGeometry(0.1, 0.18, 4), i === 1 ? C.white : 0xf08a24);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.27;
    fish.add(tail);
    g.add(fish);
    koi.push({ fish, a: (i / 3) * Math.PI * 2, r: 0.55 + i * 0.25, speed: 0.5 + i * 0.15, jump: 0 });
  }
  g.traverse((o) => { o.userData.pond = true; });
  clickables.push(g);
  orient(g, dir);
  scene.add(g);
  addObstacle(dir.clone().multiplyScalar(R), 1.7);
}

/* ---------- the river, bridges, stepping stones and things to jump on ---------- */
{
  // water: a band following the river at water level; the banks shape the shoreline
  const pos = [], idx = [];
  const N = 240, half = 0.13;
  for (let i = 0; i <= N; i++) {
    const lo = (i / N) * Math.PI * 2, la = riverLat(lo);
    for (const sgn of [-1, 1]) {
      const l2 = la + sgn * half;
      pos.push(...new THREE.Vector3(Math.cos(l2) * Math.sin(lo), Math.sin(l2), Math.cos(l2) * Math.cos(lo)).multiplyScalar(R + WATER_H).toArray());
    }
    if (i > 0) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const water = new THREE.Mesh(geo, M({ color: C.delftLight, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  water.userData.noOutline = true;
  water.raycast = () => {};
  water.receiveShadow = true;
  scene.add(water);
}
// arched red bridges (taikobashi) where the paths can cross
for (const b of BRIDGES) {
  const g = new THREE.Group();
  const L = b.half * R, W = b.width * R;
  const n = 18;
  for (let k = 0; k <= n; k++) {
    const t = -1 + (2 * k) / n, z = t * L;
    const y = 0.55 * (1 - t * t) - (z * z) / (2 * R);
    const slope = (-1.1 * t) / L - z / R;
    const plank = mesh(new THREE.BoxGeometry(W * 2, 0.08, ((2 * L) / n) * 1.08), k % 2 ? C.woodDark : C.wood);
    plank.position.set(0, y - 0.04, z);
    plank.rotation.x = -Math.atan(slope);
    plank.userData.noOutline = true;
    g.add(plank);
    for (const sx of [-1, 1]) {
      const rail = mesh(new THREE.BoxGeometry(0.07, 0.07, ((2 * L) / n) * 1.1), C.vermilion);
      rail.position.set(sx * (W + 0.02), y + 0.42, z);
      rail.rotation.x = -Math.atan(slope);
      rail.userData.noOutline = true;
      g.add(rail);
      if (k % 3 === 0) {
        const post = mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), C.vermilion);
        post.position.set(sx * (W + 0.02), y + 0.2, z);
        g.add(post);
        if (k === 0 || k === n) {
          const cap = mesh(new THREE.SphereGeometry(0.07, 8, 6), C.ink);
          cap.position.set(sx * (W + 0.02), y + 0.5, z);
          g.add(cap);
        }
      }
    }
  }
  orient(g, b.dir, { ground: false });
  scene.add(g);
}
// stepping stones: hop across, or get wet
{
  const lonDeg = 70, lo = lonDeg * DEG, la0 = riverLat(lo);
  for (const off of [-0.8, -0.27, 0.27, 0.8]) {
    const dir = sph((la0 + off / R) / DEG, lonDeg);
    const top = WATER_H + 0.1;
    const stone = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 9), C.stone);
    orient(stone, dir, { ground: false, lift: top - 0.25 });
    scene.add(stone);
    platforms.push({ dir, rad: 0.21 / R, top, stone: true });
  }
}
// crates by the snack stand (the tall one hides something shiny)
function crate(size, height) {
  const g = new THREE.Group();
  const box = mesh(new THREE.BoxGeometry(size, height, size), C.wood);
  box.position.y = height / 2;
  g.add(box);
  for (const y of [0.06, height - 0.06]) {
    const band = mesh(new THREE.BoxGeometry(size + 0.02, 0.07, size + 0.02), C.woodDark);
    band.position.y = y;
    band.userData.noOutline = true;
    g.add(band);
  }
  return g;
}
const jumpSpots = {};
[[sph(15, 172), 0.6, 0.5], [sph(12.3, 175.8), 0.6, 1.0]].forEach(([dir, size, top], i) => {
  const c = crate(size, top);
  orient(c, dir, { yaw: 0.3 });
  scene.add(c);
  platforms.push({ dir, rad: (size * 0.62) / R, top: top + groundHeight(dir) });
  if (i === 1) jumpSpots.crate = dir;
});
// round hay bales by the windmill
[[sph(6, 248), 0], [sph(4, 263), 1]].forEach(([dir, i]) => {
  const g = new THREE.Group();
  const bale = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.75, 14), 0xe2c065);
  bale.rotation.z = Math.PI / 2;
  bale.position.y = 0.36;
  g.add(bale);
  for (const x of [-0.2, 0.2]) {
    const tie = mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.04, 14), 0xb08b3a);
    tie.rotation.z = Math.PI / 2;
    tie.position.set(x, 0.36, 0);
    tie.userData.noOutline = true;
    g.add(tie);
  }
  orient(g, dir, { yaw: i * 1.2 });
  scene.add(g);
  platforms.push({ dir, rad: 0.42 / R, top: 0.72 + groundHeight(dir) });
  if (i === 0) jumpSpots.hay = dir;
});
// rocks scattered around, low enough to hop onto
{
  const rr = rng(11);
  let made = 0, tries = 0;
  while (made < 10 && tries++ < 400) {
    const dir = new THREE.Vector3(rr() * 2 - 1, rr() * 2 - 1, rr() * 2 - 1).normalize();
    if (riverDist(dir) < 0.16 || bridgeAt(dir)) continue;
    if (obstacles.some((o) => dir.angleTo(o.dir) < o.rad + 0.15)) continue;
    if (platforms.some((o) => dir.angleTo(o.dir) < o.rad + 0.15)) continue;
    if (FLAT.some(([c, r]) => dir.angleTo(c) < r * 0.8)) continue;
    const r = 0.3 + rr() * 0.18;
    const rock = mesh(new THREE.IcosahedronGeometry(r, 0), rr() < 0.5 ? C.stone : 0xa9a395);
    rock.scale.y = 0.75;
    rock.position.y = r * 0.35;
    const g = new THREE.Group();
    g.add(rock);
    orient(g, dir, { yaw: rr() * 6 });
    scene.add(g);
    platforms.push({ dir, rad: (r * 0.9) / R, top: r * 0.35 + r * 0.75 * 0.85 + groundHeight(dir) });
    made++;
  }
}

/* ---------- navigation: a net of points over the planet, routes found with A* ---------- */
const NAV_MARGIN = 0.075;
function isFree(dir, margin = NAV_MARGIN) {
  for (const o of obstacles) if (dir.angleTo(o.dir) < o.rad + margin) return false;
  for (const p of platforms) if (dir.angleTo(p.dir) < p.rad + margin * 0.6) return false;
  if (isWater(dir)) return false;
  return true;
}
const _sl = new THREE.Vector3();
function slerpDir(a, b, t, out) {
  const ang = a.angleTo(b);
  if (ang < 1e-5) return out.copy(a);
  const s1 = Math.sin((1 - t) * ang) / Math.sin(ang), s2 = Math.sin(t * ang) / Math.sin(ang);
  return out.copy(a).multiplyScalar(s1).addScaledVector(b, s2);
}
function clearLine(a, b, margin = NAV_MARGIN) {
  const steps = Math.max(2, Math.ceil(a.angleTo(b) / 0.025));
  for (let i = 1; i < steps; i++) if (!isFree(slerpDir(a, b, i / steps, _sl), margin)) return false;
  return true;
}
const navNodes = [];
const navEdges = [];
{
  const N = 900, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), phi = i * golden;
    const d = new THREE.Vector3(Math.cos(phi) * r, y, Math.sin(phi) * r);
    if (isFree(d)) navNodes.push(d);
  }
  for (let i = 0; i < navNodes.length; i++) navEdges.push([]);
  for (let i = 0; i < navNodes.length; i++) {
    for (let j = i + 1; j < navNodes.length; j++) {
      const a = navNodes[i].angleTo(navNodes[j]);
      if (a < 0.19 && clearLine(navNodes[i], navNodes[j])) {
        navEdges[i].push([j, a]);
        navEdges[j].push([i, a]);
      }
    }
  }
}
function nearestNode(dir, needClear = true) {
  let best = -1, bestA = Infinity;
  for (let i = 0; i < navNodes.length; i++) {
    const a = dir.angleTo(navNodes[i]);
    if (a < bestA && (!needClear || a < 0.4) && (!needClear || clearLine(dir, navNodes[i], 0.02))) { best = i; bestA = a; }
  }
  if (best < 0 && needClear) return nearestNode(dir, false);
  return best;
}
function aStar(s, g) {
  const n = navNodes.length;
  const gScore = new Float32Array(n).fill(Infinity), came = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  gScore[s] = 0;
  const open = [[navNodes[s].angleTo(navNodes[g]), s]];
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, cur] = open.splice(bi, 1)[0];
    if (cur === g) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    for (const [nb, w] of navEdges[cur]) {
      const t = gScore[cur] + w;
      if (t < gScore[nb]) {
        gScore[nb] = t;
        came[nb] = cur;
        open.push([t + navNodes[nb].angleTo(navNodes[g]), nb]);
      }
    }
  }
  if (s !== g && came[g] < 0) return null;
  const out = [];
  for (let c = g; c !== -1; c = came[c]) out.unshift(navNodes[c].clone());
  return out;
}
// Route from a to b as a list of directions; the last entry is b itself.
function findRoute(a, b) {
  if (clearLine(a, b, 0.04)) return [b.clone()];
  const s = nearestNode(a), g = nearestNode(b, false);
  const mid = s >= 0 && g >= 0 ? aStar(s, g) : null;
  if (!mid) return [b.clone()];
  const pts = [a.clone(), ...mid, b.clone()];
  // string pulling: skip points we can see past
  const out = [];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clearLine(pts[i], pts[j], j === pts.length - 1 ? 0.04 : NAV_MARGIN)) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/* ---------- paths you can see, following the same routes ---------- */
{
  const start = sph(88, 0);
  const routes = ['welcome', 'studio', 'game', 'contact'].map((k) => {
    const l = landmarks.find((x) => x.key === k);
    const r = findRoute(start, l.dir);
    return [start, ...r];
  });
  const edgeMat = M({ color: 0xb8a57a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const sandMat = M({ color: C.path, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const route of routes) {
    // densify along great circles, stopping short of the building at the end
    const pts = [];
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i], b = route[i + 1];
      const steps = Math.max(1, Math.ceil(a.angleTo(b) / 0.02));
      for (let k = 0; k < steps; k++) pts.push(slerpDir(a, b, k / steps, new THREE.Vector3()));
    }
    pts.push(route[route.length - 1].clone());
    while (pts.length > 2 && !isFree(pts[pts.length - 1], 0.02)) pts.pop();
    pts.forEach((p) => pathSamples.push(p));
    for (const [w, lift, m] of [[0.95, 0.03, edgeMat], [0.7, 0.045, sandMat]]) {
      const pos = [], idx = [];
      let run = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (bridgeAt(p) || isWater(p)) { run = 0; continue; } // the bridge deck takes over here
        const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]);
        const side = new THREE.Vector3().crossVectors(p, t).normalize().multiplyScalar(w / 2);
        const c = p.clone().multiplyScalar(R + lift + terrainHeight(p));
        const k = pos.length / 3;
        pos.push(...c.clone().add(side).toArray(), ...c.clone().sub(side).toArray());
        if (run > 0) idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
        run++;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const ribbon = new THREE.Mesh(geo, m);
      ribbon.receiveShadow = true;
      ribbon.userData.noOutline = true;
      ribbon.raycast = () => {};
      scene.add(ribbon);
    }
  }
}

// scattered bushes, kept away from paths and landmarks
for (let i = 0; i < 60; i++) {
  const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
  if (pathSamples.some((p) => p.angleTo(dir) < 0.12)) continue;
  if (obstacles.some((o) => o.dir.angleTo(dir) < o.rad + 0.12)) continue;
  if (!isFree(dir, 0.05) || riverDist(dir) < 0.15) continue;
  const b = bush();
  orient(b, dir, { yaw: rand() * 6 });
  scene.add(b);
}


// more trees in the emptier corners
for (const [lat, lon, kind] of [[-48, 60, 's'], [-60, 320, 's'], [8, 200, 's'], [-42, 200, 'p'], [-65, 30, 'p'], [10, 118, 'p'], [-50, 140, 'p'], [55, 330, 's'], [38, 285, 'p']]) {
  const dir = sph(lat, lon);
  if (!isFree(dir, 0.08) || riverDist(dir) < 0.17) continue;
  const inner = kind === 's' ? sakuraTree(0.9 + rand() * 0.3) : pineTree(0.9 + rand() * 0.3);
  const t = new THREE.Group();
  t.add(inner);
  orient(t, dir, { yaw: rand() * 6 });
  scene.add(t);
  addObstacle(dir.clone().multiplyScalar(R), 0.42);
  trees.push({ inner, shake: 0, sakura: -1 });
  t.traverse((o) => { o.userData.tree = trees.length - 1; });
  clickables.push(t);
}
// grass tufts and little flowers everywhere the ground is free
{
  const blade = new THREE.ConeGeometry(0.045, 0.32, 3);
  blade.translate(0, 0.16, 0);
  const flower = new THREE.IcosahedronGeometry(0.06, 0);
  flower.translate(0, 0.16, 0);
  const spots = [];
  const gr = rng(23);
  let tries = 0;
  while (spots.length < 1500 && tries++ < 9000) {
    const dir = new THREE.Vector3(gr() * 2 - 1, gr() * 2 - 1, gr() * 2 - 1).normalize();
    if (riverDist(dir) < 0.135 || bridgeAt(dir)) continue;
    if (!isFree(dir, 0.02)) continue;
    if (pathSamples.some((p) => p.angleTo(dir) < 0.06)) continue;
    spots.push(dir);
  }
  const blades = new THREE.InstancedMesh(blade, M({}), spots.length * 3);
  const flowers = new THREE.InstancedMesh(flower, M({}), Math.floor(spots.length / 4));
  const o = new THREE.Object3D(), col = new THREE.Color();
  const greens = [0x6fa14e, 0x7fb35a, 0x5e9243, 0x8cbf63];
  const petalsCol = [0xffffff, 0xf2d06b, 0xf4bccb, 0xd9c8f0];
  let bi = 0, fi = 0;
  spots.forEach((dir, i) => {
    for (let k = 0; k < 3; k++) {
      orient(o, dir, { yaw: gr() * 6 });
      o.rotateY(k * 2.1);
      o.rotateX((gr() - 0.5) * 0.6);
      o.scale.setScalar(0.7 + gr() * 0.7);
      o.updateMatrix();
      blades.setMatrixAt(bi, o.matrix);
      blades.setColorAt(bi++, col.setHex(greens[(i + k) % greens.length]));
    }
    if (i % 4 === 0 && fi < flowers.count) {
      orient(o, dir, { yaw: gr() * 6 });
      o.scale.setScalar(0.8 + gr() * 0.5);
      o.updateMatrix();
      flowers.setMatrixAt(fi, o.matrix);
      flowers.setColorAt(fi++, col.setHex(petalsCol[fi % petalsCol.length]));
    }
  });
  blades.receiveShadow = true;
  scene.add(blades, flowers);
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
// (near-planet clouds removed: seen from below they could look upright. All clouds now live in the sky band.)

/* ---------- far-away planets: room to grow ---------- */
const farPlanets = [];
// The sky is fixed to the world and only travels along with the camera's position, so walking
// around the planet shows you new clouds, planets and stars instead of the ground spinning under a still sky.
const skyRing = new THREE.Group();
scene.add(skyRing);
const skyCam = new THREE.Group(); // camera-locked bits (the sun/moon disc follows the light)
scene.add(skyCam);
// spread n directions evenly over a sphere, with a little jitter
function sphereSpread(n, jitter = 0.25) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y), th = i * 2.399963 + (rand() - 0.5) * jitter;
    out.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).normalize());
  }
  return out;
}
const cloudBand = new THREE.Group();
skyRing.add(cloudBand);
let skyYaw = 0;
{
  const palette = [[0xf4bccb, 0xeaa0b4], [0xf2d06b, 0xe8c25a], [0x9fc0ea, 0x86ade0], [0xb9d39a, 0xa5c584], [0xd9c8f0, 0xc7b2e8], [0xf5d2b0, 0xeec09a]];
  const extras = ['trees', 'ring', 'moon', 'houses', 'ring', 'moon', 'trees', 'houses', 'ring', 'moon', 'trees', 'ring', 'houses', 'moon', 'trees', 'ring', 'moon', 'houses'];
  const planetDirs = sphereSpread(extras.length, 0.6);
  const defs = extras.map((extra, i) => {
    const p = planetDirs[i].multiplyScalar(150 + rand() * 50);
    const [a, b] = palette[i % palette.length];
    return [p.x, p.y, p.z, 2.6 + rand() * 3, a, b, extra];
  });
  for (const d of sphereSpread(72, 0.5)) {
    const c = makeCloud(3.2 + rand() * 3.5);
    c.position.copy(d).multiplyScalar(55 + rand() * 70);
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
  // cup top sits just under the band, and the band is an open ring closed by a fry-coloured
  // filling: no two faces share a plane, so nothing flickers on top of the cup
  const cone = mesh(new THREE.CylinderGeometry(0.4, 0.2, 0.7, 10), C.porcelain);
  cone.position.y = 0.41;
  body.add(cone);
  const bandMesh = mesh(new THREE.CylinderGeometry(0.435, 0.41, 0.14, 10, 1, true), band);
  bandMesh.position.y = 0.73;
  body.add(bandMesh);
  const filling = mesh(new THREE.CircleGeometry(0.434, 10), 0xe9b949);
  filling.rotation.x = -Math.PI / 2;
  filling.position.y = 0.795;
  filling.userData.noOutline = true;
  body.add(filling);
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
buddy.traverse((o) => { o.userData.self = true; });
clickables.push(buddy);
pivot.add(buddy);


/* ---------- the locals: fries who wander and talk ---------- */
// Their names, sauces and lines are read from index.html, so they can be edited without a rebuild.
const npcs = [];
const npcHomes = [sph(58, 120), sph(40, 232), sph(30, 40), sph(5, 175), sph(-8, 318), sph(-48, 100)];
function bubbleTexture(kind) {
  return canvasTex(128, 96, (ctx) => {
    const fill = kind === 'dots' ? '#ffffff' : '#f2d06b';
    ctx.fillStyle = fill; ctx.strokeStyle = '#1b1d2e'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.roundRect(8, 8, 112, 60, 26); ctx.moveTo(48, 66); ctx.lineTo(40, 90); ctx.lineTo(66, 66);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = fill; ctx.fillRect(44, 60, 20, 10);
    ctx.fillStyle = '#1b1d2e';
    if (kind === 'dots') {
      for (const x of [42, 64, 86]) { ctx.beginPath(); ctx.arc(x, 38, 7, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.font = '900 50px "Zen Maru Gothic", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'quest' ? '!' : '?', 64, 40);
    }
  });
}
const bubbleTex = { dots: bubbleTexture('dots'), quest: bubbleTexture('quest'), ready: bubbleTexture('ready') };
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
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex.dots, transparent: true, depthWrite: false }));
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

// golden fries hidden around the planet
const GOLD_KEY = 'patatsaus-golden-fries-v2';
let goldFound = [];
try { goldFound = JSON.parse(localStorage.getItem(GOLD_KEY) || '[]'); } catch (e) { goldFound = []; }
const goldFries = [];
{
  const goldMat = M({ color: 0xffc93c, emissive: 0xffa000, emissiveIntensity: 0.35 });
  const grng = rng(7);
  let tries = 0;
  const fixed = [jumpSpots.crate, jumpSpots.hay, sph(-42, 70)];
  while (goldFries.length < 7 && tries++ < 800) {
    let dir = fixed[goldFries.length];
    if (!dir) {
      dir = new THREE.Vector3(grng() * 2 - 1, grng() * 2 - 1, grng() * 2 - 1).normalize();
      if (dir.y > 0.85) continue; // not right at the start
      if (!isFree(dir, 0.1) || riverDist(dir) < 0.16) continue;
      if (goldFries.some((g) => g.dir.angleTo(dir) < 0.5)) continue;
    }
    const holder = new THREE.Group();
    const spin = new THREE.Group();
    const fry = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.75, 0.16), goldMat);
    fry.castShadow = true;
    fry.rotation.z = 0.25;
    spin.add(fry);
    spin.position.y = 0.75;
    holder.add(spin);
    orient(holder, dir);
    scene.add(holder);
    const id = goldFries.length;
    const found = goldFound.includes(id);
    holder.visible = !found;
    goldFries.push({ id, dir, holder, spin, found, pop: 0, h: groundHeight(dir) });
  }
}

// Saté's lost sauce bottle, hiding near the windmill
const bottle = new THREE.Group();
{
  const body = mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.42, 10), 0x9a5b2e);
  body.position.y = 0.21;
  const neck = mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.16, 8), 0x9a5b2e);
  neck.position.y = 0.5;
  const cap = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), C.red);
  cap.position.y = 0.62;
  const label = mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.16, 10), C.cream);
  label.position.y = 0.22;
  label.userData.noOutline = true;
  bottle.add(body, neck, cap, label);
  const mill = landmarks.find((l) => l.key === 'studio').dir;
  // the first free spot a little behind the windmill
  let spot = null;
  for (const d of navNodes) {
    const a = d.angleTo(mill);
    if (a > 0.24 && a < 0.4 && d.y < mill.y && isFree(d, 0.12) && !pathSamples.some((p) => p.angleTo(d) < 0.08)) { spot = d; break; }
  }
  bottle.userData.dir = (spot || sph(4, 262)).clone();
  orient(bottle, bottle.userData.dir, { yaw: 0.6 });
  bottle.visible = false;
  scene.add(bottle);
}

// a shower of fries from the snack stand
const fryBurst = [];
{
  const burstGeo = new THREE.BoxGeometry(0.07, 0.38, 0.07);
  for (let i = 0; i < 16; i++) {
    const f = new THREE.Mesh(burstGeo, mat(C.sauce));
    f.visible = false;
    f.userData.noOutline = true;
    snackStand.add(f);
    fryBurst.push({ f, v: new THREE.Vector3(), life: 0, spin: new THREE.Vector3() });
  }
}
function burstAround(n) {
  // reuse the fry shower, but around the fry you're talking to
  const local = n.pivot.localToWorld(new THREE.Vector3(0, R + 1.2, 0));
  snackStand.worldToLocal(local);
  for (const b of fryBurst) {
    b.f.visible = true;
    b.f.position.copy(local).add(new THREE.Vector3((rand() - 0.5) * 0.4, 0, (rand() - 0.5) * 0.4));
    b.v.set((rand() - 0.5) * 3, 2.5 + rand() * 2, (rand() - 0.5) * 3);
    b.spin.set(rand() * 8, rand() * 8, rand() * 8);
    b.life = 1.4;
  }
}
function burstFries() {
  for (const b of fryBurst) {
    b.f.visible = true;
    b.f.position.set((rand() - 0.5) * 0.6, 3.1, 0.3);
    b.v.set((rand() - 0.5) * 3, 3 + rand() * 2.5, 0.6 + rand() * 1.8);
    b.spin.set(rand() * 8, rand() * 8, rand() * 8);
    b.life = 1.6;
  }
}

// ink outlines on everything except the ground, petals and the tulip field
scene.children.slice().forEach((child) => {
  if (child === planet || child.isInstancedMesh || child === skyRing || child === skyCam) return;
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
const CAM_FINAL = new THREE.Vector3(0, R + 5.4, 9.4); // far enough back to see the planet curve away and plenty of sky
const CAM_START = new THREE.Vector3(0, R + 16, 22);
camera.position.copy(reduceMotion ? CAM_FINAL : CAM_START);
camera.rotation.x = -0.32;

const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(7, R + 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -13; sun.shadow.camera.right = 13;
sun.shadow.camera.top = 13; sun.shadow.camera.bottom = -13;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
sun.shadow.bias = -0.002;
sun.shadow.normalBias = 0.07;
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
    const az = rand() * Math.PI * 2, el = Math.asin(rand() * 2 - 1);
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
skyCam.add(orb);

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
  petalState.push({ y, t1, t2, s: tree.s, base: groundHeight(y), h: rand() * 2.2, ox: (rand() - 0.5) * 2, oz: (rand() - 0.5) * 2, speed: 0.25 + rand() * 0.25, phase: rand() * 6 });
}
const _p = new THREE.Object3D();
function updatePetals(dt, time) {
  for (let i = 0; i < PETALS; i++) {
    const p = petalState[i];
    p.h -= p.speed * dt;
    if (p.h < 0.02) { p.h = 2.2 * p.s; p.ox = (rand() - 0.5) * 2; p.oz = (rand() - 0.5) * 2; p.speed = 0.25 + rand() * 0.25; }
    const sway = Math.sin(time * 1.3 + p.phase) * 0.35;
    _p.position.copy(p.y).multiplyScalar(R + p.base + p.h)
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
const keyMap = { ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', KeyQ: 'q', KeyE: 'e' };
window.addEventListener('keydown', (e) => {
  if (document.body.classList.contains('plain')) return;
  if (talking && (e.code === 'KeyE' || (['Enter', 'Space'].includes(e.code) && !(e.target.closest && e.target.closest('a, button'))))) {
    e.preventDefault();
    nextLine();
    return;
  }
  if (e.code === 'Space' && !(e.target.closest && e.target.closest('a, button, input, textarea'))) {
    e.preventDefault();
    jump();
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
  const ud = hits[0].object.userData;
  if (ud.self) { jump(); return; }
  if (ud.tree !== undefined) { shakeTree(ud.tree); return; }
  if (ud.pond) { splashKoi(); return; }
  const key = ud.landmark;
  if (key === 'studio') { sailBoost = 9; if (questState.wind === 'active') { flags.wind = true; renderQuestLog(); } }
  if (key === 'game') burstFries();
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
  const p = platformAt(nextUp);
  if (self) {
    // the locals stay on land and walk around things
    if (isWater(nextUp) || p) return true;
    return false;
  }
  if (p && p !== platformAt(prevUp) && p.top - ph > 0.28) return true; // too tall: jump first
  if (grounded) {
    if (!p && isWater(nextUp)) return true;              // no swimming, jump across instead
    if (groundHeight(nextUp, ph) - ph > 0.35) return true; // too steep
  }
  return false;
}
let walking = false;
const prevUp = new THREE.Vector3();
const nextUp = new THREE.Vector3();
// The camera keeps its own heading; the fry turns to face where it walks, so the world no longer
// spins around you. Arrow keys / WASD walk relative to the screen, Q and E swing the camera.
let face = 0;                 // fry heading relative to the camera frame (0 = away from the camera)
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _np = new THREE.Vector3();
function yawCamera(rot) {
  pivot.rotateY(rot);
  skyYaw -= rot;
  face = wrapA(face - rot);
}
function move(dt) {
  const ix = (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0);
  const iz = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0);
  const orbit = (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0);
  if (orbit) yawCamera(orbit * TURN * 0.8 * dt);
  let dirA = null, spd = 0, follow = false;
  if (ix || iz) { target = null; dirA = Math.atan2(ix, iz); spd = 1; }

  if (target && target.npc !== undefined) {
    target.dir = npcUp(npcs[target.npc], target.dir || new THREE.Vector3());
    target.replan = (target.replan ?? 0) - dt;
    if (target.replan <= 0) { target.route = findRoute(playerUp(), target.dir); target.replan = 1; }
  }
  if (target && !target.route) target.route = findRoute(playerUp(), target.dir);
  if (target) {
    // follow the route: intermediate points are passed loosely, the last one is the real goal
    while (target.route.length > 1) {
      _v.copy(target.route[0]).applyQuaternion(_q.copy(pivot.quaternion).invert());
      if (Math.acos(THREE.MathUtils.clamp(_v.y, -1, 1)) > 0.07) break;
      target.route.shift();
    }
    const aim = target.route.length > 1 ? target.route[0] : target.dir;
    const isLast = target.route.length <= 1;
    _v.copy(aim).applyQuaternion(_q.copy(pivot.quaternion).invert());
    const ang = Math.acos(THREE.MathUtils.clamp(_v.y, -1, 1));
    if (isLast && ang < target.stop) {
      target = null;
    } else {
      dirA = Math.atan2(-_v.x, -_v.z);
      spd = isLast ? Math.min(1, ang * R * 1.5 + 0.25) : 1;
      follow = true;
    }
  }

  // face the walking direction (or the fry you're chatting with)
  let faceGoal = dirA;
  if (faceGoal === null && talking) {
    _v.copy(npcUp(talking, _np)).applyQuaternion(_q.copy(pivot.quaternion).invert());
    faceGoal = Math.atan2(-_v.x, -_v.z);
  }
  if (faceGoal !== null) face = wrapA(face + wrapA(faceGoal - face) * (1 - Math.pow(0.0001, dt)));
  buddy.rotation.y = face;

  walking = false;
  if (dirA === null) return;
  // turn on the spot first when the new direction is far behind
  if (Math.abs(wrapA(dirA - face)) > 1.6) spd *= 0.25;
  // on a walk-to route the camera drifts lazily behind the fry, never snapping round
  if (follow && Math.abs(dirA) < 2.2) yawCamera(THREE.MathUtils.clamp(dirA, -1, 1) * 0.9 * dt);

  playerUp(prevUp);
  _q.copy(pivot.quaternion);
  const step = (-spd * SPEED * dt) / R;
  let moved = false;
  // try the chosen direction first, then slide diagonally around whatever is in the way
  for (const off of [0, 0.6, -0.6, 1.2, -1.2]) {
    const a = dirA + off;
    pivot.quaternion.copy(_q);
    pivot.rotateY(a);
    pivot.rotateX(off ? step * 0.8 : step);
    pivot.rotateY(-a);
    playerUp(nextUp);
    if (!blockedMove(prevUp, nextUp)) { moved = true; break; }
  }
  if (moved) {
    walking = true;
    stuck = 0;
  } else {
    pivot.quaternion.copy(_q);
    stuck += dt;
    // blocked anyway (a fry in the way?): plan again, give up only after a while
    if (target && stuck > 0.5 && !target.retried) { target.route = findRoute(playerUp(), target.dir); target.retried = true; stuck = 0; }
    else if (stuck > 1.5) target = null;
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
const _bw = new THREE.Vector3(), _camPos = new THREE.Vector3(), _camDir = new THREE.Vector3();
function updateNpcs(dt, time) {
  playerUp(_pu);
  camera.getWorldPosition(_camPos);
  camera.getWorldDirection(_camDir);
  for (const n of npcs) {
    npcUp(n, _nu);
    const dPlayer = _nu.angleTo(_pu);
    const mark = questMark(n);
    n.bubble.material.map = bubbleTex[mark || 'dots'];
    n.bubble.getWorldPosition(_bw);
    const inView = _bw.distanceTo(_camPos) > 4.5 && _bw.clone().sub(_camPos).dot(_camDir) > 0;
    n.bubble.visible = talking !== n && inView && (mark ? dPlayer > 0.18 : dPlayer < 0.75 && dPlayer > 0.2);
    const sc = mark ? 0.8 : 0.62;
    n.bubble.scale.set(sc, sc * 0.75, 1);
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
    n.gh = groundHeight(_nu, 0);
    n.body.parent.position.y = R + n.gh;
    n.body.position.y = n.walking ? Math.abs(Math.sin(time * 9 + n.name.length)) * 0.1 : Math.sin(time * 2 + n.name.length) * 0.02;
    n.body.rotation.z = n.walking ? Math.sin(time * 9 + n.name.length) * 0.1 : 0;
    n.bubble.position.y = R + (n.gh || 0) + 1.75 + Math.sin(time * 3 + n.name.length) * 0.05;
  }
}

/* ---------- quests: small, silly and saved in the browser ---------- */
const QUEST_KEY = 'patatsaus-quests';
let questState = {};
try { questState = JSON.parse(localStorage.getItem(QUEST_KEY) || '{}'); } catch (e) { questState = {}; }
function saveQuests() { try { localStorage.setItem(QUEST_KEY, JSON.stringify(questState)); } catch (e) { /* optional */ } }
const flags = { bottle: !!questState.bottle, koi: false, wind: false };
const QUESTS = [
  {
    id: 'sauce', giver: 'Saté', title: 'Saus alarm', goal: "Find Saté's sauce bottle near the windmill",
    offer: [
      'Disaster! Absolute disaster! I lost my bottle of satésaus.',
      'Without it I\'m just a sad, dry cone. I think I dropped it near the <b>windmill</b>. Could you look for it?',
    ],
    waiting: 'Still no sauce? I can feel myself drying out. Try around the <b>windmill</b>.',
    done: ['You found it! My hero. I would hug you, but we\'d both get sticky.', 'I\'ll tell everyone you\'re a sauce professional. Very rare title.'],
    check: () => flags.bottle,
  },
  {
    id: 'koi', giver: 'Joppie', title: 'Hungry koi', goal: 'Say hi to the koi in the pond (click the water)',
    offer: [
      'Psst. The koi in the pond have been staring at me all day.',
      'I think they want attention. Could you go and <b>click the pond</b>? They like a little splash.',
    ],
    waiting: 'The koi are still waiting. The pond is the round blue thing. Click it!',
    done: ['They jumped? For you? They never jump for me.', 'Fine. You\'re the koi whisperer now. I\'m not jealous. Much.'],
    check: () => flags.koi,
  },
  {
    id: 'wind', giver: 'Oorlog', title: 'Not enough wind', goal: 'Give the windmill sails a push (click the windmill)',
    offer: [
      'Have you seen the windmill? It\'s barely turning. In the Netherlands! Embarrassing.',
      'Go and <b>click the windmill</b> to give it a push. My fries need drying.',
    ],
    waiting: 'The sails are still lazy. Give that windmill a click.',
    done: ['Now THAT is proper Dutch wind. My fries are blown dry.', 'Also my mayo is now on my satay. Worth it.'],
    check: () => flags.wind,
  },
  {
    id: 'gold', giver: 'Ketchup', title: 'Golden fry hunt', goal: 'Find all 7 golden fries',
    offer: [
      'Legend says there are seven <b>golden fries</b> hidden on this planet.',
      'Find them all and you become the first official <b>Patatmeester</b>. Look everywhere, even on the bottom of the planet.',
    ],
    waiting: () => `${goldFries.filter((g) => g.found).length} of ${goldFries.length} golden fries so far. Keep looking, even on the bottom of the planet!`,
    done: ['All seven! I hereby name you <b>Patatmeester</b>.', 'There is no hall of fame yet. But I\'ll remember you. For at least a minute.'],
    check: () => goldFries.every((g) => g.found),
  },
];
const FINALE = [
  'You helped everyone on the planet! Saté has sauce, the koi are happy, the windmill is spinning and you\'re a Patatmeester.',
  'Thanks for playing around. Want to hear when the first PatatSaus game comes out?',
  'Send a message to <a href="mailto:hello@patatsausgames.com">hello@patatsausgames.com</a>. Jimmy reads everything.',
];
function questFor(n) { return QUESTS.find((q) => q.giver === n.name); }
function questMark(n) {
  const q = questFor(n);
  if (q) {
    const st = questState[q.id];
    if (!st) return 'quest';
    if (st === 'active' && q.check()) return 'ready';
    return null;
  }
  if (n.name === 'Mayo' && QUESTS.every((x) => questState[x.id] === 'done') && !questState.finale) return 'ready';
  return null;
}
const questBtn = document.getElementById('quests-btn');
const questLog = document.getElementById('quest-log');
function renderQuestLog() {
  if (!questLog) return;
  const started = QUESTS.filter((q) => questState[q.id]);
  const doneCount = QUESTS.filter((q) => questState[q.id] === 'done').length;
  if (questBtn) questBtn.querySelector('b').textContent = `${doneCount}/${QUESTS.length}`;
  questLog.innerHTML = started.length
    ? '<ul>' + started.map((q) => {
      const st = questState[q.id];
      const ready = st === 'active' && q.check();
      return `<li class="${st}${ready ? ' ready' : ''}"><b>${q.title}</b><span>${st === 'done' ? 'Done!' : ready ? `Go back to ${q.giver}` : q.goal}</span></li>`;
    }).join('') + '</ul>'
    : '<p>No quests yet. Talk to the fries with a <b>!</b> above their heads.</p>';
}
questBtn?.addEventListener('click', () => {
  const open = questLog.classList.toggle('open');
  questBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});
renderQuestLog();

let talking = null;
let script = [];
let scriptIdx = 0;
const talkName = document.getElementById('talk-name');
const talkLine = document.getElementById('talk-line');
const talkNext = document.getElementById('talk-next');
const talkBye = document.getElementById('talk-bye');
const talkCard = document.getElementById('talk');
function scriptFor(n) {
  const q = questFor(n);
  if (q) {
    const st = questState[q.id];
    if (!st) {
      questState[q.id] = 'active';
      saveQuests();
      renderQuestLog();
      setTimeout(() => showToast(`<b>New quest: ${q.title}</b>${q.goal}`, 3.5), 400);
      return q.offer;
    }
    if (st === 'active' && !q.check()) return [typeof q.waiting === 'function' ? q.waiting() : q.waiting];
    if (st === 'active' && q.check()) {
      questState[q.id] = 'done';
      saveQuests();
      renderQuestLog();
      burstAround(n);
      setTimeout(() => showToast(`<b>Quest complete: ${q.title}</b>${QUESTS.filter((x) => questState[x.id] === 'done').length} of ${QUESTS.length} done`, 3.5), 400);
      return q.done;
    }
  }
  if (n.name === 'Mayo' && QUESTS.every((x) => questState[x.id] === 'done') && !questState.finale) {
    questState.finale = 'done';
    saveQuests();
    burstAround(n);
    return FINALE;
  }
  // everyday chatter from index.html, continuing where the last chat stopped
  const out = [];
  for (let k = 0; k < n.lines.length; k++) out.push(n.lines[(n.line + k) % n.lines.length]);
  n.line++;
  return out;
}
function showLine() {
  talkName.textContent = talking.name;
  talkName.style.setProperty('--dot', talking.dot);
  talkLine.innerHTML = script[scriptIdx];
  const last = scriptIdx === script.length - 1;
  talkNext.textContent = last ? 'Bye!' : 'Next';
  talkBye.hidden = last;
}
function startTalk(n) {
  talking = n;
  target = null;
  script = scriptFor(n);
  scriptIdx = 0;
  showLine();
  setSpot('talk');
}
function nextLine() {
  if (!talking) return;
  if (scriptIdx >= script.length - 1) { endTalk(); return; }
  scriptIdx++;
  showLine();
}
function endTalk() {
  if (talking) talking.cooldown = true;
  talking = null;
  talkCard?.classList.remove('as-bubble');
  setSpot(null);
}
talkNext?.addEventListener('click', nextLine);
talkBye?.addEventListener('click', () => { endTalk(); canvas.focus?.(); });

// keep the conversation as a comic speech bubble above the fry who is talking (wide screens)
const _head = new THREE.Vector3();
const _bubblePos = new THREE.Vector2();
function placeTalkBubble() {
  if (!talking || !talkCard) return;
  if (window.innerWidth < 760) { talkCard.classList.remove('as-bubble'); return; }
  _head.set(0, R + 1.95 + (talking.gh || 0), 0);
  talking.pivot.localToWorld(_head);
  _head.project(camera);
  if (_head.z > 1 || Math.abs(_head.x) > 1.1 || Math.abs(_head.y) > 1.1) { talkCard.classList.remove('as-bubble'); return; }
  const x = (_head.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-_head.y * 0.5 + 0.5) * window.innerHeight;
  const h = talkCard.offsetHeight || 180;
  const bx = Math.round(THREE.MathUtils.clamp(x, 190, window.innerWidth - 190));
  const by = Math.round(THREE.MathUtils.clamp(y, h + (hintHidden ? 100 : 180), window.innerHeight - 10));
  // only follow bigger moves, so the buttons hold still while you click them
  if (!talkCard.classList.contains('as-bubble') || Math.abs(bx - _bubblePos.x) > 24 || Math.abs(by - _bubblePos.y) > 24) {
    _bubblePos.set(bx, by);
    talkCard.style.setProperty('--bx', `${bx}px`);
    talkCard.style.setProperty('--by', `${by}px`);
  }
  talkCard.classList.add('as-bubble');
}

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
  if (nearest && nearestA < 0.24 && !nearest.cooldown && (!target || target.npc === npcs.indexOf(nearest))) { startTalk(nearest); return; }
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
let walkedFor = 0;
function hideHint(force = false) {
  // the controls stay up until someone has actually walked around for a bit
  if (hintHidden || (!force && walkedFor < 6)) return;
  hintHidden = true;
  hint?.classList.add('gone');
}
document.getElementById('hint-close')?.addEventListener('click', () => hideHint(true));
document.getElementById('help')?.addEventListener('click', () => {
  hintHidden = !hintHidden;
  hint?.classList.toggle('gone', hintHidden);
  walkedFor = 0;
});

/* ---------- play: jumping, trees, koi, golden fries ---------- */
// height above the base radius, vertical speed, and whether we stand on something
let ph = 0, vy = 0, grounded = true;
const JUMP_V = 5.4, GRAVITY = 13;
function jump() { if (grounded) { vy = JUMP_V; grounded = false; } }
const lastSafe = new THREE.Quaternion();
let safeTimer = 0;
function splash() {
  pivot.quaternion.copy(lastSafe);
  camRig.quaternion.copy(lastSafe);
  playerUp(upNow);
  ph = groundHeight(upNow, 5);
  vy = 0;
  grounded = true;
  target = null;
  showToast('<b>Plons!</b>Fries don\'t swim. Jump from stone to stone.');
}
let sailBoost = 0;
function shakeTree(i) {
  const t = trees[i];
  t.shake = 1.2;
  if (t.sakura >= 0) {
    for (let k = 0; k < PETALS; k++) {
      if (k % sakuraDirs.length !== t.sakura) continue;
      const p = petalState[k];
      p.h = 2.2 * p.s * (0.7 + rand() * 0.3);
      p.speed = 0.6 + rand() * 0.5;
    }
  }
}
function splashKoi() {
  koi.forEach((k, i) => { k.jump = -i * 0.18; });
  if (questState.koi === 'active') { flags.koi = true; renderQuestLog(); }
}

const goldCount = document.getElementById('gold-count');
const toast = document.getElementById('toast');
let toastTimer = 0;
function showToast(text, seconds = 3) {
  if (!toast) return;
  toast.innerHTML = text;
  toast.classList.add('show');
  toastTimer = seconds;
}
function updateGoldCount() {
  if (goldCount) goldCount.textContent = `${goldFries.filter((g) => g.found).length}/${goldFries.length}`;
}
updateGoldCount();
let _qlT = 0;
function renderQuestLogThrottled(dt) { _qlT -= dt; if (_qlT <= 0) { _qlT = 1; renderQuestLog(); } }
function checkGold() {
  for (const g of goldFries) {
    if (g.found) continue;
    if (upNow.angleTo(g.dir) < 0.085 && Math.abs(ph - g.h) < 0.55) {
      g.found = true;
      g.pop = 0.5;
      const n = goldFries.filter((x) => x.found).length;
      try { localStorage.setItem(GOLD_KEY, JSON.stringify(goldFries.filter((x) => x.found).map((x) => x.id))); } catch (e) { /* storage is optional */ }
      updateGoldCount();
      if (n === goldFries.length) showToast('<b>All golden fries found!</b> You clearly have a nose for patat. Thanks for exploring.', 6);
      else showToast(`<b>Golden fry found!</b> ${n} of ${goldFries.length}`);
    }
  }
}

/* ---------- resize and loop ---------- */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // far enough back to see the planet curve away under a big sky; on tall phone screens a bit
  // further back and tilted down more, so the fry sits above the info card
  const tall = w < h;
  CAM_FINAL.set(0, R + (tall ? 6.8 : 5.4), tall ? 11.5 : 9.4);
  camera.rotation.x = tall ? -0.44 : -0.32;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
timer.connect(document);
let intro = reduceMotion ? 1 : 0;
{ // ?at=lat,lon,heading drops the player somewhere for the preview render
  const at = (new URLSearchParams(location.search).get('at') || '').split(',').map(Number);
  if (at.length === 3 && at.every(Number.isFinite)) {
    pivot.quaternion.setFromUnitVectors(UP, sph(at[0], at[1]))
      .multiply(new THREE.Quaternion().setFromAxisAngle(UP, at[2] * Math.PI / 180));
  }
}
// ?shot=0.3 freezes the intro camera part-way (used to render the social preview image)
const shotParam = parseFloat(new URLSearchParams(location.search).get('shot'));
const SHOT = Number.isFinite(shotParam);
if (SHOT) { intro = shotParam; document.documentElement.classList.add('shot'); }
// ?cam=x,y,z,tx,ty,tz places the camera freely (rig space) for the preview render
const camParam = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
const CAM_FREE = camParam.length === 6 && camParam.every(Number.isFinite);
const _camM = new THREE.Matrix4();
camRig.quaternion.copy(pivot.quaternion);
const norenPanels = snackStand.userData.noren;

const _skyQ = new THREE.Quaternion(), _cq = new THREE.Quaternion(), _cu = new THREE.Vector3();
let camYaw = 0;
const _camGoal = new THREE.Quaternion(), _camYawQ = new THREE.Quaternion();
// camRig lags the pivot a little; compensate so the sky doesn't wobble while turning
const _lagQ = new THREE.Quaternion();
function headingLag() {
  _lagQ.copy(camRig.quaternion).invert().multiply(pivot.quaternion);
  return 2 * Math.atan2(_lagQ.y, _lagQ.w);
}
const _pu2 = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame);
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  const time = timer.getElapsed();

  if (intro < 1 && !SHOT) {
    intro = Math.min(1, intro + dt / 2.4);
  }
  const e = 1 - Math.pow(1 - intro, 3);
  camera.position.lerpVectors(CAM_START, CAM_FINAL, e);
  if (CAM_FREE) {
    camera.position.set(camParam[0], camParam[1], camParam[2]);
    _camM.lookAt(camera.position, new THREE.Vector3(camParam[3], camParam[4], camParam[5]), UP);
    camera.quaternion.setFromRotationMatrix(_camM);
  }

  move(dt);
  updateNpcs(dt, time);
  // during a chat the camera swings a little to the side so both fries are in view
  camYaw += ((talking ? 0.85 : 0) - camYaw) * (1 - Math.pow(0.05, dt));
  _camGoal.copy(pivot.quaternion).multiply(_camYawQ.setFromAxisAngle(UP, camYaw));
  camRig.quaternion.slerp(_camGoal, 1 - Math.pow(0.002, dt));
  camera.getWorldPosition(skyRing.position);
  skyCam.position.copy(skyRing.position);
  skyCam.quaternion.copy(camRig.quaternion).multiply(_skyQ.setFromAxisAngle(UP, skyYaw + headingLag()));
  // clouds turn to face you and stay upright for your point of view
  camera.getWorldQuaternion(_cq);
  _cu.set(0, 1, 0).applyQuaternion(_cq);
  for (const c of cloudBand.children) { c.up.copy(_cu); c.lookAt(skyRing.position); }
  updateSpot();

  // gravity, landing, walking off edges
  {
    playerUp(_pu2);
    const g = groundHeight(_pu2, ph);
    if (grounded) {
      if (g < ph - 0.35) { grounded = false; vy = 0; }
      else ph = g;
    }
    if (!grounded) {
      vy -= GRAVITY * dt;
      ph += vy * dt;
      if (ph <= g) {
        ph = g;
        vy = 0;
        grounded = true;
        if (isWater(_pu2) && !platformAt(_pu2)) splash();
      }
    }
    if (grounded && !isWater(_pu2)) {
      safeTimer -= dt;
      if (safeTimer <= 0) { lastSafe.copy(pivot.quaternion); safeTimer = 0.25; }
    }
    buddy.position.y = R + ph;
    const gUnder = Math.max(groundHeight(_pu2, ph), WATER_H);
    shadowBlob.position.y = R + gUnder + 0.03;
    shadowBlob.scale.setScalar(Math.max(0.4, 1 - (ph - gUnder) * 0.35));
  }
  if (walking) walkedFor += dt;
  if (walkedFor > 6) hideHint();

  // trees, sails, koi, fries, gold
  for (const t of trees) {
    if (t.shake > 0) {
      t.shake = Math.max(0, t.shake - dt);
      t.inner.rotation.z = Math.sin(time * 28) * 0.07 * t.shake;
    }
  }
  sailBoost *= Math.pow(0.35, dt);
  if (reduceMotion) sails.rotation.z -= dt * sailBoost;
  for (const k of koi) {
    k.a += dt * k.speed;
    let y = 0.09;
    if (k.jump !== 0) {
      k.jump += dt / 0.9;
      if (k.jump >= 1) k.jump = 0;
      else if (k.jump > 0) y += Math.sin(Math.PI * k.jump) * 0.7;
    }
    k.fish.position.set(Math.cos(k.a) * k.r, y, Math.sin(k.a) * k.r);
    k.fish.rotation.set(k.jump > 0 ? Math.cos(Math.PI * k.jump) * -0.8 : 0, -k.a, 0, 'YXZ');
  }
  for (const b of fryBurst) {
    if (b.life <= 0) continue;
    b.life -= dt;
    b.v.y -= 7 * dt;
    b.f.position.addScaledVector(b.v, dt);
    b.f.rotation.x += b.spin.x * dt; b.f.rotation.y += b.spin.y * dt; b.f.rotation.z += b.spin.z * dt;
    if (b.life <= 0 || b.f.position.y < 0) { b.f.visible = false; b.life = 0; }
  }
  for (const g of goldFries) {
    if (g.found && g.pop <= 0) continue;
    g.spin.rotation.y = time * 1.6 + g.id;
    g.spin.position.y = 0.75 + Math.sin(time * 2 + g.id) * 0.12;
    if (g.pop > 0) {
      g.pop -= dt;
      g.spin.scale.setScalar(1 + (0.5 - g.pop) * 2);
      if (g.pop <= 0) g.holder.visible = false;
    }
  }
  checkGold();
  bottle.visible = questState.sauce === 'active' && !flags.bottle;
  if (bottle.visible) {
    if (upNow.angleTo(bottle.userData.dir) < 0.09) {
      flags.bottle = true;
      questState.bottle = true;
      saveQuests();
      renderQuestLog();
      showToast('<b>Sauce bottle found!</b>Bring it back to Saté.');
    }
  }
  if (questState.gold === 'active') renderQuestLogThrottled(dt);
  placeTalkBubble();
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) toast?.classList.remove('show');
  }

  // buddy waddle
  const w = walking ? 1 : 0;
  buddyBody.position.y = w * Math.abs(Math.sin(time * 11)) * 0.12 + (1 - w) * Math.sin(time * 2) * 0.02;
  buddyBody.rotation.z = w * Math.sin(time * 11) * 0.12;

  if (!reduceMotion) {
    sails.rotation.z -= dt * (0.6 + sailBoost);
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
  if (!booted) {
    // the first frame is on screen: fade the loading splash away
    booted = true;
    const d = document.documentElement;
    d.classList.add('boot-fade');
    d.classList.remove('booting');
    setTimeout(() => d.classList.remove('boot-fade'), 800);
  }
}
let booted = false;

document.body.classList.remove('plain');
document.body.classList.add('world-ready');
setSpot('welcome');
requestAnimationFrame(frame);

window.__patatsaus = { camera, goTo, getFace: () => face, pivot, landmarks, npcs, questState, flags, bottle, jump, sph, BRIDGES, state: () => ({ ph, grounded }), shakeTree, splashKoi, burstFries, goldFries, walkTo: (dir) => { target = { dir, stop: 0.02 }; }, walkToNpc: (i) => { npcs[i].cooldown = false; target = { npc: i, dir: npcUp(npcs[i]), stop: 0.2 }; } };
