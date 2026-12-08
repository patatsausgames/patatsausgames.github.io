/** Cel-shaded materials: three hard light steps, like Jet Set Radio. */
import {
  AdditiveBlending,
  type BufferGeometry,
  DataTexture,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  type MeshToonMaterialParameters,
  NearestFilter,
  RedFormat,
} from 'three';
import { COLORS } from '../config';

const toonRamp = new DataTexture(new Uint8Array([110, 185, 255]), 3, 1, RedFormat);
toonRamp.minFilter = NearestFilter;
toonRamp.magFilter = NearestFilter;
toonRamp.needsUpdate = true;

/** A new toon material. */
export function toon(params: MeshToonMaterialParameters = {}): MeshToonMaterial {
  return new MeshToonMaterial({ gradientMap: toonRamp, ...params });
}

const cache = new Map<string, MeshToonMaterial>();

/** A shared toon material for a colour (and optional extra settings). */
export function paint(color: number, extra?: MeshToonMaterialParameters): MeshToonMaterial {
  const key = color + (extra ? JSON.stringify(extra) : '');
  let material = cache.get(key);
  if (!material) {
    material = toon({ color, ...extra });
    cache.set(key, material);
  }
  return material;
}

/** A painted mesh that casts and receives shadows. */
export function solid(geometry: BufferGeometry, color: number, extra?: MeshToonMaterialParameters): Mesh {
  const m = new Mesh(geometry, paint(color, extra));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Materials that glow at night; the day/night cycle turns them up and down. */
export const glow = {
  lantern: toon({ color: COLORS.cream, emissive: 0xffd58a, emissiveIntensity: 0.6 }),
  window: toon({ color: COLORS.window, emissive: 0xffc96a, emissiveIntensity: 0 }),
  /** The pool of light under a street lamp: invisible by day. */
  pool: new MeshBasicMaterial({
    color: 0xffd58a,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  }),
};
