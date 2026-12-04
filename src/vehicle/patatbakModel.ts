/**
 * The Patatbak: a paper fry tray on four wheels, with the player's fry at the wheel, a dollop of
 * mayo and a little wooden chip fork as an antenna. Faces -z.
 */
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, SphereGeometry } from 'three';
import { fryModel } from '../actors/fryModel';
import { COLORS } from '../config';
import { at } from '../render/helpers';
import { glow, paint, solid } from '../render/materials';
import { noOutline } from '../render/outlines';

const TYRE = 0x2b2d36;
const MAYO = 0xfff6dc;
const FILLING = 0xe9b949;

export interface PatatbakModel {
  root: Group;
  /** Tilts with drifting and bumps. */
  body: Group;
  /** Front wheel pivots, turned when steering. */
  frontWheels: Group[];
  /** All four wheels, spun by the speed (around their local x axis). */
  wheels: Group[];
  /** Your fry behind the wheel: only shown while you drive, the seat is empty when parked. */
  driver: Group;
  /** Local positions of the rear wheels, where tyre smoke comes from. */
  rearWheelSpots: [number, number, number][];
}

/**
 * A square frustum (wider at the top), stretched into a rectangle. CylinderGeometry with four sides,
 * turned 45 degrees; `top` colours the top cap (the fries filling the tray), or leave it open.
 */
function frustum(width: number, length: number, depth: number, color: number, top: number | 'open'): Group {
  const shape = new Group();
  const open = top === 'open';
  const geometry = new CylinderGeometry(0.71, 0.56, depth, 4, 1, open);
  const side = paint(color, open ? { side: DoubleSide } : undefined);
  const inner = new Mesh(geometry, open ? side : [side, paint(top), side]);
  inner.castShadow = true;
  inner.receiveShadow = true;
  inner.rotation.y = Math.PI / 4;
  shape.add(open ? noOutline(inner) : inner);
  shape.scale.set(width, 1, length);
  return shape;
}

function wheel(): Mesh {
  const w = solid(new CylinderGeometry(0.2, 0.2, 0.14, 12), TYRE);
  w.rotation.z = Math.PI / 2;
  const hub = noOutline(solid(new CylinderGeometry(0.09, 0.09, 0.15, 8), COLORS.sauce));
  w.add(hub);
  return w;
}

export function patatbakModel(): PatatbakModel {
  const root = new Group();
  const body = new Group();
  root.add(body);

  // the tray: porcelain-white paper, filled to the brim with fries, a red stripe and a delft rim
  body.add(at(frustum(0.95, 1.45, 0.42, COLORS.porcelain, FILLING), 0, 0.5, 0));
  body.add(at(frustum(0.99, 1.49, 0.08, COLORS.vermilion, 'open'), 0, 0.5, 0));
  body.add(at(frustum(1.04, 1.55, 0.06, COLORS.delft, 'open'), 0, 0.69, 0));

  // fries piled up at the back, a dollop of mayo in front of the driver
  for (let i = 0; i < 9; i++) {
    const fry = at(
      solid(new BoxGeometry(0.08, 0.5, 0.08), COLORS.sauce),
      -0.32 + (i % 5) * 0.16,
      0.82,
      0.32 + Math.floor(i / 5) * 0.14,
    );
    fry.rotation.set(0.5 + (i % 3) * 0.12, 0, ((i % 5) - 2) * 0.12);
    body.add(fry);
  }
  const mayo = at(solid(new IcosahedronGeometry(0.17, 1), MAYO), 0.22, 0.74, -0.42);
  mayo.scale.set(1.3, 0.6, 1);
  body.add(mayo);

  // a seat sunk into the fries: cushion and backrest, waiting for you
  body.add(at(solid(new BoxGeometry(0.5, 0.08, 0.42), COLORS.delft), 0, 0.73, 0.02));
  const backrest = at(solid(new BoxGeometry(0.5, 0.34, 0.08), COLORS.delft), 0, 0.88, 0.24);
  backrest.rotation.x = -0.18;
  body.add(backrest);
  body.add(noOutline(at(solid(new BoxGeometry(0.42, 0.05, 0.3), COLORS.delftLight), 0, 0.775, 0))); // the soft top

  // the driver: your own fry, sitting on the seat
  const driver = fryModel();
  driver.scale.setScalar(0.62);
  driver.position.set(0, 0.6, -0.02);
  driver.visible = false;
  body.add(driver);

  // a wooden chip fork as antenna, with a tiny flag
  const fork = at(solid(new BoxGeometry(0.035, 0.75, 0.02), COLORS.wood), -0.32, 1.05, 0.55);
  fork.rotation.x = 0.25;
  body.add(fork);
  const flag = at(solid(new BoxGeometry(0.02, 0.16, 0.24), COLORS.vermilion), -0.32, 1.42, 0.68);
  flag.rotation.x = 0.25;
  body.add(flag);

  // headlights that glow at night
  for (const x of [-0.3, 0.3])
    body.add(noOutline(at(new Mesh(new SphereGeometry(0.07, 8, 6), glow.lantern), x, 0.52, -0.76)));

  const wheels: Group[] = [];
  const frontWheels: Group[] = [];
  for (const [x, z] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ] as const) {
    const steering = at(new Group(), x, 0.2, z);
    const spinning = new Group();
    spinning.add(wheel());
    steering.add(spinning);
    root.add(steering);
    wheels.push(spinning);
    if (z < 0) frontWheels.push(steering);
  }
  return {
    root,
    body,
    frontWheels,
    wheels,
    driver,
    rearWheelSpots: [
      [-0.5, 0.05, 0.55],
      [0.5, 0.05, 0.55],
    ],
  };
}
