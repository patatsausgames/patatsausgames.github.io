import type { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sph } from '../math/sphere';
import { NavGraph, type Walkability } from './navGraph';

/** A wall along the equator, except for a gap at longitude 180. */
const wallWithGap: Walkability = {
  isFree(dir: Vector3, margin = 0.075) {
    const lat = Math.asin(dir.y);
    const lon = Math.atan2(dir.x, dir.z);
    const nearGap = Math.abs(Math.abs(lon) - Math.PI) < 0.3;
    return nearGap || Math.abs(lat) > 0.05 + margin;
  },
};

describe('NavGraph', () => {
  it('walks straight when nothing is in the way', () => {
    const nav = new NavGraph({ isFree: () => true });
    const goal = sph(60, 20);
    expect(nav.findRoute(sph(80, 0), goal)).toEqual([goal]);
  });

  it('finds the way around a wall through the gap', () => {
    const nav = new NavGraph(wallWithGap);
    const start = sph(30, 0);
    const goal = sph(-30, 0);
    const route = nav.findRoute(start, goal);
    expect(route.length).toBeGreaterThan(1);
    expect(route[route.length - 1]!.distanceTo(goal)).toBeCloseTo(0);
    // every leg of the route can be walked
    let from = start;
    for (const point of route) {
      expect(nav.clearLine(from, point, 0.02)).toBe(true);
      from = point;
    }
  });
});
