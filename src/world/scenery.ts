/** Canal houses, the first trees, stone lanterns. */
import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { sph } from '../math/sphere';
import { at } from '../render/helpers';
import { glow, solid } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { pineModel, sakuraModel, type Trees } from './trees';
import { markStatic } from '../render/staticBatch';

const C = COLORS;

function canalHouse(color: number, door: number, height: number): Group {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(1.0, height, 0.9), color), 0, height / 2, 0));
  // stepped gable
  for (let s = 0; s < 3; s++)
    g.add(at(solid(new BoxGeometry(0.8 - s * 0.25, 0.22, 0.9), color), 0, height + 0.11 + s * 0.22, 0));
  g.add(at(solid(new BoxGeometry(0.3, 0.12, 0.92), C.white), 0, height + 0.72, 0));
  for (let row = 0; row < Math.floor(height / 0.7); row++) {
    for (const x of [-0.24, 0.24])
      g.add(noOutline(at(new Mesh(new BoxGeometry(0.24, 0.34, 0.04), glow.window), x, 0.55 + row * 0.7, 0.46)));
  }
  g.add(at(solid(new BoxGeometry(0.3, 0.5, 0.04), door), 0, 0.25, 0.47));
  return g;
}

export function buildCanalHouses({ scene, placer, map }: WorldContext): void {
  const houses: [number, number, number, number, number][] = [
    [-18, 203, C.brick, C.gableGreen, 2.3],
    [-17, 210, C.delft, C.ink, 2.9],
    [-16, 217, C.brick2, C.gableGreen, 2.5],
    [-15, 224, 0x5b6f5d, C.ink, 2.1],
  ];
  for (const [lat, lon, color, door, height] of houses) {
    const dir = sph(lat, lon);
    scene.add(markStatic(placer.place(canalHouse(color, door, height), dir)));
    map.addObstacle(dir.clone().multiplyScalar(PLANET_RADIUS), 0.7);
  }
}

/** The hand-placed sakura (which drop petals) and pines. */
export function plantTrees(trees: Trees): void {
  const sakura: [number, number, number][] = [
    [52, 140, 1],
    [38, 212, 1.1],
    [32, 118, 0.9],
    [-35, 30, 1.2],
    [58, 300, 1],
    [-55, 180, 1.1],
  ];
  for (const [lat, lon, scale] of sakura) trees.plant(sakuraModel(scale), sph(lat, lon), 0.45, true);
  const pines: [number, number, number][] = [
    [48, 55, 1],
    [34, 305, 1.1],
    [-25, 140, 1],
    [-50, 250, 1.2],
    [6, 15, 0.9],
    [-5, 110, 1],
    [60, 222, 0.9],
  ];
  for (const [lat, lon, scale] of pines) trees.plant(pineModel(scale), sph(lat, lon), 0.4);
}

function stoneLantern(): Group {
  const g = new Group();
  g.add(at(solid(new CylinderGeometry(0.28, 0.32, 0.15, 6), C.stone), 0, 0.08, 0));
  g.add(at(solid(new CylinderGeometry(0.1, 0.12, 0.7, 6), C.stone), 0, 0.5, 0));
  const light = at(new Mesh(new BoxGeometry(0.36, 0.3, 0.36), glow.lantern), 0, 1.0, 0);
  light.castShadow = true;
  g.add(light);
  const roof = at(solid(new ConeGeometry(0.42, 0.3, 4), C.stone), 0, 1.3, 0);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  return g;
}

export function buildLanterns({ scene, placer, map }: WorldContext): void {
  for (const [lat, lon] of [
    [64, 168],
    [64, 192],
    [30, 70],
  ] as const) {
    scene.add(markStatic(placer.place(stoneLantern(), sph(lat, lon))));
    map.addObstacle(sph(lat, lon).multiplyScalar(PLANET_RADIUS), 0.3);
  }
}
