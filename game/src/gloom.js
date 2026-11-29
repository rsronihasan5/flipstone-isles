// Day/night cycle and the Gloom. Each night a dark front rolls across the surface from
// the far edge; exposed grass behind it turns to ash unless a placed lantern holds it back.
import { DAY_LENGTH, NIGHT_END, NIGHT_START, WORLD_SIZE } from './config.js';

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export class Gloom {
  constructor(seed = 7) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.clock = DAY_LENGTH * 0.32;
    this.darkness = 0;
    this.frontZ = -24;
    this.ashTimer = 0;
    this.attackTimer = 0;
    this.night = false;
    this.announced = false;
  }

  get phase() {
    return (this.clock % DAY_LENGTH) / DAY_LENGTH;
  }

  get isNight() {
    return this.night;
  }

  get timeLabel() {
    const p = this.phase;
    if (p < 0.06) return 'DAWN';
    if (p < NIGHT_START - 0.08) return 'DAY';
    if (p < NIGHT_START) return 'DUSK';
    if (p < NIGHT_END) return 'NIGHT';
    return 'DAWN';
  }

  /** Push the clock forward and, at night, the ash front with it. Returns true if the mesh changed. */
  update(dt, world, callbacks = {}) {
    this.clock += dt;
    const p = this.phase;
    const wasNight = this.night;
    this.night = p >= NIGHT_START && p < NIGHT_END;

    let target = 0;
    if (p >= NIGHT_START - 0.05 && p < NIGHT_START) target = smoothstep(NIGHT_START - 0.05, NIGHT_START, p);
    else if (this.night) target = 1;
    else if (p >= NIGHT_END && p < NIGHT_END + 0.05) target = 1 - smoothstep(NIGHT_END, NIGHT_END + 0.05, p);
    this.darkness = target;

    if (this.night) {
      const nightProgress = (p - NIGHT_START) / (NIGHT_END - NIGHT_START);
      this.frontZ = -10 + nightProgress * (WORLD_SIZE + 20);
      this.ashTimer += dt;
      if (this.ashTimer > 0.4) {
        this.ashTimer = 0;
        if (this.frontZ > 0 && world.applyGloom(this.frontZ, 7.5)) {
          if (callbacks.onAsh) callbacks.onAsh();
        }
      }
    } else {
      this.frontZ = -24;
      this.ashTimer = 0;
    }

    if (this.night && !wasNight && !this.announced) {
      this.announced = true;
      if (callbacks.onNightfall) callbacks.onNightfall();
    }
    if (!this.night && wasNight) {
      this.announced = false;
      if (callbacks.onDawn) callbacks.onDawn();
    }
    return this.night;
  }

  /** Sky and fog colours for the current darkness, pushed toward a sickly violet during Gloom. */
  palette() {
    const d = this.darkness;
    const dayTop = [0.35, 0.62, 0.9];
    const dayBottom = [0.7, 0.83, 0.93];
    const nightTop = [0.035, 0.035, 0.09];
    const nightBottom = [0.1, 0.08, 0.17];
    const mix = (a, b) => [
      a[0] + (b[0] - a[0]) * d,
      a[1] + (b[1] - a[1]) * d,
      a[2] + (b[2] - a[2]) * d,
    ];
    return {
      top: mix(dayTop, nightTop),
      bottom: mix(dayBottom, nightBottom),
      fog: mix([0.68, 0.8, 0.9], [0.17, 0.11, 0.21]),
      sun: Math.max(0, 1 - d * 1.4),
    };
  }
}
