/** Saté's lost bottle of satésaus, hiding just behind the windmill while the quest is on. */
import { CylinderGeometry, Group, type Vector3 } from 'three';
import { COLORS } from '../config';
import { sph } from '../math/sphere';
import type { NavGraph } from '../nav/navGraph';
import { solid } from '../render/materials';
import { noOutline } from '../render/outlines';
import type { WorldContext } from '../world/context';

const BOTTLE_BROWN = 0x9a5b2e;
const PICKUP_DISTANCE = 0.09;

export class SauceBottle {
  readonly group = new Group();
  readonly dir: Vector3;

  constructor({ scene, placer, map }: WorldContext, nav: NavGraph, paths: Vector3[]) {
    const body = solid(new CylinderGeometry(0.17, 0.19, 0.42, 10), BOTTLE_BROWN);
    body.position.y = 0.21;
    const neck = solid(new CylinderGeometry(0.07, 0.12, 0.16, 8), BOTTLE_BROWN);
    neck.position.y = 0.5;
    const cap = solid(new CylinderGeometry(0.08, 0.08, 0.08, 8), COLORS.red);
    cap.position.y = 0.62;
    const label = noOutline(solid(new CylinderGeometry(0.195, 0.195, 0.16, 10), COLORS.cream));
    label.position.y = 0.22;
    this.group.add(body, neck, cap, label);

    // the first free spot a little behind the windmill, off the path
    const mill = map.landmark('studio').dir;
    const spot = nav.nodes.find((d) => {
      const a = d.angleTo(mill);
      return a > 0.24 && a < 0.4 && d.y < mill.y && map.isFree(d, 0.12) && !paths.some((p) => p.angleTo(d) < 0.08);
    });
    this.dir = (spot ?? sph(4, 262)).clone();
    placer.place(this.group, this.dir, { yaw: 0.6 });
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Show it while it can be found; returns true when the player picks it up. */
  update(visible: boolean, player: Vector3): boolean {
    this.group.visible = visible;
    return visible && player.angleTo(this.dir) < PICKUP_DISTANCE;
  }
}
