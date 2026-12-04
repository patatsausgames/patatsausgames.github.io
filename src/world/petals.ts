/** Sakura petals drifting down around the cherry trees. Instanced: one draw call for all of them. */
import { DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, type Scene, type Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import type { Random } from '../math/random';
import { tangentFrame } from '../math/sphere';
import type { Ground } from './ground';
import type { PetalSource } from './trees';

const R = PLANET_RADIUS;
const START_HEIGHT = 2.2;

interface Petal {
  dir: Vector3;
  t1: Vector3;
  t2: Vector3;
  /** Size of the tree it falls from. */
  scale: number;
  /** Ground height under the tree. */
  base: number;
  /** Height above the ground, sideways offset, fall speed, sway phase. */
  height: number;
  offsetX: number;
  offsetZ: number;
  speed: number;
  phase: number;
  source: number;
}

export class Petals {
  private readonly mesh: InstancedMesh;
  private readonly petals: Petal[] = [];
  private readonly dummy = new Object3D();

  constructor(
    scene: Scene,
    sources: PetalSource[],
    ground: Ground,
    count: number,
    private readonly rand: Random,
  ) {
    this.mesh = new InstancedMesh(
      new PlaneGeometry(0.09, 0.06),
      new MeshBasicMaterial({ color: 0xf7c6d3, side: DoubleSide }),
      Math.max(count, 1),
    );
    this.mesh.count = count;
    scene.add(this.mesh);
    for (let i = 0; i < count; i++) {
      const source = i % sources.length;
      const tree = sources[source]!;
      const { t1, t2 } = tangentFrame(tree.dir);
      this.petals.push({
        dir: tree.dir,
        t1,
        t2,
        scale: tree.scale,
        base: ground.heightAt(tree.dir),
        height: rand() * START_HEIGHT,
        offsetX: (rand() - 0.5) * 2,
        offsetZ: (rand() - 0.5) * 2,
        speed: 0.25 + rand() * 0.25,
        phase: rand() * 6,
        source,
      });
    }
  }

  /** A shaken tree drops a fresh flurry. */
  flurry(source: number): void {
    for (const p of this.petals) {
      if (p.source !== source) continue;
      p.height = START_HEIGHT * p.scale * (0.7 + this.rand() * 0.3);
      p.speed = 0.6 + this.rand() * 0.5;
    }
  }

  update(dt: number, time: number): void {
    const o = this.dummy;
    this.petals.forEach((p, i) => {
      p.height -= p.speed * dt;
      if (p.height < 0.02) {
        p.height = START_HEIGHT * p.scale;
        p.offsetX = (this.rand() - 0.5) * 2;
        p.offsetZ = (this.rand() - 0.5) * 2;
        p.speed = 0.25 + this.rand() * 0.25;
      }
      const sway = Math.sin(time * 1.3 + p.phase) * 0.35;
      o.position
        .copy(p.dir)
        .multiplyScalar(R + p.base + p.height)
        .addScaledVector(p.t1, (p.offsetX + sway) * p.scale)
        .addScaledVector(p.t2, p.offsetZ * p.scale);
      o.rotation.set(time * 2 + p.phase, time + p.phase, 0);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
