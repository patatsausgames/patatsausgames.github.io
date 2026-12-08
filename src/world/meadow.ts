/** A wooden fence around the sheep meadow at the south pole, with a gate gap toward the hamlet. */
import { BoxGeometry, Object3D, Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { PropKit } from '../render/instanced';
import type { WorldContext } from './context';

const R = PLANET_RADIUS;
/** Spacing of the posts, radians: close enough that the fence keeps you (and the sheep) out. */
const POST_SPACING = 0.065;
/** The gate: this many radians of the circle are left open, centred on `gateToward` (wide enough for the Patatbak). */
const GATE_WIDTH = 0.2;

/** Fence the circle of `radius` (radians) around `centre`, open toward `gateToward`. */
export function buildFence(
  { scene, placer, map }: WorldContext,
  centre: Vector3,
  radius: number,
  gateToward: Vector3,
): Vector3[] {
  const posts = new PropKit([
    { geometry: new BoxGeometry(0.09, 0.62, 0.09).translate(0, 0.31, 0), material: COLORS.woodDark },
  ]);
  const rails = new PropKit([
    {
      // two rails, one unit long along z: stretched to fit each gap
      geometry: new BoxGeometry(0.05, 0.06, 1).translate(0, 0.46, 0),
      material: COLORS.wood,
      shadow: false,
    },
    { geometry: new BoxGeometry(0.05, 0.06, 1).translate(0, 0.24, 0), material: COLORS.wood, shadow: false },
  ]);

  // a frame around the centre
  const t1 = new Vector3().crossVectors(centre, gateToward).normalize();
  const t2 = new Vector3().crossVectors(t1, centre).normalize(); // points toward the gate
  const steps = Math.round((2 * Math.PI * Math.sin(radius)) / POST_SPACING);
  const gateHalf = GATE_WIDTH / 2 / Math.sin(radius);
  const holder = new Object3D();
  const spots: (Vector3 | null)[] = [];
  for (let i = 0; i < steps; i++) {
    const azimuth = (i / steps) * Math.PI * 2 + gateHalf; // the gap sits between the last and first post
    const inGate = azimuth > Math.PI * 2 - gateHalf;
    const dir = centre
      .clone()
      .multiplyScalar(Math.cos(radius))
      .addScaledVector(t2, Math.sin(radius) * Math.cos(azimuth))
      .addScaledVector(t1, Math.sin(radius) * Math.sin(azimuth))
      .normalize();
    spots.push(inGate ? null : dir);
  }
  const posted = spots.filter((d): d is Vector3 => d !== null);
  for (const dir of posted) {
    placer.place(holder, dir, { yaw: 0.3 });
    posts.add(holder);
    map.addObstacle(dir.clone().multiplyScalar(R), 0);
  }
  for (let i = 0; i < posted.length - 1; i++) {
    const a = posted[i]!;
    const b = posted[i + 1]!;
    const middle = a.clone().add(b).normalize();
    placer.place(holder, middle, { face: b.clone().sub(a) });
    holder.scale.set(1, 1, a.distanceTo(b) * R);
    rails.add(holder);
    holder.scale.set(1, 1, 1);
  }
  scene.add(posts.build(), rails.build());

  const through = (r: number) =>
    centre.clone().multiplyScalar(Math.cos(r)).addScaledVector(t2, Math.sin(r)).normalize();
  return [through(radius + 0.1), through(radius), through(radius - 0.1)];
}
