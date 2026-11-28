// The six Sky Shards: three buried under the hills, three hanging under the sky plates.
// They bob where the world generator left them and are collected by walking into them.
// Their glow is drawn as a projected billboard by the HUD, so no shard mesh is needed.
import { SHARD_GOAL } from './config.js';

export class ShardField {
  constructor(world) {
    this.world = world;
    this.taken = 0;
    this.clock = 0;
  }

  reset() {
    this.taken = 0;
    this.clock = 0;
    for (const shard of this.world.shards) shard.taken = false;
  }

  get goal() {
    return SHARD_GOAL;
  }

  remaining() {
    return SHARD_GOAL - this.taken;
  }

  update(dt, player, onPickup) {
    this.clock += dt;
    for (const shard of this.world.shards) {
      if (shard.taken) continue;
      const bob = Math.sin(this.clock * 2.2 + shard.x) * 0.18;
      const dx = shard.x - player.pos.x;
      const dy = shard.y + bob - (player.pos.y + 0.9);
      const dz = shard.z - player.pos.z;
      if (dx * dx + dy * dy + dz * dz < 1.7 * 1.7) {
        shard.taken = true;
        this.taken += 1;
        onPickup(shard, this.taken);
      }
    }
  }

  /** World-space positions and bobbing heights of shards still out there. */
  positions() {
    return this.world.shards
      .filter((shard) => !shard.taken)
      .map((shard) => ({
        x: shard.x,
        y: shard.y + Math.sin(this.clock * 2.2 + shard.x) * 0.18,
        z: shard.z,
        sky: shard.sky,
      }));
  }
}
