/**
 * The Patatbak: your reward for finding all seven golden fries. A fry-tray car with a bit of
 * arcade drift: the car points one way, but its momentum only follows slowly when the tyres
 * lose grip (full lock at speed, or holding the handbrake).
 */
import { Object3D, Quaternion, type Scene, Vector3 } from 'three';
import type { Body, MovementRules } from '../actors/movementRules';
import type { Player } from '../actors/player';
import { PLANET_RADIUS } from '../config';
import { sph, upOf, wrapAngle } from '../math/sphere';
import { addOutlines } from '../render/outlines';
import type { Ground } from '../world/ground';
import { tagInteraction } from '../world/interactions';
import type { WorldMap } from '../world/worldMap';
import { patatbakModel, type PatatbakModel } from './patatbakModel';
import type { TyreSmoke } from './tyreSmoke';

const R = PLANET_RADIUS;

/** Driving controls: throttle and steer in -1..1 (steer + is left), handbrake (drift) held. */
export interface DriveInput {
  throttle: number;
  steer: number;
  handbrake: boolean;
}

/** Tuning, in world units, radians and seconds. Top speed is for the grass; the asphalt is faster. */
const TOP_SPEED = 6.5;
const ROAD_TOP_SPEED = 8.5;
const REVERSE_SPEED = 2.5;
const ACCELERATION = 5;
const BRAKING = 9;
const COASTING_DRAG = 1.5;
const STEER_RATE = 2.4;
/** How fast the momentum lines up with the car again: high is grippy, low is a slide. */
const GRIP = 9;
const HANDBRAKE_GRIP = 1.2;
/** A drift never slides further sideways than this (radians), so it can't spin you round. */
const MAX_DRIFT_ANGLE = 0.85;
/** Drift at least this long (seconds) for a boost when you let go; longer drifts boost more, up to the cap. */
const BOOST_AFTER = 0.5;
const BOOST_MAX = 2.5;
const SLIDE_GRIP = 3;
/** Bumping into something at an angle: try glancing off at these angles (radians) before stopping. */
const GLANCE = [0.3, 0.65, 1.05, 1.4];
/** Get in when this close (radians). */
const BOARDING_DISTANCE = 0.14;

/** Places to park the car on the first visit, near the start (the first free one wins). */
const PARKING_SPOTS = [sph(80, 40), sph(80, 320), sph(78, 100), sph(76, 250)];

export class Patatbak implements Body {
  /** Carries the car around the planet, like the player's pivot. */
  readonly pivot = new Object3D();
  readonly radius = 0.1;
  unlocked = false;
  driving = false;
  /** Walking to the car to get in. */
  private boarding = false;
  private readonly model: PatatbakModel;
  private speed = 0;
  /** Direction of travel relative to where the car points (radians, + = sliding to the left). */
  private slip = 0;
  private steer = 0;
  private smokeTimer = 0;
  /** How long the current drift has lasted (seconds). */
  private drifting = 0;
  private readonly roads: WorldMap['roads'];
  private readonly tmp = {
    quat: new Quaternion(),
    prev: new Vector3(),
    next: new Vector3(),
    other: new Vector3(),
    world: new Vector3(),
  };

