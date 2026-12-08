/**
 * Sheep and black-and-white Dutch cows in the meadow: they graze (nodding their heads), amble about
 * and trot off when you come too close. Drawn as instanced meshes and moved every frame.
 */
import type { InstancedMesh } from 'three';
import { BoxGeometry, IcosahedronGeometry, Matrix4, Object3D, Vector3 } from 'three';
import type { Body } from '../actors/movementRules';
import { PLANET_RADIUS } from '../config';
import { createRandom, type Random } from '../math/random';
import { mergePieces, PropKit } from '../render/instanced';
import type { WorldContext } from './context';
import type { WorldMap } from './worldMap';

const R = PLANET_RADIUS;
const WOOL = 0xf3efe4;
const FACE = 0x2b2d36;
const COW_WHITE = 0xf6f4ee;
const COW_BLACK = 0x23252c;

type Kind = 'sheep' | 'cow';

interface Model {
  /** Kit parts that make up the animal; the last part is the head, which nods. */
  kit: PropKit;
  /** Where the neck is (the head nods around it), in animal space. */
  neck: Vector3;
}

/** Faces -z, like the fries. */
function sheepModel(): Model {
  const legs = mergePieces(
    [-0.12, 0.12].flatMap((x) =>
      [-0.15, 0.15].map(
        (z) => [new BoxGeometry(0.06, 0.24, 0.06), [x, 0.12, z]] as [BoxGeometry, [number, number, number]],
      ),
    ),
  );
  const body = new IcosahedronGeometry(0.27, 1).scale(1.0, 0.85, 1.25).translate(0, 0.42, 0.02);
  const neck = new Vector3(0, 0.5, -0.3);
  const head = mergePieces([
    [new BoxGeometry(0.15, 0.17, 0.2), [0, 0, -0.08]],
    [new BoxGeometry(0.2, 0.05, 0.06), [0, 0.05, -0.02]],
  ]).translate(neck.x, neck.y, neck.z);
  return {
    kit: new PropKit([
      { geometry: legs, material: FACE },
      { geometry: body, material: WOOL },
      { geometry: head, material: FACE },
    ]),
    neck,
  };
}

function cowModel(): Model {
  const legs = mergePieces(
    [-0.16, 0.16].flatMap((x) =>
      [-0.28, 0.28].map(
        (z) => [new BoxGeometry(0.08, 0.34, 0.08), [x, 0.17, z]] as [BoxGeometry, [number, number, number]],
      ),
    ),
  );
  const body = new BoxGeometry(0.44, 0.36, 0.85).translate(0, 0.5, 0);
  const patches = mergePieces([
    [new BoxGeometry(0.45, 0.2, 0.26), [0, 0.56, 0.18]],
    [new BoxGeometry(0.45, 0.16, 0.2), [0.01, 0.46, -0.2]],
  ]);
  const neck = new Vector3(0, 0.6, -0.42);
  const head = mergePieces([
    [new BoxGeometry(0.22, 0.22, 0.3), [0, 0, -0.12]],
    [new BoxGeometry(0.34, 0.04, 0.04), [0, 0.12, -0.02]],
  ]).translate(neck.x, neck.y, neck.z);
  return {
    kit: new PropKit([
      { geometry: legs, material: COW_WHITE },
      { geometry: body, material: COW_WHITE },
      { geometry: patches, material: COW_BLACK, outline: false },
      { geometry: head, material: COW_WHITE },
    ]),
    neck,
  };
}

class Animal implements Body {
  readonly radius: number;
  /** Unit tangent: which way it faces. */
  readonly heading = new Vector3();
  speed = 0;
  /** Seconds until it decides what to do next. */
  timer: number;
  /** Head down, eating. */
  grazing = true;
  /** For nodding and bobbing out of step with the others. */
  phase: number;

  constructor(
    readonly kind: Kind,
    readonly dir: Vector3,
    rand: Random,
  ) {
    this.radius = kind === 'cow' ? 0.06 : 0.045;
    const helper = Math.abs(dir.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
    this.heading
      .crossVectors(dir, helper)
      .normalize()
      .applyAxisAngle(dir, rand() * 6.28);
    this.timer = rand() * 4;
    this.phase = rand() * 10;
  }

  position(out: Vector3): Vector3 {
    return out.copy(this.dir);
  }
}

/** How close (radians) you get before they trot off. */
const SHY = 0.17;
const AMBLE = 0.35;
const TROT = 1.4;

export class Herd {
  readonly animals: Animal[] = [];
  private sheep: Animal[] = [];
  private cows: Animal[] = [];
  private readonly meshes = new Map<Kind, { model: Model; meshes: InstancedMesh[] }>();
  private readonly holder = new Object3D();
  private readonly head = new Matrix4();
  private readonly nod = new Matrix4();
  private readonly turn = new Matrix4();
  private readonly tmp = new Vector3();
  private readonly next = new Vector3();
  private readonly rand = createRandom(77);

  private readonly placer: WorldContext['placer'];
  private readonly map: WorldMap;

