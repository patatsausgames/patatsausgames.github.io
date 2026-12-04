/** The four places with an info card: torii gate, windmill, snack stand and postbox. */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { sph } from '../math/sphere';
import { glow, paint, solid, toon } from '../render/materials';
import { at } from '../render/helpers';
import { noOutline } from '../render/outlines';
import { canvasTexture, drawEmblem } from '../render/textures';
import type { WorldContext } from './context';
import { tagInteraction } from './interactions';

const C = COLORS;

/** The red torii gate where you arrive. */
export function buildToriiGate({ scene, placer, map }: WorldContext): void {
  const g = new Group();
  for (const x of [-1.05, 1.05]) {
    g.add(at(solid(new CylinderGeometry(0.13, 0.16, 2.5, 8), C.vermilion), x, 1.25, 0));
    g.add(at(solid(new CylinderGeometry(0.2, 0.2, 0.18, 8), C.ink), x, 0.09, 0));
  }
  g.add(at(solid(new BoxGeometry(3.1, 0.18, 0.34), C.ink), 0, 2.6, 0)); // kasagi, the top beam
  g.add(at(solid(new BoxGeometry(2.9, 0.16, 0.3), C.vermilion), 0, 2.45, 0)); // shimaki
  g.add(at(solid(new BoxGeometry(2.6, 0.13, 0.2), C.vermilion), 0, 1.95, 0)); // nuki, the tie beam
  const dir = sph(70, 180);
  placer.place(g, dir);
  scene.add(g);
  tagInteraction(g, { kind: 'landmark', key: 'welcome' });
  map.addClickable(g);
  // you can walk through the gate: only the two pillars block
  for (const x of [-1.05, 1.05]) map.addObstacle(g.localToWorld(new Vector3(x, 0, 0)), 0.35);
  map.registerLandmark({ key: 'welcome', dir, radius: 0.02, near: 4.2 / PLANET_RADIUS, stop: 0.6 / PLANET_RADIUS });
}

/** Windmill (the studio). Returns the sails so they can turn. */
export function buildWindmill({ scene, placer, map }: WorldContext): Group {
  const g = new Group();
  g.add(at(solid(new CylinderGeometry(0.75, 1.15, 3.2, 8), C.mill), 0, 1.6, 0));
  g.add(at(solid(new CylinderGeometry(1.25, 1.3, 0.5, 8), C.brick), 0, 0.25, 0));
  g.add(at(solid(new CylinderGeometry(1.35, 1.35, 0.1, 8), C.wood), 0, 1.4, 0));
  g.add(at(solid(new ConeGeometry(0.9, 1.0, 8), C.roof), 0, 3.65, 0));
  g.add(at(solid(new BoxGeometry(0.42, 0.7, 0.1), C.woodDark), 0, 0.85, 1.12));
  g.add(at(new Mesh(new BoxGeometry(0.28, 0.28, 0.08), glow.window), 0, 2.4, 0.86));

  const sails = new Group();
  sails.position.set(0, 3.25, 0.95);
  const hub = solid(new CylinderGeometry(0.14, 0.14, 0.3, 8), C.ink);
  hub.rotation.x = Math.PI / 2;
  sails.add(hub);
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.add(at(solid(new BoxGeometry(0.08, 2.5, 0.06), C.white), 0, 1.25, 0));
    arm.add(at(solid(new BoxGeometry(0.5, 1.85, 0.03), i % 2 ? C.porcelain : C.cream), 0.3, 1.45, 0));
    for (let k = 0; k < 5; k++)
      arm.add(noOutline(at(solid(new BoxGeometry(0.56, 0.035, 0.05), C.white), 0.3, 0.6 + k * 0.42, 0.02)));
    arm.rotation.z = (i * Math.PI) / 2;
    sails.add(arm);
  }
  g.add(sails);

  const dir = sph(16, 255);
  placer.place(g, dir);
  scene.add(g);
  map.addLandmark('studio', g, dir, 1.4);
  return sails;
}

export interface SnackStand {
  group: Group;
  /** The three hanging curtain panels, which sway in the wind. */
  noren: Mesh[];
}

