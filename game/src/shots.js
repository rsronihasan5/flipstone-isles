// ?shot=start|play|flip|shop|end stages a scene for a real screenshot and freezes the
// simulation, so every capture is the same frame of the same seed. Nothing here fakes a
// render: it only positions the player, edits a few blocks and sets the HUD's numbers.
import { BLOCK } from './config.js';

function aimAt(game, x, y, z) {
  const eye = game.player.eye();
  const dx = x - eye[0];
  const dy = y - eye[1];
  const dz = z - eye[2];
  game.player.yaw = Math.atan2(dx, -dz);
  game.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

export function setupShot(game, name) {
  if (name === 'start') {
    game.mode = 'title';
    game.frozen = false;
    return;
  }
  if (name === 'play') stagePlay(game);
  else if (name === 'flip') stageFlip(game);
  else if (name === 'shop') stageShop(game);
  else if (name === 'end') stageEnd(game);
  const params = new URLSearchParams(location.search);
  if (params.has('yaw')) game.player.yaw = Number(params.get('yaw'));
  if (params.has('pitch')) game.player.pitch = Number(params.get('pitch'));
}

function stagePlay(game) {
  game.beginRun();
  const world = game.world;
  const spawn = world.spawn;
  const x = Math.floor(spawn.x);
  const z = Math.floor(spawn.z) + 3;
  const top = world.groundHeightAt(x, z);
  const pitX = x + 1;
  const pitZ = z - 8;
  const pitTop = top;

  // Level a plateau so the shot frames the pit and the build, never an open sky gap.
  for (let dx = -7; dx <= 8; dx++) {
    for (let dz = -12; dz <= 7; dz++) {
      const bx = x + dx;
      const bz = z + dz;
      for (let y = top + 1; y <= top + 9; y++) world.set(bx, y, bz, BLOCK.AIR);
      for (let y = top - 7; y <= top; y++) {
        world.set(bx, y, bz, y === top ? BLOCK.TURF : y > top - 3 ? BLOCK.LOAM : BLOCK.CORAL);
      }
    }
  }
  // A 3x3 shaft down to the amber bed, viewed from the bottom: a mining close-up.
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = 1; dy <= 5; dy++) world.set(pitX + dx, pitTop - dy, pitZ + dz, BLOCK.AIR);
    }
  }
  for (let dx = -2; dx <= 2; dx++) {
    world.set(pitX + dx, pitTop - 4, pitZ - 3, dx === 0 ? BLOCK.EMBER : BLOCK.FLIP);
    world.set(pitX + dx, pitTop - 5, pitZ - 3, dx % 2 === 0 ? BLOCK.FLIP : BLOCK.LOAM);
    world.set(pitX + dx, pitTop - 6, pitZ - 3, BLOCK.CORAL);
    world.set(pitX + dx, pitTop - 3, pitZ - 3, BLOCK.LOAM);
  }
  world.set(pitX - 3, pitTop - 4, pitZ - 1, BLOCK.FLIP);
  world.set(pitX - 3, pitTop - 3, pitZ - 1, BLOCK.FLIP);
  world.set(pitX + 2, pitTop - 2, pitZ - 1, BLOCK.LAMP);
  world.set(pitX - 2, pitTop - 4, pitZ + 1, BLOCK.LACE);

  game.player.pos.x = pitX + 0.5;
  game.player.pos.y = pitTop - 5;
  game.player.pos.z = pitZ + 2.2;
  game.player.yaw = 0;
  game.player.pitch = -0.08;
  game.player.roll = 0;
  game.player.gravityUp = false;
  game.player.onGround = true;
  game.player.health = 84;
  game.player.broken = 19;
  game.player.placed = 11;

  game.shards.taken = 2;
  world.shards[0].taken = true;
  world.shards[1].taken = true;
  world.shards[2] = { x: pitX + 0.5, y: pitTop - 1.2, z: pitZ - 1.4, taken: false, sky: false };
  game.embers = 7;
  game.inventory[BLOCK.LOAM] = 21;
  game.inventory[BLOCK.CORAL] = 9;
  game.inventory[BLOCK.LACE] = 6;
  game.selected = 0;
  game.gloom.time = 0.34;
  game.gloom.front = 120;
  game.hud.banner = null;
  game.hint = '';
  game.target = { x: pitX, y: pitTop - 4, z: pitZ - 3 };
  game.mineProgress = 0.55;
  aimAt(game, pitX + 0.5, pitTop - 4 + 0.5, pitZ - 3 + 0.5);
  game.frozen = true;
}

