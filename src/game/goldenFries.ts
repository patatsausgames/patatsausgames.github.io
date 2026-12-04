/** Seven golden fries hidden around the planet, some only reachable by jumping. Saved in the browser. */
import { BoxGeometry, Group, Mesh, type Vector3 } from 'three';
import { STORAGE_KEYS } from '../config';
import { createRandom } from '../math/random';
import { randomDirection, sph } from '../math/sphere';
import type { KeyValueStore } from '../platform/storage';
import { toon } from '../render/materials';
import type { WorldContext } from '../world/context';
import type { JumpSpots } from '../world/props';

const COUNT = 7;
/** How close (radians) and how near in height you need to be to pick one up. */
const PICKUP_DISTANCE = 0.085;
const PICKUP_HEIGHT = 0.55;

interface GoldenFry {
  id: number;
  dir: Vector3;
  holder: Group;
  spin: Group;
  found: boolean;
  /** Pop animation time left after being found. */
  pop: number;
  /** Height of the ground (or crate, or bale) it floats above. */
  height: number;
}

export class GoldenFries {
  private readonly fries: GoldenFry[] = [];
  /** Called after picking one up. */
  onFound: (found: number, total: number) => void = () => {};

  constructor(
    { scene, placer, map, terrain, ground }: WorldContext,
    jumpSpots: JumpSpots,
    private readonly store: KeyValueStore,
  ) {
    const saved = store.read<number[]>(STORAGE_KEYS.goldenFries, []);
    const material = toon({ color: 0xffc93c, emissive: 0xffa000, emissiveIntensity: 0.35 });
    const rand = createRandom(7);
    // the first few have fixed hiding spots: on the tall crate, on a hay bale, across the stepping stones
    const fixed = [jumpSpots.crate, jumpSpots.hay, sph(-42, 70)];
    let tries = 0;
    while (this.fries.length < COUNT && tries++ < 800) {
      let dir = fixed[this.fries.length];
      if (!dir) {
        dir = randomDirection(rand);
        if (dir.y > 0.85) continue; // not right at the start
        if (!map.isFree(dir, 0.1) || terrain.riverDistance(dir) < 0.16) continue;
        if (this.fries.some((g) => g.dir.angleTo(dir!) < 0.5)) continue;
      }
      const holder = new Group();
      const spin = new Group();
      const fry = new Mesh(new BoxGeometry(0.16, 0.75, 0.16), material);
      fry.castShadow = true;
      fry.rotation.z = 0.25;
      spin.add(fry);
      spin.position.y = 0.75;
      holder.add(spin);
      placer.place(holder, dir);
      scene.add(holder);
      const id = this.fries.length;
      const found = saved.includes(id);
      holder.visible = !found;
      this.fries.push({ id, dir, holder, spin, found, pop: 0, height: ground.heightAt(dir) });
    }
  }

  get total(): number {
    return this.fries.length;
  }

  get found(): number {
    return this.fries.filter((g) => g.found).length;
  }

  get allFound(): boolean {
    return this.fries.every((g) => g.found);
  }

  /** Pick up any fry the player is standing at (and at the right height). */
  collectAt(position: Vector3, height: number): void {
    for (const g of this.fries) {
      if (g.found || position.angleTo(g.dir) >= PICKUP_DISTANCE || Math.abs(height - g.height) >= PICKUP_HEIGHT)
        continue;
      g.found = true;
      g.pop = 0.5;
      this.store.write(
        STORAGE_KEYS.goldenFries,
        this.fries.filter((x) => x.found).map((x) => x.id),
      );
      this.onFound(this.found, this.total);
    }
  }

  /** Spin and bob; found ones pop and disappear. */
  update(dt: number, time: number): void {
    for (const g of this.fries) {
      if (g.found && g.pop <= 0) continue;
      g.spin.rotation.y = time * 1.6 + g.id;
      g.spin.position.y = 0.75 + Math.sin(time * 2 + g.id) * 0.12;
      if (g.pop > 0) {
        g.pop -= dt;
        g.spin.scale.setScalar(1 + (0.5 - g.pop) * 2);
        if (g.pop <= 0) g.holder.visible = false;
      }
    }
  }

  /** Positions, for debugging and tests. */
  get positions(): Vector3[] {
    return this.fries.map((g) => g.dir);
  }
}
