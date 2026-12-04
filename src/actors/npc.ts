/** The locals: fries who wander near their home, look at you when you come close, and chat. */
import {
  type Camera,
  Group,
  Object3D,
  Quaternion,
  Sprite,
  SpriteMaterial,
  type Scene,
  type Texture,
  Vector3,
} from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import type { NpcDefinition } from '../content/npcContent';
import type { Random } from '../math/random';
import { bearingFrom, sph, tangentFrame, UP, upOf } from '../math/sphere';
import { type BubbleKind, bubbleTexture } from '../render/textures';
import type { Ground } from '../world/ground';
import { tagInteraction } from '../world/interactions';
import type { WorldMap } from '../world/worldMap';
import { fryModel } from './fryModel';
import type { Body, MovementRules } from './movementRules';

const R = PLANET_RADIUS;
const HOMES = [sph(58, 120), sph(40, 232), sph(30, 40), sph(5, 175), sph(-8, 318), sph(-48, 100)];
const WALK_SPEED = 0.9;
const BUBBLE_HEIGHT = 1.75;

export class Npc implements Body {
  readonly pivot = new Object3D();
  readonly body: Group;
  readonly bubble: Sprite;
  /** Line of everyday chatter to continue from next time. */
  lineIndex = 0;
  /** Just talked: don't start talking again until the player has walked off. */
  cooldown = false;
  walking = false;
  /** Height of the ground under them. */
  groundHeight = 0;
  private readonly holder = new Group();
  private target: Vector3 | null = null;
  private wait: number;

  constructor(
    readonly definition: NpcDefinition,
    readonly home: Vector3,
    rand: Random,
  ) {
    this.body = fryModel({
      band: definition.band ?? COLORS.delft,
      sauce: definition.sauce ?? COLORS.cream,
      sauce2: definition.sauce2,
    });
    this.holder.add(this.body);
    this.holder.position.set(0, R, 0);
    this.holder.scale.setScalar(0.9);
    this.pivot.add(this.holder);
    this.bubble = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false }));
    this.bubble.scale.set(0.62, 0.46, 1);
    this.bubble.position.set(0.25, R + BUBBLE_HEIGHT, 0);
    this.bubble.visible = false;
    this.pivot.add(this.bubble);
    this.pivot.quaternion.setFromUnitVectors(UP, home);
    this.pivot.rotateY(rand() * 6);
    this.wait = 1 + rand() * 3;
  }

  get name(): string {
    return this.definition.name;
  }

  /** The object to tag for clicks. */
  get clickTarget(): Group {
    return this.holder;
  }

  position(out = new Vector3()): Vector3 {
    return upOf(this.pivot.quaternion, out);
  }

  /** Turn toward `dir`; returns the remaining turn and distance. */
  turnToward(dir: Vector3, dt: number, speed: number): { heading: number; distance: number } {
    const bearing = bearingFrom(this.pivot.quaternion, dir);
    this.pivot.rotateY(Math.max(-1, Math.min(1, bearing.heading * 3)) * speed * dt);
    return bearing;
  }

  /** Wander: wait a bit, pick a spot near home, walk there. */
  wander(dt: number, rand: Random, rules: MovementRules, avoid: Vector3, tmp: Tmp): void {
    if (!this.target) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const { t1, t2 } = tangentFrame(this.home);
        this.target = this.home
          .clone()
          .addScaledVector(t1, (rand() - 0.5) * 0.9)
          .addScaledVector(t2, (rand() - 0.5) * 0.9)
          .normalize();
      }
      return;
    }
    const { heading, distance } = this.turnToward(this.target, dt, 1.6);
    if (distance < 0.03) {
      this.target = null;
      this.wait = 1.5 + rand() * 3.5;
      return;
    }
    if (Math.abs(heading) >= 0.5) return;
    tmp.quat.copy(this.pivot.quaternion);
    this.position(tmp.prev);
    this.pivot.rotateX((-WALK_SPEED * dt) / R);
    this.position(tmp.next);
    if (rules.blocksNpc(tmp.prev, tmp.next, this, tmp.other) || tmp.next.angleTo(avoid) < 0.12) {
      this.pivot.quaternion.copy(tmp.quat);
      this.target = null;
      this.wait = 0.5 + rand() * 1.5;
    } else {
      this.walking = true;
    }
  }

  /** Sit on the ground (measured at `standing`), hop while walking, bob while standing. */
  animate(time: number, ground: Ground, standing: Vector3): void {
    const phase = this.name.length;
    this.groundHeight = ground.heightAt(standing, 0);
    this.holder.position.y = R + this.groundHeight;
    this.body.position.y = this.walking
      ? Math.abs(Math.sin(time * 9 + phase)) * 0.1
      : Math.sin(time * 2 + phase) * 0.02;
    this.body.rotation.z = this.walking ? Math.sin(time * 9 + phase) * 0.1 : 0;
    this.bubble.position.y = R + this.groundHeight + BUBBLE_HEIGHT + Math.sin(time * 3 + phase) * 0.05;
  }
}

