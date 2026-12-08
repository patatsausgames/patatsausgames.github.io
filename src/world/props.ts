/** Things to jump on: crates by the snack stand, hay bales by the windmill and rocks everywhere. */
import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, type Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { createRandom } from '../math/random';
import { randomDirection, sph } from '../math/sphere';
import { solid } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from './context';
import { markStatic } from '../render/staticBatch';

const R = PLANET_RADIUS;
const HAY = 0xe2c065;
const HAY_TIE = 0xb08b3a;
const DARK_STONE = 0xa9a395;

/** Spots on top of things, where golden fries like to hide. */
export interface JumpSpots {
  crate: Vector3;
  hay: Vector3;
}

function crate(size: number, height: number): Group {
  const g = new Group();
  const box = solid(new BoxGeometry(size, height, size), COLORS.wood);
  box.position.y = height / 2;
  g.add(box);
  for (const y of [0.06, height - 0.06]) {
    const band = noOutline(solid(new BoxGeometry(size + 0.02, 0.07, size + 0.02), COLORS.woodDark));
    band.position.y = y;
    g.add(band);
  }
  return g;
}

function hayBale(): Group {
  const g = new Group();
  const bale = solid(new CylinderGeometry(0.36, 0.36, 0.75, 14), HAY);
  bale.rotation.z = Math.PI / 2;
  bale.position.y = 0.36;
  g.add(bale);
  for (const x of [-0.2, 0.2]) {
    const tie = noOutline(solid(new CylinderGeometry(0.365, 0.365, 0.04, 14), HAY_TIE));
    tie.rotation.z = Math.PI / 2;
    tie.position.set(x, 0.36, 0);
    g.add(tie);
  }
  return g;
}

export function buildProps(ctx: WorldContext): JumpSpots {
  const { scene, placer, ground } = ctx;

  // two crates by the snack stand: the tall one hides something shiny
  const crates: [Vector3, number, number][] = [
    [sph(15, 172), 0.6, 0.5],
    [sph(12.3, 175.8), 0.6, 1.0],
  ];
  for (const [dir, size, height] of crates) {
    scene.add(markStatic(placer.place(crate(size, height), dir, { yaw: 0.3 })));
    ground.addPlatform({ dir, radius: (size * 0.62) / R, top: height + ground.heightAt(dir) });
  }

  // round hay bales by the windmill
  const bales = [sph(6, 248), sph(4, 263)];
  bales.forEach((dir, i) => {
    scene.add(markStatic(placer.place(hayBale(), dir, { yaw: i * 1.2 })));
    ground.addPlatform({ dir, radius: 0.42 / R, top: 0.72 + ground.heightAt(dir) });
  });

  scatterRocks(ctx);
  return { crate: crates[1]![0], hay: bales[0]! };
}

/** Low rocks you can hop onto, away from the river, buildings and each other. */
function scatterRocks({ scene, placer, ground, terrain, map, roads }: WorldContext): void {
  const rand = createRandom(11);
  let made = 0;
  let tries = 0;
  while (made < 10 && tries++ < 400) {
    const dir = randomDirection(rand);
    if (terrain.riverDistance(dir) < 0.16 || terrain.bridgeAt(dir) || roads.distance(dir) < 0.13) continue;
    if (map.obstacles.some((o) => dir.angleTo(o.dir) < o.radius + 0.15)) continue;
    if (ground.platforms.some((p) => dir.angleTo(p.dir) < p.radius + 0.15)) continue;
    if (terrain.nearFlatSpot(dir, 0.8)) continue;
    const r = 0.3 + rand() * 0.18;
    const rock = solid(new IcosahedronGeometry(r, 0), rand() < 0.5 ? COLORS.stone : DARK_STONE);
    rock.scale.y = 0.75;
    rock.position.y = r * 0.35;
    const g = new Group();
    g.add(rock);
    placer.place(g, dir, { yaw: rand() * 6 });
    scene.add(markStatic(g));
    ground.addPlatform({ dir, radius: (r * 0.9) / R, top: r * 0.35 + r * 0.75 * 0.85 + ground.heightAt(dir) });
    made++;
  }
}
