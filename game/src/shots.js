// Deterministic screenshot scenes. Each one sets the camera, the world and the HUD state
// so `?shot=start|play|flip|end&seed=7` renders the same frame every time.
import { AIR, DAY_LENGTH } from './config.js';

export const SHOTS = ['start', 'play', 'flip', 'end'];

export function applyShot(game, name) {
  game.debugShot = name;
  game.time = 4.25;
  game.shotUi = {};
  game.freeCamera = null;
  game.input.enabled = false;
  game.hud.setTitle(false);
  game.hud.setEnd(false);
  game.hud.setMarket(false, { shards: 0, pick: false, boots: false, lanterns: 0 });
  game.marketOpen = false;
  game.state = 'playing';
  game.player.flipped = false;
  game.player.health = 10;
  game.gloom.clock = DAY_LENGTH * 0.3;
  game.gloom.darkness = 0;
  game.gloom.night = false;
  game.gloom.frontZ = -24;

  if (name === 'start') setupStart(game);
  else if (name === 'play') setupPlay(game);
  else if (name === 'flip') setupFlip(game);
  else if (name === 'end') setupEnd(game);
  else setupPlay(game);

  game.rebuildMesh();
}

function setupStart(game) {
  game.state = 'title';
  game.shotUi = { hudHidden: true };
  game.hud.setTitle(true);
  game.player.health = 10;
  game.player.flipped = false;
  game.freeCamera = {
    eye: [34.0, 35.5, 50.0],
    yaw: 0.06,
    pitch: -0.12,
    flipped: false,
    fov: 77,
  };
}

function setupPlay(game) {
  const world = game.world;
  const vent = world.flipVents[0] || { x: 35, y: 26, z: 31 };
  // Open a small pit beside the vent so the cut layers and stone are visible.
  for (let dz = 0; dz <= 2; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = vent.x - 2 + dx;
      const z = vent.z + 2 + dz;
      const h = world.surfaceHeight(x, z);
      world.set(x, h, z, AIR);
      if (dx === 0) world.set(x, h - 1, z, AIR);
    }
  }
  world.set(vent.x - 1, world.surfaceHeight(vent.x - 1, vent.z + 1), vent.z + 1, AIR);

  const h = world.surfaceHeight(vent.x, vent.z);
  const eye = { x: vent.x - 3.0, y: h + 3.2, z: vent.z + 6.5 };
  const dx = vent.x + 0.5 - eye.x;
  const dy = h + 0.4 - eye.y;
  const dz = vent.z + 0.5 - eye.z;
  const flat = Math.hypot(dx, dz);
  game.freeCamera = {
    eye: [eye.x, eye.y, eye.z],
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, flat),
    flipped: false,
    fov: 76,
  };
  game.target = { x: vent.x, y: h, z: vent.z, nx: 0, ny: 1, nz: 0 };
  game.miningProgress = 0.58;
  game.player.health = 7;
  game.player.flipped = false;
  game.credits = 38;
  game.mined = 27;
  game.lanterns = 2;
  game.selected = 3;
  game.upgrades = { pick: false, boots: false };
  // The first three spawns are the isle ceilings; the last three are the caves.
  game.shards.items[3].collected = true;
  game.shards.items[4].collected = true;
  game.shotUi = {
    hudHidden: false,
    credits: 38,
    mining: { progress: 0.58, name: 'flipstone' },
    shards: 2,
  };
  // A tiny stone cairn beside the pit shows building, without blocking the view.
  world.set(vent.x + 2, world.surfaceHeight(vent.x + 2, vent.z + 2) + 1, vent.z + 2, 3);
  world.set(vent.x + 2, world.surfaceHeight(vent.x + 2, vent.z + 2) + 2, vent.z + 2, 3);
}

function setupFlip(game) {
  const world = game.world;
  const isle = world.isles[0];
  const bottom = isle ? isle.bottom : 41;
  const eye = { x: 31.5, y: bottom - 4.6, z: 42.0 };
  const shard = isle && isle.shard ? isle.shard : { x: 33.5, y: bottom - 1.1, z: 32.5 };
  const dx = shard.x - eye.x;
  const dy = shard.y - eye.y;
  const dz = shard.z - eye.z;
  game.freeCamera = {
    eye: [eye.x, eye.y, eye.z],
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    flipped: true,
    fov: 76,
  };
  game.player.flipped = true;
  game.player.health = 9;
  game.player.boots = false;
  game.credits = 51;
  game.mined = 33;
  game.lanterns = 1;
  game.selected = 0;
  game.shards.items[3].collected = true;
  game.shards.items[4].collected = true;
  game.shards.items[5].collected = true;
  game.shotUi = { hudHidden: false, shards: 3, credits: 51, player: game.player };
  // A small stone ledge placed on the isle's underside, showing you can build while flipped.
  const y = bottom - 1;
  for (let i = 0; i < 3; i++) world.set(34 + i, y, 34, 3);
  game.gloom.clock = DAY_LENGTH * 0.34;
}

function setupEnd(game) {
  const world = game.world;
  game.gloom.clock = DAY_LENGTH * 0.86;
  game.gloom.night = true;
  game.gloom.darkness = 0.9;
  game.gloom.frontZ = 64;
  world.applyGloom(64, 7.5);
  game.player.health = 0;
  game.player.flipped = false;
  game.player.feet.x = 30.5;
  game.player.feet.y = world.surfaceHeight(30, 40) + 1;
  game.player.feet.z = 40.5;
  game.state = 'dead';
  game.shotUi = { hudHidden: true };
  game.freeCamera = {
    eye: [32.5, world.surfaceHeight(32, 46) + 3.1, 46.0],
    yaw: 0.1,
    pitch: -0.02,
    flipped: false,
    fov: 74,
  };
  game.hud.setTitle(false);
  game.hud.setEnd(true, {
    kicker: 'RUN OVER',
    title: 'THE GLOOM TOOK THE ISLE',
    reason: 'Unlit ground turned to ash around you. Lanterns hold the Gloom back.',
    shards: 4,
    total: 6,
    credits: 63,
    mined: 48,
  });
}
