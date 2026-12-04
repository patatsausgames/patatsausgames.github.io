import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bearingFrom, DEG, latLon, slerpDir, sph, UP, upOf, wrapAngle } from './sphere';

describe('sphere maths', () => {
  it('converts latitude/longitude both ways', () => {
    const d = sph(30, 120);
    expect(d.length()).toBeCloseTo(1);
    const [lat, lon] = latLon(d);
    expect(lat / DEG).toBeCloseTo(30);
    expect(lon / DEG).toBeCloseTo(120);
  });

  it('puts the north pole straight up', () => {
    expect(sph(90, 0).distanceTo(UP)).toBeCloseTo(0);
  });

  it('wraps angles into (-PI, PI]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2);
  });

  it('slerps along the great circle', () => {
    const a = sph(0, 0);
    const b = sph(0, 90);
    const mid = slerpDir(a, b, 0.5, new Vector3());
    expect(mid.length()).toBeCloseTo(1);
    expect(latLon(mid)[1] / DEG).toBeCloseTo(45);
  });

  it('measures bearing from a pivot: ahead is heading 0, left is positive', () => {
    const pivot = new Quaternion(); // standing on the north pole, facing -z
    const ahead = sph(80, 180); // toward -z
    const left = sph(80, 270); // toward -x
    expect(bearingFrom(pivot, ahead).heading).toBeCloseTo(0);
    expect(bearingFrom(pivot, ahead).distance).toBeCloseTo(10 * DEG);
    expect(bearingFrom(pivot, left).heading).toBeCloseTo(Math.PI / 2);
    expect(upOf(pivot).distanceTo(UP)).toBeCloseTo(0);
  });
});
