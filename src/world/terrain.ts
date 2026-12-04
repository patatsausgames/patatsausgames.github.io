/**
 * The shape of the planet: rolling hills, a meandering river with sandy banks, and flat spots
 * where buildings stand. Pure maths on directions, so it is easy to test.
 */
import { MathUtils, Vector3 } from 'three';
import { DEG, latLon, smoothstep, sph } from '../math/sphere';

/** Water surface and river bed, relative to the planet radius. */
export const WATER_LEVEL = -0.2;
export const RIVER_BED = -0.5;

export interface Bridge {
  /** Longitude and latitude of the bridge centre, radians. */
  lon: number;
  lat: number;
  dir: Vector3;
  /** Half the length (along the river crossing) and half the width, in radians. */
  half: number;
  width: number;
}

export interface BridgeSpan {
  bridge: Bridge;
  /** -1 at one bank, 0 in the middle, 1 at the other bank. */
  t: number;
  /** Deck height above the base radius. */
  height: number;
}

interface FlatSpot {
  centre: Vector3;
  radius: number;
}

/** Bridge deck rises this high in the middle (a Japanese taikobashi arch). */
export const BRIDGE_ARCH = 0.55;

const HILL_DIRS = [
  new Vector3(0.3, 0.8, 0.5).normalize(),
  new Vector3(-0.7, 0.2, 0.6).normalize(),
  new Vector3(0.5, -0.4, -0.75).normalize(),
];

export class Terrain {
  readonly bridges: Bridge[];
  private readonly flatSpots: FlatSpot[];

  constructor() {
    // landmarks, the start, the pond and the canal houses stand on flat ground
    this.flatSpots = (
      [
        [sph(90, 0), 0.28],
        [sph(70, 180), 0.22],
        [sph(22, 160), 0.25],
        [sph(16, 255), 0.24],
        [sph(26, 78), 0.22],
        [sph(44, 12), 0.26],
        [sph(-17, 213), 0.2],
        [sph(0, 321), 0.3],
      ] as const
    ).map(([centre, radius]) => ({ centre, radius }));

    this.bridges = [160, 330].map((lonDeg) => {
      const lon = lonDeg * DEG;
      const lat = this.riverLatitude(lon);
      return { lon, lat, dir: sph(lat / DEG, lonDeg), half: 0.14, width: 0.05 };
    });
    for (const b of this.bridges) this.flatSpots.push({ centre: b.dir, radius: 0.2 });
  }

  /** Latitude of the river's centre line at a longitude (radians). */
  riverLatitude(lon: number): number {
    return (-30 + 6 * Math.sin(2 * lon)) * DEG;
  }

  /** Angular distance from the river's centre line. */
  riverDistance(d: Vector3): number {
    const [lat, lon] = latLon(d);
    return Math.abs(lat - this.riverLatitude(lon));
  }

  /** Is `d` close to one of the flat building spots (scaled by `factor`)? */
  nearFlatSpot(d: Vector3, factor: number): boolean {
    return this.flatSpots.some((f) => d.angleTo(f.centre) < f.radius * factor);
  }

  /** Ground height above the base radius. */
  heightAt(d: Vector3): number {
    let h =
      0.32 * Math.sin(3.1 * d.dot(HILL_DIRS[0]!) * Math.PI + 1.3) +
      0.22 * Math.sin(4.7 * d.dot(HILL_DIRS[1]!) * Math.PI + 0.4) +
      0.14 * Math.sin(7.3 * d.dot(HILL_DIRS[2]!) * Math.PI + 2.1);
    h = Math.max(h, -0.15) * 0.9;
    for (const f of this.flatSpots) h *= smoothstep(f.radius * 0.6, f.radius + 0.12, d.angleTo(f.centre));
    return MathUtils.lerp(RIVER_BED, h, smoothstep(0.05, 0.13, this.riverDistance(d)));
  }

  /** The bridge deck under `d`, if any. */
  bridgeAt(d: Vector3): BridgeSpan | null {
    const [lat, lon] = latLon(d);
    for (const bridge of this.bridges) {
      let dLon = lon - bridge.lon;
      dLon = Math.atan2(Math.sin(dLon), Math.cos(dLon));
      if (Math.abs(dLon * Math.cos(lat)) > bridge.width) continue;
      const t = (lat - bridge.lat) / bridge.half;
      if (Math.abs(t) <= 1) return { bridge, t, height: BRIDGE_ARCH * (1 - t * t) };
    }
    return null;
  }

  /** Open water (not under a bridge). */
  isWater(d: Vector3): boolean {
    return this.heightAt(d) < WATER_LEVEL - 0.02 && !this.bridgeAt(d);
  }
}
