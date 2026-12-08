/**
 * What lines the roads: Dutch poplar avenues, green street lamps that light up at night and, along
 * the southern ring, Japanese concrete utility poles with sagging wires.
 */
import type { Matrix4 } from 'three';
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Object3D,
  Vector3,
} from 'three';
import { COLORS, INK, PLANET_RADIUS } from '../config';
import { latLon, DEG } from '../math/sphere';
import { mergePieces, PropKit } from '../render/instanced';
import { glow } from '../render/materials';
import type { WorldContext } from './context';
import { ROAD_HALF_WIDTH, type Road } from './roads';

const R = PLANET_RADIUS;
const LAMP_GREEN = 0x2f4a3f;
const CONCRETE = 0xb3b0a6;
const POPLAR_GREENS = [0x4f7f58, 0x5e8f4e, 0x6b9a52, 0x587f45];

/** How far from the centre line roadside things stand (radians): just off the kerb. */
const ROADSIDE = ROAD_HALF_WIDTH + 0.042;
const POPLAR_SIDE = ROADSIDE + 0.045;

interface Spot {
  dir: Vector3;
  /** Along the road. */
  along: Vector3;
  /** Which side of the road: +1 or -1. */
  side: number;
}

/** Roughly every `spacing` radians along `road`, `offset` to one side; only spots that are free. */
function spotsAlong(
  ctx: WorldContext,
  road: Road,
  spacing: number,
  side: number | 'alternate',
  from = 0,
  to = 1,
  offset = ROADSIDE,
): Spot[] {
  const out: Spot[] = [];
  const step = Math.max(1, Math.round(spacing / 0.02));
  const start = Math.floor(from * road.samples.length);
  const end = Math.floor(to * road.samples.length);
  const across = new Vector3();
  for (let i = start, n = 0; i < end; i += step, n++) {
    const sample = road.samples[i]!;
    const s = side === 'alternate' ? (n % 2 ? 1 : -1) : side;
    across.crossVectors(sample.dir, sample.along).normalize();
    const dir = sample.dir
      .clone()
      .multiplyScalar(Math.cos(offset))
      .addScaledVector(across, s * Math.sin(offset))
      .normalize();
    if (isClear(ctx, dir)) out.push({ dir, along: sample.along, side: s });
  }
  return out;
}

/** Off the roads, out of the water and the tulips, away from anything else that stands there. */
export function isClear({ map, terrain, roads }: WorldContext, dir: Vector3, room = 0.03): boolean {
  if (roads.distance(dir) < ROAD_HALF_WIDTH + 0.03) return false;
  if (terrain.riverDistance(dir) < 0.13 || terrain.bridgeAt(dir)) return false;
  if (inTulipField(dir)) return false;
  return map.isFree(dir, room);
}

/** The tulip field west of the windmill (see plantTulips). */
export function inTulipField(dir: Vector3): boolean {
  const [lat, lon] = latLon(dir);
  const lonDeg = (((lon / DEG) % 360) + 360) % 360;
  return lat / DEG > -13 && lat / DEG < 12 && lonDeg > 295 && lonDeg < 347;
}

function poplarKit(): PropKit {
  return new PropKit(
    [
      { geometry: new CylinderGeometry(0.07, 0.11, 1.0, 6).translate(0, 0.5, 0), material: COLORS.bark },
      {
        geometry: new IcosahedronGeometry(0.42, 1).scale(0.8, 2.5, 0.8).translate(0, 1.95, 0),
        material: COLORS.pine2,
      },
    ],
    1,
  );
}

function lampKit(): PropKit {
  const post = mergePieces([
    [new CylinderGeometry(0.1, 0.12, 0.12, 8), [0, 0.06, 0]],
    [new CylinderGeometry(0.04, 0.05, 1.7, 6), [0, 0.85, 0]],
    [new BoxGeometry(0.42, 0.05, 0.05), [-0.18, 1.68, 0]],
    [new ConeGeometry(0.17, 0.14, 6), [-0.36, 1.66, 0]],
  ]);
  return new PropKit([
    { geometry: post, material: LAMP_GREEN },
    {
      geometry: new CylinderGeometry(0.09, 0.07, 0.14, 6).translate(-0.36, 1.53, 0),
      material: glow.lantern,
      shadow: false,
    },
    // the light it throws on the road, just above the ground under the lamp head
    {
      geometry: new CircleGeometry(0.75, 16).rotateX(-Math.PI / 2).translate(-0.4, 0.09, 0),
      material: glow.pool,
      outline: false,
      shadow: false,
    },
  ]);
}

