/** A few small flocks of birds gliding over the planet in loose V's, flapping now and then. */
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Scene,
  Vector3,
} from 'three';
import { INK, PLANET_RADIUS } from '../config';
import { createRandom } from '../math/random';
import { randomDirection } from '../math/sphere';
import { noOutline } from '../render/outlines';

interface Bird {
  root: Group;
  left: Mesh;
  right: Mesh;
  /** Place in the V: sideways and back, world units. */
  offset: [number, number];
  phase: number;
}

interface Flock {
  /** The flock circles the planet around this axis... */
  axis: Vector3;
  /** ...starting from here (perpendicular to the axis). */
  start: Vector3;
  angle: number;
  speed: number;
  height: number;
  birds: Bird[];
}

const material = new MeshBasicMaterial({ color: INK, side: DoubleSide });

/** One wing: a thin triangle reaching out along +x (or -x), the body along z. */
function wing(side: number): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.1, side * 0.32, 0, -0.04], 3));
  g.computeVertexNormals();
  return noOutline(new Mesh(g, material));
}

export class Birds {
  private readonly flocks: Flock[] = [];
  private readonly up = new Vector3();
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly centre = new Vector3();
  private readonly look = new Vector3();

  constructor(scene: Scene) {
    const rand = createRandom(5);
    for (let f = 0; f < 3; f++) {
      const axis = randomDirection(rand);
      const start = new Vector3().crossVectors(axis, randomDirection(rand)).normalize();
      const birds: Bird[] = [];
      const size = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < size; i++) {
        const root = new Group();
        const left = wing(-1);
        const right = wing(1);
        root.add(left, right);
        root.raycast = () => {};
        const rank = Math.ceil(i / 2);
        birds.push({ root, left, right, offset: [(i % 2 ? -1 : 1) * rank * 0.45, rank * 0.4], phase: rand() * 6 });
        scene.add(root);
      }
      this.flocks.push({
        axis,
        start,
        angle: rand() * 6,
        speed: 0.1 + rand() * 0.05,
        height: 3.2 + rand() * 1.6,
        birds,
      });
    }
  }

  update(dt: number, time: number): void {
    for (const flock of this.flocks) {
      flock.angle += flock.speed * dt;
      this.centre.copy(flock.start).applyAxisAngle(flock.axis, flock.angle);
      this.up.copy(this.centre);
      this.forward.crossVectors(flock.axis, this.centre).normalize();
      this.side.crossVectors(this.forward, this.up).normalize();
      const radius = PLANET_RADIUS + flock.height;
      for (const bird of flock.birds) {
        const { root } = bird;
        root.position
          .copy(this.centre)
          .multiplyScalar(radius)
          .addScaledVector(this.side, bird.offset[0])
          .addScaledVector(this.forward, -bird.offset[1]);
        root.up.copy(this.up);
        root.lookAt(this.look.copy(root.position).add(this.forward));
        // flap for a bit, then glide
        const t = time * 1.3 + bird.phase;
        const flapping = Math.sin(t * 0.7) > -0.2;
        const beat = flapping ? Math.sin(t * 11) * 0.55 : 0.12;
        bird.left.rotation.z = -beat;
        bird.right.rotation.z = beat;
      }
    }
  }
}
