/** Sakura and pine trees. Click one and it shakes (sakura also drop a flurry of petals). */
import { CylinderGeometry, Group, IcosahedronGeometry, type Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { at } from '../render/helpers';
import { solid } from '../render/materials';
import type { WorldContext } from './context';
import { tagInteraction } from './interactions';

const C = COLORS;

export function sakuraModel(scale = 1): Group {
  const g = new Group();
  const trunk = at(solid(new CylinderGeometry(0.12, 0.2, 1.4, 6), C.bark), 0, 0.7, 0);
  trunk.rotation.z = 0.08;
  g.add(trunk);
  const blobs: [number, number, number, number][] = [
    [0, 1.75, 0, 0.75],
    [0.55, 1.55, 0.2, 0.55],
    [-0.5, 1.6, -0.15, 0.6],
    [0.1, 2.15, -0.2, 0.5],
  ];
  blobs.forEach(([x, y, z, r], i) =>
    g.add(at(solid(new IcosahedronGeometry(r, 0), i % 2 ? C.sakura2 : C.sakura), x, y, z)),
  );
  g.scale.setScalar(scale);
  return g;
}

export function pineModel(scale = 1): Group {
  const g = new Group();
  const trunk = at(solid(new CylinderGeometry(0.1, 0.17, 1.6, 6), C.bark), 0, 0.8, 0);
  trunk.rotation.z = -0.15;
  g.add(trunk);
  const layers: [number, number, number, number][] = [
    [0.15, 1.5, 0, 0.7],
    [-0.35, 1.9, 0.1, 0.55],
    [0.3, 2.2, -0.1, 0.45],
  ];
  layers.forEach(([x, y, z, r], i) => {
    const b = at(solid(new IcosahedronGeometry(r, 0), i % 2 ? C.pine2 : C.pine), x, y, z);
    b.scale.y = 0.45;
    g.add(b);
  });
  g.scale.setScalar(scale);
  return g;
}

interface Tree {
  /** The model inside the placed group; it wobbles when shaken. */
  model: Group;
  shake: number;
  /** Index into `sakuraSpots` for sakura trees that drop petals, otherwise -1. */
  petalSource: number;
}

export interface PetalSource {
  dir: Vector3;
  scale: number;
}

export class Trees {
  private readonly trees: Tree[] = [];
  /** Sakura trees that drop petals. */
  readonly petalSources: PetalSource[] = [];
  /** Called when a sakura tree is shaken, with its petal source index. */
  onShakePetals: (source: number) => void = () => {};

  constructor(private readonly ctx: WorldContext) {}

  /** Plant a tree at `dir`. `dropsPetals` sakura trees also feed the falling petals. */
  plant(model: Group, dir: Vector3, footprint: number, dropsPetals = false): void {
    const { scene, rand, placer, map } = this.ctx;
    const holder = new Group();
    holder.add(model);
    placer.place(holder, dir, { yaw: rand() * 6 });
    scene.add(holder);
    map.addObstacle(dir.clone().multiplyScalar(PLANET_RADIUS), footprint);
    const petalSource = dropsPetals ? this.petalSources.length : -1;
    this.trees.push({ model, shake: 0, petalSource });
    tagInteraction(holder, { kind: 'tree', index: this.trees.length - 1 });
    map.addClickable(holder);
    if (dropsPetals) this.petalSources.push({ dir, scale: model.scale.x });
  }

  shake(index: number): void {
    const tree = this.trees[index];
    if (!tree) return;
    tree.shake = 1.2;
    if (tree.petalSource >= 0) this.onShakePetals(tree.petalSource);
  }

  update(dt: number, time: number): void {
    for (const t of this.trees) {
      if (t.shake <= 0) continue;
      t.shake = Math.max(0, t.shake - dt);
      t.model.rotation.z = Math.sin(time * 28) * 0.07 * t.shake;
    }
  }
}
