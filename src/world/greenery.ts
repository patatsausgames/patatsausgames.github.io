/** Bushes, extra trees, grass tufts, flowers and a Dutch tulip field. */
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Object3D,
  type Vector3,
} from 'three';
import { COLORS } from '../config';
import { createRandom } from '../math/random';
import { randomDirection, sph } from '../math/sphere';
import { paint, solid, toon } from '../render/materials';
import type { WorldContext } from './context';
import { ROAD_HALF_WIDTH } from './roads';
import { pineModel, sakuraModel, type Trees } from './trees';
import { markStatic } from '../render/staticBatch';

const nearPath = (paths: Vector3[], dir: Vector3, distance: number) => paths.some((p) => p.angleTo(dir) < distance);

/** Bushes scattered around, kept away from paths and landmarks. */
export function scatterBushes({ scene, rand, placer, map, terrain, roads }: WorldContext, paths: Vector3[]): void {
  for (let i = 0; i < 60; i++) {
    const dir = randomDirection(rand);
    if (nearPath(paths, dir, 0.12) || roads.distance(dir) < 0.11) continue;
    if (map.obstacles.some((o) => o.dir.angleTo(dir) < o.radius + 0.12)) continue;
    if (!map.isFree(dir, 0.05) || terrain.riverDistance(dir) < 0.15) continue;
    const bush = solid(new IcosahedronGeometry(0.35 + rand() * 0.2, 0), rand() < 0.5 ? COLORS.pine2 : 0x6e9b58);
    bush.position.y = 0.2;
    const g = new Group();
    g.add(bush);
    scene.add(markStatic(placer.place(g, dir, { yaw: rand() * 6 })));
  }
}

/** More trees in the emptier corners. */
export function plantExtraTrees({ rand, map, terrain, roads }: WorldContext, trees: Trees): void {
  const spots: [number, number, 'sakura' | 'pine'][] = [
    [-48, 60, 'sakura'],
    [-60, 320, 'sakura'],
    [8, 200, 'sakura'],
    [-42, 200, 'pine'],
    [-65, 30, 'pine'],
    [10, 118, 'pine'],
    [-50, 140, 'pine'],
    [55, 330, 'sakura'],
    [38, 285, 'pine'],
  ];
  for (const [lat, lon, kind] of spots) {
    const dir = sph(lat, lon);
    if (!map.isFree(dir, 0.08) || terrain.riverDistance(dir) < 0.17 || roads.distance(dir) < 0.12) continue;
    const scale = 0.9 + rand() * 0.3;
    trees.plant(kind === 'sakura' ? sakuraModel(scale) : pineModel(scale), dir, 0.42);
  }
}

/** Grass tufts (three blades each) and little flowers wherever the ground is free. Instanced: one draw call each. */
export function growGrass({ scene, placer, map, terrain, roads }: WorldContext, paths: Vector3[]): void {
  const blade = new ConeGeometry(0.045, 0.32, 3);
  blade.translate(0, 0.16, 0);
  const flower = new IcosahedronGeometry(0.06, 0);
  flower.translate(0, 0.16, 0);

  const rand = createRandom(23);
  const spots: Vector3[] = [];
  let tries = 0;
  while (spots.length < 1500 && tries++ < 9000) {
    const dir = randomDirection(rand);
    if (terrain.riverDistance(dir) < 0.135 || terrain.bridgeAt(dir)) continue;
    if (!map.isFree(dir, 0.02)) continue;
    if (nearPath(paths, dir, 0.06) || roads.distance(dir) < ROAD_HALF_WIDTH + 0.015) continue;
    spots.push(dir);
  }

  const blades = new InstancedMesh(blade, toon(), spots.length * 3);
  const flowers = new InstancedMesh(flower, toon(), Math.floor(spots.length / 4));
  const o = new Object3D();
  const color = new Color();
  const greens = [0x6fa14e, 0x7fb35a, 0x5e9243, 0x8cbf63];
  const petals = [0xffffff, 0xf2d06b, 0xf4bccb, 0xd9c8f0];
  let bladeIndex = 0;
  let flowerIndex = 0;
  spots.forEach((dir, i) => {
    for (let k = 0; k < 3; k++) {
      placer.place(o, dir, { yaw: rand() * 6 });
      o.rotateY(k * 2.1);
      o.rotateX((rand() - 0.5) * 0.6);
      o.scale.setScalar(0.7 + rand() * 0.7);
      o.updateMatrix();
      blades.setMatrixAt(bladeIndex, o.matrix);
      blades.setColorAt(bladeIndex++, color.setHex(greens[(i + k) % greens.length]!));
    }
    if (i % 4 === 0 && flowerIndex < flowers.count) {
      placer.place(o, dir, { yaw: rand() * 6 });
      o.scale.setScalar(0.8 + rand() * 0.5);
      o.updateMatrix();
      flowers.setMatrixAt(flowerIndex, o.matrix);
      // (the colour index is taken after counting up, which shifts the palette by one)
      flowers.setColorAt(flowerIndex++, color.setHex(petals[flowerIndex % petals.length]!));
    }
  });
  blades.receiveShadow = true;
  scene.add(blades, flowers);
}

/** A tulip field in Dutch stripes. */
export function plantTulips({ scene, rand, placer }: WorldContext): void {
  const rowColors = [0xe0453a, 0xf08a24, 0xf2c84b, 0xee8fb0, 0xf6f2ea, 0xb03a6f];
  const tulips: { dir: Vector3; color: number }[] = [];
  let row = 0;
  for (let lat = -10; lat <= 9; lat += 2.4, row++) {
    for (let lon = 298; lon <= 344; lon += 2.2) {
      const jitterLat = (rand() - 0.5) * 0.6;
      const jitterLon = (rand() - 0.5) * 0.6;
      tulips.push({ dir: sph(lat + jitterLat, lon + jitterLon), color: rowColors[row % rowColors.length]! });
    }
  }
  const stems = new InstancedMesh(new CylinderGeometry(0.025, 0.025, 0.5, 4), paint(0x4f8a3c), tulips.length);
  const heads = new InstancedMesh(new CylinderGeometry(0.11, 0.06, 0.2, 6), toon(), tulips.length);
  const o = new Object3D();
  const color = new Color();
  tulips.forEach((tulip, i) => {
    placer.place(o, tulip.dir, { lift: 0.25 });
    o.updateMatrix();
    stems.setMatrixAt(i, o.matrix);
    placer.place(o, tulip.dir, { lift: 0.55 });
    o.updateMatrix();
    heads.setMatrixAt(i, o.matrix);
    heads.setColorAt(i, color.setHex(tulip.color));
  });
  stems.castShadow = true;
  heads.castShadow = true;
  scene.add(stems, heads);
}
