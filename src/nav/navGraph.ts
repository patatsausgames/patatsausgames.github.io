/**
 * Route finding on the sphere: a net of ~900 evenly spread points, linked when you can walk
 * straight between them, searched with A*. Routes are then shortened by "string pulling":
 * skipping every point you can already see past.
 */
import { Vector3 } from 'three';
import { slerpDir } from '../math/sphere';

/** Answers "can you stand here?", keeping `margin` radians of clearance. */
export interface Walkability {
  isFree(dir: Vector3, margin?: number): boolean;
}

export const DEFAULT_MARGIN = 0.075;
/** Margin used near the start and the goal, which may be close to things on purpose. */
const END_MARGIN = 0.04;
const NODE_COUNT = 900;
/** Nodes closer than this (radians) may be linked. */
const LINK_DISTANCE = 0.19;
/** Lines are checked every this many radians. */
const LINE_STEP = 0.025;

interface Edge {
  to: number;
  cost: number;
}

export class NavGraph {
  readonly nodes: Vector3[] = [];
  private readonly edges: Edge[][] = [];
  private readonly probe = new Vector3();

  constructor(private readonly world: Walkability) {
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < NODE_COUNT; i++) {
      const y = 1 - (2 * (i + 0.5)) / NODE_COUNT;
      const r = Math.sqrt(1 - y * y);
      const phi = i * golden;
      const d = new Vector3(Math.cos(phi) * r, y, Math.sin(phi) * r);
      if (world.isFree(d)) this.nodes.push(d);
    }
    for (let i = 0; i < this.nodes.length; i++) this.edges.push([]);
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const a = this.nodes[i]!;
        const b = this.nodes[j]!;
        const cost = a.angleTo(b);
        if (cost < LINK_DISTANCE && this.clearLine(a, b)) {
          this.edges[i]!.push({ to: j, cost });
          this.edges[j]!.push({ to: i, cost });
        }
      }
    }
  }

  /** Can you walk the great circle from a to b without bumping into anything? */
  clearLine(a: Vector3, b: Vector3, margin = DEFAULT_MARGIN): boolean {
    const steps = Math.max(2, Math.ceil(a.angleTo(b) / LINE_STEP));
    for (let i = 1; i < steps; i++) if (!this.world.isFree(slerpDir(a, b, i / steps, this.probe), margin)) return false;
    return true;
  }

  /**
   * A route from a to b as a list of directions to walk through; the last one is b itself.
   * When there's no way through, the route is just [b] and the walker tries its luck.
   */
  findRoute(a: Vector3, b: Vector3): Vector3[] {
    if (this.clearLine(a, b, END_MARGIN)) return [b.clone()];
    const start = this.nearestNode(a);
    const goal = this.nearestNode(b, false);
    const middle = start >= 0 && goal >= 0 ? this.aStar(start, goal) : null;
    if (!middle) return [b.clone()];
    const points = [a.clone(), ...middle, b.clone()];
    return this.pullString(points);
  }

  private pullString(points: Vector3[]): Vector3[] {
    const out: Vector3[] = [];
    const last = points.length - 1;
    let i = 0;
    while (i < last) {
      let j = last;
      while (j > i + 1 && !this.clearLine(points[i]!, points[j]!, j === last ? END_MARGIN : DEFAULT_MARGIN)) j--;
      out.push(points[j]!);
      i = j;
    }
    return out;
  }

  /** The closest node, preferably one you can walk to in a straight line. */
  private nearestNode(dir: Vector3, needClear = true): number {
    let best = -1;
    let bestAngle = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i]!;
      const angle = dir.angleTo(node);
      if (angle >= bestAngle) continue;
      if (needClear && (angle >= 0.4 || !this.clearLine(dir, node, 0.02))) continue;
      best = i;
      bestAngle = angle;
    }
    if (best < 0 && needClear) return this.nearestNode(dir, false);
    return best;
  }

  private aStar(start: number, goal: number): Vector3[] | null {
    const n = this.nodes.length;
    const costSoFar = new Float32Array(n).fill(Infinity);
    const cameFrom = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const goalDir = this.nodes[goal]!;
    costSoFar[start] = 0;
    // a plain array is plenty fast for a few hundred nodes
    const open: [priority: number, node: number][] = [[this.nodes[start]!.angleTo(goalDir), start]];
    while (open.length) {
      let bestIndex = 0;
      for (let i = 1; i < open.length; i++) if (open[i]![0] < open[bestIndex]![0]) bestIndex = i;
      const [, current] = open.splice(bestIndex, 1)[0]!;
      if (current === goal) break;
      if (closed[current]) continue;
      closed[current] = 1;
      for (const { to, cost } of this.edges[current]!) {
        const tentative = costSoFar[current]! + cost;
        if (tentative < costSoFar[to]!) {
          costSoFar[to] = tentative;
          cameFrom[to] = current;
          open.push([tentative + this.nodes[to]!.angleTo(goalDir), to]);
        }
      }
    }
    if (start !== goal && cameFrom[goal]! < 0) return null;
    const route: Vector3[] = [];
    for (let c = goal; c !== -1; c = cameFrom[c]!) route.unshift(this.nodes[c]!.clone());
    return route;
  }
}
