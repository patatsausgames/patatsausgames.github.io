/** A white ring that flashes where you clicked to walk. */
import { Mesh, MeshBasicMaterial, RingGeometry, type Scene, type Vector3 } from 'three';
import type { Placer } from './placement';

export class ClickMarker {
  private readonly material = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly mesh = new Mesh(new RingGeometry(0.18, 0.26, 20), this.material);
  private life = 0;

  constructor(
    scene: Scene,
    private readonly placer: Placer,
  ) {
    scene.add(this.mesh);
  }

  showAt(dir: Vector3): void {
    this.placer.place(this.mesh, dir, { lift: 0.06 });
    this.mesh.rotateX(-Math.PI / 2);
    this.life = 1;
  }

  update(dt: number): void {
    if (this.life <= 0) return;
    this.life = Math.max(0, this.life - dt * 1.2);
    this.material.opacity = this.life * 0.9;
    this.mesh.scale.setScalar(1 + (1 - this.life) * 0.6);
  }
}
