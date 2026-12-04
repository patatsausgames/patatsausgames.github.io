/**
 * Route finding on the sphere: a net of ~900 evenly spread points, linked when you can walk
 * straight between them, searched with A*. Routes are then shortened by "string pulling":
 * skipping every point you can already see past.
 *
 * The river can only be crossed at a few places, so those are added by hand as "crossings":
 * a chain of points over a bridge, or from stone to stone (hops that need a jump).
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

/** A point on a route. */
export interface RoutePoint {
  dir: Vector3;
  /** Walk right up to it (on a bridge or a stone) instead of cutting the corner. */
  precise: boolean;
  /** Reached with a jump, and you have to land on it. */
  hop: boolean;
}

/** Jumps cost a little extra, so bridges win when they're about as close. */
const HOP_PENALTY = 0.05;
/** Crossing ends are linked to regular nodes up to this far. */
const CROSSING_LINK = LINK_DISTANCE * 1.4;

export class NavGraph {
  readonly nodes: Vector3[] = [];
  private readonly edges: Edge[][] = [];
  /** Per node: part of a crossing (precise), reached by a jump (hop). */
  private readonly precise: boolean[] = [];
  private readonly hop: boolean[] = [];
  /** Nodes of the regular net; crossings come after. */
  private readonly regularCount: number;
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
    for (let i = 0; i < this.nodes.length; i++) {
      this.edges.push([]);
      this.precise.push(false);
      this.hop.push(false);
    }
    this.regularCount = this.nodes.length;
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

  /**
   * Add a way across the river: points walked in order (either way). With `hops`, every step
   * after the first is a jump (stepping stones); otherwise it's a walk (a bridge).
   */
  addCrossing(points: Vector3[], hops: boolean): void {
    const first = this.nodes.length;
    points.forEach((dir, k) => {
      this.nodes.push(dir.clone());
      this.edges.push([]);
      this.precise.push(true);
      // with stones, every point but the starting bank is landed on after a jump (whichever way you go)
      this.hop.push(hops);
      if (k === 0) return;
      const a = first + k - 1;
      const b = first + k;
      const cost = this.nodes[a]!.angleTo(dir) + (hops ? HOP_PENALTY : 0);
      this.edges[a]!.push({ to: b, cost });
      this.edges[b]!.push({ to: a, cost });
    });
    // tie both ends into the regular net
    for (const end of [first, this.nodes.length - 1]) {
      const at = this.nodes[end]!;
      for (let i = 0; i < this.regularCount; i++) {
        const cost = at.angleTo(this.nodes[i]!);
        if (cost < CROSSING_LINK && this.clearLine(at, this.nodes[i]!, END_MARGIN)) {
          this.edges[end]!.push({ to: i, cost });
          this.edges[i]!.push({ to: end, cost });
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
   * A route from a to b as a list of points to walk through; the last one is b itself.
   * When there's no way through, the route is just [b] and the walker tries its luck.
   */
  findRoute(a: Vector3, b: Vector3): RoutePoint[] {
    const plain = (dir: Vector3): RoutePoint => ({ dir: dir.clone(), precise: false, hop: false });
    if (this.clearLine(a, b, END_MARGIN)) return [plain(b)];
    const start = this.nearestNode(a);
    const goal = this.nearestNode(b, false);
    const middle = start >= 0 && goal >= 0 ? this.aStar(start, goal) : null;
    if (!middle) return [plain(b)];
    return this.pullString([plain(a), ...middle, plain(b)]);
  }

  /** Skip every point you can see past, but never the points of a crossing. */
  private pullString(points: RoutePoint[]): RoutePoint[] {
    const out: RoutePoint[] = [];
    const last = points.length - 1;
    let i = 0;
    while (i < last) {
      let limit = i + 1;
      while (limit < last && !points[limit]!.precise) limit++;
      let j = limit;
      while (j > i + 1 && !this.clearLine(points[i]!.dir, points[j]!.dir, j === last ? END_MARGIN : DEFAULT_MARGIN))
        j--;
      out.push(points[j]!);
      i = j;
    }
    return out;
  }

  /** The closest node, preferably one you can walk to in a straight line. */
  private nearestNode(dir: Vector3, needClear = true): number {
    let best = -1;
    let bestAngle = Infinity;
    for (let i = 0; i < this.regularCount; i++) {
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

  private aStar(start: number, goal: number): RoutePoint[] | null {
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
    const route: RoutePoint[] = [];
    for (let c = goal; c !== -1; c = cameFrom[c]!) {
      // a stone is a hop to land on; the bank you start from is only a hop when arriving from the stones
      const cameFromCrossing = cameFrom[c]! >= this.regularCount;
      route.unshift({ dir: this.nodes[c]!.clone(), precise: this.precise[c]!, hop: this.hop[c]! && cameFromCrossing });
    }
    return route;
  }
}
