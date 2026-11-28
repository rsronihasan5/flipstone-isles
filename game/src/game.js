// The game's wiring: a small state machine (title, play, market, end), the frame loop,
// mining and placing, the gravity flip, fall and void deaths, the Gloom's damage and the
// six-shard win. Each subsystem does one job; this file only connects them.
import { BLOCK, BLOCKS, CHUNK, FOG_FAR, FOG_NEAR, HOTBAR, PLAYER, SHARD_GOAL, SKY, UPGRADES, WORLD_Y } from './config.js';
import { World } from './world.js';
import { Renderer, cameraBasis } from './renderer.js';
import { buildChunkMesh } from './mesher.js';
import { Player, raycastVoxel } from './player.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Gloom } from './gloom.js';
import { ShardField } from './shards.js';
import { Sound } from './audio.js';
import { setupShot } from './shots.js';

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Game {
  constructor(viewCanvas, hudCanvas, seed = 1337) {
    this.seed = seed;
    this.mode = 'title';
    this.world = new World(seed).generate();
    this.renderer = new Renderer(viewCanvas);
    this.hud = new Hud(hudCanvas);
    this.input = new Input(viewCanvas);
    this.sound = new Sound();
    this.player = new Player(this.world);
    this.gloom = new Gloom(this.world);
    this.shards = new ShardField(this.world);
    this.embers = 0;
    this.selected = 0;
    this.inventory = { [BLOCK.LOAM]: 24, [BLOCK.CORAL]: 16, [BLOCK.LACE]: 10, [BLOCK.LAMP]: 5 };
    this.upgrades = { pick: false, boots: false, lanterns: false };
    this.pickMult = 1;
    this.target = null;
    this.mineProgress = 0;
    this.placeCooldown = 0;
    this.time = 0;
    this.frames = 0;
    this.last = 0;
    this.result = null;
    this.cause = null;
    this.frozen = false;
    this.shot = null;
    this.shardSprites = [];
    this.camera = { eye: [0, 40, 0], forward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], fov: 1.22 };
    this.hint = '';
    this.hintTimer = 0;
    this.lookSensitivity = 0.0022;
    this.player.respawn(this.world.spawn);
    this.player.yaw = 0;
  }

  start() {
    const params = new URLSearchParams(location.search);
    const shot = params.get('shot');
    const seed = Number(params.get('seed'));
    if (Number.isFinite(seed) && seed > 0) {
      this.seed = seed;
      this.world = new World(seed).generate();
      this.player = new Player(this.world);
      this.gloom = new Gloom(this.world);
      this.shards = new ShardField(this.world);
      this.player.respawn(this.world.spawn);
    }
    this.resize();
    // Mesh the whole isle once up front: a screenshot or a first look should never show
    // a half-built world, and normal play then only ever re-meshes what changes.
    this.processDirty(1e9);
    window.addEventListener('resize', () => this.resize());
    this.hint = 'Dig down to the amber Flipstone bed';
    this.hintTimer = 9;
    if (shot) {
      this.shot = shot;
      setupShot(this, shot);
    }
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.resize(width, height);
    this.hud.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
  }

  beginRun() {
    this.world = new World(this.seed).generate();
    this.renderer.clear();
    this.player = new Player(this.world);
    this.player.respawn(this.world.spawn);
    this.gloom = new Gloom(this.world);
    this.shards = new ShardField(this.world);
    this.embers = 0;
    this.selected = 0;
    this.inventory = { [BLOCK.LOAM]: 24, [BLOCK.CORAL]: 16, [BLOCK.LACE]: 10, [BLOCK.LAMP]: 5 };
    this.upgrades = { pick: false, boots: false, lanterns: false };
    this.pickMult = 1;
    this.target = null;
    this.mineProgress = 0;
    this.result = null;
    this.cause = null;
    this.mode = 'play';
    this.time = 0;
    this.hint = 'Dig down to the amber Flipstone bed';
    this.hintTimer = 10;
    this.hud.showBanner('DESCEND — six Sky Shards are out there', 'good', 4.5);
    this.sound.unlock();
    this.processDirty(1e9);
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.update(dt);
    this.render();
    this.frames += 1;
    if (this.shot && this.frames > 3 && this.world.dirty.size === 0) {
      window.__shotReady = true;
    }
    requestAnimationFrame(this.loop);
  }

  update(dt) {
    this.time += dt;
    this.hud.update(dt);
    if (this.hintTimer > 0) {
      this.hintTimer -= dt;
      if (this.hintTimer <= 0) this.hint = '';
    }

    if (this.mode === 'title') {
      if (this.input.consume('Enter') || this.input.consume('NumpadEnter') || this.input.consumeClick()) {
        this.beginRun();
      }
      this.updateTitleCamera();
      this.input.takeLook();
      this.input.endFrame();
      this.processDirty(6);
      return;
    }

    if (this.frozen) {
      this.updateCamera();
      this.input.takeLook();
      this.input.endFrame();
      this.processDirty(60);
      return;
    }

    if (this.mode === 'end') {
      if (this.input.consume('KeyR')) this.beginRun();
      this.input.endFrame();
      this.processDirty(8);
      this.updateCamera();
      return;
    }

    if (this.mode === 'shop') {
      this.updateShop();
      this.input.endFrame();
      this.processDirty(8);
      this.updateCamera();
      return;
    }

    this.updatePlay(dt, true);
    this.input.endFrame();
  }

  updatePlay(dt, interactive) {
    const player = this.player;
    const input = this.input;

    if (interactive) {
      const look = input.takeLook();
      player.yaw += look.x * this.lookSensitivity;
      player.pitch -= look.y * this.lookSensitivity;
      player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch));
      const wheel = input.takeWheel();
      if (wheel) this.selected = (this.selected + wheel + HOTBAR.length) % HOTBAR.length;
      for (let i = 0; i < HOTBAR.length; i++) {
        if (input.consume(`Digit${i + 1}`)) this.selected = i;
      }
      if (input.consume('KeyE') && player.onGround) this.openShop();
      if (input.consume('KeyR')) {
        this.beginRun();
        return;
      }
    }

    const forward = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const strafe = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const controls = {
      forward,
      strafe,
      jump: input.isDown('Space'),
      sprint: input.isDown('ShiftLeft') || input.isDown('ShiftRight'),
      boots: this.upgrades.boots,
    };
    player.update(dt, controls, this.world);

    if (player.impact > PLAYER.fallSafe && !this.upgrades.boots) {
      const damage = (player.impact - PLAYER.fallSafe) * PLAYER.fallDamage;
      player.health -= damage;
      this.hud.damageFlash();
      this.sound.hurt();
      this.hud.showBanner(`HARD LANDING −${Math.round(damage)}`, 'gloom', 2);
    }

    this.gloom.update(dt, player, {
      warn: (text, kind) => {
        this.hud.showBanner(text, kind, 6);
        this.sound.gloom();
      },
      hurt: () => this.sound.hurt(),
      ash: () => {},
    });

    this.shards.update(dt, player, () => {
      this.embers += 3;
      this.sound.shard();
      this.hud.showBanner(`SKY SHARD ${this.shards.taken} / ${SHARD_GOAL}`, 'good', 3);
      if (this.shards.taken >= SHARD_GOAL) this.finish('win', 'shards');
    });

    if (player.pos.y > WORLD_Y + 3 || player.pos.y < -3) {
      this.finish('lose', 'void');
      return;
    }
    if (player.health <= 0) {
      this.finish('lose', this.gloom.inGloom(player.pos.z) ? 'gloom' : 'fall');
      return;
    }

    this.updateMining(dt, interactive);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.updateCamera();
    this.processDirty(7);
  }

  updateMining(dt, interactive) {
    const player = this.player;
    const eye = player.eye();
    const basis = cameraBasis(player.yaw, player.pitch, player.roll);
    const hit = raycastVoxel(this.world, eye, basis.forward, PLAYER.reach);
    this.target = hit;
    const mining = player.mining;

    if (interactive && this.input.mouseDown & 1 && hit) {
      if (!mining || mining.x !== hit.x || mining.y !== hit.y || mining.z !== hit.z) {
        player.mining = { x: hit.x, y: hit.y, z: hit.z, progress: 0, tick: 0 };
      }
      const block = BLOCKS[this.world.get(hit.x, hit.y, hit.z)];
      if (!block) return;
      player.mining.progress += (dt * this.pickMult) / Math.max(0.12, block.hardness);
      player.mining.tick += dt;
      if (player.mining.tick > 0.18) {
        player.mining.tick = 0;
        this.sound.mine();
      }
      this.mineProgress = Math.min(1, player.mining.progress);
      if (player.mining.progress >= 1) {
        this.breakBlock(hit);
        player.mining = null;
        this.mineProgress = 0;
      }
    } else {
      player.mining = null;
      this.mineProgress = 0;
    }

    if (interactive && this.input.mouseDown & 2 && hit && this.placeCooldown === 0) {
      this.placeBlock(hit);
    }
  }

  breakBlock(hit) {
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === BLOCK.AIR) return;
    this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
    this.player.broken += 1;
    this.sound.breakBlock();
    if (id === BLOCK.FLIP) {
      this.embers += 1;
      this.flipGravity();
    } else if (id === BLOCK.EMBER) {
      const gained = 1 + (Math.random() < 0.4 ? 1 : 0);
      this.embers += gained;
      this.hud.showBanner(`EMBERSTONE +${gained}`, 'good', 1.6);
    } else {
      this.inventory[id] = (this.inventory[id] || 0) + 1;
    }
  }

  placeBlock(hit) {
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    const id = HOTBAR[this.selected];
    if ((this.inventory[id] || 0) <= 0) {
      this.hud.showBanner('OUT OF THAT BLOCK', 'gloom', 1.4);
      return;
    }
    if (!this.world.inBounds(x, y, z)) return;
    if (this.world.get(x, y, z) !== BLOCK.AIR) return;
    if (this.overlapsPlayer(x, y, z)) return;
    this.world.set(x, y, z, id);
    this.inventory[id] -= 1;
    this.player.placed += 1;
    this.placeCooldown = 0.2;
    this.sound.place();
  }

  overlapsPlayer(x, y, z) {
    const box = this.player.bodyBox();
    return box.maxX > x && box.minX < x + 1 && box.maxY > y && box.minY < y + 1 && box.maxZ > z && box.minZ < z + 1;
  }

  /** Breaking Flipstone turns gravity over; the sky becomes the floor. */
  flipGravity() {
    const player = this.player;
    player.gravityUp = !player.gravityUp;
    player.vel.x = 0;
    player.vel.z = 0;
    player.vel.y = 0;
    player.onGround = false;
    if (player.isStuck(this.world)) {
      // Nudge free along the new gravity so a tight shaft never traps the player.
      for (let i = 0; i < 8 && player.isStuck(this.world); i++) {
        player.pos.y += player.gravityUp ? 0.3 : -0.3;
      }
    }
    this.hud.flipFlash();
    this.sound.flip();
    this.hud.showBanner(player.gravityUp ? 'GRAVITY TURNED — THE SKY IS THE FLOOR' : 'GRAVITY RETURNED — THE HILLS ARE THE FLOOR', 'good', 4);
    this.hint = player.gravityUp ? 'Break Flipstone under an isle to come back down' : 'Six shards: three below, three above';
    this.hintTimer = 8;
  }

  openShop() {
    this.mode = 'shop';
    this.input.releaseLock();
    this.sound.unlock();
  }

  closeShop() {
    this.mode = 'play';
    this.input.requestLock();
  }

  updateShop() {
    if (this.input.consume('KeyE') || this.input.consume('Escape')) {
      this.closeShop();
      return;
    }
    for (let i = 0; i < UPGRADES.length; i++) {
      if (this.input.consume(`Digit${i + 1}`)) this.buy(UPGRADES[i].id);
    }
    let click = this.input.consumeClick();
    while (click) {
      if (click.button === 0) this.shopClick(click.x, click.y);
      click = this.input.consumeClick();
    }
  }

  shopClick(x, y) {
    const pw = Math.min(760, window.innerWidth - 60);
    const px = window.innerWidth / 2 - pw / 2;
    const py = window.innerHeight / 2 - 200;
    UPGRADES.forEach((upgrade, i) => {
      const cw = (pw - 56 - 32) / 3;
      const cx = px + 28 + i * (cw + 16);
      const cy = py + 108;
      if (x >= cx && x <= cx + cw && y >= cy && y <= cy + 200) this.buy(upgrade.id);
    });
  }

  buy(id) {
    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade || this.upgrades[id]) return;
    if (this.embers < upgrade.cost) {
      this.hud.showBanner('NOT ENOUGH EMBERS', 'gloom', 1.5);
      return;
    }
    this.embers -= upgrade.cost;
    this.upgrades[id] = true;
    if (id === 'pick') this.pickMult = 1.6;
    if (id === 'lanterns') this.inventory[BLOCK.LAMP] = (this.inventory[BLOCK.LAMP] || 0) + 4;
    this.sound.buy();
    this.hud.showBanner(`${upgrade.name.toUpperCase()} BOUGHT`, 'good', 2);
  }

  finish(result, cause) {
    this.result = result;
    this.cause = cause;
    this.mode = 'end';
    this.frozen = false;
    this.input.releaseLock();
    if (result === 'win') this.sound.win();
    else this.sound.lose();
  }

  updateCamera() {
    const player = this.player;
    const basis = cameraBasis(player.yaw, player.pitch, player.roll);
    this.camera.eye = player.eye();
    this.camera.forward = basis.forward;
    this.camera.right = basis.right;
    this.camera.up = basis.up;
    this.camera.fov = (this.input.isDown('ShiftLeft') ? 76 : 72) * (Math.PI / 180);
  }

  updateTitleCamera() {
    const spawn = this.world.spawn;
    const angle = this.time * 0.14;
    const eye = [spawn.x + Math.sin(angle) * 34, spawn.y + 24, spawn.z + Math.cos(angle) * 34];
    const target = [spawn.x, spawn.y + 14, spawn.z];
    const forward = normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    const right = normalize(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    this.camera.eye = eye;
    this.camera.forward = forward;
    this.camera.right = right;
    this.camera.up = up;
    this.camera.fov = 1.12;
  }

  /** Re-meshes a slice of the dirty chunks so edits never stall a frame. */
  processDirty(milliseconds) {
    if (this.world.dirty.size === 0) return;
    const start = performance.now();
    const keys = Array.from(this.world.dirty);
    for (const key of keys) {
      this.world.dirty.delete(key);
      const [cx, cy, cz] = key.split(',').map(Number);
      const mesh = buildChunkMesh(this.world, cx, cy, cz);
      this.renderer.setChunk(key, mesh);
      if (performance.now() - start > milliseconds) break;
    }
  }

  buildEnvironment() {
    const night = this.gloom.strength;
    const zenith = mix(SKY.dayZenith, SKY.nightZenith, night);
    const horizon = mix(SKY.dayHorizon, SKY.nightHorizon, night);
    const fog = mix(horizon, SKY.gloom, this.gloom.strength * 0.45);
    const angle = this.gloom.time * Math.PI * 2 - Math.PI / 2;
    const sunDir = normalize([Math.cos(angle), Math.sin(angle), 0.35]);
    const lamps = this.world.lamps.slice();
    if (this.upgrades.lanterns) {
      const eye = this.camera.eye;
      lamps.push({ x: eye[0], y: eye[1], z: eye[2] });
    }
    return {
      zenith,
      horizon,
      fog,
      sunDir,
      night,
      lamps,
      gloomFront: this.gloom.front,
      gloomStrength: this.gloom.strength,
      fogNear: FOG_NEAR,
      fogFar: FOG_FAR,
    };
  }

  render() {
    this.renderer.render(this.camera, this.buildEnvironment());
    this.shardSprites = [];
    for (const shard of this.shards.positions()) {
      const projected = this.renderer.project(shard, this.hud.width, this.hud.height);
      if (projected) this.shardSprites.push(projected);
    }
    this.hud.draw({
      mode: this.mode,
      player: this.player,
      shards: this.shards,
      embers: this.embers,
      gloom: this.gloom,
      upgrades: this.upgrades,
      inventory: this.inventory,
      selected: this.selected,
      target: this.target ? BLOCKS[this.world.get(this.target.x, this.target.y, this.target.z)]?.name || '' : null,
      mineProgress: this.mineProgress,
      hint: this.hint,
      shardSprites: this.shardSprites,
      result: this.result,
      cause: this.cause,
    });
  }
}

function normalize(v) {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
