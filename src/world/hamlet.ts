/**
 * Where people live: a little hamlet between the river and the southern ring road (Dutch
 * farmhouses and Japanese houses side by side), a red barn in the sheep meadow, glowing drink
 * vending machines and Dutch bikes parked outside.
 */
import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, Object3D, TorusGeometry, type Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { sph } from '../math/sphere';
import { at } from '../render/helpers';
import { mergePieces, PropKit } from '../render/instanced';
import { glow, solid, toon } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { markStatic } from '../render/staticBatch';

const C = COLORS;
const R = PLANET_RADIUS;
const ROOF_TILES = 0xb4492f;
const THATCH = 0x8f7448;
const KAWARA = 0x3d4656;
const PLASTER = 0xf1ece0;
const BEAM = 0x5a4232;
const BARN_RED = 0x9c3b2e;

/** A triangular prism lying along z, ridge up, standing on y = 0: a pitched roof. */
function pitchedRoof(width: number, height: number, length: number, color: number): Mesh {
  // a three-sided cylinder is a triangle of width 1.732 and height 1.5 (apex 1 above its centre)
  const geometry = new CylinderGeometry(1, 1, length, 3, 1)
    .rotateX(-Math.PI / 2)
    .scale(width / 1.732, height / 1.5, 1)
    .translate(0, (0.5 * height) / 1.5, 0);
  return solid(geometry, color);
}

function windowPane(x: number, y: number, z: number, w = 0.2, h = 0.26): Mesh {
  return noOutline(at(new Mesh(new BoxGeometry(w, h, 0.04), glow.window), x, y, z));
}

/** Brick Dutch farmhouse with a steep roof (tiles or thatch) and a chimney. Front faces +z. */
function farmhouse(wall: number, roofColor: number): Group {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(1.3, 0.85, 1.1), wall), 0, 0.425, 0));
  g.add(at(pitchedRoof(1.5, 0.95, 1.3, roofColor), 0, 0.85, 0));
  g.add(at(solid(new BoxGeometry(0.16, 0.45, 0.16), C.brick2), 0.35, 1.45, -0.2));
  g.add(at(solid(new BoxGeometry(0.28, 0.5, 0.04), C.gableGreen), 0, 0.25, 0.56));
  for (const x of [-0.4, 0.4]) g.add(windowPane(x, 0.5, 0.56));
  // white window frames and shutters make it read as Dutch from afar
  for (const x of [-0.4, 0.4]) g.add(noOutline(at(solid(new BoxGeometry(0.3, 0.05, 0.05), C.white), x, 0.66, 0.57)));
  return g;
}

/** White Japanese house with dark beams and a wide hipped tile roof. Front faces +z. */
function japaneseHouse(): Group {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(1.3, 0.8, 1.0), PLASTER), 0, 0.4, 0));
  for (const x of [-0.64, 0, 0.64]) g.add(noOutline(at(solid(new BoxGeometry(0.06, 0.8, 1.02), BEAM), x, 0.4, 0)));
  g.add(noOutline(at(solid(new BoxGeometry(1.32, 0.06, 1.02), BEAM), 0, 0.78, 0)));
  const roof = at(solid(new ConeGeometry(1.15, 0.6, 4, 1), KAWARA), 0, 1.08, 0);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.25, 1, 1.0);
  g.add(roof);
  // engawa veranda and sliding doors
  g.add(at(solid(new BoxGeometry(1.3, 0.08, 0.3), C.wood), 0, 0.12, 0.62));
  g.add(windowPane(-0.25, 0.42, 0.51, 0.36, 0.5));
  g.add(windowPane(0.25, 0.42, 0.51, 0.36, 0.5));
  return g;
}

/** A big red barn with white trim. */
function barn(): Group {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(1.5, 1.1, 2.0), BARN_RED), 0, 0.55, 0));
  g.add(at(pitchedRoof(1.75, 0.8, 2.1, C.roof), 0, 1.1, 0));
  g.add(at(solid(new BoxGeometry(0.7, 0.8, 0.04), C.white), 0, 0.4, 1.01));
  g.add(noOutline(at(solid(new BoxGeometry(0.6, 0.7, 0.05), BARN_RED), 0, 0.38, 1.02)));
  return g;
}