/** Snack stand with a noren curtain (the first game, still behind the curtain). */
export function buildSnackStand({ scene, placer, map }: WorldContext): SnackStand {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(2.6, 1.0, 1.3), C.wood), 0, 0.5, 0));
  g.add(at(solid(new BoxGeometry(2.75, 0.1, 1.45), C.woodDark), 0, 1.05, 0));
  for (const [x, z] of [
    [-1.2, 0.6],
    [1.2, 0.6],
    [-1.2, -0.6],
    [1.2, -0.6],
  ] as const) {
    g.add(at(solid(new BoxGeometry(0.12, 1.5, 0.12), C.woodDark), x, 1.8, z));
  }
  const roof = at(solid(new BoxGeometry(3.1, 0.14, 1.9), C.delft), 0, 2.62, 0);
  roof.rotation.x = -0.12;
  g.add(roof);

  const signTexture = canvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fff6dc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1f3c88';
    ctx.font = '900 70px "Zen Maru Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PatatSaus', w / 2, h / 2 + 4);
  });
  const cream = paint(C.cream);
  const sign = new Mesh(new BoxGeometry(2.2, 0.55, 0.08), [
    cream,
    cream,
    cream,
    cream,
    toon({ map: signTexture }),
    cream,
  ]);
  sign.position.set(0, 3.05, 0.55);
  sign.castShadow = true;
  g.add(sign);

  // noren: three hanging panels sharing one emblem
  const norenTexture = canvasTexture(600, 300, (ctx, w, h) => {
    ctx.fillStyle = '#1f3c88';
    ctx.fillRect(0, 0, w, h);
    drawEmblem(ctx, w / 2, h * 0.36, 230, { fries: '#f2d06b', sauce: '#fff6dc', cone: '#f6f7fb' });
  });
  const noren: Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const t = norenTexture.clone();
    t.repeat.set(1 / 3, 1);
    t.offset.set(i / 3, 0);
    t.needsUpdate = true;
    const panel = new Mesh(new PlaneGeometry(0.84, 0.8), toon({ map: t, side: DoubleSide }));
    panel.position.set((i - 1) * 0.88, 2.1, 0.68);
    panel.castShadow = true;
    noren.push(panel);
    g.add(panel);
  }

  // a big cone of fries on the roof
  g.add(at(solid(new CylinderGeometry(0.32, 0.18, 0.55, 8), C.porcelain), 0.95, 2.98, -0.2));
  for (let i = 0; i < 5; i++) {
    const fry = at(
      solid(new BoxGeometry(0.08, 0.45, 0.08), C.sauce),
      0.95 + (i - 2) * 0.1,
      3.35,
      -0.2 + ((i % 2) - 0.5) * 0.08,
    );
    fry.rotation.z = (i - 2) * 0.15;
    g.add(fry);
  }
  for (const x of [-0.7, 0.7]) g.add(at(solid(new CylinderGeometry(0.2, 0.2, 0.55, 8), C.vermilion), x, 0.28, 1.15));

  const dir = sph(22, 160);
  placer.place(g, dir);
  scene.add(g);
  map.addLandmark('game', g, dir, 1.6);
  return { group: g, noren };
}

/** A red Dutch postbox with a bench (contact). */
export function buildPostbox({ scene, placer, map }: WorldContext): void {
  const g = new Group();
  g.add(at(solid(new BoxGeometry(0.8, 0.25, 0.8), C.stone), 0, 0.12, 0));
  g.add(at(solid(new CylinderGeometry(0.36, 0.36, 1.2, 14), C.red), 0, 0.85, 0));
  g.add(at(solid(new SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.red), 0, 1.45, 0));
  g.add(noOutline(at(solid(new BoxGeometry(0.34, 0.06, 0.06), C.ink), 0, 1.2, 0.34)));
  g.add(noOutline(at(solid(new BoxGeometry(0.3, 0.22, 0.04), C.white), 0, 0.85, 0.36)));
  g.add(at(solid(new BoxGeometry(1.4, 0.1, 0.45), C.wood), -1.3, 0.45, 0));
  for (const x of [-1.85, -0.75]) g.add(at(solid(new BoxGeometry(0.1, 0.45, 0.4), C.woodDark), x, 0.22, 0));
  const dir = sph(26, 78);
  placer.place(g, dir);
  scene.add(g);
  map.addLandmark('contact', g, dir, 0.7);
  map.addObstacle(g.localToWorld(new Vector3(-1.3, 0, 0)), 0.7);
}
