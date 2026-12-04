/** A fry cone with eyes and a dollop of sauce: the player and every local on the planet. */
import { BoxGeometry, CircleGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, SphereGeometry } from 'three';
import { COLORS } from '../config';
import { at } from '../render/helpers';
import { paint, solid } from '../render/materials';
import { noOutline } from '../render/outlines';

const FILLING = 0xe9b949;
const BLUSH = 0xf2a7a0;

export interface FryLook {
  /** Colour of the band around the cup. */
  band?: number;
  /** Sauce on top, and an optional second one. */
  sauce?: number;
  sauce2?: number | null;
}

/** Faces -z. Origin at the bottom of the cup. */
export function fryModel({ band = COLORS.delft, sauce = COLORS.cream, sauce2 = null }: FryLook = {}): Group {
  const body = new Group();
  // the cup's top sits just under the band, and the band is an open ring closed by a fry-coloured
  // filling: no two faces share a plane, so nothing flickers on top of the cup
  body.add(at(solid(new CylinderGeometry(0.4, 0.2, 0.7, 10), COLORS.porcelain), 0, 0.41, 0));
  body.add(at(solid(new CylinderGeometry(0.435, 0.41, 0.14, 10, 1, true), band), 0, 0.73, 0));
  const filling = noOutline(at(solid(new CircleGeometry(0.434, 10), FILLING), 0, 0.795, 0));
  filling.rotation.x = -Math.PI / 2;
  body.add(filling);

  const fries: [number, number, number][] = [
    [-0.2, 0.05, -0.18],
    [-0.08, -0.12, -0.05],
    [0.06, 0.1, 0.05],
    [0.18, -0.05, 0.15],
    [0, 0.15, 0.2],
    [-0.15, 0.12, 0.2],
  ];
  for (const [x, z, tilt] of fries) {
    const fry = at(solid(new BoxGeometry(0.08, 0.5, 0.08), COLORS.sauce), x, 0.95, z);
    fry.rotation.z = tilt;
    body.add(fry);
  }
  const dollop = at(solid(new IcosahedronGeometry(0.2, 1), sauce), 0.05, 0.86, -0.12);
  dollop.scale.set(1.2, 0.7, 1);
  body.add(dollop);
  if (sauce2 !== null) {
    const second = at(solid(new IcosahedronGeometry(0.15, 1), sauce2), -0.14, 0.88, 0.02);
    second.scale.set(1.2, 0.7, 1);
    body.add(second);
  }
  for (const x of [-0.13, 0.13])
    body.add(noOutline(at(solid(new SphereGeometry(0.05, 8, 6), COLORS.ink), x, 0.5, -0.34)));
  const blush = paint(BLUSH);
  for (const x of [-0.24, 0.24]) {
    const cheek = at(new Mesh(new CircleGeometry(0.05, 8), blush), x, 0.42, -0.33);
    cheek.rotation.y = Math.PI + (x > 0 ? -0.6 : 0.6);
    body.add(cheek);
  }
  return body;
}
