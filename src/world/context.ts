/** Everything the world builders need, passed around as one object. */
import type { Scene } from 'three';
import type { Random } from '../math/random';
import type { Ground } from './ground';
import type { Placer } from './placement';
import type { Roads } from './roads';
import type { Terrain } from './terrain';
import type { WorldMap } from './worldMap';

export interface WorldContext {
  scene: Scene;
  /** The shared world seed. Builders draw from it in a fixed order, so the planet looks the same every time. */
  rand: Random;
  terrain: Terrain;
  ground: Ground;
  placer: Placer;
  map: WorldMap;
  roads: Roads;
}
