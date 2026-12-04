/**
 * Geometry on the unit sphere. Positions on the planet are unit vectors ("directions")
 * from its centre; distances between them are angles in radians.
 */
import { MathUtils, Quaternion, Vector3 } from 'three';
import type { Random } from './random';

/** World up. Shared: never mutate it. */
export const UP: Readonly<Vector3> = new Vector3(0, 1, 0);
export const DEG = Math.PI / 180;

/** Direction for a latitude/longitude in degrees. Longitude 0 faces +z. */
export function sph(latDeg: number, lonDeg: number): Vector3 {
  const la = MathUtils.degToRad(latDeg);
  const lo = MathUtils.degToRad(lonDeg);
  return new Vector3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo));
}

/** [latitude, longitude] in radians of a unit direction. */
export function latLon(d: Vector3): [number, number] {
  return [Math.asin(MathUtils.clamp(d.y, -1, 1)), Math.atan2(d.x, d.z)];
}

/** Wrap an angle into (-PI, PI]. */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Smooth 0..1 ramp between edges a and b. */
export function smoothstep(a: number, b: number, x: number): number {
  const t = MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Great-circle interpolation between two unit directions, written into `out`. */
export function slerpDir(a: Vector3, b: Vector3, t: number, out: Vector3): Vector3 {
  const ang = a.angleTo(b);
  if (ang < 1e-5) return out.copy(a);
  const s1 = Math.sin((1 - t) * ang) / Math.sin(ang);
  const s2 = Math.sin(t * ang) / Math.sin(ang);
  return out.copy(a).multiplyScalar(s1).addScaledVector(b, s2);
}

/** A random direction (not perfectly uniform: picked in a cube, then normalised). */
export function randomDirection(rand: Random): Vector3 {
  const x = rand() * 2 - 1;
  const y = rand() * 2 - 1;
  const z = rand() * 2 - 1;
  return new Vector3(x, y, z).normalize();
}

/** n directions spread evenly over the sphere (Fibonacci spiral), with a little jitter. */
export function sphereSpread(n: number, jitter: number, rand: Random): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const th = i * 2.399963 + (rand() - 0.5) * jitter;
    out.push(new Vector3(Math.cos(th) * r, y, Math.sin(th) * r).normalize());
  }
  return out;
}

/** Two unit vectors spanning the tangent plane at `dir`. */
export function tangentFrame(dir: Vector3): { t1: Vector3; t2: Vector3 } {
  const helper = Math.abs(dir.y) < 0.9 ? UP : new Vector3(1, 0, 0);
  const t1 = new Vector3().crossVectors(dir, helper).normalize();
  const t2 = new Vector3().crossVectors(dir, t1);
  return { t1, t2 };
}

const _inverse = new Quaternion();
const _local = new Vector3();

/**
 * Where `dir` lies as seen by something standing on top of a pivot (local +y up, facing -z):
 * `heading` is the turn needed to face it (positive = to the left), `distance` the angle to walk.
 */
export function bearingFrom(pivot: Quaternion, dir: Vector3): { heading: number; distance: number } {
  _local.copy(dir).applyQuaternion(_inverse.copy(pivot).invert());
  return {
    heading: Math.atan2(-_local.x, -_local.z),
    distance: Math.acos(MathUtils.clamp(_local.y, -1, 1)),
  };
}

/** The up direction (position on the planet) of something carried by a pivot. */
export function upOf(pivot: Quaternion, out = new Vector3()): Vector3 {
  return out.copy(UP).applyQuaternion(pivot);
}
