/**
 * The layout of the planet as the game logic sees it: where the landmarks are, what blocks
 * walking, and what can be clicked.
 */
import type { Object3D, Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import type { Ground } from './ground';
import { type LandmarkKey, tagInteraction } from './interactions';
import type { Roads } from './roads';

export interface Obstacle {
  dir: Vector3;
  /** Radius in radians. */
  radius: number;
}

export interface Landmark {
  key: LandmarkKey;
  dir: Vector3;
  /** Size of the building, radians. */
  radius: number;
  /** Its info card shows when you're this close. */
  near: number;
  /** Walking there stops this close to the centre (defaults to just outside the building). */
  stop?: number;
}

/** Default clearance kept from obstacles when planning routes. */
export const NAV_MARGIN = 0.075;

export class WorldMap {
  readonly obstacles: Obstacle[] = [];
  readonly landmarks: Landmark[] = [];
  readonly clickables: Object3D[] = [];

  constructor(
    private readonly ground: Ground,
    /** Cars drive faster here, and the locals don't loiter on it. */
    readonly roads: Roads,
  ) {}

  /** Something solid at world position `worldPos` with radius `radius` (world units). */
  addObstacle(worldPos: Vector3, radius: number): void {
    this.obstacles.push({ dir: worldPos.clone().normalize(), radius: radius / PLANET_RADIUS });
  }

  addClickable(obj: Object3D): void {
    this.clickables.push(obj);
  }

  /** A building you can walk to, with an info card. */
  addLandmark(key: LandmarkKey, group: Object3D, dir: Vector3, radius: number): void {
    tagInteraction(group, { kind: 'landmark', key });
    this.addClickable(group);
    this.addObstacle(dir.clone().multiplyScalar(PLANET_RADIUS), radius);
    this.landmarks.push({
      key,
      dir: dir.clone().normalize(),
      radius: radius / PLANET_RADIUS,
      near: (radius + 2.2) / PLANET_RADIUS,
    });
  }

  /** Register a landmark whose obstacles and click target were set up by hand. */
  registerLandmark(landmark: Landmark): void {
    this.landmarks.push(landmark);
  }

  landmark(key: LandmarkKey): Landmark {
    const found = this.landmarks.find((l) => l.key === key);
    if (!found) throw new Error(`No landmark "${key}"`);
    return found;
  }

  /** Can you stand at `dir`, keeping `margin` radians away from obstacles, platforms and water? */
  isFree(dir: Vector3, margin = NAV_MARGIN): boolean {
    for (const o of this.obstacles) if (dir.angleTo(o.dir) < o.radius + margin) return false;
    for (const p of this.ground.platforms) if (dir.angleTo(p.dir) < p.radius + margin * 0.6) return false;
    return !this.ground.isWater(dir);
  }

  /** Does stepping from `prev` to `next` walk into an obstacle (moving away is always fine)? */
  hitsObstacle(prev: Vector3, next: Vector3): boolean {
    for (const o of this.obstacles) {
      const a = next.angleTo(o.dir);
      if (a < o.radius + 0.035 && a < prev.angleTo(o.dir)) return true;
    }
    return false;
  }
}
