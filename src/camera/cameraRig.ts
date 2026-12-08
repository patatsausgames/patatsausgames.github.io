/**
 * The camera hangs behind and above the player on a rig that follows the player's pivot with a
 * little lag. The sun light rides along on the same rig, so shadows always fall the same way.
 * On load the camera swoops in from high up.
 */
import { DirectionalLight, Group, Matrix4, Object3D, PerspectiveCamera, Quaternion, type Scene, Vector3 } from 'three';
import { PLANET_RADIUS } from '../config';
import type { DebugParams } from '../platform/environment';
import { UP } from '../math/sphere';

const R = PLANET_RADIUS;
const INTRO_SECONDS = 2.4;
/** During a chat the camera swings this far to the side so both fries are in view. */
const CHAT_SWING = 0.85;

export class CameraRig {
  readonly camera = new PerspectiveCamera(50, 1, 0.1, 400);
  readonly rig = new Object3D();
  readonly sun = new DirectionalLight(0xfff1d6, 2.2);
  /** Holds sky things that should keep their place relative to the light (the sun and moon disc). */
  readonly lightSpace = new Group();

  private readonly start = new Vector3(0, R + 16, 22);
  private readonly final = new Vector3(0, R + 4.4, 7.6);
  private intro: number;
  private chatSwing = 0;
  /** While driving: how far the camera trails the car's turns (radians). */
  private yawLag = 0;
  private lastYaw = 0;
  private readonly goal = new Quaternion();
  private readonly swing = new Quaternion();
  private readonly lag = new Quaternion();
  private readonly skyTurn = new Quaternion();
  private readonly lookMatrix = new Matrix4();

  constructor(
    scene: Scene,
    private readonly debug: DebugParams,
    reduceMotion: boolean,
  ) {
    scene.add(this.rig, this.lightSpace);
    this.rig.add(this.camera);
    this.intro = debug.shot ?? (reduceMotion ? 1 : 0);
    this.camera.position.copy(reduceMotion ? this.final : this.start);
    this.camera.rotation.x = -0.34;

    const sun = this.sun;
    sun.position.set(7, R + 14, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
    sun.shadow.bias = -0.002;
    sun.shadow.normalBias = 0.07;
    const sunTarget = new Object3D();
    sunTarget.position.set(0, R, 0);
    this.rig.add(sun, sunTarget);
    sun.target = sunTarget;
  }

  /** Close-up framing; on tall phone screens a bit further back and tilted down, so the fry sits above the info card. */
  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    const tall = width < height;
    this.final.set(0, R + (tall ? 5.6 : 4.4), tall ? 10 : 7.6);
    this.camera.rotation.x = tall ? -0.44 : -0.34;
    this.camera.updateProjectionMatrix();
  }

  /** Widen the view a touch at speed (0..1), for a sense of going fast; kept small and slow so it doesn't pump. */
  setSpeedFeel(pace: number, dt: number): void {
    const fov = 50 + pace * 2.5;
    if (Math.abs(fov - this.camera.fov) < 0.01) return;
    this.camera.fov += (fov - this.camera.fov) * (1 - Math.pow(0.3, dt));
    this.camera.updateProjectionMatrix();
  }

  /** Jump straight to the player's pivot (no lag). */
  snapTo(pivot: Quaternion): void {
    this.rig.quaternion.copy(pivot);
  }

  /** Swoop in (unless frozen for a screenshot) and apply a free debug camera if asked for. */
  updateIntro(dt: number): void {
    if (this.intro < 1 && this.debug.shot === null) this.intro = Math.min(1, this.intro + dt / INTRO_SECONDS);
    const e = 1 - Math.pow(1 - this.intro, 3);
    this.camera.position.lerpVectors(this.start, this.final, e);
    const cam = this.debug.cam;
    if (cam) {
      this.camera.position.set(cam[0], cam[1], cam[2]);
      this.lookMatrix.lookAt(this.camera.position, new Vector3(cam[3], cam[4], cam[5]), UP);
      this.camera.quaternion.setFromRotationMatrix(this.lookMatrix);
    }
  }

  /**
   * Follow the player's pivot, swinging aside during a chat. `cameraYaw` is how far the player turned
   * the camera. `driving` is the car's slide angle while in the Patatbak, or null on foot.
   */
  follow(dt: number, pivot: Quaternion, chatting: boolean, cameraYaw: number, driving: number | null = null): void {
    this.chatSwing += ((chatting ? CHAT_SWING : 0) - this.chatSwing) * (1 - Math.pow(0.05, dt));

    // in the car, the camera doesn't whip round with every steer and drift: it soaks up the turn and
    // eases after it, settling to look along where the car is really going (in a drift, not where it points)
    const turned = cameraYaw - this.lastYaw;
    this.lastYaw = cameraYaw;
    if (driving !== null) this.yawLag = Math.max(-0.4, Math.min(0.4, this.yawLag - turned));
    const settle = driving !== null ? driving * 0.5 : 0;
    this.yawLag += (settle - this.yawLag) * (1 - Math.pow(driving !== null ? 0.025 : 0.0005, dt));

    this.goal.copy(pivot).multiply(this.swing.setFromAxisAngle(UP, this.chatSwing + this.yawLag));
    // a car is fast: keep up with where it is more closely than with a walking fry
    this.rig.quaternion.slerp(this.goal, 1 - Math.pow(driving !== null ? 0.00005 : 0.002, dt));

    // the rig lags the pivot a little; compensate so the sun doesn't wobble while turning
    this.lag.copy(this.rig.quaternion).invert().multiply(pivot);
    const lagAngle = 2 * Math.atan2(this.lag.y, this.lag.w);
    this.camera.getWorldPosition(this.lightSpace.position);
    this.lightSpace.quaternion
      .copy(this.rig.quaternion)
      .multiply(this.skyTurn.setFromAxisAngle(UP, -cameraYaw + lagAngle));
  }
}
