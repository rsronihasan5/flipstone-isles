// Flipstone Isles: the game loop's conductor. It owns the world, the player, the shard
// hunt, the Gloom, the market and the render scene, and it turns input into mining,
// building, gravity flips and purchases.
import {
  AIR,
  DAY_LENGTH,
  FLIPSTONE,
  HOTBAR,
  LANTERN,
  MARKET,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  REACH,
  blockDef,
} from './config.js';
import { World } from './world.js';
import { Renderer } from './renderer.js';
import { Player } from './player.js';
import { ShardField } from './shards.js';
import { Gloom } from './gloom.js';
import { Bleeps } from './audio.js';
import { Input } from './input.js';
import { buildCube, buildCubeEdges, buildWorldMesh } from './mesher.js';
import { lookAt, perspective } from './mat4.js';

const OBJECTIVE_BASE = 'Recover six Sky Shards: three sleep in the caves, three hang from the floating isles. Mine amber Flipstone to flip gravity.';

export class Game {
  constructor(canvas, hud, seed = 7) {
    this.canvas = canvas;
    this.hud = hud;
    this.seed = seed >>> 0;
    this.world = new World(this.seed);
    this.renderer = new Renderer(canvas);
    this.renderer.setCubeGeometry(buildCube(), 36, buildCubeEdges(), 24);
    this.player = new Player(this.world);
    this.shards = new ShardField(this.world);
    this.gloom = new Gloom(this.seed);
    this.audio = new Bleeps();
    this.input = new Input(canvas);

    this.state = 'title';
    this.credits = 0;
    this.mined = 0;
    this.shardsHeld = 0;
    this.lanterns = 0;
    this.upgrades = { pick: false, boots: false };
    this.selected = 0;
    this.target = null;
    this.miningProgress = 0;
    this.mineTick = 0;
    this.meshDirty = true;
    this.time = 0;
    this.debugShot = null;
    this.freeCamera = null;
    this.shotUi = null;
    this.marketOpen = false;
    this.deathCause = 'gloom';
    this.ashHurtTimer = 0;
    this.started = false;

    this.rebuildMesh();
    this.bindMarket();
  }

  bindMarket() {
    this.hud.setMarket(false, { shards: 0, pick: false, boots: false, lanterns: 0 });
  }

  rebuildMesh() {
    this.renderer.setMesh(buildWorldMesh(this.world));
    this.meshDirty = false;
  }

  refreshMarket() {
    this.hud.setMarket(this.marketOpen, {
      shards: this.shardsHeld,
      pick: this.upgrades.pick,
      boots: this.upgrades.boots,
      lanterns: this.lanterns,
    });
  }

  /** Start or resume play: hide the title, grab pointer lock and wake the audio. */
  start() {
    if (this.state !== 'title') return;
    this.state = 'playing';
    this.started = true;
    this.hud.setTitle(false);
    this.hud.setEnd(false);
    this.audio.ensure();
    this.input.requestLock();
    this.input.mouseButtons[0] = false;
    this.hud.toast('Mine amber FLIPSTONE to reverse gravity');
  }

  reset() {
    this.world = new World(this.seed);
    this.player = new Player(this.world);
    this.shards = new ShardField(this.world);
    this.gloom = new Gloom(this.seed);
    this.state = 'playing';
    this.credits = 0;
    this.mined = 0;
    this.shardsHeld = 0;
    this.lanterns = 0;
    this.upgrades = { pick: false, boots: false };
    this.selected = 0;
    this.target = null;
    this.miningProgress = 0;
    this.marketOpen = false;
    this.deathCause = 'gloom';
    this.ashHurtTimer = 0;
    this.freeCamera = null;
    this.shotUi = null;
    this.hud.setMarket(false, { shards: 0, pick: false, boots: false, lanterns: 0 });
    this.hud.setEnd(false);
    this.hud.setTitle(false);
    this.hud.toast('A fresh isle. Same seed, same shards.');
    this.rebuildMesh();
    this.audio.ensure();
    this.input.requestLock();
  }

  toggleMarket(force) {
    if (this.state !== 'playing') return;
    const open = force === undefined ? !this.marketOpen : force;
    this.marketOpen = open;
    this.hud.setMarket(open, {
      shards: this.shardsHeld,
      pick: this.upgrades.pick,
      boots: this.upgrades.boots,
      lanterns: this.lanterns,
    });
    if (open) this.input.releaseLock();
    else this.input.requestLock();
  }

