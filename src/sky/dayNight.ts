/** Applies the time of day to the lights, materials, stars, the sun/moon disc and the page's sky gradient. */
import {
  CircleGeometry,
  Color,
  type DirectionalLight,
  Float32BufferAttribute,
  BufferGeometry,
  Group,
  type HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Points,
  PointsMaterial,
} from 'three';
import type { Random } from '../math/random';
import { glow } from '../render/materials';
import { cloudMaterial } from './clouds';
import { bracket, hourOf, orbPosition, skyKeyframes, sunTimes } from './dayCycle';

const STAR_DISTANCE = 190;
const ORB_DISTANCE = 175;
const REFRESH_MS = 20000;

export interface DayNightLights {
  sun: DirectionalLight;
  ambient: HemisphereLight;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class DayNight {
  private readonly stars: PointsMaterial;
  /** The sun or moon disc, hung in a camera-locked group so it matches the light direction. */
  private readonly orb = new Group();
  private readonly orbDisc = new MeshBasicMaterial({ color: 0xffe3a3, fog: false });
  private readonly orbGlow = new MeshBasicMaterial({
    color: 0xffd28a,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  private readonly discMesh: Mesh;
  private readonly glowMesh: Mesh;
  private isNight = false;
  private readonly tmpA = new Color();
  private readonly tmpB = new Color();

  constructor(
    starDome: Object3D,
    orbHolder: Object3D,
    rand: Random,
    private readonly lights: DayNightLights,
    private readonly hourOverride: number | null,
  ) {
    const points: number[] = [];
    for (let i = 0; i < 500; i++) {
      const az = rand() * Math.PI * 2;
      const el = Math.asin(rand() * 2 - 1);
      points.push(
        Math.sin(az) * Math.cos(el) * STAR_DISTANCE,
        Math.sin(el) * STAR_DISTANCE,
        -Math.cos(az) * Math.cos(el) * STAR_DISTANCE,
      );
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    this.stars = new PointsMaterial({
      color: 0xfff8e8,
      size: 2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    starDome.add(new Points(geometry, this.stars));

    this.discMesh = new Mesh(new CircleGeometry(7, 32), this.orbDisc);
    this.glowMesh = new Mesh(new CircleGeometry(14, 32), this.orbGlow);
    this.glowMesh.position.z = -0.5;
    this.orb.add(this.glowMesh, this.discMesh);
    orbHolder.add(this.orb);
  }

  /** Apply the current time now, and again every 20 seconds. */
  start(): void {
    this.update();
    setInterval(() => this.update(), REFRESH_MS);
  }

  update(now = new Date()): void {
    const hour = hourOf(now, this.hourOverride);
    const times = sunTimes(now);
    const { from: a, to: b, t } = bracket(hour, skyKeyframes(times));

    const root = document.documentElement.style;
    root.setProperty('--sky-top', this.tmpA.set(a.top).lerp(this.tmpB.set(b.top), t).getStyle());
    root.setProperty('--sky-mid', this.tmpA.set(a.middle).lerp(this.tmpB.set(b.middle), t).getStyle());
    root.setProperty('--sky-bottom', this.tmpA.set(a.horizon).lerp(this.tmpB.set(b.horizon), t).getStyle());

    const { sun, ambient } = this.lights;
    sun.color.set(a.sunColor).lerp(this.tmpB.set(b.sunColor), t);
    sun.intensity = mix(a.sunStrength, b.sunStrength, t);
    ambient.color.set(a.ambientColor).lerp(this.tmpB.set(b.ambientColor), t);
    ambient.intensity = mix(a.ambientStrength, b.ambientStrength, t);
    const night = mix(a.night, b.night, t);
    const warm = mix(a.warm, b.warm, t);

    this.stars.opacity = Math.max(0, (night - 0.3) / 0.7);
    glow.lantern.emissiveIntensity = 0.5 + night * 2.2;
    glow.window.emissiveIntensity = Math.max(0, night - 0.2) * 1.4;
    glow.pool.opacity = Math.max(0, night - 0.25) * 0.45;
    cloudMaterial.color
      .set(0xffffff)
      .lerp(this.tmpB.set(0xffc2a8), warm * 0.7)
      .lerp(this.tmpB.set(0x55618f), night * 0.75);
    cloudMaterial.opacity = 0.92 - night * 0.35;

    const { day, elevation: el, azimuth: az } = orbPosition(hour, times);
    this.orb.position.set(
      Math.sin(az) * Math.cos(el) * ORB_DISTANCE,
      Math.sin(el) * ORB_DISTANCE,
      -Math.cos(az) * Math.cos(el) * ORB_DISTANCE,
    );
    this.orb.lookAt(0, 0, 0);
    this.orbDisc.color.set(day ? (warm > 0.5 ? 0xffb36b : 0xfff1c4) : 0xf3f1e6);
    this.orbGlow.color.set(day ? (warm > 0.5 ? 0xff9a5c : 0xffe7a8) : 0xc9d4ff);
    this.discMesh.scale.setScalar(day ? 1 : 0.6);
    this.glowMesh.scale.setScalar(day ? 1 + warm * 0.6 : 0.7);

    if (night > 0.35 !== this.isNight) {
      this.isNight = night > 0.35;
      document.body.classList.toggle('is-night', this.isNight);
    }
  }
}
