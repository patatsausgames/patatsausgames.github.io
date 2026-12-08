/**
 * Small woods in the empty stretches: clumps of round lindens and dark pines. They give the
 * horizon something to rise above, so the planet reads as a place with near and far.
 */
import type { Vector3 } from 'three';
import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, Object3D } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { createRandom } from '../math/random';
import { sph, tangentFrame } from '../math/sphere';
import { mergePieces, PropKit } from '../render/instanced';
import type { WorldContext } from './context';
import { isClear } from './roadside';
import { ROAD_HALF_WIDTH } from './roads';

const R = PLANET_RADIUS;
const LINDEN_GREENS = [0x6a9a4f, 0x7aa957, 0x5c8d48, 0x86b463];
const PINE_GREENS = [0x3f6d4c, 0x4a7a52, 0x355f44];

/** Clump centres, [lat, lon], hand-picked in the open fields. Spots that turn out crowded are skipped. */
const CLUMPS: [number, number][] = [
  [60, 95],
  [55, 280],
  [62, 175],
  [-8, 20],
  [-5, 60],
  [-2, 228],
  [-45, 0],
  [-44, 175],
  [-42, 245],
  [-46, 290],
  [8, 95],
  [60, 15],
];

function lindenKit(): PropKit {
  const crown = mergePieces([
    [new IcosahedronGeometry(0.5, 0), [0, 1.35, 0]],
    [new IcosahedronGeometry(0.38, 0), [0.3, 1.15, 0.1]],
    [new IcosahedronGeometry(0.34, 0), [-0.22, 1.7, -0.08]],
  ]);
  return new PropKit([
    { geometry: new CylinderGeometry(0.08, 0.13, 1.0, 6).translate(0, 0.5, 0), material: COLORS.bark },
    { geometry: crown, material: 0x6a9a4f },
  ]);
}

function pineKit(): PropKit {
  const cones = mergePieces([
    [new ConeGeometry(0.55, 0.8, 7), [0, 0.85, 0]],
    [new ConeGeometry(0.44, 0.7, 7), [0, 1.3, 0]],
    [new ConeGeometry(0.3, 0.6, 7), [0, 1.72, 0]],
  ]);
  return new PropKit([
    { geometry: new CylinderGeometry(0.07, 0.1, 0.6, 5).translate(0, 0.3, 0), material: COLORS.bark },
    { geometry: cones, material: COLORS.pine },
  ]);
}

export function plantWoods(ctx: WorldContext): void {
  const { scene, placer, map, roads, terrain } = ctx;
  const rand = createRandom(91);
  const lindens = lindenKit();
  const pines = pineKit();
  const holder = new Object3D();
  const planted: Vector3[] = [];

  for (const [lat, lon] of CLUMPS) {
    const centre = sph(lat, lon);
    const { t1, t2 } = tangentFrame(centre);
    const conifers = rand() < 0.45;
    const want = 5 + Math.floor(rand() * 5);
    let made = 0;
    for (let tries = 0; made < want && tries < 60; tries++) {
      const dir = centre
        .clone()
        .addScaledVector(t1, (rand() - 0.5) * 0.3)
        .addScaledVector(t2, (rand() - 0.5) * 0.3)
        .normalize();
      if (!isClear(ctx, dir, 0.05) || roads.distance(dir) < ROAD_HALF_WIDTH + 0.06) continue;
      if (terrain.nearFlatSpot(dir, 1.0) || terrain.riverDistance(dir) < 0.17) continue;
      if (planted.some((p) => p.angleTo(dir) < 0.075)) continue;
      placer.place(holder, dir, { yaw: rand() * 6 });
      holder.scale.setScalar(0.8 + rand() * 0.45);
      const pine = conifers ? rand() < 0.8 : rand() < 0.2;
      if (pine) pines.add(holder, { 1: PINE_GREENS[Math.floor(rand() * PINE_GREENS.length)]! });
      else lindens.add(holder, { 1: LINDEN_GREENS[Math.floor(rand() * LINDEN_GREENS.length)]! });
      map.addObstacle(dir.clone().multiplyScalar(R), 0.22);
      planted.push(dir);
      made++;
    }
  }
  scene.add(lindens.build(), pines.build());
}