  constructor(
    ctx: WorldContext,
    private readonly meadow: { centre: Vector3; radius: number },
    counts: Record<Kind, number>,
  ) {
    this.placer = ctx.placer;
    this.map = ctx.map;
    const models: Record<Kind, Model> = { sheep: sheepModel(), cow: cowModel() };
    for (const kind of ['sheep', 'cow'] as Kind[]) {
      const model = models[kind];
      for (let i = 0; i < counts[kind]; i++) {
        const dir = this.freeSpot();
        if (!dir) continue;
        const animal = new Animal(kind, dir, this.rand);
        this.animals.push(animal);
        model.kit.add(this.place(animal));
      }
      const group = model.kit.build();
      ctx.scene.add(group);
      this.meshes.set(kind, { model, meshes: group.children as InstancedMesh[] });
    }
    this.sheep = this.animals.filter((a) => a.kind === 'sheep');
    this.cows = this.animals.filter((a) => a.kind === 'cow');
  }

  private freeSpot(): Vector3 | null {
    for (let tries = 0; tries < 60; tries++) {
      const d = this.meadow.centre
        .clone()
        .add(
          new Vector3(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(this.meadow.radius * 1.6),
        )
        .normalize();
      if (d.angleTo(this.meadow.centre) > this.meadow.radius - 0.06) continue;
      if (!this.map.isFree(d, 0.05)) continue;
      if (this.animals.some((a) => a.dir.angleTo(d) < 0.1)) continue;
      return d;
    }
    return null;
  }

  /** Stand the holder where the animal is, facing its heading. */
  private place(animal: Animal): Object3D {
    // the model faces -z, Placer turns +z toward `face`: so face away from the heading
    this.placer.place(this.holder, animal.dir, { face: this.tmp.copy(animal.heading).negate() });
    if (animal.speed > 0.5) this.holder.position.multiplyScalar(1 + Math.abs(Math.sin(animal.phase * 3)) * 0.008);
    this.holder.updateMatrix();
    return this.holder;
  }

  /** Graze, amble and shy away from the player at `player`. */
  update(dt: number, player: Vector3): void {
    for (const a of this.animals) {
      a.phase += dt * (a.speed > 0.5 ? 2.2 : 1);
      const fromPlayer = a.dir.angleTo(player);
      if (fromPlayer < SHY) {
        // trot away from the player
        this.tmp.copy(a.dir).sub(player);
        this.tmp.addScaledVector(a.dir, -this.tmp.dot(a.dir)).normalize();
        a.heading.lerp(this.tmp, Math.min(1, dt * 6)).normalize();
        a.speed = TROT;
        a.grazing = false;
        a.timer = 1 + this.rand();
      } else if ((a.timer -= dt) <= 0) {
        // graze for a while, or amble somewhere in a new direction
        a.grazing = this.rand() < 0.55;
        a.speed = a.grazing ? 0 : AMBLE * (0.6 + this.rand() * 0.6);
        if (!a.grazing) a.heading.applyAxisAngle(a.dir, (this.rand() - 0.5) * 2.4);
        a.timer = 2 + this.rand() * 5;
      }

      if (a.speed > 0) {
        this.next
          .copy(a.dir)
          .addScaledVector(a.heading, (a.speed * dt) / R)
          .normalize();
        const outside = this.next.angleTo(this.meadow.centre) > this.meadow.radius - 0.05;
        if (outside || !this.map.isFree(this.next, 0.02) || this.bumps(a, this.next)) {
          // turn back toward the middle of the meadow and try again next frame
          this.tmp.copy(this.meadow.centre).sub(a.dir);
          this.tmp.addScaledVector(a.dir, -this.tmp.dot(a.dir)).normalize();
          a.heading
            .lerp(this.tmp, 0.5)
            .applyAxisAngle(a.dir, (this.rand() - 0.5) * 1.2)
            .normalize();
          a.speed *= 0.5;
        } else {
          // carry the heading over to the new spot (keep it tangent)
          a.dir.copy(this.next);
          a.heading.addScaledVector(a.dir, -a.heading.dot(a.dir)).normalize();
        }
        if (fromPlayer >= SHY && a.speed > AMBLE * 1.3) a.speed = Math.max(AMBLE, a.speed - dt * 2);
      }
    }
    this.draw();
  }

  private bumps(self: Animal, next: Vector3): boolean {
    return this.animals.some(
      (o) =>
        o !== self && next.angleTo(o.dir) < o.radius + self.radius && next.angleTo(o.dir) < self.dir.angleTo(o.dir),
    );
  }

  private draw(): void {
    for (const [kind, { model, meshes }] of this.meshes) {
      const herd = kind === 'sheep' ? this.sheep : this.cows;
      // the head and its outline are the last two meshes
      const headStart = meshes.length - 2;
      herd.forEach((a, i) => {
        const m = this.place(a).matrix;
        const dip = a.grazing ? 0.45 + Math.sin(a.phase * 2.4) * 0.12 : Math.sin(a.phase * 6) * 0.05;
        this.nod
          .makeTranslation(model.neck.x, model.neck.y, model.neck.z)
          .multiply(this.turn.makeRotationX(dip))
          .multiply(this.turn.makeTranslation(-model.neck.x, -model.neck.y, -model.neck.z));
        meshes.forEach((mesh, k) => {
          mesh.setMatrixAt(i, k >= headStart ? this.head.multiplyMatrices(m, this.nod) : m);
        });
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
