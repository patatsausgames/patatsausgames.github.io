/** Who may step where: obstacles, other fries, water, platforms and steep slopes. */
import type { Vector3 } from 'three';
import type { Ground } from '../world/ground';
import type { WorldMap } from '../world/worldMap';

/** Anything with a position on the planet that others should walk around. */
export interface Body {
  position(out: Vector3): Vector3;
  /** How much room they take (radians); fries use the default. */
  readonly radius?: number;
}

export interface PlayerFooting {
  /** Height above the base radius. */
  height: number;
  grounded: boolean;
  /** In the air because of a jump (not from rolling off a ledge). */
  jumping: boolean;
}

/** Fries keep this far apart (radians). */
const PERSONAL_SPACE = 0.085;
/** A platform this much higher than your feet is a wall: jump first. */
const MAX_STEP_ONTO = 0.28;
/** Ground rising this much in one step is too steep. */
const MAX_SLOPE_STEP = 0.35;

export class MovementRules {
  constructor(
    private readonly map: WorldMap,
    private readonly ground: Ground,
    private readonly bodies: () => readonly Body[],
  ) {}

  private bumpsIntoSomeone(prev: Vector3, next: Vector3, self: Body | null, tmp: Vector3): boolean {
    for (const b of this.bodies()) {
      if (b === self) continue;
      b.position(tmp);
      const a = next.angleTo(tmp);
      if (a < (b.radius ?? PERSONAL_SPACE) && a < prev.angleTo(tmp)) return true;
    }
    return false;
  }

  /** The locals stay on land, walk around everything and keep off the roads (they may walk off one). */
  blocksNpc(prev: Vector3, next: Vector3, self: Body, tmp: Vector3): boolean {
    if (this.map.hitsObstacle(prev, next)) return true;
    if (this.bumpsIntoSomeone(prev, next, self, tmp)) return true;
    if (this.map.roads.isOnRoad(next, 0.02) && !this.map.roads.isOnRoad(prev, 0.02)) return true;
    return this.ground.isWater(next) || this.ground.platformAt(next) !== null;
  }

  /** The player can climb low things and jump onto higher ones, but can't swim. */
  blocksPlayer(prev: Vector3, next: Vector3, footing: PlayerFooting, tmp: Vector3): boolean {
    if (this.map.hitsObstacle(prev, next)) return true;
    if (this.bumpsIntoSomeone(prev, next, null, tmp)) return true;
    const platform = this.ground.platformAt(next);
    if (platform && platform !== this.ground.platformAt(prev) && platform.top - footing.height > MAX_STEP_ONTO)
      return true;
    // only a jump carries you over water: rolling off a bank at speed doesn't
    if (!footing.jumping && !platform && this.ground.isWater(next)) return true;
    if (footing.grounded && this.ground.heightAt(next, footing.height) - footing.height > MAX_SLOPE_STEP) return true;
    return false;
  }
}
