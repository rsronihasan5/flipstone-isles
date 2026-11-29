// The first-person player. Gravity can point down (normal) or up (flipped); the body's
// collision box hangs from whichever surface is holding it, the camera rolls 180 degrees,
// and mouse looking inverts so the flipped view still steers where it feels it should.
import {
  EYE_HEIGHT,
  GRAVITY,
  JUMP_SPEED,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  TERMINAL_SPEED,
  WALK_SPEED,
} from './config.js';

const EPS = 0.0015;

export class Player {
  constructor(world) {
    this.world = world;
    this.maxHealth = 10;
    this.pickLevel = 0;
    this.boots = false;
    this.reset(world);
  }

  reset(world) {
    this.world = world || this.world;
    this.feet = { x: this.world.spawnPoint.x, y: this.world.spawnPoint.y, z: this.world.spawnPoint.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0.28;
    this.pitch = -0.06;
    this.flipped = false;
    this.grounded = true;
    this.health = this.maxHealth;
    this.hurtCooldown = 0;
    this.bob = 0;
    this.stepDistance = 0;
    this.fallSpeed = 0;
    this.justFlipped = 0;
    this.dead = false;
  }

  get gravity() {
    return this.flipped ? -1 : 1;
  }

  get eye() {
    return {
      x: this.feet.x,
      y: this.feet.y + this.gravity * EYE_HEIGHT,
      z: this.feet.z,
    };
  }

  get forward() {
    const cp = Math.cos(this.pitch);
    return {
      x: -Math.sin(this.yaw) * cp,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * cp,
    };
  }

  getFlatBasis() {
    return {
      fx: -Math.sin(this.yaw),
      fz: -Math.cos(this.yaw),
      rx: Math.cos(this.yaw),
      rz: -Math.sin(this.yaw),
    };
  }

  boxCollides() {
    const w = this.world;
    const r = PLAYER_RADIUS;
    const g = this.gravity;
    const minY = g > 0 ? this.feet.y : this.feet.y - PLAYER_HEIGHT;
    const maxY = g > 0 ? this.feet.y + PLAYER_HEIGHT : this.feet.y;
    const x0 = Math.floor(this.feet.x - r);
    const x1 = Math.floor(this.feet.x + r);
    const y0 = Math.floor(minY + EPS);
    const y1 = Math.floor(maxY - EPS);
    const z0 = Math.floor(this.feet.z - r);
    const z1 = Math.floor(this.feet.z + r);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (w.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  update(dt, input) {
    const g = this.gravity;
    const look = input.consumeLook();
    const invert = this.flipped ? -1 : 1;
    const sens = 0.0024;
    this.yaw -= look.dx * sens * invert;
    this.pitch -= look.dy * sens * invert;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));

    const basis = this.getFlatBasis();
    const fwd = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const side = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
    let wx = basis.fx * fwd + basis.rx * side;
    let wz = basis.fz * fwd + basis.rz * side;
    const len = Math.hypot(wx, wz);
    if (len > 0) {
      wx /= len;
      wz /= len;
    }
    const speed = WALK_SPEED * (this.boots ? 1.08 : 1);
    const accel = this.grounded ? 18 : 8;
    this.vel.x += (wx * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz * speed - this.vel.z) * Math.min(1, accel * dt);

    if (input.down('Space') && this.grounded) {
      this.vel.y = -g * JUMP_SPEED * (this.boots ? 1.22 : 1);
      this.grounded = false;
    }

    this.vel.y -= g * GRAVITY * dt;
    this.vel.y = Math.max(-TERMINAL_SPEED, Math.min(TERMINAL_SPEED, this.vel.y));

    // Horizontal movement, resolved one axis at a time against the voxel grid.
    this.feet.x += this.vel.x * dt;
    if (this.boxCollides()) {
      this.feet.x = this.resolveAxis('x', this.vel.x);
      this.vel.x = 0;
    }
    this.feet.z += this.vel.z * dt;
    if (this.boxCollides()) {
      this.feet.z = this.resolveAxis('z', this.vel.z);
      this.vel.z = 0;
    }

    // Vertical movement: the feet plane is the surface the body stands or hangs from.
    this.feet.y += this.vel.y * dt;
    this.grounded = false;
    if (this.boxCollides()) {
      this.resolveVertical();
    }
    this.checkGrounded();

    if (this.grounded) {
      const speedAbs = Math.hypot(this.vel.x, this.vel.z);
      this.stepDistance += speedAbs * dt;
      this.bob = Math.sin(this.stepDistance * 2.3) * 0.035;
    } else {
      this.bob *= 0.9;
    }

    // Fall damage on landing, unless the Sky Boots are on.
    if (this.grounded) {
      if (this.fallSpeed > 18 && !this.boots) {
        this.damage(Math.min(6, Math.round((this.fallSpeed - 18) * 0.45)));
      }
      this.fallSpeed = 0;
    } else {
      this.fallSpeed = Math.max(this.fallSpeed, g > 0 ? -this.vel.y : this.vel.y);
    }

    // Never let a flip carry the player beyond the top of the world.
    if (this.flipped && this.feet.y > 60.5) {
      this.feet.y = 60.5;
      this.vel.y = 0;
      this.grounded = true;
    }
    if (this.feet.y < 0.2) {
      this.feet.y = 0.2;
      this.vel.y = 0;
      this.grounded = true;
    }

    this.justFlipped = Math.max(0, this.justFlipped - dt);
    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
  }

  resolveAxis(axis, velocity) {
    const w = this.world;
    const r = PLAYER_RADIUS;
    const g = this.gravity;
    const minY = g > 0 ? this.feet.y : this.feet.y - PLAYER_HEIGHT;
    const maxY = g > 0 ? this.feet.y + PLAYER_HEIGHT : this.feet.y;
    const y0 = Math.floor(minY + EPS);
    const y1 = Math.floor(maxY - EPS);
    let snap = velocity > 0 ? Infinity : -Infinity;
    if (axis === 'x') {
      const z0 = Math.floor(this.feet.z - r);
      const z1 = Math.floor(this.feet.z + r);
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          const bx = Math.floor(this.feet.x + (velocity > 0 ? r : -r));
          if (w.isSolid(bx, y, z)) {
            snap = velocity > 0 ? Math.min(snap, bx) : Math.max(snap, bx + 1);
          }
        }
      }
      if (!Number.isFinite(snap)) return this.feet.x;
      return velocity > 0 ? snap - r - EPS : snap + r + EPS;
    }
    const x0 = Math.floor(this.feet.x - r);
    const x1 = Math.floor(this.feet.x + r);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const bz = Math.floor(this.feet.z + (velocity > 0 ? r : -r));
        if (w.isSolid(x, y, bz)) {
          snap = velocity > 0 ? Math.min(snap, bz) : Math.max(snap, bz + 1);
        }
      }
    }
    if (!Number.isFinite(snap)) return this.feet.z;
    return velocity > 0 ? snap - r - EPS : snap + r + EPS;
  }

  resolveVertical() {
    const w = this.world;
    const r = PLAYER_RADIUS;
    const g = this.gravity;
    const x0 = Math.floor(this.feet.x - r);
    const x1 = Math.floor(this.feet.x + r);
    const z0 = Math.floor(this.feet.z - r);
    const z1 = Math.floor(this.feet.z + r);
    let snap = this.vel.y > 0 ? Infinity : -Infinity;
    const minY = g > 0 ? this.feet.y : this.feet.y - PLAYER_HEIGHT;
    const maxY = g > 0 ? this.feet.y + PLAYER_HEIGHT : this.feet.y;
    for (let y = Math.floor(minY - 1); y <= Math.floor(maxY + 1); y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!w.isSolid(x, y, z)) continue;
          if (this.vel.y > 0) snap = Math.min(snap, y);
          else snap = Math.max(snap, y + 1);
        }
      }
    }
    if (!Number.isFinite(snap)) return;
    if (this.vel.y > 0) {
      this.feet.y = g > 0 ? snap - PLAYER_HEIGHT - EPS : snap - EPS;
    } else {
      this.feet.y = g > 0 ? snap + EPS : snap + PLAYER_HEIGHT + EPS;
    }
    this.vel.y = 0;
  }

  checkGrounded() {
    const w = this.world;
    const r = PLAYER_RADIUS * 0.85;
    const g = this.gravity;
    const probeY = g > 0 ? this.feet.y - 0.08 : this.feet.y + 0.08;
    const x0 = Math.floor(this.feet.x - r);
    const x1 = Math.floor(this.feet.x + r);
    const z0 = Math.floor(this.feet.z - r);
    const z1 = Math.floor(this.feet.z + r);
    const y = Math.floor(probeY);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (w.isSolid(x, y, z)) {
          this.grounded = true;
          return;
        }
      }
    }
  }

  damage(amount) {
    if (amount <= 0 || this.dead) return false;
    this.health = Math.max(0, this.health - amount);
    this.hurtCooldown = 0.6;
    if (this.health <= 0) this.dead = true;
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  flip() {
    // The body hangs from the feet plane on whichever side gravity pulls. Moving the feet
    // plane by the body height keeps the body in the same volume as the orientation swaps,
    // so a flip never pushes it inside the ground or the ceiling.
    if (this.flipped) {
      this.flipped = false;
      this.feet.y -= PLAYER_HEIGHT;
    } else {
      this.flipped = true;
      this.feet.y += PLAYER_HEIGHT;
    }
    this.vel.y = 0;
    this.grounded = false;
    this.justFlipped = 1.1;
    // A little shove in the new gravity direction makes the transition read clearly.
    this.vel.y = this.flipped ? 2.2 : -2.2;
  }
}
