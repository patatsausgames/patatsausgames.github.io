/** Puffy low-poly clouds: a flat-bottomed base with round puffs on top, biggest in the middle. */
import { Group, IcosahedronGeometry, Mesh } from 'three';
import type { Random } from '../math/random';
import { toon } from '../render/materials';

/** Shared by all clouds, so the day/night cycle can tint them in one go. */
export const cloudMaterial = toon({ color: 0xffffff, transparent: true, opacity: 0.92 });

export function cloudModel(size: number, rand: Random): Group {
  const g = new Group();
  const puffs = 4 + Math.floor(rand() * 4);
  const width = puffs * 0.62;
  const base = new Mesh(new IcosahedronGeometry(1, 2), cloudMaterial);
  base.scale.set(width * 0.62, 0.42, 0.75);
  g.add(base);
  for (let k = 0; k < puffs; k++) {
    const t = puffs === 1 ? 0.5 : k / (puffs - 1);
    const r = 0.45 + Math.sin(t * Math.PI) * 0.55 + rand() * 0.2;
    const puff = new Mesh(new IcosahedronGeometry(r, 2), cloudMaterial);
    const x = (t - 0.5) * width * 0.95;
    const y = r * 0.45 + rand() * 0.15;
    const z = (rand() - 0.5) * 0.4;
    puff.position.set(x, y, z);
    g.add(puff);
  }
  g.scale.setScalar(size);
  return g;
}
