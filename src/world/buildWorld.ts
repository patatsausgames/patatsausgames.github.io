/**
 * Builds the whole planet, in a fixed order: every builder draws from the same seeded random
 * stream, so changing the order changes how the planet looks.
 */
import type { Group, Mesh, Scene, Vector3 } from 'three';
import { createRandom, type Random } from '../math/random';
import { sph } from '../math/sphere';
import { NavGraph } from '../nav/navGraph';
import type { WorldContext } from './context';
import { growGrass, plantExtraTrees, plantTulips, scatterBushes } from './greenery';
import { Ground } from './ground';
import { buildHamlet } from './hamlet';
import { Herd } from './herd';
import { buildPostbox, buildSnackStand, buildToriiGate, buildWindmill, type SnackStand } from './landmarks';
import { buildPaths } from './paths';
import { Placer } from './placement';
import { buildPlanet } from './planet';
import { Pond } from './pond';
import { buildProps, type JumpSpots } from './props';
import { bridgeCrossings, buildBridges, buildSteppingStones, buildWater } from './river';
import { buildFence } from './meadow';
import { Roads } from './roads';
import { buildRoadside } from './roadside';
import { buildRoadSurface } from './roadSurface';
import { buildRiverside } from './riverside';
import { buildCanalHouses, buildLanterns, plantTrees } from './scenery';
import { Terrain } from './terrain';
import { Trees } from './trees';
import { plantWoods } from './woods';
import { WorldMap } from './worldMap';

export const WORLD_SEED = 42;

export interface World {
  ctx: WorldContext;
  planet: Mesh;
  sails: Group;
  snackStand: SnackStand;
  trees: Trees;
  pond: Pond;
  jumpSpots: JumpSpots;
  nav: NavGraph;
  /** Points along the footpaths. */
  paths: Vector3[];
  /** The sheep and cows in the meadow. */
  herd: Herd;
}

export function buildWorld(scene: Scene, rand: Random = createRandom(WORLD_SEED)): World {
  const terrain = new Terrain();
  const ground = new Ground(terrain);
  const roads = new Roads();
  const map = new WorldMap(ground, roads);
  const ctx: WorldContext = { scene, rand, terrain, ground, placer: new Placer(ground), map, roads };

  const planet = buildPlanet(ctx);
  buildToriiGate(ctx);
  const sails = buildWindmill(ctx);
  const snackStand = buildSnackStand(ctx);
  buildPostbox(ctx);
  buildCanalHouses(ctx);
  const trees = new Trees(ctx);
  plantTrees(trees);
  buildLanterns(ctx);
  const pond = new Pond(ctx);
  buildWater(ctx);
  buildBridges(ctx);
  const stoneHops = buildSteppingStones(ctx);
  const hamlet = buildHamlet(ctx);
  const gate = buildFence(ctx, hamlet.meadow.centre, hamlet.meadow.radius, sph(-50, 75));
  buildRoadside(ctx);
  plantWoods(ctx);
  const jumpSpots = buildProps(ctx);

  // routes need to know about every obstacle, the paths follow the routes, and greenery keeps off the paths
  const nav = new NavGraph(map);
  for (const bridge of bridgeCrossings(ctx)) nav.addCrossing(bridge, false);
  nav.addCrossing(stoneHops, true);
  nav.addCrossing(gate, false);
  const paths = buildPaths(ctx, nav);
  buildRoadSurface(ctx);
  scatterBushes(ctx, paths);
  plantExtraTrees(ctx, trees);
  growGrass(ctx, paths);
  plantTulips(ctx);
  buildRiverside(ctx);
  const herd = new Herd(ctx, hamlet.meadow, { sheep: 7, cow: 3 });

  return { ctx, planet, sails, snackStand, trees, pond, jumpSpots, nav, paths, herd };
}
