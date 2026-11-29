// The heads-up display: hearts, shard pips, credits, hotbar, crosshair, objective, clock,
// mining progress, Gloom vignette and toasts, drawn on a 2D canvas over the WebGL view.
// The market, title and end cards are HTML so their text stays crisp at any size.
const HOTBAR_NAMES = { 1: 'GRASS', 2: 'DIRT', 3: 'STONE', 8: 'LANTERN' };
const HOTBAR_COLORS = { 1: ['#5f9a45', '#3d6a2d'], 2: ['#a5764c', '#6f4c2e'], 3: ['#9a9da6', '#666a73'], 8: ['#ffd071', '#b47a24'] };

export class Hud {
  constructor(elements, onBuy) {
    this.canvas = elements.hud;
    this.ctx = this.canvas.getContext('2d');
    this.titleEl = elements.title;
    this.endEl = elements.end;
    this.marketEl = elements.market;
    this.marketShards = elements.marketShards;
    this.toasts = [];
    this.marketOpen = false;
    this.width = 0;
    this.height = 0;

    for (const button of this.marketEl.querySelectorAll('[data-buy]')) {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        if (onBuy) onBuy(button.dataset.buy);
      });
    }
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight));
    if (this.width !== w || this.height !== h || this.canvas.width !== Math.floor(w * dpr)) {
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.dpr = dpr;
    }
    return dpr;
  }

  toast(text, life = 3.4) {
    this.toasts.push({ text, life, max: life });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  tick(dt) {
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);
  }

  setTitle(visible) {
    this.titleEl.classList.toggle('hidden', !visible);
  }

  setEnd(visible, data = {}) {
    this.endEl.classList.toggle('hidden', !visible);
    if (!visible) return;
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('end-kicker', data.kicker || 'RUN OVER');
    set('end-title', data.title || 'THE GLOOM TOOK THE ISLE');
    set('end-reason', data.reason || '');
    set('end-shards', `${data.shards ?? 0} / ${data.total ?? 6}`);
    set('end-credits', String(data.credits ?? 0));
    set('end-mined', String(data.mined ?? 0));
  }

  setMarket(open, data) {
    this.marketOpen = open;
    this.marketEl.classList.toggle('hidden', !open);
    if (!open) return;
    this.marketShards.textContent = String(data.shards);
    for (const button of this.marketEl.querySelectorAll('[data-buy]')) {
      const key = button.dataset.buy;
      const owned = key === 'pick' ? data.pick : key === 'boots' ? data.boots : false;
      const cost = key === 'lanterns' ? 1 : 2;
      button.disabled = owned || data.shards < cost;
      const info = button.querySelector('.info i');
      if (info) {
        if (owned) info.textContent = 'Installed. It is yours for this run.';
        else if (key === 'pick') info.textContent = 'Mines 2.2x faster and cracks stone sooner.';
        else if (key === 'boots') info.textContent = 'Jump higher and land safe from any fall.';
        else info.textContent = `Three lanterns. Placed light holds the Gloom back. You carry ${data.lanterns}.`;
      }
      const costEl = button.querySelector('.cost');
      if (costEl) costEl.textContent = owned ? 'OWNED' : `${cost} \u2726`;
    }
  }

  draw(state) {
    const dpr = this.resizeCanvas();
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);
    if (state.hudHidden) return;

    const amber = '#f5b64b';
    const ink = 'rgba(8, 10, 14, 0.72)';
    const panel = (x, y, pw, ph) => {
      ctx.fillStyle = ink;
      ctx.strokeStyle = 'rgba(255, 226, 170, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, y, pw, ph, 4);
      ctx.fill();
      ctx.stroke();
    };

    this.drawGloom(ctx, w, h, state);
    this.drawObjective(ctx, w, h, state, amber, panel);
    this.drawClock(ctx, w, state, amber, panel);
    this.drawHealth(ctx, h, state, panel);
    this.drawHotbar(ctx, w, h, state, amber, panel);
    this.drawCrosshair(ctx, w, h, state, amber);
    this.drawGravity(ctx, w, state);
    this.drawHint(ctx, w, h);
    this.drawToasts(ctx, w, h);
    if (state.player.hurtCooldown > 0.05) {
      ctx.strokeStyle = `rgba(255, 60, 50, ${0.5 * state.player.hurtCooldown})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, w, h);
    }
  }

  drawGloom(ctx, w, h, state) {
    const d = state.darkness || 0;
    if (d > 0.02) {
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(20, 4, 32, 0)');
      grad.addColorStop(1, `rgba(26, 5, 40, ${0.62 * d})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    if (state.gloomWarning) {
      const pulse = 0.55 + Math.sin(state.time * 4) * 0.25;
      ctx.fillStyle = `rgba(210, 120, 255, ${pulse})`;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('THE GLOOM IS RISING  \u2014  LIGHT IT OR LOSE THE GRASS', w / 2, 76);
      ctx.textAlign = 'left';
    }
  }

  drawObjective(ctx, w, h, state, amber, panel) {
    const x = 22;
    const y = 22;
    const pw = Math.min(360, w - 44);
    panel(x, y, pw, 104);
    ctx.fillStyle = amber;
    ctx.font = '700 10px ui-monospace, monospace';
    ctx.fillText('OBJECTIVE', x + 14, y + 21);
    ctx.fillStyle = '#efe5d4';
    ctx.font = '500 12px ui-monospace, monospace';
    const lines = this.wrap(ctx, state.objective, pw - 28);
    lines.slice(0, 3).forEach((line, i) => ctx.fillText(line, x + 14, y + 40 + i * 16));

    // Shard pips.
    const py = y + 90;
    ctx.fillStyle = '#93a6b8';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.fillText('SKY SHARDS', x + 14, py + 1);
    for (let i = 0; i < state.totalShards; i++) {
      const cx = x + 104 + i * 20;
      ctx.save();
      ctx.translate(cx, py - 3);
      ctx.rotate(Math.PI / 4);
      if (i < state.shards) {
        ctx.fillStyle = '#86e8ff';
        ctx.shadowColor = '#66d8ff';
        ctx.shadowBlur = 8;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = 'rgba(134, 232, 255, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-5, -5, 10, 10);
      }
      ctx.restore();
    }
  }

  drawClock(ctx, w, state, amber, panel) {
    const pw = 184;
    const x = w - pw - 22;
    const y = 22;
    panel(x, y, pw, 64);
    ctx.fillStyle = '#efe5d4';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(`DAY ${state.day}  \u00b7  ${state.timeLabel}`, x + 14, y + 22);
    ctx.fillStyle = '#8f8678';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.fillText('ISLE CLOCK', x + 14, y + 38);
    ctx.fillStyle = '#f4e2b8';
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${state.credits} CR`, x + pw - 14, y + 22);
    ctx.textAlign = 'left';

    // Day arc.
    const bx = x + 14;
    const by = y + 52;
    const bw = pw - 28;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = amber;
    ctx.fillRect(bx, by, bw * state.dayPhase, 4);
    const nightStart = 0.58;
    ctx.fillStyle = 'rgba(180, 110, 255, 0.55)';
    ctx.fillRect(bx + bw * nightStart, by, bw * (0.97 - nightStart), 4);
    ctx.fillStyle = '#fff3d0';
    ctx.fillRect(bx + bw * state.dayPhase - 1, by - 2, 2, 8);
  }

  drawHealth(ctx, h, state, panel) {
    const x = 22;
    const y = h - 66;
    panel(x, y, 172, 44);
    ctx.fillStyle = '#9c8f7e';
    ctx.font = '700 9px ui-monospace, monospace';
    ctx.fillText('VITALS', x + 12, y + 15);
    const cell = 3;
    const pattern = [
      [0, 1, 0, 1, 0],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
      [0, 1, 1, 1, 0],
      [0, 0, 1, 0, 0],
    ];
    for (let i = 0; i < 10; i++) {
      const hx = x + 12 + (i % 5) * 22;
      const hy = y + 22 + Math.floor(i / 5) * 12;
      const full = i < state.player.health;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          if (!pattern[row][col]) continue;
          ctx.fillStyle = full ? (i < 3 ? '#ff6a5a' : '#ff9f6a') : 'rgba(255, 255, 255, 0.12)';
          ctx.fillRect(hx + col * cell, hy + row * cell, cell - 0.6, cell - 0.6);
        }
      }
    }
  }

  drawHotbar(ctx, w, h, state, amber, panel) {
    const slots = state.hotbar;
    const size = 54;
    const gap = 7;
    const total = slots.length * size + (slots.length - 1) * gap;
    const x0 = (w - total) / 2;
    const y = h - size - 26;
    panel(x0 - 8, y - 8, total + 16, size + 30);
    slots.forEach((slot, i) => {
      const x = x0 + i * (size + gap);
      const selected = i === state.selected;
      ctx.fillStyle = selected ? 'rgba(245, 182, 75, 0.14)' : 'rgba(255, 255, 255, 0.04)';
      ctx.strokeStyle = selected ? amber : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, 3);
      ctx.fill();
      ctx.stroke();

      const colors = HOTBAR_COLORS[slot.id] || ['#888', '#555'];
      const ix = x + 12;
      const iy = y + 10;
      ctx.fillStyle = colors[0];
      ctx.fillRect(ix, iy, 30, 26);
      ctx.fillStyle = colors[1];
      ctx.fillRect(ix, iy + 26, 30, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(ix, iy, 30, 4);

      ctx.fillStyle = selected ? amber : '#bfb6a7';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(String(i + 1), x + 6, y + 13);
      ctx.fillStyle = '#efe5d4';
      ctx.font = '600 8px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(HOTBAR_NAMES[slot.id] || 'BLOCK', x + size / 2, y + size - 6);
      if (slot.count !== undefined) {
        ctx.textAlign = 'right';
        ctx.fillStyle = slot.count > 0 ? '#ffd98a' : '#7d7468';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillText(String(slot.count), x + size - 6, y + size - 18);
      }
      ctx.textAlign = 'left';
    });
  }

  drawCrosshair(ctx, w, h, state, amber) {
    const cx = w / 2;
    const cy = h / 2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 3;
    this.cross(ctx, cx, cy);
    ctx.strokeStyle = amber;
    ctx.lineWidth = 1.4;
    this.cross(ctx, cx, cy);

    if (state.mining && state.mining.progress > 0.02) {
      const p = Math.min(1, state.mining.progress);
      ctx.beginPath();
      ctx.arc(cx, cy, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      ctx.strokeStyle = 'rgba(255, 217, 138, 0.95)';
      ctx.lineWidth = 3;
      ctx.stroke();
      if (state.mining.name) {
        ctx.fillStyle = 'rgba(255, 236, 200, 0.8)';
        ctx.font = '600 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(state.mining.name.toUpperCase(), cx, cy + 38);
        ctx.textAlign = 'left';
      }
    }
  }

  cross(ctx, cx, cy) {
    const gap = 5;
    const len = 10;
    ctx.beginPath();
    ctx.moveTo(cx - gap - len, cy);
    ctx.lineTo(cx - gap, cy);
    ctx.moveTo(cx + gap, cy);
    ctx.lineTo(cx + gap + len, cy);
    ctx.moveTo(cx, cy - gap - len);
    ctx.lineTo(cx, cy - gap);
    ctx.moveTo(cx, cy + gap);
    ctx.lineTo(cx, cy + gap + len);
    ctx.stroke();
  }

  drawGravity(ctx, w, state) {
    if (!state.player.flipped) return;
    const text = '\u25b2  GRAVITY INVERTED  \u25b2';
    ctx.font = '800 12px ui-monospace, monospace';
    const tw = ctx.measureText(text).width;
    const x = w / 2 - tw / 2 - 16;
    const y = 22;
    ctx.fillStyle = 'rgba(8, 24, 30, 0.78)';
    ctx.strokeStyle = 'rgba(134, 232, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, tw + 32, 30, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9cefff';
    ctx.fillText(text, x + 16, y + 20);
  }

  drawHint(ctx, w, h) {
    ctx.fillStyle = 'rgba(222, 213, 198, 0.45)';
    ctx.font = '500 9px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('WASD MOVE  \u00b7  SPACE JUMP  \u00b7  LMB MINE  \u00b7  RMB PLACE', w - 22, h - 88);
    ctx.fillText('1\u20134 BLOCK  \u00b7  E MARKET  \u00b7  R REBUILD', w - 22, h - 75);
    ctx.textAlign = 'left';
  }

  drawToasts(ctx, w, h) {
    let y = h - 170;
    for (const t of this.toasts) {
      const alpha = Math.min(1, t.life * 1.6);
      ctx.globalAlpha = alpha;
      ctx.font = '700 12px ui-monospace, monospace';
      const tw = ctx.measureText(t.text).width;
      ctx.fillStyle = 'rgba(8, 10, 14, 0.8)';
      ctx.beginPath();
      ctx.roundRect(w / 2 - tw / 2 - 14, y - 17, tw + 28, 26, 3);
      ctx.fill();
      ctx.fillStyle = '#ffe2a8';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, w / 2, y);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
      y -= 32;
    }
  }

  wrap(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
}
