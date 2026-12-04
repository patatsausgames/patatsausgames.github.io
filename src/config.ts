/** Global tuning for the little planet. Everything is in world units, radians and seconds. */

/** Radius of the planet. Heights elsewhere are measured relative to this. */
export const PLANET_RADIUS = 10;

/** Walking speed of the player fry. */
export const WALK_SPEED = 2.6;

/** How fast the camera swings with Q/E. */
export const TURN_SPEED = 2.6;

/** Jump and fall. */
export const JUMP_VELOCITY = 5.4;
export const GRAVITY = 13;

/** The hand-picked palette: Delft blue, porcelain and sauce, with Japanese vermilion and greens. */
export const COLORS = {
  grass: 0x93bd6c,
  grass2: 0x84b062,
  grass3: 0x9fc677,
  path: 0xe6d6a8,
  delft: 0x1f3c88,
  delftLight: 0x4f7cc0,
  porcelain: 0xf6f7fb,
  sauce: 0xf2d06b,
  cream: 0xfff6dc,
  wood: 0xb88a5a,
  woodDark: 0x7a5634,
  vermilion: 0xd4462f,
  ink: 0x2b2d36,
  sakura: 0xf4bccb,
  sakura2: 0xeaa0b4,
  pine: 0x3f6d4c,
  pine2: 0x4f7f58,
  brick: 0x9c4a36,
  brick2: 0x7e3a2c,
  gableGreen: 0x3e5a4a,
  stone: 0xbdb8ac,
  white: 0xf4efe6,
  bark: 0x6b4a36,
  red: 0xc8372d,
  window: 0xf8f1dd,
  mill: 0x56705a,
  roof: 0x3b3d40,
} as const;

/** Colour of the comic ink outlines. */
export const INK = 0x1b1d2e;

/** localStorage keys. Bump the version suffix when the saved shape changes. */
export const STORAGE_KEYS = {
  quests: 'patatsaus-quests',
  goldenFries: 'patatsaus-golden-fries-v2',
} as const;
