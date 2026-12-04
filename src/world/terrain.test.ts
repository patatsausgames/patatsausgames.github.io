import { describe, expect, it } from 'vitest';
import { DEG, sph } from '../math/sphere';
import { Ground } from './ground';
import { BRIDGE_ARCH, Terrain, WATER_LEVEL } from './terrain';

describe('Terrain', () => {
  const terrain = new Terrain();

  it('has water along the river and dry land at the start', () => {
    const lon = 100;
    const river = sph(terrain.riverLatitude(lon * DEG) / DEG, lon);
    expect(terrain.isWater(river)).toBe(true);
    expect(terrain.isWater(sph(90, 0))).toBe(false);
  });

  it('keeps the landmark spots flat', () => {
    for (const spot of [sph(90, 0), sph(70, 180), sph(16, 255)])
      expect(Math.abs(terrain.heightAt(spot))).toBeLessThan(0.01);
  });

  it('arches the bridge decks over the water', () => {
    for (const bridge of terrain.bridges) {
      const span = terrain.bridgeAt(bridge.dir);
      expect(span).not.toBeNull();
      expect(span!.height).toBeCloseTo(BRIDGE_ARCH);
      expect(terrain.isWater(bridge.dir)).toBe(false);
    }
  });
});

describe('Ground', () => {
  it('lets you stand on platforms only from high enough', () => {
    const ground = new Ground(new Terrain());
    const dir = sph(90, 0);
    ground.addPlatform({ dir, radius: 0.05, top: 1 });
    expect(ground.heightAt(dir)).toBe(1);
    expect(ground.heightAt(dir, 0)).toBeCloseTo(0);
    expect(ground.heightAt(dir, 0.8)).toBe(1);
  });

  it('puts the surface of open water at water level', () => {
    const terrain = new Terrain();
    const ground = new Ground(terrain);
    const river = sph(terrain.riverLatitude(100 * DEG) / DEG, 100);
    expect(ground.heightAt(river)).toBe(WATER_LEVEL);
  });
});
