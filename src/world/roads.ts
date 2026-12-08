/**
 * The road network: a ring road north of the river, a smaller one around the south pole, two roads
 * between them over the bridges, and one straight across the north pole past the start.
 *
 * The centre lines are pure maths (smooth curves through hand-picked points), so everything else
 * can keep off the roads before anything is drawn.
 */
import { Vector3 } from 'three';
import { sph } from '../math/sphere';

/** Half the width of the asphalt, radians (a road is 1.2 units wide). */
export const ROAD_HALF_WIDTH = 0.06;

/** [latitude, longitude] in degrees. */
type Waypoint = readonly [number, number];

interface RoadPlan {
  name: string;
  loop: boolean;
  points: readonly Waypoint[];
}

const PLANS: readonly RoadPlan[] = [
  {
    // dips south around the koi pond, rises north of the studio and the windmill
    name: 'north ring',
    loop: true,
    points: [
      [26, 0],
      [31, 30],
      [37, 60],
      [38, 90],
      [40, 118],
      [40, 145],
      [40, 175],
      [46, 210],
      [44, 240],
      [46, 275],
      [45, 300],
      [39, 328],
    ],
  },
  {
    name: 'south ring',
    loop: true,
    points: [
      [-56, 0],
      [-57, 45],
      [-58, 90],
      [-58, 135],
      [-63, 180],
      [-60, 225],
      [-57, 270],
      [-52, 315],
    ],
  },
  {
    // down past the studio, straight over the eastern bridge
    name: 'east bridge road',
    loop: false,
    points: [
      [40, 132],
      [20, 137],
      [2, 145],
      [-14, 156],
      [-22, 160],
      [-34, 160],
      [-46, 160],
      [-60.5, 160],
    ],
  },
  {
    // past the tulip field, straight over the western bridge
    name: 'west bridge road',
    loop: false,
    points: [
      [31, 352],
      [12, 353],
      [-6, 350],
      [-17, 341],
      [-25, 330],
      [-35, 330],
      [-45, 330],
      [-53.2, 330],
    ],
  },
  {
    // over the north pole, past the start
    name: 'pole road',
    loop: false,
    points: [
      [44, 238],
      [60, 238],
      [76, 238],
      [90, 0],
      [76, 42],
      [60, 42],
      [33, 42],
    ],
  },
];

/** A point on a road's centre line. */
export interface RoadSample {
  dir: Vector3;
  /** Unit tangent along the road. */
  along: Vector3;
}

export interface Road {
  name: string;
  loop: boolean;
  /** Centre line, about every 0.02 radians. */
  samples: RoadSample[];
}

/** Catmull-Rom through the waypoints (as 3D directions), pushed back onto the sphere. */
function centreLine(plan: RoadPlan): RoadSample[] {
  const pts = plan.points.map(([lat, lon]) => sph(lat, lon));
  const n = pts.length;
  const get = (i: number) => (plan.loop ? pts[(i + n) % n]! : pts[Math.min(n - 1, Math.max(0, i))]!);
  const segments = plan.loop ? n : n - 1;
  const dirs: Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const steps = Math.max(2, Math.ceil(p1.angleTo(p2) / 0.02));
    for (let k = 0; k < steps; k++) dirs.push(catmullRom(p0, p1, p2, p3, k / steps).normalize());
  }
  if (!plan.loop) dirs.push(pts[n - 1]!.clone());
  return dirs.map((dir, i) => {
    const next = plan.loop ? dirs[(i + 1) % dirs.length]! : dirs[Math.min(i + 1, dirs.length - 1)]!;
    const prev = plan.loop ? dirs[(i - 1 + dirs.length) % dirs.length]! : dirs[Math.max(i - 1, 0)]!;
    const along = next.clone().sub(prev);
    along.sub(dir.clone().multiplyScalar(along.dot(dir))).normalize();
    return { dir, along };
  });
}

function catmullRom(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number): Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  return new Vector3()
    .addScaledVector(p0, -0.5 * t3 + t2 - 0.5 * t)
    .addScaledVector(p1, 1.5 * t3 - 2.5 * t2 + 1)
    .addScaledVector(p2, -1.5 * t3 + 2 * t2 + 0.5 * t)
    .addScaledVector(p3, 0.5 * t3 - 0.5 * t2);
}

/** Distance from `p` to the segment `a`-`b` (all unit vectors, close together): about the angle in radians. */
function segmentDistance(p: Vector3, a: Vector3, b: Vector3, tmp: Vector3): number {
  tmp.subVectors(b, a);
  const lengthSq = tmp.lengthSq();
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, tmp.dot(p) - tmp.dot(a)) / lengthSq) : 0;
  return tmp.multiplyScalar(t).add(a).distanceTo(p);
}

export class Roads {
  readonly roads: Road[] = PLANS.map((plan) => ({ name: plan.name, loop: plan.loop, samples: centreLine(plan) }));
  /** Every few samples, for quick distance checks. */
  private readonly coarse: { from: Vector3; to: Vector3; road: Road }[] = [];
  private readonly tmp = new Vector3();

  constructor() {
    for (const road of this.roads) {
      const s = road.samples;
      const last = road.loop ? s.length : s.length - 1;
      for (let i = 0; i < last; i += 3) {
        const to = road.loop ? (i + 3) % s.length : Math.min(i + 3, s.length - 1);
        this.coarse.push({ from: s[i]!.dir, to: s[to]!.dir, road });
      }
    }
  }

  /** Distance from `dir` to the nearest road centre line, radians (leaving out `except`). */
  distance(dir: Vector3, except?: Road): number {
    let best = Infinity;
    for (const { from, to, road } of this.coarse) {
      if (road === except) continue;
      // cheap reject before the exact check
      if (dir.dot(from) < 0.95) continue;
      best = Math.min(best, segmentDistance(dir, from, to, this.tmp));
    }
    return best;
  }

  /** On the asphalt (with a little slack at the edges)? */
  isOnRoad(dir: Vector3, slack = 0.005): boolean {
    return this.distance(dir) < ROAD_HALF_WIDTH + slack;
  }
}
