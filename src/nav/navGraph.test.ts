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
    expect(nav.findRoute(sph(80, 0), goal).map((p) => p.dir)).toEqual([goal]);
  });

  it('finds the way around a wall through the gap', () => {
    const nav = new NavGraph(wallWithGap);
    const start = sph(30, 0);
    const goal = sph(-30, 0);
    const route = nav.findRoute(start, goal);
    expect(route.length).toBeGreaterThan(1);
    expect(route[route.length - 1]!.dir.distanceTo(goal)).toBeCloseTo(0);
    // every leg of the route can be walked
    let from = start;
    for (const point of route) {
      expect(nav.clearLine(from, point.dir, 0.02)).toBe(true);
      from = point.dir;
    }
  });

  it('crosses a closed wall only at a crossing, hopping across stepping stones', () => {
    const wall: Walkability = { isFree: (dir, margin = 0.075) => Math.abs(Math.asin(dir.y)) > 0.05 + margin };
    const nav = new NavGraph(wall);
    const stones = [sph(14, 90), sph(4, 90), sph(-4, 90), sph(-14, 90)];
    nav.addCrossing(stones, true);
    const route = nav.findRoute(sph(30, 80), sph(-30, 80));
    const crossing = route.filter((p) => p.precise);
    expect(crossing.length).toBe(4);
    // the first bank is walked to, every point after it is landed on
    expect(crossing.map((p) => p.hop)).toEqual([false, true, true, true]);
  });

  it('walks over a bridge without jumping', () => {
    const wall: Walkability = { isFree: (dir, margin = 0.075) => Math.abs(Math.asin(dir.y)) > 0.05 + margin };
    const nav = new NavGraph(wall);
    nav.addCrossing([sph(14, 200), sph(0, 200), sph(-14, 200)], false);
    const route = nav.findRoute(sph(30, 210), sph(-30, 210));
    expect(route.filter((p) => p.precise).length).toBe(3);
    expect(route.some((p) => p.hop)).toBe(false);
  });
});
