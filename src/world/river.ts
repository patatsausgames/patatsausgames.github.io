/** The river: a ribbon of water, two arched red bridges and stepping stones to hop across. */
import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  SphereGeometry,
  Vector3,
} from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { DEG, sph } from '../math/sphere';
import { solid, toon } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { BRIDGE_ARCH, WATER_LEVEL } from './terrain';
import { markStatic } from '../render/staticBatch';

const R = PLANET_RADIUS;
const C = COLORS;

/** Water surface following the river; the terrain's banks shape the shoreline. */
export function buildWater({ scene, terrain }: WorldContext): void {
  const positions: number[] = [];
  const index: number[] = [];
  const segments = 240;
  const halfWidth = 0.13;
  for (let i = 0; i <= segments; i++) {
    const lon = (i / segments) * Math.PI * 2;
    const lat = terrain.riverLatitude(lon);
    for (const side of [-1, 1]) {
      const l = lat + side * halfWidth;
      positions.push(
        ...new Vector3(Math.cos(l) * Math.sin(lon), Math.sin(l), Math.cos(l) * Math.cos(lon))
          .multiplyScalar(R + WATER_LEVEL)
          .toArray(),
      );
    }
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const water = noOutline(
    new Mesh(geometry, toon({ color: C.delftLight, side: DoubleSide, transparent: true, opacity: 0.92 })),
  );
  water.raycast = () => {}; // clicks go through to the river bed
  water.receiveShadow = true;
  scene.add(water);
}

/** Arched taikobashi bridges where the paths cross the river. */
export function buildBridges({ scene, terrain, placer }: WorldContext): void {
  for (const b of terrain.bridges) {
    const g = new Group();
    const L = b.half * R;
    const W = b.width * R;
    const planks = 18;
    for (let k = 0; k <= planks; k++) {
      const t = -1 + (2 * k) / planks;
      const z = t * L;
      // the deck follows the arch, minus the planet's curvature under it
      const y = BRIDGE_ARCH * (1 - t * t) - (z * z) / (2 * R);
      const tilt = -Math.atan((-1.1 * t) / L - z / R);
      const plank = noOutline(
        solid(new BoxGeometry(W * 2, 0.08, ((2 * L) / planks) * 1.08), k % 2 ? C.woodDark : C.wood),
      );
      plank.position.set(0, y - 0.04, z);
      plank.rotation.x = tilt;
      g.add(plank);
      for (const sx of [-1, 1]) {
        const rail = noOutline(solid(new BoxGeometry(0.07, 0.07, ((2 * L) / planks) * 1.1), C.vermilion));
        rail.position.set(sx * (W + 0.02), y + 0.42, z);
        rail.rotation.x = tilt;
        g.add(rail);
        if (k % 3 !== 0) continue;
        const post = solid(new BoxGeometry(0.08, 0.46, 0.08), C.vermilion);
        post.position.set(sx * (W + 0.02), y + 0.2, z);
        g.add(post);
        if (k === 0 || k === planks) {
          const cap = solid(new SphereGeometry(0.07, 8, 6), C.ink);
          cap.position.set(sx * (W + 0.02), y + 0.5, z);
          g.add(cap);
        }
      }
    }
    placer.place(g, b.dir, { onGround: false });
    scene.add(markStatic(g));
  }
}

/** A spot on the river's centre line, `offset` world units north (+) or south (-) of it. */
function acrossRiver(terrain: WorldContext['terrain'], lonDeg: number, offset: number): Vector3 {
  return sph((terrain.riverLatitude(lonDeg * DEG) + offset / R) / DEG, lonDeg);
}

/** Bank-to-bank points for walking over each bridge, for route planning. */
export function bridgeCrossings({ terrain }: WorldContext): Vector3[][] {
  return terrain.bridges.map((b) => {
    const beyondEnds = b.half * 1.15 * R;
    const lonDeg = b.lon / DEG;
    return [acrossRiver(terrain, lonDeg, beyondEnds), b.dir.clone(), acrossRiver(terrain, lonDeg, -beyondEnds)];
  });
}

const STONE_LON = 70;
const STONE_OFFSETS = [0.8, 0.27, -0.27, -0.8];
/** Where you stand on either bank before hopping on, clear of the first stone. */
const STONE_BANK = 1.6;

/** Hop across, or get wet. Returns the hops from bank to bank, for route planning. */
export function buildSteppingStones({ scene, terrain, placer, ground }: WorldContext): Vector3[] {
  const top = WATER_LEVEL + 0.1;
  const stones = STONE_OFFSETS.map((offset) => {
    const dir = acrossRiver(terrain, STONE_LON, offset);
    const stone = solid(new CylinderGeometry(0.2, 0.26, 0.5, 9), C.stone);
    placer.place(stone, dir, { onGround: false, lift: top - 0.25 });
    scene.add(markStatic(stone));
    ground.addPlatform({ dir, radius: 0.21 / R, top });
    return dir;
  });
  return [acrossRiver(terrain, STONE_LON, STONE_BANK), ...stones, acrossRiver(terrain, STONE_LON, -STONE_BANK)];
}
