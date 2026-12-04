/** What you can stand on: the terrain, bridge decks and platforms (stones, crates, hay, rocks). */
import type { Vector3 } from 'three';
import { type Terrain, WATER_LEVEL } from './terrain';

export interface Platform {
  dir: Vector3;
  /** Footprint radius in radians. */
  radius: number;
  /** Height of the top above the base radius. */
  top: number;
}

/** You can step up onto a platform from this far below its top. */
const STEP_UP = 0.25;

export class Ground {
  readonly platforms: Platform[] = [];

  constructor(readonly terrain: Terrain) {}

  addPlatform(platform: Platform): void {
    this.platforms.push(platform);
  }

  platformAt(d: Vector3): Platform | null {
    for (const p of this.platforms) if (d.angleTo(p.dir) < p.radius) return p;
    return null;
  }

  /**
   * Height of the walkable surface under `d`, for something currently at height `h`
   * (platforms only count when you're high enough to land on them).
   */
  heightAt(d: Vector3, h = Infinity): number {
    let g = this.terrain.heightAt(d);
    const bridge = this.terrain.bridgeAt(d);
    if (bridge) g = Math.max(g, bridge.height);
    const platform = this.platformAt(d);
    if (platform && h >= platform.top - STEP_UP) g = Math.max(g, platform.top);
    // standing "on" the water means falling in
    if (!bridge && !platform && g < WATER_LEVEL) g = WATER_LEVEL;
    return g;
  }

  isWater(d: Vector3): boolean {
    return this.terrain.isWater(d);
  }
}
