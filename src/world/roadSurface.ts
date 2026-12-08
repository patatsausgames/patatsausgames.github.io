/** Draws the roads: a pale kerb, dark asphalt and a dashed centre line, hugging the hills. */
import { BufferGeometry, Float32BufferAttribute, Mesh, type Material, Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import { toon } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { ROAD_HALF_WIDTH, type Road } from './roads';
import { markStatic } from '../render/staticBatch';

const KERB = 0xd8d1bd;
const ASPHALT = 0x5b6070;
const PAINT = 0xf6f1e4;

/** World units. */
const ASPHALT_WIDTH = ROAD_HALF_WIDTH * 2 * PLANET_RADIUS;
const KERB_WIDTH = ASPHALT_WIDTH + 0.22;
const DASH_WIDTH = 0.08;

/** Polygon offset pulls each layer in front of the one below without lifting it visibly. */
const layer = (color: number, offset: number) =>
  toon({ color, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset });

export function buildRoadSurface({ scene, terrain, roads }: WorldContext): void {
  const kerb = layer(KERB, -3);
  const asphalt = layer(ASPHALT, -4);
  const paint = layer(PAINT, -5);
  for (const road of roads.roads) {
    // a stretch is drawn unless the bridge deck or water takes over
    const drawn = road.samples.map((s) => !terrain.bridgeAt(s.dir) && !terrain.isWater(s.dir));
    scene.add(markStatic(strip(road, drawn, KERB_WIDTH, 0.05, kerb, terrain)));
    scene.add(markStatic(strip(road, drawn, ASPHALT_WIDTH, 0.06, asphalt, terrain)));
    // dashes: two samples on, two off, and none where another road joins
    const dashed = road.samples.map(
      (s, i) => drawn[i]! && i % 4 < 2 && roads.distance(s.dir, road) > ROAD_HALF_WIDTH * 2.2,
    );
    scene.add(markStatic(strip(road, dashed, DASH_WIDTH, 0.07, paint, terrain, true)));
  }
}

/**
 * A ribbon along the road, three vertices across so it follows the ground over a ridge.
 * `drawn[i]` says whether the stretch from sample i to i + 1 is drawn; `pieces` ends each
 * stretch on its own (for dashes) instead of joining the next one.
 */
function strip(
  road: Road,
  drawn: boolean[],
  width: number,
  lift: number,
  material: Material,
  terrain: WorldContext['terrain'],
  pieces = false,
): Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  const side = new Vector3();
  const vertex = new Vector3();
  const count = road.samples.length;
  const last = road.loop ? count : count - 1;
  let previous = -1; // first vertex of the previous cross-section, if it joins this one

  const crossSection = (i: number): number => {
    const { dir, along } = road.samples[i % count]!;
    side.crossVectors(dir, along).normalize();
    const first = positions.length / 3;
    for (const t of [-0.5, 0, 0.5]) {
      vertex
        .copy(dir)
        .addScaledVector(side, (t * width) / PLANET_RADIUS)
        .normalize();
      const h = terrain.heightAt(vertex);
      vertex.multiplyScalar(PLANET_RADIUS + h + lift);
      positions.push(vertex.x, vertex.y, vertex.z);
    }
    return first;
  };

  for (let i = 0; i < last; i++) {
    if (!drawn[i]) {
      previous = -1;
      continue;
    }
    const a = previous >= 0 ? previous : crossSection(i);
    const b = crossSection(i + 1);
    for (const k of [0, 1]) index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    previous = pieces ? -1 : b;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = noOutline(new Mesh(geometry, material));
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}
