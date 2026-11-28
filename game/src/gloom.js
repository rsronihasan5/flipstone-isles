// The second system: a day/night clock and the Gloom, a shadow front that rolls in from
// the far edge each night. Anything on the surface without a lantern's light is turned to
// Ash as it passes, and a player caught in it without light is drained. Dawn pulls the
// front back; the Ash it left behind stays, so the isle remembers every night.
import { BLOCK, DAY_LENGTH, GLOOM_END, GLOOM_START, WORLD_Z } from './config.js';

const smoothstep = (a, b, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export class Gloom {
  constructor(world) {
    this.world = world;
    this.reset();
  }

  reset() {
    this.time = 0.28; // morning
    this.day = 1;
    this.front = WORLD_Z + 8;
    this.strength = 0;
    this.ashTimer = 0;
    this.damageTimer = 0;
    this.warned = false;
    this.ashCount = 0;
    this.elapsed = 0;
  }

  isNight() {
    return this.time > GLOOM_START && this.time < GLOOM_END;
  }

  /** Seconds until the Gloom front reaches a given z, for the HUD's warning. */
  secondsUntilReach(z) {
    if (!this.isNight() || this.front < z) return Infinity;
    return (this.front - z) / 3.4;
  }

  update(dt, player, hooks) {
    this.elapsed += dt;
    const previous = this.time;
    this.time = (this.time + dt / DAY_LENGTH) % 1;
    if (this.time < previous) this.day += 1;

    const dusk = smoothstep(GLOOM_START - 0.05, GLOOM_START + 0.03, this.time);
    const dawn = 1 - smoothstep(GLOOM_END - 0.02, GLOOM_END + 0.04, this.time);
    const target = Math.min(dusk, dawn);
    this.strength += (target - this.strength) * Math.min(1, dt * 1.6);

    if (this.isNight()) {
      this.front -= dt * 3.4;
      if (!this.warned && this.time > GLOOM_START - 0.07) {
        this.warned = true;
        hooks.warn('THE GLOOM RISES — light your ground', 'gloom');
      }
    } else {
      this.front += dt * 34;
      if (this.front > WORLD_Z + 20) {
        this.front = WORLD_Z + 20;
        this.warned = false;
      }
    }
    this.front = Math.max(-10, Math.min(WORLD_Z + 20, this.front));

    this.ashTimer -= dt;
    if (this.ashTimer <= 0 && this.front < WORLD_Z + 4) {
      this.ashTimer = 0.14;
      this.ashifyAround(player, hooks);
    }

    if (this.inGloom(player.pos.z) && this.strength > 0.45) {
      const shielded = this.litByLamp(player.pos.x, player.pos.y + 1, player.pos.z, 7.5);
      if (!shielded) {
        player.health -= 11 * dt;
        this.damageTimer += dt;
        if (this.damageTimer > 0.9) {
          this.damageTimer = 0;
          hooks.hurt();
        }
      }
    }

    return {
      night: this.strength,
      front: this.front,
      strength: this.strength,
      seconds: this.front,
    };
  }

  inGloom(z) {
    return this.strength > 0.35 && z > this.front;
  }

  litByLamp(x, y, z, radius) {
    for (const lamp of this.world.lamps) {
      const dx = lamp.x - x;
      const dy = lamp.y - y;
      const dz = lamp.z - z;
      if (dx * dx + dy * dy + dz * dz < radius * radius) return true;
    }
    return false;
  }

  /** Turns the top blocks of the passing front to Ash, or crumbles Ash from older nights. */
  ashifyAround(player, hooks) {
    const world = this.world;
    const px = Math.floor(player.pos.x);
    const zStart = Math.max(0, Math.floor(this.front) - 1);
    const zEnd = Math.min(WORLD_Z - 1, Math.floor(this.front) + 3);
    const secondNight = this.day > 1;
    for (let x = Math.max(0, px - 22); x <= Math.min(world.sx - 1, px + 22); x++) {
      for (let z = zStart; z <= zEnd; z++) {
        const top = world.heightAt(x, z);
        for (let y = top; y > Math.max(0, top - 4); y--) {
          const id = world.get(x, y, z);
          if (id === BLOCK.AIR || id === BLOCK.LAMP || id === BLOCK.FLIP) continue;
          if (this.litByLamp(x + 0.5, y + 0.5, z + 0.5, 7.5)) continue;
          if (id === BLOCK.ASH) {
            if (secondNight && (x * 7 + z * 13 + y) % 5 === 0) {
              world.set(x, y, z, BLOCK.AIR);
              this.ashCount++;
            }
            continue;
          }
          world.set(x, y, z, BLOCK.ASH);
          this.ashCount++;
        }
      }
    }
    if (this.ashCount > 0 && hooks.ash) hooks.ash(this.ashCount);
    world.recomputeHeight();
  }

  /** 0 at noon, 1 at midnight, for the sky and HUD clock. */
  nightFactor() {
    return this.strength;
  }
}
