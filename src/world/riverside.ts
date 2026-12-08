/** Life along the river: clumps of reeds and cattails on the banks, lily pads (some in flower) on the water. */
import { BoxGeometry, CircleGeometry, ConeGeometry, IcosahedronGeometry, Object3D, Vector3 } from 'three';
import { createRandom } from '../math/random';
import { DEG, sph } from '../math/sphere';
import { mergePieces, PropKit } from '../render/instanced';
import type { WorldContext } from './context';
import { ROAD_HALF_WIDTH } from './roads';
import { WATER_LEVEL } from './terrain';

const REED = 0x6e9a45;
const CATTAIL = 0x6b4a2e;
const PAD = 0x5d9a4c;
const LILY = 0xf6c6d4;

/** Keep the crossings clear: bridges and the stepping stones. */
function nearCrossing(ctx: WorldContext, lonDeg: number): boolean {
  const lons = [...ctx.terrain.bridges.map((b) => b.lon / DEG), 70];
  return lons.some((l) => Math.abs(((lonDeg - l + 540) % 360) - 180) < 5);
}

export function buildRiverside(ctx: WorldContext): void {
  const { scene, placer, terrain, roads } = ctx;
  const rand = createRandom(57);
  // kept light: a few triangles per stem, no shadows (there are a few hundred of them)
  const blade = (height: number) => new ConeGeometry(0.022, height, 3, 1, true);
  const reeds = new PropKit([
    {
      geometry: mergePieces([
        [blade(0.75), [0, 0.37, 0]],
        [blade(0.6).rotateZ(0.25), [0.06, 0.29, 0.03]],
        [blade(0.65).rotateZ(-0.3), [-0.07, 0.31, -0.02]],
      ]),
      material: REED,
      outline: false,
      shadow: false,
    },
    {
      geometry: new BoxGeometry(0.06, 0.16, 0.06).translate(0, 0.66, 0),
      material: CATTAIL,
      outline: false,
      shadow: false,
    },
  ]);
  const holder = new Object3D();
  const spot = new Vector3();

  for (let lonDeg = 0; lonDeg < 360; lonDeg += 2.2) {
    if (nearCrossing(ctx, lonDeg) || rand() < 0.55) continue;
    const lon = lonDeg * DEG;
    for (const side of [-1, 1]) {
      const clump = 2 + Math.floor(rand() * 3);
      for (let k = 0; k < clump; k++) {
        const across = (0.1 + rand() * 0.03) * side;
        spot.copy(sph((terrain.riverLatitude(lon) + across) / DEG, lonDeg + (rand() - 0.5) * 1.6));
        if (terrain.isWater(spot) || roads.distance(spot) < ROAD_HALF_WIDTH + 0.03) continue;
        placer.place(holder, spot, { yaw: rand() * 6 });
        holder.scale.setScalar(0.75 + rand() * 0.5);
        reeds.add(holder);
      }
    }
  }
  holder.scale.setScalar(1);

  const pads = new PropKit([
    {
      geometry: new CircleGeometry(0.17, 9, 0.5, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2),
      material: PAD,
      outline: false,
      shadow: false,
    },
    { geometry: new IcosahedronGeometry(0.06, 0).translate(0.03, 0.04, 0.03), material: LILY, outline: false },
  ]);
  let made = 0;
  for (let tries = 0; made < 45 && tries < 400; tries++) {
    const lonDeg = rand() * 360;
    if (nearCrossing(ctx, lonDeg)) continue;
    spot.copy(sph((terrain.riverLatitude(lonDeg * DEG) + (rand() - 0.5) * 0.12) / DEG, lonDeg));
    if (!terrain.isWater(spot)) continue;
    placer.place(holder, spot, { yaw: rand() * 6, onGround: false, lift: WATER_LEVEL + 0.012 });
    holder.scale.setScalar(0.7 + rand() * 0.6);
    // only some pads have a flower: hide it under the water on the others
    const flower = rand() < 0.35;
    if (!flower) holder.scale.y = 0.001;
    pads.add(holder);
    made++;
  }
  scene.add(reeds.build(), pads.build());
}
