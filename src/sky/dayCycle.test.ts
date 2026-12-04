import { describe, expect, it } from 'vitest';
import { bracket, hourOf, orbPosition, skyKeyframes, sunTimes } from './dayCycle';

describe('day cycle', () => {
  it('has long summer days and short winter days', () => {
    const summer = sunTimes(new Date(2026, 5, 21));
    const winter = sunTimes(new Date(2026, 11, 21));
    expect(summer.set - summer.rise).toBeGreaterThan(15);
    expect(winter.set - winter.rise).toBeLessThan(10);
  });

  it('is night at midnight and day at noon', () => {
    const keys = skyKeyframes(sunTimes(new Date(2026, 11, 4)));
    const look = (hour: number) => {
      const { from, to, t } = bracket(hour, keys);
      return from.night + (to.night - from.night) * t;
    };
    expect(look(0.5)).toBeGreaterThan(0.95);
    expect(look(12.5)).toBeCloseTo(0);
  });

  it('shows the sun by day and the moon by night', () => {
    const times = sunTimes(new Date(2026, 11, 4));
    expect(orbPosition(12, times).day).toBe(true);
    expect(orbPosition(23, times).day).toBe(false);
  });

  it('respects the ?hour override', () => {
    expect(hourOf(new Date(2026, 0, 1, 9, 30), null)).toBeCloseTo(9.5);
    expect(hourOf(new Date(), 26)).toBe(2);
  });
});
