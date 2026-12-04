/**
 * Clouds and far-away planets. The sky is fixed to the world and only travels along with the
 * camera's position, so walking around the planet brings new clouds and planets over the horizon.
 */
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  type Object3D,
  Quaternion,
  RingGeometry,
  type Scene,
  Vector3,
} from 'three';
import { COLORS } from '../config';
import type { Random } from '../math/random';
import { sphereSpread, UP } from '../math/sphere';
import { paint, toon } from '../render/materials';
import { addOutlines } from '../render/outlines';
import { cloudModel } from './clouds';

type PlanetExtra = 'trees' | 'ring' | 'moon' | 'houses';

interface FarPlanet {
  group: Group;
  spin: number;
  moon: Group | null;
}

const PALETTE: [number, number][] = [
  [0xf4bccb, 0xeaa0b4],
  [0xf2d06b, 0xe8c25a],
  [0x9fc0ea, 0x86ade0],
  [0xb9d39a, 0xa5c584],
  [0xd9c8f0, 0xc7b2e8],
  [0xf5d2b0, 0xeec09a],
];
const EXTRAS: PlanetExtra[] = [
  'trees',
  'ring',
  'moon',
  'houses',
  'ring',
  'moon',
  'trees',
  'houses',
  'ring',
  'moon',
  'trees',
  'ring',
  'houses',
  'moon',
  'trees',
  'ring',
  'moon',
  'houses',
];

export class SkyScenery {
  /** Follows the camera's position, but not its rotation. */
  readonly dome = new Group();
  private readonly clouds = new Group();
  private readonly planets: FarPlanet[] = [];
  private readonly cameraUp = new Vector3();
  private readonly cameraQuat = new Quaternion();

  constructor(scene: Scene, rand: Random) {
    scene.add(this.dome);
    this.dome.add(this.clouds);

    const planetDirs = sphereSpread(EXTRAS.length, 0.6, rand);
    const planetDefs = EXTRAS.map((extra, i) => ({
      position: planetDirs[i]!.multiplyScalar(150 + rand() * 50),
      radius: 2.6 + rand() * 3,
      colors: PALETTE[i % PALETTE.length]!,
      extra,
    }));
    for (const d of sphereSpread(72, 0.5, rand)) {
      const cloud = cloudModel(3.2 + rand() * 3.5, rand);
      cloud.position.copy(d).multiplyScalar(55 + rand() * 70);
      this.clouds.add(cloud);
    }
    for (const def of planetDefs) {
      const planet = this.farPlanet(def.radius, def.colors, def.extra, rand);
      planet.group.position.copy(def.position);
      this.dome.add(planet.group);
      this.planets.push(planet);
    }
    // far away, so much thicker outlines to read at the same width
    addOutlines(this.dome, 0.45);
  }

  private farPlanet(r: number, [a, b]: [number, number], extra: PlanetExtra, rand: Random): FarPlanet {
    const group = new Group();
    const geometry = new IcosahedronGeometry(r, 1);
    const colors = new Float32Array(geometry.attributes.position!.count * 3);
    const color = new Color();
    for (let i = 0; i < colors.length; i += 9) {
      color.setHex(rand() < 0.6 ? a : b);
      for (let k = 0; k < 3; k++) color.toArray(colors, i + k * 3);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    group.add(new Mesh(geometry, toon({ vertexColors: true, emissive: a, emissiveIntensity: 0.45 })));

    let moon: Group | null = null;
    if (extra === 'ring') {
      const ring = new Mesh(
        new RingGeometry(r * 1.35, r * 1.75, 40),
        toon({
          color: 0xf6f7fb,
          side: DoubleSide,
          transparent: true,
          opacity: 0.6,
          emissive: 0xf6f7fb,
          emissiveIntensity: 0.4,
        }),
      );
      ring.rotation.set(Math.PI / 2.4, 0.3, 0);
      group.add(ring);
    }
    if (extra === 'moon') {
      moon = new Group();
      const body = new Mesh(
        new IcosahedronGeometry(r * 0.28, 0),
        paint(0xf6f7fb, { emissive: 0xffffff, emissiveIntensity: 0.15 }),
      );
      body.position.set(r * 1.9, 0, 0);
      moon.add(body);
      moon.rotation.z = 0.4;
      group.add(moon);
    }
    if (extra === 'trees' || extra === 'houses') {
      for (let i = 0; i < 7; i++) {
        const x = rand() * 2 - 1;
        const y = rand() * 2 - 1;
        const z = rand() * 2 - 1;
        const d = new Vector3(x, y, z).normalize();
        const bit =
          extra === 'trees'
            ? new Mesh(new ConeGeometry(r * 0.12, r * 0.35, 5), paint(COLORS.pine))
            : new Mesh(new BoxGeometry(r * 0.18, r * 0.22, r * 0.18), paint(i % 2 ? COLORS.brick : COLORS.porcelain));
        bit.position.copy(d).multiplyScalar(r * 1.02);
        bit.quaternion.setFromUnitVectors(UP, d);
        bit.translateY(r * 0.1);
        group.add(bit);
      }
    }
    group.rotation.set(rand() * 3, rand() * 3, 0);
    return { group, spin: (rand() - 0.5) * 0.08, moon };
  }

  /** Keep the sky centred on the camera and turn the clouds to face it, upright for its point of view. */
  follow(camera: Object3D): void {
    camera.getWorldPosition(this.dome.position);
    camera.getWorldQuaternion(this.cameraQuat);
    this.cameraUp.set(0, 1, 0).applyQuaternion(this.cameraQuat);
    for (const cloud of this.clouds.children) {
      cloud.up.copy(this.cameraUp);
      cloud.lookAt(this.dome.position);
    }
  }

  /** Slow drift of the clouds and spinning planets and moons. */
  animate(dt: number): void {
    this.clouds.rotation.y += dt * 0.006;
    for (const p of this.planets) {
      p.group.rotation.y += p.spin * dt;
      if (p.moon) p.moon.rotation.y += dt * 0.25;
    }
  }
}