/** A Japanese drink vending machine: glows at night. */
function vendingMachine(color: number): Group {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(0.5, 0.95, 0.36), color), 0, 0.475, 0));
  g.add(noOutline(at(new Mesh(new BoxGeometry(0.42, 0.42, 0.03), glow.window), 0, 0.68, 0.18)));
  const cans = [0xd4462f, 0x1f3c88, 0xf2d06b, 0x5e9243, 0xf6f7fb];
  cans.forEach((c, i) =>
    g.add(
      noOutline(
        at(new Mesh(new CylinderGeometry(0.03, 0.03, 0.09, 6), toon({ color: c })), -0.16 + i * 0.08, 0.6, 0.2),
      ),
    ),
  );
  g.add(noOutline(at(solid(new BoxGeometry(0.3, 0.08, 0.04), C.ink), 0, 0.25, 0.19)));
  return g;
}

/** Dutch "omafiets": frame in a few colours, black tyres, brown saddle. Faces along z. */
function bikeKit(): PropKit {
  const wheel = new TorusGeometry(0.17, 0.022, 5, 14).rotateY(Math.PI / 2);
  const tyres = mergePieces([
    [wheel, [0, 0.19, 0.3]],
    [wheel.clone(), [0, 0.19, -0.3]],
  ]);
  const tube = (length: number, x: number, y: number, z: number, tilt: number) => {
    const g = new CylinderGeometry(0.018, 0.018, length, 5);
    g.rotateX(tilt);
    return [g, [x, y, z]] as [CylinderGeometry, [number, number, number]];
  };
  const frame = mergePieces([
    tube(0.5, 0, 0.32, 0.02, 1.2),
    tube(0.36, 0, 0.36, -0.13, -0.3),
    tube(0.36, 0, 0.36, 0.25, 0.25),
    tube(0.3, 0, 0.19, -0.15, Math.PI / 2),
    [new BoxGeometry(0.34, 0.02, 0.02), [0, 0.56, 0.27]],
  ]);
  return new PropKit([
    { geometry: tyres, material: C.ink, outline: false, shadow: false },
    { geometry: frame, material: C.ink, outline: false, shadow: false },
    { geometry: new BoxGeometry(0.09, 0.04, 0.16).translate(0, 0.55, -0.17), material: C.woodDark, outline: false },
  ]);
}

const BIKE_COLOURS = [C.ink, C.delft, 0x2f6b5a, C.vermilion, 0xe8e1d0];

export interface Hamlet {
  /** Where the sheep live: centre and radius of the fenced meadow (radians). */
  meadow: { centre: Vector3; radius: number };
}

export function buildHamlet(ctx: WorldContext): Hamlet {
  const { scene, placer, map, rand } = ctx;
  const house = (model: Group, lat: number, lon: number, faceLat: number, faceLon: number, radius = 0.72) => {
    const dir = sph(lat, lon);
    scene.add(markStatic(placer.place(model, dir, { face: sph(faceLat, faceLon) })));
    map.addObstacle(dir.clone().multiplyScalar(R), radius);
  };

  // the hamlet faces the village green, where the vending machine and the bikes are
  house(farmhouse(C.brick, ROOF_TILES), -47.5, 78, -45, 100);
  house(japaneseHouse(), -48.5, 89, -45, 100);
  house(japaneseHouse(), -48.5, 112, -45, 100);
  house(farmhouse(PLASTER, THATCH), -48, 124, -45, 100);
  house(farmhouse(C.brick2, THATCH), -46, 42, -30, 42); // the farm, across the road from the meadow

  // the meadow around the south pole, with the barn inside
  const meadow = { centre: sph(-90, 0), radius: 0.33 };
  house(barn(), -79, 250, -90, 0, 1.0);

  const machines: [number, number, number, number, number][] = [
    [-44.5, 101, -48, 100, C.vermilion],
    [34.5, 126, 40, 126, C.delft],
  ];
  for (const [lat, lon, fLat, fLon, color] of machines) house(vendingMachine(color), lat, lon, fLat, fLon, 0.3);

  // bikes outside the canal houses, at the hamlet and by the start
  const bikes = bikeKit();
  const holder = new Object3D();
  const racks: [number, number, number][] = [
    [-12.6, 205.5, 0.4],
    [-12.4, 207.0, 0.2],
    [-12.4, 214.5, -0.3],
    [-12.6, 221.0, 0.1],
    [-44.8, 97.5, 1.2],
    [-45.2, 95.8, 1.4],
    [80.5, 140, 0.5],
    [80.8, 146, 0.3],
  ];
  for (const [lat, lon, yaw] of racks) {
    const dir = sph(lat, lon);
    if (!map.isFree(dir, 0)) continue;
    placer.place(holder, dir, { yaw: Math.PI / 2 + yaw });
    // a little lean onto the kickstand
    holder.rotateZ(0.12);
    bikes.add(holder, { 1: BIKE_COLOURS[Math.floor(rand() * BIKE_COLOURS.length)]! });
  }
  scene.add(bikes.build());

  return { meadow };
}
