// Flipstone Isles: every tuning number and block definition in one place.
// The world is a 64 x 64 x 64 voxel volume; y 0..2 is the amber Flipstone bed.

export const WORLD_SIZE = 64;
export const WORLD_HEIGHT = 64;

// Texture atlas tiles (see textures.js). The atlas is 4 x 4 tiles of 16 px.
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  FLIP: 4,
  LOG_TOP: 5,
  LOG_SIDE: 6,
  LEAVES: 7,
  ASH: 8,
  LANTERN: 9,
  ISLE: 10,
  MOSS: 11,
  DARK: 12,
};

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const FLIPSTONE = 4;
export const LOG = 5;
export const LEAVES = 6;
export const ASH = 7;
export const LANTERN = 8;
export const ISLE = 9;

// tiles: [top, side, bottom]; hardness is seconds to break with the starter pick;
// value is the credits a block pays when mined.
export const BLOCKS = [
  { id: AIR, name: 'air', solid: false, tiles: [0, 0, 0], hardness: 0, value: 0 },
  { id: GRASS, name: 'grass', solid: true, tiles: [TILE.GRASS_TOP, TILE.GRASS_SIDE, TILE.DIRT], hardness: 0.42, value: 1 },
  { id: DIRT, name: 'dirt', solid: true, tiles: [TILE.DIRT, TILE.DIRT, TILE.DIRT], hardness: 0.34, value: 1 },
  { id: STONE, name: 'stone', solid: true, tiles: [TILE.STONE, TILE.STONE, TILE.STONE], hardness: 0.72, value: 2 },
  { id: FLIPSTONE, name: 'flipstone', solid: true, tiles: [TILE.FLIP, TILE.FLIP, TILE.FLIP], hardness: 0.6, value: 6, flip: true },
  { id: LOG, name: 'log', solid: true, tiles: [TILE.LOG_TOP, TILE.LOG_SIDE, TILE.LOG_TOP], hardness: 0.48, value: 2 },
  { id: LEAVES, name: 'leaves', solid: true, tiles: [TILE.LEAVES, TILE.LEAVES, TILE.LEAVES], hardness: 0.2, value: 1 },
  { id: ASH, name: 'ash', solid: true, tiles: [TILE.ASH, TILE.ASH, TILE.ASH], hardness: 0.3, value: 1 },
  { id: LANTERN, name: 'lantern', solid: true, tiles: [TILE.LANTERN, TILE.LANTERN, TILE.LANTERN], hardness: 0.25, value: 0, light: true },
  { id: ISLE, name: 'sky isle', solid: true, tiles: [TILE.MOSS, TILE.ISLE, TILE.DARK], hardness: 0.9, value: 2 },
];

export function blockDef(id) {
  return BLOCKS[id] || BLOCKS[0];
}

// Face order: +X, -X, +Y (top), -Y (bottom), +Z, -Z.
// Directional shading is baked into each vertex: top is brightest, bottom darkest.
export const FACE_SHADE = [0.62, 0.72, 1.0, 0.34, 0.86, 0.52];

// Player and world feel.
export const GRAVITY = 26;
export const TERMINAL_SPEED = 38;
export const WALK_SPEED = 5.4;
export const JUMP_SPEED = 8.2;
export const PLAYER_HEIGHT = 1.7;
export const PLAYER_RADIUS = 0.3;
export const EYE_HEIGHT = 1.52;
export const REACH = 6.5;

export const DAY_LENGTH = 150; // seconds for a full day/night cycle
export const NIGHT_START = 0.58; // fraction of the cycle when the Gloom rises
export const NIGHT_END = 0.97;

export const HOTBAR = [GRASS, DIRT, STONE, LANTERN];

export const MARKET = {
  pick: { name: 'Amber Pick', cost: 2, blurb: 'Mines 2.2x faster, cracks stone sooner.' },
  boots: { name: 'Sky Boots', cost: 2, blurb: 'Higher jump, no fall damage.' },
  lanterns: { name: 'Lantern Bundle', cost: 1, blurb: 'Three lanterns to place. Holds the Gloom back.' },
};
