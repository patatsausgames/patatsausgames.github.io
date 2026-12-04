/** Facts about the visitor's browser and the debug switches in the URL. */

export const prefersReducedMotion: boolean =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * URL switches, mostly used to render the social preview image:
 *  - `?hour=17.5`              pretend it's this time of day
 *  - `?shot=1`                 freeze the intro camera at this point (0 = high up, 1 = close)
 *  - `?cam=x,y,z,tx,ty,tz`     place the camera freely, in camera-rig space
 *  - `?at=lat,lon,heading`     drop the player somewhere on the planet
 */
export interface DebugParams {
  hour: number | null;
  shot: number | null;
  cam: [number, number, number, number, number, number] | null;
  at: [number, number, number] | null;
}

function numberList(raw: string | null, length: number): number[] | null {
  if (!raw) return null;
  const values = raw.split(',').map(Number);
  return values.length === length && values.every(Number.isFinite) ? values : null;
}

function finiteNumber(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = parseFloat(raw);
  return Number.isFinite(value) ? value : null;
}

export function readDebugParams(search: string): DebugParams {
  const params = new URLSearchParams(search);
  return {
    hour: finiteNumber(params.get('hour')),
    shot: finiteNumber(params.get('shot')),
    cam: numberList(params.get('cam'), 6) as DebugParams['cam'],
    at: numberList(params.get('at'), 3) as DebugParams['at'],
  };
}
