import { describe, expect, it } from 'vitest';
import { readDebugParams } from './environment';

describe('readDebugParams', () => {
  it('reads nothing from a plain URL', () => {
    expect(readDebugParams('')).toEqual({ hour: null, shot: null, cam: null, at: null });
  });

  it('reads the screenshot switches', () => {
    const p = readDebugParams('?hour=17.5&shot=1&at=-2,165,90&cam=0,16,17,-6,7,-3');
    expect(p.hour).toBe(17.5);
    expect(p.shot).toBe(1);
    expect(p.at).toEqual([-2, 165, 90]);
    expect(p.cam).toEqual([0, 16, 17, -6, 7, -3]);
  });

  it('ignores malformed values', () => {
    const p = readDebugParams('?hour=soon&at=1,2&cam=a,b,c,d,e,f');
    expect(p).toEqual({ hour: null, shot: null, cam: null, at: null });
  });
});
