/** Sandy footpaths from the start to every landmark, following the same routes you walk. */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, type MeshToonMaterial, Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { slerpDir, sph } from '../math/sphere';
import type { NavGraph } from '../nav/navGraph';
import { toon } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { markStatic } from '../render/staticBatch';
import { ROAD_HALF_WIDTH } from './roads';

const PATH_EDGE = 0xb8a57a;

/** Builds the paths and returns points along them, so grass and bushes can keep off. */
export function buildPaths({ scene, terrain, map, roads }: WorldContext, nav: NavGraph): Vector3[] {
  const start = sph(88, 0);
  const routes = (['welcome', 'studio', 'game', 'contact'] as const).map((key) => [
    start,
    ...nav.findRoute(start, map.landmark(key).dir).map((p) => p.dir),
  ]);
  // polygon offset keeps the ribbons from flickering against the ground
  const edge = toon({
    color: PATH_EDGE,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sand = toon({
    color: COLORS.path,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const samples: Vector3[] = [];

  for (const route of routes) {
    // densify along great circles, stopping short of the building at the end
    const points: Vector3[] = [];
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i]!;
      const b = route[i + 1]!;
      const steps = Math.max(1, Math.ceil(a.angleTo(b) / 0.02));
      for (let k = 0; k < steps; k++) points.push(slerpDir(a, b, k / steps, new Vector3()));
    }
    points.push(route[route.length - 1]!.clone());
    while (points.length > 2 && !map.isFree(points[points.length - 1]!, 0.02)) points.pop();
    samples.push(...points);

    // where a path runs along or across a road, the road takes over: draw only the stretches off it
    for (const stretch of offRoad(points, (p) => roads.distance(p) > OFF_ROAD)) {
      for (const [width, lift, material] of [
        [0.95, 0.03, edge],
        [0.7, 0.045, sand],
      ] as [number, number, MeshToonMaterial][]) {
        scene.add(markStatic(ribbon(stretch, width, lift, material, terrain)));
      }
    }
  }
  return samples;
}

/** A path this far from a road's centre line (radians) clears the asphalt and its kerb. */
const OFF_ROAD = ROAD_HALF_WIDTH + 0.06;

/** Split `points` into runs where `keep` holds (each long enough to draw). */
function offRoad(points: Vector3[], keep: (p: Vector3) => boolean): Vector3[][] {
  const runs: Vector3[][] = [];
  let run: Vector3[] = [];
  for (const p of points) {
    if (keep(p)) run.push(p);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  runs.push(run);
  return runs.filter((r) => r.length >= 4); // no little stubs beside the road
}

function ribbon(
  points: Vector3[],
  width: number,
  lift: number,
  material: MeshToonMaterial,
  terrain: WorldContext['terrain'],
): Mesh {
  const positions: number[] = [];
  const index: number[] = [];
  let run = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    if (terrain.bridgeAt(p) || terrain.isWater(p)) {
      run = 0; // the bridge deck takes over here
      continue;
    }
    const along = points[Math.min(i + 1, points.length - 1)]!.clone().sub(points[Math.max(i - 1, 0)]!);
    const side = new Vector3()
      .crossVectors(p, along)
      .normalize()
      .multiplyScalar(width / 2);
    const centre = p.clone().multiplyScalar(PLANET_RADIUS + lift + terrain.heightAt(p));
    const k = positions.length / 3;
    positions.push(...centre.clone().add(side).toArray(), ...centre.clone().sub(side).toArray());
    if (run > 0) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    run++;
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
