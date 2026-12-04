import type { Vector3 } from 'three';
import type { RoutePoint } from '../nav/navGraph';

/** Where the player is walking to, and how. */
export interface WalkTarget {
  dir: Vector3;
  /** Stop this close (radians). */
  stop: number;
  /** Walking up to a local fry: the target follows them. */
  npc?: number;
  /** Planned route; the last point is `dir`. */
  route?: RoutePoint[];
  /** Seconds until the route to a moving fry is planned again. */
  replan?: number;
  /** Already planned again once after getting stuck. */
  retried?: boolean;
}