  constructor(
    scene: Scene,
    map: WorldMap,
    private readonly rules: MovementRules,
    private readonly ground: Ground,
    private readonly smoke: TyreSmoke,
  ) {
    this.roads = map.roads;
    this.model = patatbakModel();
    // small enough to squeeze between the trees, big enough for the fry at the wheel
    this.model.root.scale.setScalar(0.95);
    this.model.root.position.y = R;
    this.pivot.add(this.model.root);
    addOutlines(this.model.root);
    tagInteraction(this.model.root, { kind: 'vehicle' });
    map.addClickable(this.model.root);
    const spot = PARKING_SPOTS.find((d) => map.isFree(d, 0.12)) ?? PARKING_SPOTS[0]!;
    this.pivot.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), spot);
    this.pivot.visible = false;
    scene.add(this.pivot);
  }

  position(out = new Vector3()): Vector3 {
    return upOf(this.pivot.quaternion, out);
  }

  /** Show the parked car. */
  unlock(): void {
    this.unlocked = true;
    this.pivot.visible = true;
  }

  /** Near enough to hop in? */
  isWithinReach(player: Player): boolean {
    return player.position(this.tmp.prev).angleTo(this.position(this.tmp.next)) < BOARDING_DISTANCE;
  }

  /** Walk over to the car; `update` gets in on arrival. */
  walkOver(player: Player): void {
    this.boarding = true;
    player.walkTo(this.position(), BOARDING_DISTANCE * 0.6);
  }

  enter(player: Player): void {
    this.driving = true;
    this.boarding = false;
    this.speed = 0;
    this.slip = 0;
    player.target = null;
    player.pivot.quaternion.copy(this.pivot.quaternion);
    player.face = 0;
    player.avatar.visible = false;
    this.model.driver.visible = true;
  }

  /** Park where we are and step out to the side. */
  exit(player: Player): void {
    this.driving = false;
    this.speed = 0;
    this.pivot.quaternion.copy(player.pivot.quaternion);
    player.avatar.visible = true;
    this.model.driver.visible = false;
    player.face = Math.PI / 2;
    const { quat, prev, next, other } = this.tmp;
    quat.copy(player.pivot.quaternion);
    for (const side of [1, -1]) {
      player.pivot.quaternion.copy(quat);
      player.pivot.rotateY(side * (Math.PI / 2));
      player.pivot.rotateX(-0.13);
      player.pivot.rotateY(-side * (Math.PI / 2));
      player.position(next);
      this.position(prev);
      if (!this.rules.blocksPlayer(prev, next, player, other)) return;
    }
    player.pivot.quaternion.copy(quat); // no room: stay put next to it
  }

  /** While boarding: get in once there (or give up when the player walks off elsewhere). */
  updateBoarding(player: Player): void {
    if (!this.boarding) return;
    if (this.isWithinReach(player)) this.enter(player);
    else if (!player.target) this.boarding = false;
  }

  /** A little hop (Space or the Drift button), like a kart starting a drift. Long enough at speed to clear the river. */
  hop(player: Player): void {
    player.jump();
  }

  /** Stand still (after a splash). */
  stop(): void {
    this.speed = 0;
    this.slip = 0;
  }

  /** Drive the player's pivot. */
  drive(dt: number, input: DriveInput, player: Player): void {
    // throttle, brake and reverse; the asphalt is faster, and leaving it the grass slows you down gently
    const before = this.speed;
    const top = this.roads.isOnRoad(player.position(this.tmp.world)) ? ROAD_TOP_SPEED : TOP_SPEED;
    if (input.throttle > 0) {
      if (this.speed < 0) this.speed += BRAKING * dt;
      else if (this.speed < top) this.speed = Math.min(top, this.speed + ACCELERATION * dt);
    } else if (input.throttle < 0) this.speed -= (this.speed > 0 ? BRAKING : ACCELERATION * 0.6) * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), COASTING_DRAG * dt);
    if (this.speed > top) this.speed -= (this.speed - top) * 1.5 * dt;
    this.speed = Math.min(ROAD_TOP_SPEED + BOOST_MAX, Math.max(-REVERSE_SPEED, this.speed));

    // steering turns the car; the momentum follows as the tyres grip
    // buttons and keys are all-or-nothing, so steering eases in, and turns less sharply the faster you go
    this.steer += (input.steer - this.steer) * (1 - Math.pow(0.02, dt));
    const fast = Math.min(1, Math.abs(this.speed) / ROAD_TOP_SPEED);
    const pace = Math.min(1, Math.abs(this.speed) / 3) * (1 - 0.35 * fast) * Math.sign(this.speed);
    const yaw = this.steer * STEER_RATE * pace * (input.handbrake ? 1.2 : 1) * dt;
    player.yawCamera(yaw);
    player.face = 0;
    const cornering = Math.min(1, Math.max(0, (Math.abs(this.steer) * Math.abs(this.speed)) / TOP_SPEED - 0.6) / 0.4);
    const grip = input.handbrake ? HANDBRAKE_GRIP : GRIP - (GRIP - SLIDE_GRIP) * cornering;
    this.slip = wrapAngle(this.slip - yaw) * Math.exp(-grip * dt);
    if (input.handbrake) {
      this.slip = Math.max(-MAX_DRIFT_ANGLE, Math.min(MAX_DRIFT_ANGLE, this.slip));
      this.speed *= 1 - 0.25 * dt;
    }
    this.speed *= 1 - 0.5 * Math.abs(Math.sin(this.slip)) * dt; // sliding scrubs speed
    this.driftBoost(dt, input.handbrake);

    this.move(dt, player);
    this.animate(dt, (this.speed - before) / Math.max(dt, 1e-3));
  }

  /** Time a proper drift (sideways, at speed); letting go after one gives a little burst of speed. */
  private driftBoost(dt: number, handbrake: boolean): void {
    if (handbrake && Math.abs(this.slip) > 0.2 && this.speed > 3) {
      this.drifting += dt;
      return;
    }
    if (!handbrake && this.drifting > BOOST_AFTER) {
      this.speed = Math.min(ROAD_TOP_SPEED + BOOST_MAX, this.speed + 1.2 + Math.min(this.drifting, 2) * 0.6);
      this.puffSmoke(6);
    }
    if (!handbrake) this.drifting = 0;
  }

  private move(dt: number, player: Player): void {
    const { quat, prev } = this.tmp;
    player.position(prev);
    quat.copy(player.pivot.quaternion);
    const step = this.speed * dt;
    if (!this.tryStep(player, this.slip, step)) this.glance(dt, player, step);
    player.walking = Math.abs(this.speed) > 0.2;
  }

  /**
   * Something's in the way: slide along it instead of stopping dead. Try moving off at a growing
   * angle (toward where you're steering first); the steeper the angle, the more speed it costs,
   * and the car turns a little to follow the wall. Only a head-on hit bounces back.
   */
  private glance(dt: number, player: Player, step: number): void {
    const sides = this.steer >= 0 ? [1, -1] : [-1, 1];
    for (const angle of GLANCE) {
      for (const side of sides) {
        if (!this.tryStep(player, this.slip + side * angle, step * Math.cos(angle))) continue;
        this.slip = wrapAngle(this.slip + side * angle * 0.5);
        this.speed *= Math.max(0, 1 - (1 - Math.cos(angle)) * 8 * dt);
        player.yawCamera(side * angle * 1.5 * dt * Math.sign(this.speed));
        return;
      }
    }
    this.speed *= -0.25;
    this.slip *= 0.3;
  }

  /** Move the player's pivot `distance` along the direction `angle` (relative to the car); undo it if blocked. */
  private tryStep(player: Player, angle: number, distance: number): boolean {
    const { quat, prev, next, other } = this.tmp;
    player.pivot.quaternion.copy(quat);
    player.pivot.rotateY(angle);
    player.pivot.rotateX(-distance / R);
    player.pivot.rotateY(-angle);
    player.position(next);
    if (!this.rules.blocksPlayer(prev, next, player, other)) return true;
    player.pivot.quaternion.copy(quat);
    return false;
  }

  /** Follow the player while driving: lean into slides, steer and spin the wheels, puff smoke. */
  private animate(dt: number, acceleration: number): void {
    const m = this.model;
    const fast = Math.min(1, Math.abs(this.speed) / 4);
    m.body.rotation.z += (this.slip * 0.35 * fast - m.body.rotation.z) * (1 - Math.pow(0.001, dt));
    m.body.rotation.x +=
      (Math.max(-0.08, Math.min(0.08, acceleration * 0.012)) - m.body.rotation.x) * (1 - Math.pow(0.01, dt));
    for (const w of m.frontWheels) w.rotation.y = this.steer * 0.45;
    for (const w of m.wheels) w.rotation.x -= (this.speed * dt) / 0.2;

    this.smokeTimer -= dt;
    if (Math.abs(this.slip) > 0.22 && Math.abs(this.speed) > 2 && this.smokeTimer <= 0) {
      this.smokeTimer = 0.04;
      this.puffSmoke(1);
    }
  }

  private puffSmoke(times: number): void {
    const m = this.model;
    for (let i = 0; i < times; i++)
      for (const [x, y, z] of m.rearWheelSpots)
        this.smoke.emit(m.root.localToWorld(this.tmp.world.set(x, y + i * 0.05, z)));
  }

  /** Keep the car under the player while driving; sit on the ground either way. */
  follow(player: Player): void {
    if (this.driving) this.pivot.quaternion.copy(player.pivot.quaternion);
    this.model.root.position.y =
      R + (this.driving ? player.height : this.ground.heightAt(this.position(this.tmp.world)));
  }

  /** Which way the car is actually moving, relative to where it points (radians, + = sliding left). */
  get slide(): number {
    return this.slip;
  }

  /** How fast we're going, 0..1, for the HUD. */
  get pace(): number {
    return Math.min(1, Math.abs(this.speed) / ROAD_TOP_SPEED);
  }
}