  buy(key) {
    const item = MARKET[key];
    if (!item || this.state !== 'playing') return;
    if (key === 'pick' && this.upgrades.pick) return;
    if (key === 'boots' && this.upgrades.boots) return;
    if (this.shardsHeld < item.cost) {
      this.audio.fail();
      this.hud.toast(`Need ${item.cost} Sky Shards for the ${item.name}`);
      return;
    }
    this.shardsHeld -= item.cost;
    if (key === 'pick') {
      this.upgrades.pick = true;
      this.player.pickLevel = 1;
    } else if (key === 'boots') {
      this.upgrades.boots = true;
      this.player.boots = true;
    } else {
      this.lanterns += 3;
      this.hud.toast('Three lanterns added to your hotbar');
    }
    this.audio.buy();
    this.hud.toast(`${item.name} acquired`);
    this.refreshMarket();
  }

  raycast(maxDistance = REACH) {
    const eye = this.cameraEye();
    const dir = this.cameraForward();
    let x = Math.floor(eye.x);
    let y = Math.floor(eye.y);
    let z = Math.floor(eye.z);
    if (this.world.isSolid(x, y, z)) return null;
    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
    const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
    let tMaxX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - eye.x : eye.x - x) / Math.abs(dir.x);
    let tMaxY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - eye.y : eye.y - y) / Math.abs(dir.y);
    let tMaxZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - eye.z : eye.z - z) / Math.abs(dir.z);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let i = 0; i < 160; i++) {
      let t;
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        t = tMaxX;
        x += stepX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY <= tMaxZ) {
        t = tMaxY;
        y += stepY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        t = tMaxZ;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
      if (t > maxDistance) return null;
      if (this.world.isSolid(x, y, z)) {
        return { x, y, z, nx, ny, nz, distance: t };
      }
    }
    return null;
  }

  handleBreak(hit) {
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === AIR) return;
    const def = blockDef(id);
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.meshDirty = true;
    this.miningProgress = 0;
    this.credits += def.value;
    this.mined++;
    this.audio.breakBlock();
    if (id === LANTERN) {
      this.hud.toast('Lantern recovered');
      this.lanterns += 1;
    }
    if (def.flip) {
      this.flipGravity();
    }
  }

  flipGravity() {
    this.player.flip();
    this.audio.flip();
    this.hud.toast(this.player.flipped ? 'GRAVITY REVERSED \u2014 you fall up' : 'GRAVITY RESTORED \u2014 you fall down');
    if (!this.player.flipped && this.player.health > 0) {
      this.hud.toast('The sky lets go. Brace for the ground.', 3.0);
    }
  }

  placeBlock(hit) {
    const px = hit.x + hit.nx;
    const py = hit.y + hit.ny;
    const pz = hit.z + hit.nz;
    if (!this.world.inBounds(px, py, pz)) return;
    if (this.world.isSolid(px, py, pz)) return;
    if (this.overlapsPlayer(px, py, pz)) {
      this.audio.fail();
      return;
    }
    const id = HOTBAR[this.selected];
    if (id === LANTERN && this.lanterns <= 0) {
      this.audio.fail();
      this.hud.toast('No lanterns. Buy a bundle at the market (E).');
      return;
    }
    this.world.set(px, py, pz, id);
    if (id === LANTERN) {
      this.lanterns--;
      this.hud.toast('Lantern lit \u2014 the Gloom will not cross its light');
    }
    this.meshDirty = true;
    this.audio.place();
  }

  overlapsPlayer(x, y, z) {
    const p = this.player;
    const r = PLAYER_RADIUS;
    const g = p.gravity;
    const minY = g > 0 ? p.feet.y : p.feet.y - PLAYER_HEIGHT;
    const maxY = g > 0 ? p.feet.y + PLAYER_HEIGHT : p.feet.y;
    return p.feet.x + r > x && p.feet.x - r < x + 1 && maxY > y && minY < y + 1 && p.feet.z + r > z && p.feet.z - r < z + 1;
  }

  update(dt) {
    this.time += dt;
    const pressed = this.input.consumePressed();
    const clicks = this.input.consumeClicks();
    this.hud.tick(dt);

    if (pressed.includes('KeyR')) {
      this.reset();
      this.input.endFrame();
      return;
    }

    if (this.state === 'title') {
      if (clicks.length > 0 || pressed.includes('Space') || pressed.includes('Enter')) this.start();
      this.input.endFrame();
      return;
    }

    if (this.freeCamera) {
      this.input.endFrame();
      return;
    }

    if (this.state !== 'playing') {
      this.input.endFrame();
      return;
    }

    if (pressed.includes('KeyE')) this.toggleMarket();
    if (this.marketOpen) {
      this.input.endFrame();
      return;
    }

    for (const code of pressed) {
      if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= HOTBAR.length) this.selected = n - 1;
      }
    }

    this.player.update(dt, this.input);
    this.shards.update(this.player, (item) => this.onShard(item));
    this.gloom.update(dt, this.world, {
      onAsh: () => {
        this.meshDirty = true;
      },
      onNightfall: () => {
        this.audio.gloom();
        this.hud.toast('NIGHTFALL \u2014 the Gloom is rolling in', 4.2);
      },
      onDawn: () => {
        this.hud.toast('Dawn. The ash it left is forever.', 3.6);
      },
    });

    this.updateMining(dt, clicks);
    this.updateAsh(dt);

    if (this.shards.collected >= this.shards.total && this.state === 'playing') this.win();
    if (this.player.dead && this.state === 'playing') this.die();

    if (this.meshDirty) this.rebuildMesh();
    this.input.endFrame();
  }

  updateMining(dt, clicks) {
    const hit = this.raycast();
    this.target = hit;
    this.miningProgress = Math.max(0, this.miningProgress - dt * 0.9);

    if (this.input.mouseButtons[0] && hit) {
      const def = blockDef(this.world.get(hit.x, hit.y, hit.z));
      const speed = this.upgrades.pick ? 2.2 : 1;
      this.miningProgress += (dt * speed) / Math.max(0.08, def.hardness);
      this.mineTick += dt;
      if (this.mineTick > 0.16) {
        this.mineTick = 0;
        this.audio.mine();
      }
      if (this.miningProgress >= 1) {
        this.handleBreak(hit);
        this.target = this.raycast();
      }
    }

    for (const button of clicks) {
      if (button === 2) {
        if (hit) this.placeBlock(hit);
      }
    }
  }

  updateAsh(dt) {
    if (this.gloom.darkness < 0.45) {
      this.ashHurtTimer = 0;
      return;
    }
    const p = this.player;
    const g = p.gravity;
    const by = Math.floor(g > 0 ? p.feet.y - 0.2 : p.feet.y + 0.2);
    const bx = Math.floor(p.feet.x);
    const bz = Math.floor(p.feet.z);
    if (this.world.get(bx, by, bz) !== 7) return;
    this.ashHurtTimer += dt;
    if (this.ashHurtTimer > 0.9) {
      this.ashHurtTimer = 0;
      this.deathCause = 'gloom';
      this.player.damage(1);
      this.audio.hurt();
      this.hud.toast('Ash burns. Lantern light keeps it back.', 2.4);
    }
  }

  onShard(item) {
    this.credits += 12;
    this.shardsHeld += 1;
    this.audio.shard();
    const left = this.shards.total - this.shards.collected;
    this.hud.toast(`SKY SHARD \u2014 ${this.shards.collected}/${this.shards.total}${left ? `, ${left} to go` : ''}`, 3.6);
  }

  die() {
    this.state = 'dead';
    this.input.releaseLock();
    this.audio.fail();
    const gloomDeath = this.deathCause === 'gloom';
    this.hud.setEnd(true, {
      kicker: 'RUN OVER',
      title: gloomDeath ? 'THE GLOOM TOOK THE ISLE' : 'THE ISLE DROPPED YOU',
      reason: gloomDeath
        ? 'Unlit ground turned to ash around you. Lanterns hold the Gloom back.'
        : 'The fall was longer than your health. The Sky Boots would have saved you.',
      shards: this.shards.collected,
      total: this.shards.total,
      credits: this.credits,
      mined: this.mined,
    });
    this.hud.toast('Press R to rebuild the isle', 6);
  }

  win() {
    this.state = 'won';
    this.input.releaseLock();
    this.audio.win();
    this.hud.setEnd(true, {
      kicker: 'ISLE CLEARED',
      title: 'ALL SIX SKY SHARDS',
      reason: 'Cave-dark and isle-ceiling shards alike, gathered. The Flipstone hums steady again.',
      shards: this.shards.collected,
      total: this.shards.total,
      credits: this.credits,
      mined: this.mined,
    });
  }

  cameraEye() {
    if (this.freeCamera) {
      const e = this.freeCamera.eye;
      return Array.isArray(e) ? { x: e[0], y: e[1], z: e[2] } : { x: e.x, y: e.y, z: e.z };
    }
    const p = this.player;
    const eye = p.eye;
    const bob = p.bob * (p.grounded ? 1 : 0.4);
    return { x: eye.x, y: eye.y + p.gravity * bob, z: eye.z };
  }

  cameraForward() {
    const yaw = this.freeCamera ? this.freeCamera.yaw : this.player.yaw;
    const pitch = this.freeCamera ? this.freeCamera.pitch : this.player.pitch;
    const cp = Math.cos(pitch);
    return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
  }

  cameraYawPitch() {
    return this.freeCamera
      ? { yaw: this.freeCamera.yaw, pitch: this.freeCamera.pitch, flipped: this.freeCamera.flipped }
      : { yaw: this.player.yaw, pitch: this.player.pitch, flipped: this.player.flipped };
  }

  buildView() {
    const eye = this.cameraEye();
    const { yaw, pitch, flipped } = this.cameraYawPitch();
    const cp = Math.cos(pitch);
    const forward = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    let rx = -forward[2];
    let ry = 0;
    let rz = forward[0];
    const rlen = Math.hypot(rx, ry, rz) || 1;
    rx /= rlen;
    rz /= rlen;
    let ux = ry * forward[2] - rz * forward[1];
    let uy = rz * forward[0] - rx * forward[2];
    let uz = rx * forward[1] - ry * forward[0];
    const ulen = Math.hypot(ux, uy, uz) || 1;
    ux /= ulen;
    uy /= ulen;
    uz /= ulen;
    const sign = flipped ? -1 : 1;
    const up = [ux * sign, uy * sign, uz * sign];
    const eyeArr = [eye.x, eye.y, eye.z];
    const view = new Float32Array(16);
    lookAt(view, eyeArr, [eye.x + forward[0], eye.y + forward[1], eye.z + forward[2]], up);
    const proj = new Float32Array(16);
    const aspect = Math.max(0.1, this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight));
    perspective(proj, ((this.freeCamera?.fov || 72) * Math.PI) / 180, aspect, 0.08, 260);
    return {
      view,
      proj,
      eye: eyeArr,
      forward,
      right: [view[0], view[4], view[8]],
      up: [view[1], view[5], view[9]],
      flipped,
    };
  }

  hudState() {
    const total = this.shards.total;
    const collected = this.shards.collected;
    const objective =
      collected >= total
        ? 'All six Sky Shards recovered. The isle is yours. R rebuilds it.'
        : collected > 0
          ? `Keep going: ${total - collected} shard${total - collected === 1 ? '' : 's'} still missing. Mine Flipstone to reach the isle ceilings.`
          : OBJECTIVE_BASE;
    const state = {
      player: this.player,
      credits: this.credits,
      shards: collected,
      totalShards: total,
      objective,
      selected: this.selected,
      hotbar: HOTBAR.map((id) => ({ id, count: id === LANTERN ? this.lanterns : undefined })),
      mining: {
        progress: this.miningProgress,
        name: this.target ? blockDef(this.world.get(this.target.x, this.target.y, this.target.z)).name : '',
      },
      day: Math.floor(this.gloom.clock / DAY_LENGTH) + 1,
      timeLabel: this.gloom.timeLabel,
      dayPhase: this.gloom.phase,
      darkness: this.gloom.darkness,
      gloomWarning: this.gloom.isNight && this.gloom.darkness > 0.35,
      time: this.time,
      hudHidden: false,
    };
    if (this.shotUi) Object.assign(state, this.shotUi);
    return state;
  }

  render(sceneOverride) {
    const cam = this.buildView();
    if (this.meshDirty) this.rebuildMesh();
    const palette = this.gloom.palette();
    const phase = this.gloom.phase;
    const elev = Math.sin(phase * Math.PI * 2);
    const sunX = 0.5 + 0.4 * Math.cos(phase * Math.PI * 2);
    const sunY = 0.16 + elev * 0.62;
    const sunStrength = Math.max(0, Math.min(1, elev * 1.8)) * (1 - this.gloom.darkness * 0.9) + 0.06;

    const glows = this.shards.glowing();
    for (const lantern of this.world.lanterns) {
      glows.push({
        x: lantern.x,
        y: lantern.y,
        z: lantern.z,
        size: 3.2,
        color: [1.0, 0.66, 0.24],
        alpha: 0.5 + Math.sin(this.time * 2.7 + lantern.x) * 0.08,
      });
    }

    const scene = {
      proj: cam.proj,
      view: cam.view,
      eye: cam.eye,
      right: cam.right,
      up: cam.up,
      fogColor: palette.fog,
      fogStart: this.gloom.darkness > 0.5 ? 18 : 26,
      fogEnd: this.gloom.darkness > 0.5 ? 74 : 112,
      skyTop: palette.top,
      skyBottom: palette.bottom,
      sunX,
      sunY,
      sunStrength,
      shards: this.shards.visible(),
      glowPoints: glows,
      highlight: this.target,
      time: this.freeCamera ? 4.25 : this.time,
    };
    if (sceneOverride) Object.assign(scene, sceneOverride);
    this.renderer.draw(scene);
    this.hud.draw(this.hudState());
  }

  /** Draw the title vista: a slow pan across the isles before the run starts. */
  renderTitle() {
    if (!this.freeCamera) {
      this.freeCamera = {
        eye: [32.5, 35.5, 51.5],
        yaw: 0.02 + Math.sin(this.time * 0.06) * 0.05,
        pitch: -0.07,
        flipped: false,
        fov: 74,
      };
      this.hudStateTitle = true;
    }
    this.render();
    this.freeCamera = null;
  }
}
