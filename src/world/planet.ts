/** The planet itself: a subdivided icosahedron pushed in and out by the terrain, coloured per face. */
import { BufferAttribute, Color, IcosahedronGeometry, Mesh, Vector3 } from 'three';
import { COLORS, PLANET_RADIUS } from '../config';
import { toon } from '../render/materials';
import { outlineMaterial } from '../render/outlines';
import type { WorldContext } from './context';
import { WATER_LEVEL } from './terrain';

const RIVER_BED_COLOR = 0x7d8f6a;
const SAND_COLOR = 0xd9c896;

export function buildPlanet({ scene, rand, terrain }: WorldContext): Mesh {
  const geometry = new IcosahedronGeometry(PLANET_RADIUS, 12);
  const pos = geometry.attributes.position!;
  const colors = new Float32Array(pos.count * 3);
  const color = new Color();
  const centre = new Vector3();
  const v = new Vector3();

  // one colour per triangle: river bed, sandy banks or a few shades of grass
  for (let i = 0; i < pos.count; i += 3) {
    centre.set(0, 0, 0);
    for (let k = 0; k < 3; k++) centre.add(v.fromBufferAttribute(pos, i + k));
    centre.normalize();
    const r = rand();
    const height = terrain.heightAt(centre);
    if (height < WATER_LEVEL - 0.05) color.setHex(RIVER_BED_COLOR);
    else if (height < -0.03 && terrain.riverDistance(centre) < 0.14) color.setHex(r < 0.5 ? COLORS.path : SAND_COLOR);
    else color.setHex(r < 0.5 ? COLORS.grass : r < 0.85 ? COLORS.grass2 : COLORS.grass3);
    for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    v.multiplyScalar(PLANET_RADIUS + terrain.heightAt(v));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();

  const planet = new Mesh(geometry, toon({ vertexColors: true }));
  planet.receiveShadow = true;
  scene.add(planet);
  return planet;
}

/** The planet's own ink rim, a touch thicker than everything else. */
export function outlinePlanet(planet: Mesh): void {
  const rim = new Mesh(planet.geometry, outlineMaterial);
  rim.scale.setScalar((PLANET_RADIUS + 0.07) / PLANET_RADIUS);
  rim.userData.isOutline = true;
  planet.add(rim);
}
