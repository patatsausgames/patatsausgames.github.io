/** A koi pond with lily pads. Click the water and the koi jump. */
import { CircleGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, TorusGeometry } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { sph } from '../math/sphere';
import { at } from '../render/helpers';
import { solid, toon } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { tagInteraction } from './interactions';

const KOI_ORANGE = 0xf08a24;
const LILY_GREEN = 0x5f9a4e;

interface Koi {
  fish: Group;
  /** Angle around the pond, swim radius and speed. */
  angle: number;
  radius: number;
  speed: number;
  /** Jump progress: 0 = swimming, below 0 = waiting to jump, 0..1 = in the air. */
  jump: number;
}

export class Pond {
  private readonly koi: Koi[] = [];
  /** Called when someone clicks the water. */
  onSplash: () => void = () => {};

  constructor({ scene, placer, map }: WorldContext) {
    const dir = sph(44, 12);
    const g = new Group();
    const water = at(new Mesh(new CircleGeometry(1.6, 18), toon({ color: COLORS.delftLight })), 0, 0.06, 0);
    water.rotation.x = -Math.PI / 2;
    water.receiveShadow = true;
    g.add(water);
    const rim = at(solid(new TorusGeometry(1.62, 0.12, 4, 18), COLORS.stone), 0, 0.06, 0);
    rim.rotation.x = Math.PI / 2;
    g.add(rim);
    for (const [x, z] of [
      [0.5, 0.3],
      [-0.6, -0.4],
      [0.1, -0.8],
    ] as const) {
      g.add(noOutline(at(solid(new CylinderGeometry(0.22, 0.22, 0.03, 8), LILY_GREEN), x, 0.09, z)));
    }
    for (let i = 0; i < 3; i++) {
      const main = i === 1 ? COLORS.white : KOI_ORANGE;
      const spots = i === 1 ? KOI_ORANGE : COLORS.white;
      const fish = new Group();
      const body = solid(new IcosahedronGeometry(0.16, 1), main);
      body.scale.set(0.7, 0.45, 1.4);
      fish.add(body);
      fish.add(noOutline(at(solid(new IcosahedronGeometry(0.08, 0), spots), 0, 0.05, 0.05)));
      const tail = solid(new ConeGeometry(0.1, 0.18, 4), main);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.27;
      fish.add(tail);
      g.add(fish);
      this.koi.push({ fish, angle: (i / 3) * Math.PI * 2, radius: 0.55 + i * 0.25, speed: 0.5 + i * 0.15, jump: 0 });
    }
    tagInteraction(g, { kind: 'pond' });
    map.addClickable(g);
    placer.place(g, dir);
    scene.add(g);
    map.addObstacle(dir.clone().multiplyScalar(PLANET_RADIUS), 1.7);
  }

  /** Make the koi jump one after another. */
  splash(): void {
    this.koi.forEach((k, i) => {
      k.jump = -i * 0.18;
    });
    this.onSplash();
  }

  update(dt: number): void {
    for (const k of this.koi) {
      k.angle += dt * k.speed;
      let y = 0.09;
      if (k.jump !== 0) {
        k.jump += dt / 0.9;
        if (k.jump >= 1) k.jump = 0;
        else if (k.jump > 0) y += Math.sin(Math.PI * k.jump) * 0.7;
      }
      k.fish.position.set(Math.cos(k.angle) * k.radius, y, Math.sin(k.angle) * k.radius);
      k.fish.rotation.set(k.jump > 0 ? Math.cos(Math.PI * k.jump) * -0.8 : 0, -k.angle, 0, 'YXZ');
    }
  }
}
