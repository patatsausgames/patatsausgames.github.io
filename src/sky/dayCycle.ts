/**
 * Day, sunset and night, following the visitor's own clock. Pure functions: from the time of day
 * to sky colours, light strength and where the sun or moon hangs.
 */

export interface SunTimes {
  rise: number;
  set: number;
}

/** Sunrise and sunset (hours) roughly as in the Netherlands, shifting with the seasons. */
export function sunTimes(date: Date): SunTimes {
  const dayOfYear = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 864e5);
  const c = Math.cos((2 * Math.PI * (dayOfYear - 172)) / 365);
  return { rise: 7.05 - 1.7 * c, set: 19.25 + 2.75 * c };
}

/** Everything that changes over the day. */
export interface SkyLook {
  /** CSS colours of the sky gradient behind the canvas. */
  top: string;
  middle: string;
  horizon: string;
  sunColor: number;
  sunStrength: number;
  ambientColor: number;
  ambientStrength: number;
  /** 0 by day, 1 at night. */
  night: number;
  /** 0 normally, 1 at the warmest part of sunrise and sunset. */
  warm: number;
}

interface Keyframe extends SkyLook {
  hour: number;
}

const NIGHT: SkyLook = {
  top: '#070d26',
  middle: '#111b45',
  horizon: '#1f2a5c',
  sunColor: 0x9fb4ff,
  sunStrength: 0.7,
  ambientColor: 0x5563a8,
  ambientStrength: 0.9,
  night: 1,
  warm: 0,
};

function key(
  hour: number,
  top: string,
  middle: string,
  horizon: string,
  sunColor: number,
  sunStrength: number,
  ambientColor: number,
  ambientStrength: number,
  night: number,
  warm: number,
): Keyframe {
  return { hour, top, middle, horizon, sunColor, sunStrength, ambientColor, ambientStrength, night, warm };
}

/** The look of the sky through one day, anchored on sunrise and sunset. */
export function skyKeyframes({ rise, set }: SunTimes): Keyframe[] {
  return [
    { hour: 0, ...NIGHT },
    key(rise - 1.5, '#0e1638', '#2b3066', '#5c4d80', 0x9fb0ff, 0.45, 0x4a4f86, 0.55, 0.85, 0.2),
    key(rise, '#6d95d6', '#f2a7a2', '#ffd08c', 0xffc98f, 1.4, 0xd8c8e8, 1.1, 0.1, 0.9),
    key(rise + 1.5, '#4f9be8', '#a3cdf5', '#f0f8ff', 0xfff4dc, 2.5, 0xe6f0ff, 1.55, 0, 0),
    key(set - 1.6, '#4f9be8', '#a3cdf5', '#f7f2e2', 0xfff1d6, 2.3, 0xe6f0ff, 1.5, 0, 0.1),
    key(set - 0.4, '#5a73b8', '#f09a8e', '#ffb56b', 0xffb070, 1.7, 0xf0c8b8, 1.2, 0.05, 1),
    key(set + 0.5, '#28336d', '#8a5a8c', '#e27b5a', 0xff8a5c, 0.9, 0x8a6a96, 0.8, 0.45, 0.8),
    key(set + 1.5, '#0b1330', '#18224d', '#2b2f62', 0x9fb4ff, 0.7, 0x5563a8, 0.9, 1, 0.1),
    { hour: 24, ...NIGHT },
  ];
}

/** The two keyframes around `hour` and how far we are from the first to the second (0..1). */
export function bracket(hour: number, keys: Keyframe[]): { from: Keyframe; to: Keyframe; t: number } {
  let i = 0;
  while (i < keys.length - 2 && hour >= keys[i + 1]!.hour) i++;
  const from = keys[i]!;
  const to = keys[i + 1]!;
  const t = Math.min(1, Math.max(0, (hour - from.hour) / Math.max(to.hour - from.hour, 0.001)));
  return { from, to, t };
}

export interface OrbPosition {
  /** True for the sun, false for the moon. */
  day: boolean;
  /** Elevation and azimuth in radians, relative to the camera's view. */
  elevation: number;
  azimuth: number;
}

/** The sun crosses the sky by day, the moon by night, both setting behind the planet's edge. */
export function orbPosition(hour: number, { rise, set }: SunTimes): OrbPosition {
  const day = hour >= rise - 0.3 && hour <= set + 0.3;
  const p = day ? (hour - rise + 0.3) / (set - rise + 0.6) : ((hour - set - 0.3 + 24) % 24) / (24 - (set - rise + 0.6));
  return { day, elevation: -0.46 + Math.sin(Math.PI * p) * 1.3, azimuth: -0.9 + p * 1.8 };
}

/** Hour of the day (0..24) from a date, or a fixed override. */
export function hourOf(date: Date, override: number | null): number {
  if (override !== null) return ((override % 24) + 24) % 24;
  return date.getHours() + date.getMinutes() / 60;
}
