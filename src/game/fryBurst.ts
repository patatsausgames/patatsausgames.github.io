/** A shower of fries: from the snack stand when you click it, or around a fry to celebrate a quest. */
import { BoxGeometry, type Group, Mesh, type Object3D, Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import type { Random } from '../math/random';
import { paint } from '../render/materials';
import { noOutline } from '../render/outlines';

interface Flying {
  mesh: Mesh;
  velocity: Vector3;
  spin: Vector3;
  life: number;
}

const FALL = 7;

export class FryBurst {
  private readonly fries: Flying[] = [];

  /** The fries live in the snack stand's space, so its burst comes out of the roof. */
  constructor(
    private readonly stand: Group,
    private readonly rand: Random,
  ) {
    const geometry = new BoxGeometry(0.07, 0.38, 0.07);
    for (let i = 0; i < 16; i++) {
      const mesh = noOutline(new Mesh(geometry, paint(COLORS.sauce)));
      mesh.visible = false;
      stand.add(mesh);
      this.fries.push({ mesh, velocity: new Vector3(), spin: new Vector3(), life: 0 });
    }
  }

  /** Fries fly out of the snack stand's roof. */
  fromStand(): void {
    const rand = this.rand;
    for (const f of this.fries) {
      f.mesh.visible = true;
      f.mesh.position.set((rand() - 0.5) * 0.6, 3.1, 0.3);
      f.velocity.set((rand() - 0.5) * 3, 3 + rand() * 2.5, 0.6 + rand() * 1.8);
      f.spin.set(rand() * 8, rand() * 8, rand() * 8);
      f.life = 1.6;
    }
  }

  /** Fries pop up above someone standing on the planet (carried by `pivot`). */
  around(pivot: Object3D): void {
    const rand = this.rand;
    const local = this.stand.worldToLocal(pivot.localToWorld(new Vector3(0, PLANET_RADIUS + 1.2, 0)));
    for (const f of this.fries) {
      f.mesh.visible = true;
      f.mesh.position.copy(local).add(new Vector3((rand() - 0.5) * 0.4, 0, (rand() - 0.5) * 0.4));
      f.velocity.set((rand() - 0.5) * 3, 2.5 + rand() * 2, (rand() - 0.5) * 3);
      f.spin.set(rand() * 8, rand() * 8, rand() * 8);
      f.life = 1.4;
    }
  }

  update(dt: number): void {
    for (const f of this.fries) {
      if (f.life <= 0) continue;
      f.life -= dt;
      f.velocity.y -= FALL * dt;
      f.mesh.position.addScaledVector(f.velocity, dt);
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      if (f.life <= 0 || f.mesh.position.y < 0) {
        f.mesh.visible = false;
        f.life = 0;
      }
    }
  }
}