/** Scratch vectors, so updating doesn't allocate every frame. */
interface Tmp {
  quat: Quaternion;
  prev: Vector3;
  next: Vector3;
  other: Vector3;
}

export interface CrowdView {
  /** Where the player stands. */
  player: Vector3;
  camera: Camera;
  /** Who the player is talking to. */
  talking: Npc | null;
  /** Speech bubble to show above someone, or null for everyday chatter. */
  markFor(npc: Npc): BubbleKind | null;
}

export class NpcCrowd {
  readonly npcs: Npc[] = [];
  private readonly bubbles: Record<BubbleKind, Texture> = {
    dots: bubbleTexture('dots'),
    quest: bubbleTexture('quest'),
    ready: bubbleTexture('ready'),
  };
  private readonly tmp: Tmp = {
    quat: new Quaternion(),
    prev: new Vector3(),
    next: new Vector3(),
    other: new Vector3(),
  };
  private readonly here = new Vector3();
  private readonly cameraPos = new Vector3();
  private readonly cameraDir = new Vector3();
  private readonly bubblePos = new Vector3();

  constructor(
    scene: Scene,
    map: WorldMap,
    definitions: NpcDefinition[],
    private readonly rand: Random,
    private readonly ground: Ground,
    private readonly rules: MovementRules,
    private readonly reduceMotion: boolean,
  ) {
    definitions.forEach((definition, i) => {
      const npc = new Npc(definition, HOMES[i % HOMES.length]!, rand);
      scene.add(npc.pivot);
      tagInteraction(npc.clickTarget, { kind: 'npc', index: this.npcs.length });
      map.addClickable(npc.clickTarget);
      this.npcs.push(npc);
    });
  }

  update(dt: number, time: number, view: CrowdView): void {
    const { camera, talking, player } = view;
    camera.getWorldPosition(this.cameraPos);
    camera.getWorldDirection(this.cameraDir);
    for (const npc of this.npcs) {
      npc.position(this.here);
      const fromPlayer = this.here.angleTo(player);
      this.showBubble(npc, view.markFor(npc), fromPlayer, talking);
      npc.walking = false;
      if (talking === npc || fromPlayer < 0.26) npc.turnToward(player, dt, 2);
      else if (!this.reduceMotion) npc.wander(dt, this.rand, this.rules, player, this.tmp);
      npc.animate(time, this.ground, this.here);
    }
  }

  /** "!" and "?" show from anywhere in view, everyday "..." only when you're nearby but not too close. */
  private showBubble(npc: Npc, mark: BubbleKind | null, fromPlayer: number, talking: Npc | null): void {
    npc.bubble.material.map = this.bubbles[mark ?? 'dots'];
    npc.bubble.getWorldPosition(this.bubblePos);
    const inView =
      this.bubblePos.distanceTo(this.cameraPos) > 4.5 &&
      this.bubblePos.clone().sub(this.cameraPos).dot(this.cameraDir) > 0;
    npc.bubble.visible =
      talking !== npc && inView && (mark ? fromPlayer > 0.18 : fromPlayer < 0.75 && fromPlayer > 0.2);
    const size = mark ? 0.8 : 0.62;
    npc.bubble.scale.set(size, size * 0.75, 1);
  }
}