function stageFlip(game) {
  game.beginRun();
  const world = game.world;
  let x = Math.floor(world.spawn.x);
  let z = Math.floor(world.spawn.z) - 5;

  // Prefer a small hanging stone near spawn: open air all around it, so the flipped view reads.
  let stone = null;
  let best = 1e9;
  for (const s of world.stones) {
    const d = Math.hypot(s.cx - x, s.cz - z) + Math.abs(s.bottom - 56) * 0.4;
    if (d < best) {
      best = d;
      stone = s;
    }
  }
  if (stone) {
    x = stone.cx;
    z = stone.cz;
  }
  let underside = -1;
  if (stone) {
    underside = stone.bottom;
  } else {
    for (let y = 100; y > 40; y--) {
      if (world.isSolid(x, y, z) && !world.isSolid(x, y - 1, z)) {
        underside = y;
        break;
      }
    }
    if (underside < 0) underside = 62;
  }

  game.player.pos.x = x + 0.5;
  game.player.pos.z = z + 0.5;
  game.player.pos.y = underside - 1.73;
  game.player.vel.x = game.player.vel.y = game.player.vel.z = 0;
  game.player.gravityUp = true;
  game.player.roll = Math.PI;
  game.player.onGround = true;
  game.player.health = 64;
  game.player.broken = 34;
  game.player.placed = 9;
  game.player.yaw = Math.atan2(world.spawn.x - x, -(world.spawn.z - z));
  game.player.pitch = -0.35;

  // A little upside-down build and its lanterns, so the shot shows work done on the ceiling.
  const fx = Math.sin(game.player.yaw);
  const fz = -Math.cos(game.player.yaw);
  for (let i = 4; i <= 9; i++) {
    world.set(Math.floor(x + fx * i), underside - 1, Math.floor(z + fz * i), i % 3 === 0 ? BLOCK.LACE : BLOCK.LOAM);
  }
  world.set(Math.floor(x + fx * 5) + 1, underside - 1, Math.floor(z + fz * 5), BLOCK.LAMP);
  world.set(Math.floor(x + fx * 8) - 1, underside - 1, Math.floor(z + fz * 8), BLOCK.LAMP);
  world.shards[5] = { x: x + fx * 9 + 0.5, y: underside - 4.4, z: z + fz * 9 + 0.5, taken: false, sky: true };
  game.shards.taken = 3;
  world.shards[0].taken = true;
  world.shards[1].taken = true;
  world.shards[2].taken = true;
  game.embers = 9;
  game.inventory[BLOCK.LAMP] = 3;
  game.selected = 3;
  game.gloom.time = 0.38;
  game.gloom.front = 120;
  game.hud.banner = { text: 'THE SKY IS THE FLOOR', kind: 'good', time: 3.4, total: 4 };
  game.hint = 'Break Flipstone to fall back to the hills';
  game.frozen = true;
}

function stageShop(game) {
  game.beginRun();
  game.mode = 'shop';
  game.embers = 9;
  game.shards.taken = 3;
  game.world.shards[0].taken = true;
  game.world.shards[1].taken = true;
  game.world.shards[2].taken = true;
  game.player.health = 72;
  game.hud.banner = null;
  game.frozen = true;
}

function stageEnd(game) {
  game.beginRun();
  game.mode = 'end';
  game.result = 'lose';
  game.cause = 'gloom';
  game.player.health = 0;
  game.player.broken = 41;
  game.player.placed = 18;
  game.shards.taken = 2;
  game.world.shards[0].taken = true;
  game.world.shards[1].taken = true;
  game.gloom.day = 2;
  game.gloom.time = 0.78;
  game.gloom.strength = 0.9;
  game.gloom.front = 30;
  game.hud.banner = null;
  game.frozen = true;
}
