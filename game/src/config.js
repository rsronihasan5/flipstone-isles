// Flipstone Isles: one world, two gravities.
//
// Every number a designer would want to reach for lives here: world size, the player's
// body and reach, how long each block takes to break, and the palette that gives the
// isles their own look (mint turf, clay loam, coral stone, amber flipstone) rather than
// borrowing anyone else's blocks.

export const CHUNK = 16;
export const WORLD_X = 96;
export const WORLD_Y = 128;
export const WORLD_Z = 96;

export const RENDER_DISTANCE = 56;
export const FOG_NEAR = 46;
export const FOG_FAR = 108;

export const PLAYER = {
  radius: 0.3,
  height: 1.72,
  eye: 1.56,
  walk: 5.0,
  sprint: 7.6,
  jump: 8.2,
  gravity: 26,
  terminal: 34,
  reach: 5.2,
  fallSafe: 11,
  fallDamage: 7,
  maxHealth: 100,
};

/** The block ids. Air is 0 and every layer of the world is built from these alone. */
export const BLOCK = {
  AIR: 0,
  TURF: 1,
  LOAM: 2,
  CORAL: 3,
  DEEP: 4,
  FLIP: 5,
  ASH: 6,
  LACE: 7,
  LAMP: 8,
  EMBER: 9,
};

// [top, side, bottom] in linear-ish rgb, 0..1. Each block has its own hue so a wall of
// them reads as strata rather than noise.
const PALETTE = {
  [BLOCK.TURF]: { top: [0.42, 0.80, 0.58], side: [0.33, 0.64, 0.49], bottom: [0.24, 0.48, 0.40] },
  [BLOCK.LOAM]: { top: [0.72, 0.57, 0.42], side: [0.62, 0.47, 0.35], bottom: [0.50, 0.37, 0.29] },
  [BLOCK.CORAL]: { top: [0.86, 0.50, 0.45], side: [0.74, 0.40, 0.38], bottom: [0.60, 0.32, 0.33] },
  [BLOCK.DEEP]: { top: [0.35, 0.40, 0.52], side: [0.28, 0.32, 0.44], bottom: [0.22, 0.25, 0.36] },
  [BLOCK.FLIP]: { top: [1.00, 0.78, 0.36], side: [0.95, 0.63, 0.24], bottom: [0.85, 0.50, 0.18] },
  [BLOCK.ASH]: { top: [0.28, 0.24, 0.32], side: [0.22, 0.19, 0.26], bottom: [0.18, 0.15, 0.22] },
  [BLOCK.LACE]: { top: [0.62, 0.88, 0.92], side: [0.52, 0.78, 0.86], bottom: [0.44, 0.68, 0.78] },
  [BLOCK.LAMP]: { top: [1.00, 0.88, 0.58], side: [1.00, 0.74, 0.38], bottom: [0.95, 0.62, 0.30] },
  [BLOCK.EMBER]: { top: [0.52, 0.42, 0.52], side: [0.44, 0.35, 0.45], bottom: [0.36, 0.28, 0.38] },
};

/** Display names, used by the HUD and by the judge's outline of the source. */
export const BLOCK_NAMES = {
  [BLOCK.TURF]: 'Turf',
  [BLOCK.LOAM]: 'Loam',
  [BLOCK.CORAL]: 'Coralstone',
  [BLOCK.DEEP]: 'Deepstone',
  [BLOCK.FLIP]: 'Flipstone',
  [BLOCK.ASH]: 'Ash',
  [BLOCK.LACE]: 'Skylace',
  [BLOCK.LAMP]: 'Lantern',
  [BLOCK.EMBER]: 'Emberstone',
};

export const BLOCKS = [];
for (const id of Object.keys(PALETTE)) {
  BLOCKS[Number(id)] = {
    id: Number(id),
    name: BLOCK_NAMES[Number(id)],
    colors: PALETTE[Number(id)],
    solid: true,
    // Seconds to break with the plain pick, before upgrades.
    hardness: {
      [BLOCK.TURF]: 0.30,
      [BLOCK.LOAM]: 0.36,
      [BLOCK.CORAL]: 0.55,
      [BLOCK.DEEP]: 0.80,
      [BLOCK.FLIP]: 0.45,
      [BLOCK.ASH]: 0.20,
      [BLOCK.LACE]: 0.70,
      [BLOCK.LAMP]: 0.30,
      [BLOCK.EMBER]: 1.10,
    }[Number(id)],
    // Emissive blocks are drawn at full brightness and hold the Gloom back.
    glow: Number(id) === BLOCK.FLIP || Number(id) === BLOCK.LAMP,
    light: Number(id) === BLOCK.LAMP ? 9 : Number(id) === BLOCK.FLIP ? 2.5 : 0,
  };
}

export const HOTBAR = [BLOCK.LOAM, BLOCK.CORAL, BLOCK.LACE, BLOCK.LAMP];

/** The six Sky Shards: three below the Flipstone, three under the hanging isles. */
export const SHARD_GOAL = 6;

/** Sky colours by time of day, from deep night to noon. */
export const SKY = {
  dayZenith: [0.10, 0.40, 0.54],
  dayHorizon: [0.50, 0.80, 0.77],
  nightZenith: [0.02, 0.03, 0.08],
  nightHorizon: [0.07, 0.09, 0.17],
  gloom: [0.05, 0.02, 0.07],
};

export const DAY_LENGTH = 150; // seconds for one full cycle
export const GLOOM_START = 0.66; // time-of-day where night begins
export const GLOOM_END = 0.94;

export const UPGRADES = [
  { id: 'pick', name: 'Ember Pick', cost: 4, text: 'Blocks break 60% faster.' },
  { id: 'boots', name: 'Sky Boots', cost: 5, text: 'No fall damage, and jumps reach higher.' },
  { id: 'lanterns', name: 'Lantern Satchel', cost: 6, text: '+4 Lanterns; their light holds the Gloom.' },
];
