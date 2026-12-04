/** Little white puffs from the rear wheels while drifting. A fixed pool, reused round-robin. */
import { IcosahedronGeometry, Mesh, MeshBasicMaterial, type Scene, type Vector3 } from 'three';

interface Puff {
  mesh: Mesh;
  material: MeshBasicMaterial;
  life: number;
}

const POOL = 36;
const LIFE = 0.8;

export class TyreSmoke {
  private readonly puffs: Puff[] = [];
  private next = 0;

  constructor(scene: Scene) {
    const geometry = new IcosahedronGeometry(0.16, 0);
    for (let i = 0; i < POOL; i++) {
      const material = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new Mesh(geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      this.puffs.push({ mesh, material, life: 0 });
    }
  }

  /** A puff at a world position. */
  emit(at: Vector3): void {
    const puff = this.puffs[this.next]!;
    this.next = (this.next + 1) % POOL;
    puff.mesh.position.copy(at);
    puff.mesh.scale.setScalar(0.6);
    puff.mesh.visible = true;
    puff.life = LIFE;
  }

  update(dt: number): void {
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const t = 1 - p.life / LIFE;
      // drift outward from the planet's centre and grow while fading
      p.mesh.position.multiplyScalar(1 + dt * 0.04);
      p.mesh.scale.setScalar(0.6 + t * 1.6);
      p.material.opacity = Math.max(0, 0.7 * (1 - t));
      if (p.life <= 0) p.mesh.visible = false;
    }
  }
}
