// The 2D layer over the WebGL view: the title card, the in-game HUD (shards, embers,
// health, altitude, gravity, hotbar, mining ring, clock), the Flipper's Market, the end
// screens and the projected glow of every Sky Shard still out there.
import { BLOCK, BLOCKS, HOTBAR, SHARD_GOAL, UPGRADES } from './config.js';

const INK = 'rgba(9, 17, 23, 0.78)';
const LINE = 'rgba(150, 226, 196, 0.30)';
const MINT = '#7bd9a5';
const AMBER = '#ffc24b';
const CORAL = '#e86f6b';
const PAPER = '#eaf5f0';
const MUTED = 'rgba(234, 245, 240, 0.62)';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, color = MUTED, align = 'left', weight = '600') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function diamond(ctx, x, y, size, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.72, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.72, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** The little 3D-ish cube swatch used by the hotbar and the market. */
function blockSwatch(ctx, id, x, y, size) {
  const def = BLOCKS[id];
  if (!def) return;
  const rgb = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
  ctx.fillStyle = rgb(def.colors.side);
  ctx.fillRect(x, y + size * 0.28, size, size * 0.72);
  ctx.fillStyle = rgb(def.colors.top);
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.28);
  ctx.lineTo(x + size * 0.28, y);
  ctx.lineTo(x + size * 1.28, y);
  ctx.lineTo(x + size, y + size * 0.28);
  ctx.closePath();
  ctx.fill();
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1;
    this.height = 1;
    this.banner = null;
    this.flash = 0;
    this.hurtFlash = 0;
    this.blink = 0;
  }

  resize(width, height, ratio) {
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = width;
    this.height = height;
  }

  showBanner(text, kind = 'info', seconds = 4) {
    this.banner = { text, kind, time: seconds, total: seconds };
  }

  flipFlash() {
    this.flash = 1;
  }

  damageFlash() {
    this.hurtFlash = 1;
  }

  update(dt) {
    this.blink += dt;
    if (this.banner) {
      this.banner.time -= dt;
      if (this.banner.time <= 0) this.banner = null;
    }
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.9);
  }

  draw(state) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    if (state.mode === 'title') {
      this.drawTitle(state);
      return;
    }
    this.drawWorldGlows(state);
    if (state.mode !== 'end') this.drawPlay(state);
    if (state.mode === 'shop') this.drawShop(state);
    if (state.mode === 'end') this.drawEnd(state);
  }

  drawWorldGlows(state) {
    for (const shard of state.shardSprites) {
      const size = Math.max(5, Math.min(26, 900 / Math.max(6, shard.depth)));
      const ctx = this.ctx;
      const glow = ctx.createRadialGradient(shard.x, shard.y, 0, shard.x, shard.y, size * 2.6);
      const tint = shard.sky ? '255, 194, 75' : '120, 226, 255';
      glow.addColorStop(0, `rgba(${tint}, 0.65)`);
      glow.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(shard.x, shard.y, size * 2.6, 0, Math.PI * 2);
      ctx.fill();
      diamond(ctx, shard.x, shard.y, size, shard.sky ? AMBER : '#8fe3f2');
      diamond(ctx, shard.x, shard.y, size * 0.45, 'rgba(255,255,255,0.85)');
    }
  }

  drawTitle(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(6, 12, 18, 0.78)');
    shade.addColorStop(0.55, 'rgba(6, 12, 18, 0.42)');
    shade.addColorStop(1, 'rgba(6, 12, 18, 0.86)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.letterSpacing = '10px';
    const gradient = ctx.createLinearGradient(cx - 300, 0, cx + 300, 0);
    gradient.addColorStop(0, '#9ff0c6');
    gradient.addColorStop(0.5, '#eafff4');
    gradient.addColorStop(1, '#ffc24b');
    ctx.fillStyle = gradient;
    ctx.font = `800 ${Math.round(Math.min(96, w * 0.082))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText('FLIPSTONE', cx + 5, h * 0.36);
    ctx.fillText('ISLES', cx + 5, h * 0.36 + Math.min(96, w * 0.082) * 1.02);
    ctx.restore();

    ctx.fillStyle = AMBER;
    ctx.fillRect(cx - 90, h * 0.36 + Math.min(96, w * 0.082) * 1.18, 180, 3);

    label(ctx, 'DIG TO THE AMBER BED.  BREAK IT.  FALL UP.', cx, h * 0.36 + Math.min(96, w * 0.082) * 1.55, 15, PAPER, 'center', '600');
    label(
      ctx,
      'Six Sky Shards hang between two gravities. Bring them home before the Gloom does.',
      cx,
      h * 0.36 + Math.min(96, w * 0.082) * 1.55 + 26,
      13,
      MUTED,
      'center',
      '400',
    );

    const controls = 'WASD move   ·   SPACE jump   ·   MOUSE look   ·   LMB mine   ·   RMB place   ·   1-4 blocks   ·   E market   ·   R restart';
    label(ctx, controls, cx, h * 0.74, 12.5, MUTED, 'center', '500');

    const pulse = 0.55 + 0.45 * Math.sin(this.blink * 3.2);
    ctx.globalAlpha = pulse;
    panel(ctx, cx - 150, h * 0.79, 300, 46, 23);
    label(ctx, 'PRESS ENTER TO DESCEND', cx, h * 0.79 + 29, 14, AMBER, 'center', '700');
    ctx.globalAlpha = 1;

    label(ctx, 'A Freebuff build for make.fun', cx, h - 24, 11, 'rgba(234,245,240,0.4)', 'center', '500');
  }

  drawPlay(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const player = state.player;

    // Dark edges and a gloom wash.
    const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.92);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(2,6,10,0.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    if (state.gloom.strength > 0.05) {
      ctx.fillStyle = `rgba(40, 12, 52, ${0.24 * state.gloom.strength})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.hurtFlash > 0) {
      ctx.fillStyle = `rgba(232, 90, 90, ${0.32 * this.hurtFlash})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 226, 150, ${0.4 * this.flash})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Shards and embers, top left.
    panel(ctx, 22, 20, 190, 78, 10);
    label(ctx, 'SKY SHARDS', 38, 42, 11, MUTED);
    for (let i = 0; i < SHARD_GOAL; i++) {
      diamond(ctx, 44 + i * 21, 62, 7, i < state.shards.taken ? AMBER : 'rgba(255,255,255,0.16)');
    }
    label(ctx, `${state.shards.taken} / ${SHARD_GOAL}`, 196, 46, 13, PAPER, 'right', '700');
    label(ctx, `EMBERS ${state.embers}`, 38, 86, 11, AMBER, 'left', '700');

    // Clock and Gloom warning, top right.
    const clockW = 214;
    const clockX = w - clockW - 22;
    panel(ctx, clockX, 20, clockW, 78, 10);
    label(ctx, `DAY ${state.gloom.day}`, clockX + 14, 42, 11, MUTED);
    const phase = state.gloom.time;
    const barW = clockW - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(clockX + 14, 50, barW, 6);
    ctx.fillStyle = state.gloom.isNight() ? CORAL : AMBER;
    ctx.fillRect(clockX + 14, 50, barW * phase, 6);
    ctx.fillStyle = PAPER;
    const sunX = clockX + 14 + barW * phase;
    ctx.beginPath();
    ctx.arc(sunX, 53, 4.5, 0, Math.PI * 2);
    ctx.fill();
    const gloomText = state.gloom.isNight() ? 'THE GLOOM IS HERE' : `GLOOM IN ${Math.max(0, Math.round((0.66 - phase) * 150))}s`;
    label(ctx, gloomText, clockX + 14, 78, 11, state.gloom.isNight() ? CORAL : MUTED, 'left', '700');
    if (state.gloom.isNight()) {
      label(ctx, `${Math.max(0, Math.round(state.gloom.front))}m`, clockX + clockW - 14, 78, 11, CORAL, 'right', '700');
    }

    // Altitude and gravity, bottom left.
    const altX = 26;
    const altTop = h * 0.42;
    const altH = h * 0.3;
    ctx.fillStyle = 'rgba(9,17,23,0.66)';
    ctx.beginPath();
    ctx.roundRect(altX, altTop, 12, altH, 6);
    ctx.fill();
    const alt = Math.min(1, Math.max(0, player.pos.y / 120));
    ctx.fillStyle = MINT;
    const markerY = altTop + altH * (1 - alt);
    ctx.fillRect(altX + 2, markerY - 1.5, 8, 3);
    label(ctx, player.gravityUp ? 'GRAVITY ↑' : 'GRAVITY ↓', altX + 22, altTop + 10, 11, player.gravityUp ? AMBER : MINT, 'left', '700');
    label(ctx, `ALT ${Math.round(player.pos.y)}`, altX + 22, altTop + 28, 11, MUTED);
    label(ctx, player.gravityUp ? 'THE SKY IS FLOOR' : 'THE HILLS ARE FLOOR', altX + 22, altTop + 44, 9.5, 'rgba(234,245,240,0.42)');

    // Health and hotbar, bottom centre.
    const inv = state.inventory;
    const slot = 46;
    const gap = 8;
    const barW2 = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
    const bx = w / 2 - barW2 / 2;
    const by = h - 78;
    const healthW = 220;
    ctx.fillStyle = 'rgba(9,17,23,0.72)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - healthW / 2, by - 26, healthW, 10, 5);
    ctx.fill();
    const healthFrac = Math.max(0, player.health / 100);
    const healthColor = healthFrac > 0.5 ? MINT : healthFrac > 0.25 ? AMBER : CORAL;
    ctx.fillStyle = healthColor;
    ctx.beginPath();
    ctx.roundRect(w / 2 - healthW / 2 + 2, by - 24, (healthW - 4) * healthFrac, 6, 3);
    ctx.fill();
    label(ctx, `${Math.max(0, Math.round(player.health))}`, w / 2 - healthW / 2 - 10, by - 17, 11, healthColor, 'right', '700');

    HOTBAR.forEach((id, index) => {
      const x = bx + index * (slot + gap);
      const selected = index === state.selected;
      ctx.beginPath();
      ctx.roundRect(x, by, slot, slot, 8);
      ctx.fillStyle = selected ? 'rgba(255, 194, 75, 0.16)' : 'rgba(9,17,23,0.74)';
      ctx.fill();
      ctx.strokeStyle = selected ? AMBER : LINE;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      blockSwatch(ctx, id, x + 12, by + 12, 14);
      const count = inv[id] || 0;
      label(ctx, `${index + 1}`, x + 6, by + slot - 6, 9, MUTED, 'left', '700');
      label(ctx, `${count}`, x + slot - 6, by + slot - 6, 10, count > 0 ? PAPER : CORAL, 'right', '700');
    });
    label(ctx, BLOCKS[HOTBAR[state.selected]]?.name.toUpperCase() || '', w / 2, by + slot + 18, 10.5, MUTED, 'center', '600');

    // Crosshair and mining feedback.
    const cx = w / 2;
    const cy = h / 2;
    ctx.strokeStyle = 'rgba(234,245,240,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx - 2, cy);
    ctx.moveTo(cx + 2, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy - 2);
    ctx.moveTo(cx, cy + 2);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();
    if (state.target) {
      if (state.mineProgress > 0) {
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.mineProgress);
        ctx.stroke();
      }
      label(ctx, state.target, cx, cy + 42, 11.5, PAPER, 'center', '600');
    }

    // Controls hint, bottom right.
    label(ctx, 'LMB mine · RMB place · E market · R restart', w - 24, h - 20, 10.5, 'rgba(234,245,240,0.42)', 'right', '500');

    if (state.hint) {
      panel(ctx, w / 2 - 150, h - 132, 300, 34, 17);
      label(ctx, state.hint, w / 2, h - 110, 12, AMBER, 'center', '700');
    }

    this.drawBanner();
  }

  drawBanner() {
    if (!this.banner) return;
    const ctx = this.ctx;
    const alpha = Math.min(1, this.banner.time / 0.5);
    ctx.globalAlpha = alpha;
    const y = 120;
    ctx.textAlign = 'center';
    ctx.font = '700 17px ui-sans-serif, system-ui, sans-serif';
    const width = ctx.measureText(this.banner.text).width + 48;
    panel(ctx, this.width / 2 - width / 2, y - 26, width, 40, 20);
    ctx.fillStyle = this.banner.kind === 'gloom' ? CORAL : this.banner.kind === 'good' ? AMBER : PAPER;
    ctx.fillText(this.banner.text, this.width / 2, y);
    ctx.globalAlpha = 1;
  }

  drawShop(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.fillStyle = 'rgba(4, 9, 14, 0.66)';
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(760, w - 60);
    const ph = 400;
    const px = w / 2 - pw / 2;
    const py = h / 2 - ph / 2;
    panel(ctx, px, py, pw, ph, 18);
    ctx.fillStyle = AMBER;
    ctx.fillRect(px + 28, py + 62, 54, 3);
    label(ctx, "THE FLIPPER'S MARKET", px + 28, py + 48, 24, PAPER, 'left', '800');
    label(ctx, 'Between flips, shards buy what the dark cannot take.', px + 28, py + 84, 12.5, MUTED, 'left', '400');
    label(ctx, `EMBERS ${state.embers}`, px + pw - 28, py + 48, 14, AMBER, 'right', '800');
    label(ctx, `SHARDS ${state.shards.taken}/${SHARD_GOAL}`, px + pw - 28, py + 70, 11, MUTED, 'right', '600');

    UPGRADES.forEach((upgrade, i) => {
      const cw = (pw - 56 - 32) / 3;
      const cx = px + 28 + i * (cw + 16);
      const cy = py + 108;
      const owned = state.upgrades[upgrade.id];
      const affordable = state.embers >= upgrade.cost;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cw, 200, 12);
      ctx.fillStyle = owned ? 'rgba(123, 217, 165, 0.10)' : 'rgba(255,255,255,0.035)';
      ctx.fill();
      ctx.strokeStyle = owned ? MINT : affordable ? AMBER : LINE;
      ctx.lineWidth = owned ? 2 : 1;
      ctx.stroke();
      label(ctx, `${i + 1}`, cx + 14, cy + 26, 10, MUTED, 'left', '700');
      label(ctx, upgrade.name, cx + 14, cy + 52, 15, owned ? MINT : PAPER, 'left', '700');
      ctx.fillStyle = owned ? MINT : affordable ? AMBER : 'rgba(234,245,240,0.35)';
      ctx.font = '800 20px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(owned ? 'OWNED' : `${upgrade.cost} ✦`, cx + 14, cy + 92);
      ctx.fillStyle = MUTED;
      ctx.font = '400 12px ui-sans-serif, system-ui, sans-serif';
      const words = upgrade.text.split(' ');
      let line = '';
      let ly = cy + 122;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > cw - 28) {
          ctx.fillText(line, cx + 14, ly);
          line = word;
          ly += 17;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, cx + 14, ly);
    });

    label(ctx, '1 2 3 buy   ·   E close   ·   shards are worth 3 embers each', px + pw / 2, py + ph - 26, 11.5, MUTED, 'center', '500');
  }

  drawEnd(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.fillStyle = state.result === 'win' ? 'rgba(8, 22, 20, 0.72)' : 'rgba(16, 8, 12, 0.76)';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const title =
      state.result === 'win' ? 'THE ISLES ARE LIT' : state.cause === 'void' ? 'LOST TO THE HIGH VOID' : state.cause === 'gloom' ? 'THE GLOOM TOOK YOU' : 'THE FALL BROKE YOU';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.letterSpacing = '6px';
    ctx.fillStyle = state.result === 'win' ? AMBER : CORAL;
    ctx.font = `800 ${Math.round(Math.min(62, w * 0.055))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillText(title, cx + 3, h * 0.4);
    ctx.restore();

    label(
      ctx,
      state.result === 'win' ? 'Six shards, two gravities, one isle that remembers.' : 'The isles keep what you built. Try again with more light.',
      cx,
      h * 0.4 + 36,
      14,
      PAPER,
      'center',
      '500',
    );

    const stats = [
      ['SHARDS', `${state.shards.taken} / ${SHARD_GOAL}`],
      ['DAY', `${state.gloom.day}`],
      ['BLOCKS BROKEN', `${state.player.broken}`],
      ['BLOCKS PLACED', `${state.player.placed}`],
    ];
    const panelW = Math.min(560, w - 80);
    panel(ctx, cx - panelW / 2, h * 0.52, panelW, 86, 12);
    stats.forEach(([key, value], i) => {
      const x = cx - panelW / 2 + 20 + i * ((panelW - 40) / 4);
      label(ctx, key, x, h * 0.52 + 30, 9.5, MUTED, 'left', '700');
      label(ctx, value, x, h * 0.52 + 58, 20, PAPER, 'left', '800');
    });

    const pulse = 0.6 + 0.4 * Math.sin(this.blink * 3.2);
    ctx.globalAlpha = pulse;
    panel(ctx, cx - 140, h * 0.72, 280, 44, 22);
    label(ctx, 'PRESS R TO DESCEND AGAIN', cx, h * 0.72 + 28, 13, AMBER, 'center', '700');
    ctx.globalAlpha = 1;
    label(ctx, 'E opens the market once you are back', cx, h * 0.72 + 66, 11, MUTED, 'center', '500');
  }
}
