// The six Sky Shards: three buried in the cave chambers, three hanging from the ceilings
// of the floating isles. They glow, spin and are collected by walking into them.
export class ShardField {
  constructor(world) {
    this.reset(world);
  }

  reset(world) {
    this.items = world.shardSpawns.map((spot, i) => ({
      x: spot.x,
      y: spot.y,
      z: spot.z,
      cave: !!spot.cave,
      phase: i * 1.37,
      collected: false,
    }));
  }

  get total() {
    return this.items.length;
  }

  get collected() {
    return this.items.filter((s) => s.collected).length;
  }

  update(player, onCollect) {
    const eye = player.eye;
    for (const item of this.items) {
      if (item.collected) continue;
      const dx = item.x - eye.x;
      const dy = item.y - eye.y;
      const dz = item.z - eye.z;
      if (dx * dx + dy * dy + dz * dz < 2.2 * 2.2) {
        item.collected = true;
        if (onCollect) onCollect(item, this.collected);
      }
    }
  }

  /** Shards still in the world, as the renderer wants them. */
  visible() {
    return this.items.filter((s) => !s.collected);
  }

  glowing() {
    return this.items
      .filter((s) => !s.collected)
      .map((s) => ({ x: s.x, y: s.y, z: s.z, size: 1.9, color: [0.35, 0.85, 1.0], alpha: 0.68 }));
  }
}
