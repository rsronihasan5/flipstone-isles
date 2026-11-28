// The body that walks both ways up. Gravity is a signed axis: +1 pulls toward the sky
// after a Flipstone breaks, -1 pulls back to the hills. Collision is a plain AABB against
// the voxel grid resolved one axis at a time, and the eye sits at the body's head so the
// camera turns over with the player.
import { PLAYER } from './config.js';

/** Walks the voxel grid along a ray and returns the first solid block plus the face hit. */
export function raycastVoxel(world, origin, direction, maxDistance) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = direction[0] > 0 ? 1 : direction[0] < 0 ? -1 : 0;
  const stepY = direction[1] > 0 ? 1 : direction[1] < 0 ? -1 : 0;
  const stepZ = direction[2] > 0 ? 1 : direction[2] < 0 ? -1 : 0;
  const deltaX = stepX === 0 ? Infinity : Math.abs(1 / direction[0]);
  const deltaY = stepY === 0 ? Infinity : Math.abs(1 / direction[1]);
  const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction[2]);
  let maxX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin[0] : origin[0] - x) * deltaX;
  let maxY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin[1] : origin[1] - y) * deltaY;
  let maxZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin[2] : origin[2] - z) * deltaZ;
  let normal = [0, 0, 0];
  let travelled = 0;

  while (travelled <= maxDistance) {
    if (world.isSolid(x, y, z) && world.inBounds(x, y, z)) {
      return { x, y, z, nx: normal[0], ny: normal[1], nz: normal[2] };
    }
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      travelled = maxX;
      maxX += deltaX;
      normal = [-stepX, 0, 0];
    } else if (maxY < maxZ) {
      y += stepY;
      travelled = maxY;
      maxY += deltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      travelled = maxZ;
      maxZ += deltaZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0; // animated toward PI while gravity is up
    this.gravityUp = false;
    this.health = PLAYER.maxHealth;
    this.onGround = false;
    this.impact = 0;
    this.broken = 0;
    this.placed = 0;
    this.mining = null; // {x, y, z, progress}
  }

  respawn(spawn) {
    this.pos.x = spawn.x;
    this.pos.y = spawn.y;
    this.pos.z = spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.health = PLAYER.maxHealth;
    this.gravityUp = false;
    this.roll = 0;
    this.onGround = false;
    this.impact = 0;
    this.mining = null;
    this.broken = 0;
    this.placed = 0;
  }

  /** +1 while gravity pulls up into the sky, -1 while it pulls down into the hills. */
  get gravitySign() {
    return this.gravityUp ? 1 : -1;
  }

  eyeHeight() {
    return this.gravityUp ? PLAYER.height - PLAYER.eye : PLAYER.eye;
  }

  eye() {
    return [this.pos.x, this.pos.y + this.eyeHeight(), this.pos.z];
  }

  bodyBox() {
    const r = PLAYER.radius;
    return {
      minX: this.pos.x - r,
      maxX: this.pos.x + r,
      minY: this.pos.y,
      maxY: this.pos.y + PLAYER.height,
      minZ: this.pos.z - r,
      maxZ: this.pos.z + r,
    };
  }

  update(dt, controls, world) {
    const speed = controls.sprint ? PLAYER.sprint : PLAYER.walk;
    const forwardX = Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    let wishX = forwardX * controls.forward + rightX * controls.strafe;
    let wishZ = forwardZ * controls.forward + rightZ * controls.strafe;
    const length = Math.hypot(wishX, wishZ);
    if (length > 0.001) {
      wishX = (wishX / length) * speed;
      wishZ = (wishZ / length) * speed;
    } else {
      wishX = 0;
      wishZ = 0;
    }
    const blend = 1 - Math.exp(-14 * dt);
    this.vel.x += (wishX - this.vel.x) * blend;
    this.vel.z += (wishZ - this.vel.z) * blend;

    const gravity = PLAYER.gravity * this.gravitySign;
    this.vel.y += gravity * dt;
    const terminal = PLAYER.gravityUp ? PLAYER.terminal : -PLAYER.terminal;
    this.vel.y = this.gravityUp ? Math.min(this.vel.y, terminal) : Math.max(this.vel.y, terminal);

    if (controls.jump && this.onGround) {
      this.vel.y = -this.gravitySign * PLAYER.jump * (controls.boots ? 1.2 : 1);
      this.onGround = false;
    }

    const preY = this.vel.y;
    const dx = this.vel.x * dt;
    const dy = this.vel.y * dt;
    const dz = this.vel.z * dt;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.3));
    this.onGround = false;
    let landed = false;
    for (let i = 0; i < steps; i++) {
      if (this.moveAxis('y', dy / steps, world)) {
        if (preY * this.gravitySign > 0) landed = true;
      }
      this.moveAxis('x', dx / steps, world);
      this.moveAxis('z', dz / steps, world);
    }
    if (landed) {
      this.onGround = true;
      this.impact = Math.abs(preY);
    } else {
      this.impact = 0;
    }
    // The eye's roll eases over so the flip is felt, not just stated.
    const target = this.gravityUp ? Math.PI : 0;
    this.roll += (target - this.roll) * Math.min(1, dt * 6);
  }

  moveAxis(axis, delta, world) {
    if (delta === 0) return false;
    this.pos[axis] += delta;
    const r = PLAYER.radius;
    const h = PLAYER.height;
    const minX = Math.floor(this.pos.x - r + 0.0001);
    const maxX = Math.floor(this.pos.x + r - 0.0001);
    const minY = Math.floor(this.pos.y + 0.0001);
    const maxY = Math.floor(this.pos.y + h - 0.0001);
    const minZ = Math.floor(this.pos.z - r + 0.0001);
    const maxZ = Math.floor(this.pos.z + r - 0.0001);
    let blocked = false;
    let boundary = 0;
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (!world.isSolid(x, y, z)) continue;
          blocked = true;
          let plane;
          if (axis === 'y') plane = delta > 0 ? y - h : y + 1;
          else if (axis === 'x') plane = delta > 0 ? x - r : x + 1 + r;
          else plane = delta > 0 ? z - r : z + 1 + r;
          if (!boundary) boundary = plane;
          else boundary = delta > 0 ? Math.min(boundary, plane) : Math.max(boundary, plane);
        }
      }
    }
    if (blocked) {
      this.pos[axis] = boundary;
      this.vel[axis] = 0;
    }
    return blocked;
  }

  /** True when the body is inside a solid block, used to nudge a player free. */
  isStuck(world) {
    const box = this.bodyBox();
    for (let x = Math.floor(box.minX); x <= Math.floor(box.maxX); x++)
      for (let y = Math.floor(box.minY); y <= Math.floor(box.maxY); y++)
        for (let z = Math.floor(box.minZ); z <= Math.floor(box.maxZ); z++)
          if (world.isSolid(x, y, z)) return true;
    return false;
  }
}
