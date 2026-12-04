/** A random number generator returning values in [0, 1). */
export type Random = () => number;

/**
 * Seeded generator (mulberry32). The world is built from fixed seeds, so every visitor
 * gets the same planet and screenshots can be compared between builds.
 */
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
