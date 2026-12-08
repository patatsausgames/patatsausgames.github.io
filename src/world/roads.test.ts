import { describe, expect, it } from 'vitest';
import { sph } from '../math/sphere';
import { ROAD_HALF_WIDTH, Roads } from './roads';
import { Terrain } from './terrain';

describe('Roads', () => {
  const roads = new Roads();

  it('has centre lines without gaps', () => {
    for (const road of roads.roads) {
      const s = road.samples;
      for (let i = 1; i < s.length; i++) expect(s[i]!.dir.angleTo(s[i - 1]!.dir)).toBeLessThan(0.03);
      if (road.loop) expect(s[0]!.dir.angleTo(s[s.length - 1]!.dir)).toBeLessThan(0.03);
    }
  });

  it('knows when you are on the asphalt', () => {
    const onRing = roads.roads.find((r) => r.name === 'north ring')!.samples[40]!.dir;
    expect(roads.isOnRoad(onRing)).toBe(true);
    expect(roads.distance(onRing)).toBeLessThan(0.01);
    expect(roads.isOnRoad(sph(-10, 320))).toBe(false); // the tulip field
  });

  it('crosses the river only over the bridges', () => {
    const terrain = new Terrain();
    for (const road of roads.roads) {
      for (const { dir } of road.samples) {
        if (terrain.riverDistance(dir) < 0.05) expect(terrain.bridgeAt(dir)).not.toBeNull();
      }
    }
  });

  it('runs the bridge roads straight over the decks', () => {
    for (const bridge of new Terrain().bridges) expect(roads.distance(bridge.dir)).toBeLessThan(ROAD_HALF_WIDTH / 3);
  });
});
