/**
 * The player's fry. A pivot at the planet's centre carries it around: rotating the pivot walks the
 * fry over the surface. The camera keeps its own heading; the fry turns to face where it walks.
 */
import { CircleGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
import { GRAVITY, JUMP_VELOCITY, PLANET_RADIUS, TURN_SPEED, WALK_SPEED } from '../config';
import { bearingFrom, DEG, sph, UP, upOf, wrapAngle } from '../math/sphere';
import type { NavGraph } from '../nav/navGraph';
import type { Ground } from '../world/ground';
import { tagInteraction } from '../world/interactions';
import { WATER_LEVEL } from '../world/terrain';
import { fryModel } from './fryModel';
import type { MovementRules, PlayerFooting } from './movementRules';
import type { WalkTarget } from './walkTarget';

const R = PLANET_RADIUS;

/** Held keys, relative to the screen: x = left(+)/right(-), z = forward(+)/back(-), orbit = Q(+)/E(-). */
export interface MoveIntent {
  x: number;
  z: number;
  orbit: number;
}

/** Things the player needs to know about the rest of the world each frame. */
export interface PlayerSurroundings {
  /** Current position of a local fry (for walking up to them). */
  npcPosition(index: number, out: Vector3): Vector3;
  /** Position of the fry we're chatting with, to face them. */
  chatPartner: Vector3 | null;
}

/** Sideways tries when something is in the way, radians. */
const SLIDE_OFFSETS = [0, 0.6, -0.6, 1.2, -1.2];
/** Falling off something this much higher means falling, not stepping down. */
const STEP_DOWN = 0.35;
/** Route points count as passed this close (radians): loosely in the open, exactly on bridges and stones. */
const LOOSE_PASS = 0.07;
const PRECISE_PASS = 0.02;
/** In the air this close above the stone we're jumping to, stop moving and drop onto it. */
const HOVER_STOP = 0.012;

export class Player implements PlayerFooting {
  /** Rotating this moves the fry over the planet. */
  readonly pivot = new Object3D();
  /** Turns to face the walking direction. */
  readonly avatar = new Group();
  readonly body: Group;
  private readonly shadow: Mesh;

  /** Heading relative to the camera frame (0 = away from the camera). */
  face = 0;
  /** Total camera swing so far; the sun and moon use it to stay put. */
  cameraYaw = 0;
  /** Height above the base radius, vertical speed and whether we stand on something. */
  height = 0;
  private velocityY = 0;
  grounded = true;
  jumping = false;
  walking = false;
  target: WalkTarget | null = null;
  /** Where we last stood on dry land, for when we fall in the river. */
  private readonly lastSafe = new Quaternion();
  private safeTimer = 0;
  private stuck = 0;
  /** Called after falling in the water and being put back on the bank. */
  onSplash: () => void = () => {};

  private readonly tmp = {
    quat: new Quaternion(),
    prev: new Vector3(),
    next: new Vector3(),
    other: new Vector3(),
    up: new Vector3(),
  };

  constructor(
    private readonly nav: NavGraph,
    private readonly rules: MovementRules,
    private readonly ground: Ground,
  ) {
    this.body = fryModel();
    this.avatar.add(this.body);
    this.avatar.position.set(0, R, 0);
    tagInteraction(this.avatar, { kind: 'player' });
    this.pivot.add(this.avatar);

    this.shadow = new Mesh(
      new CircleGeometry(0.42, 16),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.set(0, R + 0.03, 0);
    this.pivot.add(this.shadow);
  }

  position(out = new Vector3()): Vector3 {
    return upOf(this.pivot.quaternion, out);
  }

  /** Drop the fry somewhere, facing `headingDeg` (used for screenshots). */
  placeAt(latDeg: number, lonDeg: number, headingDeg: number): void {
    this.pivot.quaternion
      .setFromUnitVectors(UP, sph(latDeg, lonDeg))
      .multiply(new Quaternion().setFromAxisAngle(UP, headingDeg * DEG));
  }

  walkTo(dir: Vector3, stop = 0.02): void {
    this.target = { dir, stop };
  }

  walkToNpc(index: number, at: Vector3): void {
    this.target = { npc: index, dir: at, stop: 0.2 };
  }

  jump(): void {
    if (!this.grounded) return;
    this.velocityY = JUMP_VELOCITY;
    this.grounded = false;
    this.jumping = true;
  }

  /** Swing the camera around the fry. The fry keeps facing the same way in the world. */
  yawCamera(rotation: number): void {
    this.pivot.rotateY(rotation);
    this.cameraYaw += rotation;
    this.face = wrapAngle(this.face - rotation);
  }

  /** Walk: from held keys if any, otherwise along the route to the target. */
  move(dt: number, intent: MoveIntent, around: PlayerSurroundings): void {
    if (intent.orbit) this.yawCamera(intent.orbit * TURN_SPEED * 0.8 * dt);
    let heading: number | null = null;
    let speed = 0;
    let following = false;
    if (intent.x || intent.z) {
      this.target = null;
      heading = Math.atan2(intent.x, intent.z);
      speed = 1;
    }
    let hopAhead = false;
    if (this.target) {
      const step = this.followRoute(dt, around);
      if (step) {
        heading = step.heading;
        speed = step.speed;
        hopAhead = step.hop;
        following = true;
      }
    }

    // face the walking direction (or the fry you're chatting with)
    const faceGoal =
      heading ?? (around.chatPartner ? bearingFrom(this.pivot.quaternion, around.chatPartner).heading : null);
    if (faceGoal !== null)
      this.face = wrapAngle(this.face + wrapAngle(faceGoal - this.face) * (1 - Math.pow(0.0001, dt)));
    this.avatar.rotation.y = this.face;

    this.walking = false;
    if (heading === null) return;
    // turn on the spot first when the new direction is far behind
    if (Math.abs(wrapAngle(heading - this.face)) > 1.6) speed *= 0.25;
    // on a walk-to route the camera drifts lazily behind the fry, never snapping round
    if (following && Math.abs(heading) < 2.2) this.yawCamera(Math.max(-1, Math.min(1, heading)) * 0.9 * dt);
    this.stepToward(heading, (-speed * WALK_SPEED * dt) / R, dt, hopAhead);
  }

  /**
   * Next heading and speed along the planned route (and whether the next point needs a jump),
   * or null when we've arrived.
   */
  private followRoute(dt: number, around: PlayerSurroundings): { heading: number; speed: number; hop: boolean } | null {
    const target = this.target!;
    if (target.npc !== undefined) {
      target.dir = around.npcPosition(target.npc, target.dir);
      target.replan = (target.replan ?? 0) - dt;
      if (target.replan <= 0) {
        target.route = this.nav.findRoute(this.position(), target.dir);
        target.replan = 1;
      }
    }
    target.route ??= this.nav.findRoute(this.position(), target.dir);
    const route = target.route;
    // intermediate points are passed loosely, except on bridges and stones (and only after landing)
    while (route.length > 1) {
      const point = route[0]!;
      const passAt = point.precise ? PRECISE_PASS : LOOSE_PASS;
      if (bearingFrom(this.pivot.quaternion, point.dir).distance > passAt || (point.hop && !this.grounded)) break;
      route.shift();
    }
    const next = route[0]!;
    const isLast = route.length <= 1;
    const { heading, distance } = bearingFrom(this.pivot.quaternion, isLast ? target.dir : next.dir);
    if (isLast && distance < target.stop) {
      this.target = null;
      return null;
    }
    // in the air above the stone we're aiming for: stop and drop onto it
    if (next.hop && !this.grounded && distance < HOVER_STOP) return { heading, speed: 0, hop: true };
    return { heading, speed: isLast ? Math.min(1, distance * R * 1.5 + 0.25) : 1, hop: next.hop };
  }

  /**
   * Try to step in direction `heading`; slide around things in the way. With `hopAhead`, water
   * straight ahead means jump (to the next stepping stone) instead of sliding along the bank.
   */
  private stepToward(heading: number, step: number, dt: number, hopAhead: boolean): void {
    const { quat, prev, next, other } = this.tmp;
    this.position(prev);
    quat.copy(this.pivot.quaternion);
    let moved = false;
    for (const offset of SLIDE_OFFSETS) {
      const angle = heading + offset;
      this.pivot.quaternion.copy(quat);
      this.pivot.rotateY(angle);
      this.pivot.rotateX(offset ? step * 0.8 : step);
      this.pivot.rotateY(-angle);
      this.position(next);
      if (!this.rules.blocksPlayer(prev, next, this, other)) {
        moved = true;
        break;
      }
      if (offset === 0 && hopAhead && this.grounded) {
        this.jump(); // airborne, the water no longer blocks this step
        moved = !this.rules.blocksPlayer(prev, next, this, other);
        if (moved) break;
      }
    }
    if (moved) {
      this.walking = true;
      this.stuck = 0;
      return;
    }
    this.pivot.quaternion.copy(quat);
    this.stuck += dt;
    // blocked anyway (a fry in the way?): plan again once, give up only after a while
    if (this.target && this.stuck > 0.5 && !this.target.retried) {
      this.target.route = this.nav.findRoute(this.position(), this.target.dir);
      this.target.retried = true;
      this.stuck = 0;
    } else if (this.stuck > 1.5) {
      this.target = null;
    }
  }

  /** Gravity, landing, walking off edges, falling in the river. */
  updatePhysics(dt: number): void {
    const up = this.position(this.tmp.up);
    const floor = this.ground.heightAt(up, this.height);
    if (this.grounded) {
      if (floor < this.height - STEP_DOWN) {
        this.grounded = false;
        this.velocityY = 0;
      } else {
        this.height = floor;
      }
    }
    if (!this.grounded) {
      this.velocityY -= GRAVITY * dt;
      this.height += this.velocityY * dt;
      if (this.height <= floor) {
        this.height = floor;
        this.velocityY = 0;
        this.grounded = true;
        this.jumping = false;
        if (this.ground.isWater(up) && !this.ground.platformAt(up)) this.splash();
      }
    }
    if (this.grounded && !this.ground.isWater(up)) {
      this.safeTimer -= dt;
      if (this.safeTimer <= 0) {
        this.lastSafe.copy(this.pivot.quaternion);
        this.safeTimer = 0.25;
      }
    }
    this.avatar.position.y = R + this.height;
    const under = Math.max(this.ground.heightAt(up, this.height), WATER_LEVEL);
    this.shadow.position.y = R + under + 0.03;
    this.shadow.scale.setScalar(Math.max(0.4, 1 - (this.height - under) * 0.35));
  }

  /** Fries don't swim: back to the last dry spot. */
  private splash(): void {
    this.pivot.quaternion.copy(this.lastSafe);
    this.height = this.ground.heightAt(this.position(this.tmp.up), 5);
    this.velocityY = 0;
    this.grounded = true;
    this.jumping = false;
    this.target = null;
    this.onSplash();
  }

  /** Waddle while walking, breathe while standing. */
  animate(time: number): void {
    const w = this.walking ? 1 : 0;
    this.body.position.y = w * Math.abs(Math.sin(time * 11)) * 0.12 + (1 - w) * Math.sin(time * 2) * 0.02;
    this.body.rotation.z = w * Math.sin(time * 11) * 0.12;
  }

  /** The quaternion to restore the camera to after a splash. */
  get safeOrientation(): Quaternion {
    return this.lastSafe;
  }
}
