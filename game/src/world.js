// The isle's voxel world: one flat block array, procedural lower terrain, hanging sky
// plates, carved caves, the Flipstone bed at the bottom, and the six Sky Shards.
//
// Two gravities live in one map. Below the Flipstone bed is the Deep; above the lower
// hills hang the sky plates whose undersides become the floor once gravity turns up.
import { BLOCK, CHUNK, WORLD_X, WORLD_Y, WORLD_Z } from './config.js';
import { fbm2, fbm3, hash3, makeRandom, noise2, noise3 } from './random.js';

/** The hanging isles. `bottom` is the face you land on when you fall upward. */
const PLATES = [
  { cx: 48, cz: 52, r: 27, bottom: 62, thickness: 17 }, // the Home Isle, always above spawn
  { cx: 20, cz: 24, r: 14, bottom: 72, thickness: 12 },
  { cx: 76, cz: 30, r: 15, bottom: 88, thickness: 13 },
  { cx: 28, cz: 76, r: 13, bottom: 94, thickness: 12 },
  { cx: 74, cz: 74, r: 17, bottom: 78, thickness: 14 },
];

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.sx = WORLD_X;
    this.sy = WORLD_Y;
    this.sz = WORLD_Z;
    this.blocks = new Uint8Array(this.sx * this.sy * this.sz);
    this.height = new Int16Array(this.sx * this.sz);
    this.dirty = new Set();
    this.shards = [];
    this.lamps = [];
    this.spawn = { x: 48, y: 40, z: 52 };
  }

  index(x, y, z) {
    return x + this.sx * (z + this.sz * y);
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.sx && z >= 0 && z < this.sz && y >= 0 && y < this.sy;
  }

  /** Outside the sides is a wall; above and below is open air (the Deep and the High Void). */
  get(x, y, z) {
    if (y < 0 || y >= this.sy) return BLOCK.AIR;
    if (x < 0 || x >= this.sx || z < 0 || z >= this.sz) return BLOCK.DEEP;
    return this.blocks[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    const id = this.get(x, y, z);
    return id !== BLOCK.AIR;
  }

  /** Writes a block and marks its chunk (and a touched neighbour's) for a re-mesh. */
  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    const i = this.index(x, y, z);
    if (this.blocks[i] === id) return;
    this.blocks[i] = id;
    this.markDirty(x, y, z);
    if (id === BLOCK.LAMP) this.lamps.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5 });
    if (id === BLOCK.AIR) this.lamps = this.lamps.filter((l) => Math.abs(l.x - x - 0.5) > 0.6 || Math.abs(l.y - y - 0.5) > 0.6 || Math.abs(l.z - z - 0.5) > 0.6);
  }

  markDirty(x, y, z) {
    const add = (cx, cy, cz) => this.dirty.add(`${cx},${cy},${cz}`);
    add(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK));
    // A block on a chunk edge changes the face a neighbour draws.
    const lx = x % CHUNK, ly = y % CHUNK, lz = z % CHUNK;
    if (lx === 0) add(Math.floor(x / CHUNK) - 1, Math.floor(y / CHUNK), Math.floor(z / CHUNK));
    if (lx === CHUNK - 1) add(Math.floor(x / CHUNK) + 1, Math.floor(y / CHUNK), Math.floor(z / CHUNK));
    if (ly === 0) add(Math.floor(x / CHUNK), Math.floor(y / CHUNK) - 1, Math.floor(z / CHUNK));
    if (ly === CHUNK - 1) add(Math.floor(x / CHUNK), Math.floor(y / CHUNK) + 1, Math.floor(z / CHUNK));
    if (lz === 0) add(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK) - 1);
    if (lz === CHUNK - 1) add(Math.floor(x / CHUNK), Math.floor(y / CHUNK), Math.floor(z / CHUNK) + 1);
  }

  markAllDirty() {
    for (let cx = 0; cx < this.sx / CHUNK; cx++)
      for (let cy = 0; cy < this.sy / CHUNK; cy++)
        for (let cz = 0; cz < this.sz / CHUNK; cz++) this.dirty.add(`${cx},${cy},${cz}`);
  }

  heightAt(x, z) {
    if (x < 0 || x >= this.sx || z < 0 || z >= this.sz) return -1;
    return this.height[x + z * this.sx];
  }

  /** The top of the lower hills, ignoring the sky plates and stones hanging overhead. */
  groundHeightAt(x, z) {
    for (let y = 41; y >= 0; y--) {
      if (this.get(x, y, z) !== BLOCK.AIR) return y;
    }
    return -1;
  }

  /** Builds the whole isle from the seed. Deterministic: the same seed is the same world. */
  generate() {
    this.buildLowerTerrain();
    this.buildFlipstoneBed();
    this.carveCaves();
    this.buildSkyPlates();
    this.buildHangingStones();
    this.scatterEmberstone();
    this.scatterShards();
    this.recomputeHeight();
    this.markAllDirty();
    this.spawn = this.findSpawn();
    return this;
  }

  /** Rolling mint hills over coral and deepstone, thinning to the edges. */
  buildLowerTerrain() {
    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        const n = fbm2(this.seed, x * 0.045, z * 0.045);
        const h = Math.floor(23 + n * 17);
        for (let y = 0; y <= h; y++) {
          let id;
          if (y === h) id = BLOCK.TURF;
          else if (y > h - 4) id = BLOCK.LOAM;
          else if (y > 9) id = BLOCK.CORAL;
          else id = BLOCK.DEEP;
          this.blocks[this.index(x, y, z)] = id;
        }
      }
    }
  }

  /** A cracked amber bed at the bottom of the world: break it and gravity turns over. */
  buildFlipstoneBed() {
    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        for (let y = 1; y <= 3; y++) this.blocks[this.index(x, y, z)] = y === 2 ? BLOCK.FLIP : BLOCK.DEEP;
      }
    }
    // Three deep wells where the bed is gone and the Deep shows through, so the drop has teeth.
    const rng = makeRandom(this.seed ^ 0x51ed);
    for (let i = 0; i < 3; i++) {
      const cx = 12 + Math.floor(rng() * 72);
      const cz = 12 + Math.floor(rng() * 72);
      for (let x = cx - 2; x <= cx + 2; x++)
        for (let z = cz - 2; z <= cz + 2; z++) this.blocks[this.index(x, 1, z)] = BLOCK.AIR;
    }
  }

  /** Hollow pockets in the hills, never near the bed. */
  carveCaves() {
    for (let x = 2; x < this.sx - 2; x++) {
      for (let z = 2; z < this.sz - 2; z++) {
        for (let y = 5; y < 30; y++) {
          const v = fbm3(this.seed ^ 0x9a3, x * 0.085, y * 0.11, z * 0.085);
          if (v > 0.63) this.blocks[this.index(x, y, z)] = BLOCK.AIR;
        }
      }
    }
  }

  /** The hanging plates: noisy discs with a crusted underside and Skylace veins. */
  buildSkyPlates() {
    for (const plate of PLATES) {
      const reach = Math.ceil(plate.r * 1.25);
      const top = plate.bottom + plate.thickness;
      for (let x = Math.max(0, plate.cx - reach); x < Math.min(this.sx, plate.cx + reach); x++) {
        for (let z = Math.max(0, plate.cz - reach); z < Math.min(this.sz, plate.cz + reach); z++) {
          const dx = x - plate.cx;
          const dz = z - plate.cz;
          const dist = Math.sqrt(dx * dx + dz * dz);
          const wobble = 0.78 + 0.4 * noise2(this.seed ^ 0x77, x * 0.09, z * 0.09);
          if (dist > plate.r * wobble) continue;
          const sag = Math.round(noise2(this.seed ^ 0x31, x * 0.12, z * 0.12) * 4);
          const bottom = plate.bottom + sag;
          for (let y = bottom; y < top; y++) {
            let id = BLOCK.DEEP;
            if (y < bottom + 3) id = noise2(this.seed ^ 0x44, x * 0.3, z * 0.3) > 0.55 ? BLOCK.CORAL : BLOCK.DEEP;
            else if (y > top - 3) id = BLOCK.LACE;
            this.blocks[this.index(x, y, z)] = id;
          }
        }
      }
      // Hollow the plates so they read as islands, not slabs, and hide a shard in each.
      this.hollowPlate(plate);
    }
  }

  /** Small stones adrift between the hills and the plates: landing spots for a flipped player. */
  buildHangingStones() {
    const rng = makeRandom(this.seed ^ 0x3d7);
    this.stones = [];
    for (let i = 0; i < 10; i++) {
      const cx = 10 + Math.floor(rng() * (this.sx - 20));
      const cz = 10 + Math.floor(rng() * (this.sz - 20));
      const bottom = 44 + Math.floor(rng() * 14);
      const radius = 3 + Math.floor(rng() * 3);
      const thickness = 3 + Math.floor(rng() * 4);
      for (let x = cx - radius; x <= cx + radius; x++) {
        for (let z = cz - radius; z <= cz + radius; z++) {
          const dx = x - cx;
          const dz = z - cz;
          if (dx * dx + dz * dz > radius * radius) continue;
          for (let y = bottom; y < bottom + thickness; y++) {
            if (!this.inBounds(x, y, z)) continue;
            const shell = y === bottom + thickness - 1;
            this.blocks[this.index(x, y, z)] = shell ? BLOCK.LACE : y === bottom ? BLOCK.CORAL : BLOCK.DEEP;
          }
        }
      }
      if (rng() > 0.55) this.blocks[this.index(cx, bottom, cz)] = BLOCK.FLIP;
      this.stones.push({ cx, cz, bottom, radius });
    }
  }

  hollowPlate(plate) {
    for (let x = plate.cx - plate.r; x <= plate.cx + plate.r; x++) {
      for (let z = plate.cz - plate.r; z <= plate.cz + plate.r; z++) {
        for (let y = plate.bottom + 2; y < plate.bottom + plate.thickness - 3; y++) {
          if (!this.inBounds(x, y, z)) continue;
          if (noise3(this.seed ^ 0xab, x * 0.14, y * 0.2, z * 0.14) > 0.62) {
            this.blocks[this.index(x, y, z)] = BLOCK.AIR;
          }
        }
      }
    }
  }

  /** Emberstone clusters in the deep rock: the currency the market takes. */
  scatterEmberstone() {
    for (let x = 1; x < this.sx - 1; x++) {
      for (let z = 1; z < this.sz - 1; z++) {
        for (let y = 4; y < 20; y++) {
          const i = this.index(x, y, z);
          if (this.blocks[i] !== BLOCK.CORAL && this.blocks[i] !== BLOCK.DEEP) continue;
          if (hash3(this.seed ^ 0x2f1, x, y, z) > 0.982) this.blocks[i] = BLOCK.EMBER;
        }
      }
    }
  }

  /** Three shards buried below, three hanging under the plates. */
  scatterShards() {
    const rng = makeRandom(this.seed ^ 0x6c1);
    this.shards = [];
    for (let i = 0; i < 3; i++) {
      const x = 8 + Math.floor(rng() * (this.sx - 16));
      const z = 8 + Math.floor(rng() * (this.sz - 16));
      const y = 7 + Math.floor(rng() * 9);
      this.carvePocket(x, y, z);
      this.shards.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, taken: false, sky: false });
    }
    const fromBelow = [0, 1, 2, 3, 4].filter((i) => i !== 0).sort(() => rng() - 0.5);
    for (let i = 0; i < 3; i++) {
      const plate = PLATES[fromBelow[i]];
      const x = plate.cx + Math.floor((rng() - 0.5) * plate.r);
      const z = plate.cz + Math.floor((rng() - 0.5) * plate.r);
      const y = plate.bottom + 1;
      // Open the pocket to the underside so its glow is visible from below.
      this.carvePocket(x, y, z, true);
      this.shards.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, taken: false, sky: true });
    }
  }

  carvePocket(x, y, z, openBelow = false) {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          if (this.inBounds(x + dx, y + dy, z + dz)) this.blocks[this.index(x + dx, y + dy, z + dz)] = BLOCK.AIR;
        }
    if (openBelow) {
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -4; dy < 0; dy++) {
            if (this.inBounds(x + dx, y + dy, z + dz)) this.blocks[this.index(x + dx, y + dy, z + dz)] = BLOCK.AIR;
          }
        }
    }
  }

  /** The topmost solid block of every column, used for sky lighting. */
  recomputeHeight() {
    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        let top = -1;
        for (let y = this.sy - 1; y >= 0; y--) {
          if (this.blocks[this.index(x, y, z)] !== BLOCK.AIR) {
            top = y;
            break;
          }
        }
        this.height[x + z * this.sx] = top;
      }
    }
  }

  /** Spawn on the mint hill nearest the middle, clear of anything overhead. */
  findSpawn() {
    const cx = (this.sx / 2) | 0;
    const cz = (this.sz / 2) | 0;
    for (let r = 0; r < 20; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const x = cx + dx;
          const z = cz + dz;
          if (x < 2 || z < 2 || x > this.sx - 3 || z > this.sz - 3) continue;
          const top = this.groundHeightAt(x, z);
          if (top > 4 && this.get(x, top, z) === BLOCK.TURF && this.get(x, top + 1, z) === BLOCK.AIR) {
            return { x: x + 0.5, y: top + 1.02, z: z + 0.5 };
          }
        }
      }
    }
    return { x: cx + 0.5, y: 30, z: cz + 0.5 };
  }

  /** Lights up a block that can see the sky, and dims the ones buried under rock. */
  isSkyOpen(x, y, z) {
    return y > this.heightAt(x, z);
  }
}