function utilityPoleKit(): PropKit {
  const pole = mergePieces([
    [new CylinderGeometry(0.05, 0.075, 2.7, 6), [0, 1.35, 0]],
    [new BoxGeometry(0.9, 0.06, 0.06), [0, 2.4, 0]],
    [new BoxGeometry(0.6, 0.05, 0.05), [0, 2.15, 0]],
    [new CylinderGeometry(0.1, 0.1, 0.26, 8), [0.14, 1.9, 0]],
  ]);
  return new PropKit([{ geometry: pole, material: CONCRETE }]);
}

/** The two wire ends on a pole's crossbar, in pole space. */
const WIRE_ENDS = [new Vector3(-0.4, 2.4, 0), new Vector3(0.4, 2.4, 0), new Vector3(0.27, 2.15, 0)];

/** Hang sagging wires between neighbouring poles (positions are the poles' world matrices). */
function wires(poles: Matrix4[], loop: boolean): LineSegments {
  const points: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const p = new Vector3();
  const q = new Vector3();
  const last = loop ? poles.length : poles.length - 1;
  for (let i = 0; i < last; i++) {
    const m1 = poles[i]!;
    const m2 = poles[(i + 1) % poles.length]!;
    // don't string a wire across a gap where poles were left out
    if (new Vector3().setFromMatrixPosition(m1).distanceTo(new Vector3().setFromMatrixPosition(m2)) > 4.2) continue;
    for (const end of WIRE_ENDS) {
      a.copy(end).applyMatrix4(m1);
      b.copy(end).applyMatrix4(m2);
      const sag = a.distanceTo(b) * 0.06;
      const segments = 8;
      for (let k = 0; k < segments; k++) {
        for (const t of [k / segments, (k + 1) / segments]) {
          p.lerpVectors(a, b, t);
          // droop toward the planet's centre, deepest in the middle
          q.copy(p)
            .normalize()
            .multiplyScalar(-sag * 4 * t * (1 - t));
          points.push(p.x + q.x, p.y + q.y, p.z + q.z);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({ color: INK, transparent: true, opacity: 0.75 }));
  lines.raycast = () => {};
  return lines;
}

export function buildRoadside(ctx: WorldContext): void {
  const { scene, placer, map, roads, rand } = ctx;
  const byName = (name: string) => roads.roads.find((r) => r.name === name)!;
  const holder = new Object3D();
  const block = (dir: Vector3) => map.addObstacle(dir.clone().multiplyScalar(R), 0);

  // poplars: the long northern avenue, and both bridge roads
  const poplars = poplarKit();
  const avenues = [
    // a little further back than the lamps, so they don't flash past right next to the camera
    ...spotsAlong(ctx, byName('north ring'), 0.2, 1, 0, 1, POPLAR_SIDE),
    ...spotsAlong(ctx, byName('east bridge road'), 0.2, 'alternate', 0.1, 0.9, POPLAR_SIDE),
    ...spotsAlong(ctx, byName('west bridge road'), 0.2, 'alternate', 0.1, 0.9, POPLAR_SIDE),
  ];
  for (const spot of avenues) {
    placer.place(holder, spot.dir, { yaw: rand() * 6 });
    holder.scale.setScalar(0.85 + rand() * 0.35);
    poplars.add(holder, { 1: POPLAR_GREENS[Math.floor(rand() * POPLAR_GREENS.length)]! });
    block(spot.dir);
  }
  holder.scale.setScalar(1);

  // street lamps across from the poplars, and along the road over the pole; the arm reaches over the road
  const lamps = lampKit();
  const lampSpots = [
    ...spotsAlong(ctx, byName('north ring'), 0.32, -1),
    ...spotsAlong(ctx, byName('pole road'), 0.26, 'alternate'),
  ];
  for (const spot of lampSpots) {
    placer.place(holder, spot.dir, { face: spot.along, yaw: spot.side > 0 ? 0 : Math.PI });
    lamps.add(holder);
    block(spot.dir);
  }

  // utility poles around the south
  const poles = utilityPoleKit();
  const south = byName('south ring');
  const poleMatrices: Matrix4[] = [];
  for (const spot of spotsAlong(ctx, south, 0.3, 1)) {
    placer.place(holder, spot.dir, { face: spot.along });
    poles.add(holder);
    poleMatrices.push(holder.matrix.clone());
    block(spot.dir);
  }

  scene.add(poplars.build(), lamps.build(), poles.build(), wires(poleMatrices, south.loop));
}
