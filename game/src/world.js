// The world: a deterministic 64 x 64 x 64 voxel volume generated from the seed.
// Hills are value noise, the bottom three layers are the amber Flipstone bed, caves are
// carved chambers, and four sky isles hang above the surface with Sky Shards in their ceilings.
import {
  AIR,
  ASH,
  DIRT,
  FLIPSTONE,
  GRASS,
  ISLE,
  LANTERN,
  LEAVES,
  LOG,
  STONE,
  WORLD_HEIGHT,
  WORLD_SIZE,
  blockDef,
} from './config.js';
import { Rng, fbm2, fbm3 } from './random.js';

const S = WORLD_SIZE;
const H = WORLD_HEIGHT;

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.size = S;
    this.height = H;
    this.data = new Uint8Array(S * S * H);
    this.heights = new Uint8Array(S * S);
    this.shardSpawns = [];
    this.isles = [];
    this.lanterns = [];
    this.flipVents = [];
    this.rng = new Rng(this.seed);
    this.generate();
  }

  index(x, y, z) {
    return (y * S + z) * S + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < S && y >= 0 && y < H && z >= 0 && z < S;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    const old = this.data[this.index(x, y, z)];
    if (old === id) return;
    this.data[this.index(x, y, z)] = id;
    if (old === LANTERN) this.lanterns = this.lanterns.filter((l) => !(l.x === x && l.y === y && l.z === z));
    if (id === LANTERN) this.lanterns.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, bx: x, by: y, bz: z });
  }

  isSolid(x, y, z) {
    if (y < 0) return true; // the world floor is unbreakable
    if (y >= H) return false;
    if (x < 0 || x >= S || z < 0 || z >= S) return true; // invisible walls at the rim
    return blockDef(this.data[this.index(x, y, z)]).solid;
  }

  isAir(x, y, z) {
    return !this.isSolid(x, y, z);
  }

  surfaceHeight(x, z) {
    if (x < 0 || x >= S || z < 0 || z >= S) return 0;
    return this.heights[z * S + x];
  }

  generate() {
    const rng = this.rng;
    const seed = this.seed;

    // 1. Heightmap: rolling hills with a broad ridge.
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        const broad = fbm2(x * 0.035, z * 0.035, seed, 4);
        const ridge = 1 - Math.abs(fbm2(x * 0.018 + 40, z * 0.018 + 90, seed + 71, 3) * 2 - 1);
        const detail = fbm2(x * 0.12, z * 0.12, seed + 17, 2);
        let h = Math.floor(15 + broad * 11 + ridge * 5 + detail * 2);
        this.heights[z * S + x] = Math.max(12, Math.min(30, h));
      }
    }

    // A level clearing for the spawn so the first flip is predictable.
    const spawnX = 32;
    const spawnZ = 32;
    const spawnHeight = this.heights[spawnZ * S + spawnX];
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > 4) continue;
        const x = spawnX + dx;
        const z = spawnZ + dz;
        const blend = d / 4;
        this.heights[z * S + x] = Math.round(spawnHeight * (1 - blend) + this.heights[z * S + x] * blend);
      }
    }

    // 2. Columns: amber bed at y 0..2, stone, dirt, grass.
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        const h = this.heights[z * S + x];
        for (let y = 0; y < h + 1; y++) {
          let id = STONE;
          if (y <= 2) id = FLIPSTONE;
          else if (y === h) id = GRASS;
          else if (y >= h - 3) id = DIRT;
          this.data[this.index(x, y, z)] = id;
        }
      }
    }

    // 3. Caves: a few carved chambers, plus narrow noise tunnels between them.
    const chambers = [
      { x: 12, y: 9, z: 14, r: 4.6 },
      { x: 50, y: 8, z: 18, r: 4.4 },
      { x: 22, y: 10, z: 49, r: 4.8 },
    ];
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        const h = this.heights[z * S + x];
        for (let y = 5; y < h - 3; y++) {
          if (fbm3(x * 0.11, y * 0.13, z * 0.11, seed + 311, 3) > 0.685) {
            this.data[this.index(x, y, z)] = AIR;
          }
        }
      }
    }
    for (const c of chambers) {
      for (let y = Math.floor(c.y - c.r); y <= Math.ceil(c.y + c.r); y++) {
        for (let z = Math.floor(c.z - c.r); z <= Math.ceil(c.z + c.r); z++) {
          for (let x = Math.floor(c.x - c.r); x <= Math.ceil(c.x + c.r); x++) {
            if (!this.inBounds(x, y, z) || y <= 3) continue;
            const d = Math.hypot(x - c.x, (y - c.y) * 1.1, z - c.z);
            if (d < c.r * (0.85 + fbm3(x * 0.4, y * 0.4, z * 0.4, seed + 5, 2) * 0.3)) {
              this.data[this.index(x, y, z)] = AIR;
            }
          }
        }
      }
      // A rough chimney so cave mouths can be spotted from the surface.
      for (let y = Math.floor(c.y + c.r); y < this.heights[c.z * S + c.x] - 2; y++) {
        const x = c.x + Math.round(Math.sin(y * 0.7) * 2);
        const z = c.z + Math.round(Math.cos(y * 0.6) * 2);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            if (this.inBounds(x + ox, y, z + oz)) this.data[this.index(x + ox, y, z + oz)] = AIR;
          }
        }
      }
    }

    // 4. Floating isles. The largest one hangs directly above the spawn so a flip lands on it.
    const isleDefs = [
      { x: 32, z: 31, y: 44, rx: 12, rz: 10, thick: 4 },
      { x: 13, z: 16, y: 51, rx: 7, rz: 6, thick: 3 },
      { x: 51, z: 45, y: 48, rx: 8, rz: 7, thick: 3 },
      { x: 20, z: 47, y: 55, rx: 6, rz: 5, thick: 3 },
    ];
    isleDefs.forEach((def, i) => {
      let lowest = def.y;
      for (let dz = -def.rz; dz <= def.rz; dz++) {
        for (let dx = -def.rx; dx <= def.rx; dx++) {
          const d = (dx * dx) / (def.rx * def.rx) + (dz * dz) / (def.rz * def.rz);
          if (d > 1) continue;
          const x = def.x + dx;
          const z = def.z + dz;
          if (!this.inBounds(x, 0, z)) continue;
          const t = Math.max(1, Math.round(def.thick * (1 - d) + 1 + fbm2(x * 0.3, z * 0.3, seed + 9, 2) * 1.6));
          const top = def.y - Math.round(d * 2);
          const bottom = top - t;
          lowest = Math.min(lowest, bottom);
          for (let y = Math.max(bottom, 1); y <= top; y++) {
            this.data[this.index(x, y, z)] = ISLE;
          }
        }
      }
      const isle = { ...def, bottom: lowest, shard: null };
      this.isles.push(isle);
      // The first three isles hold a shard hanging under the ceiling.
      if (i < 3) {
        const spawn = { x: def.x + 1.5, y: lowest - 1.1, z: def.z + 1.5 };
        isle.shard = spawn;
        this.shardSpawns.push(spawn);
      }
    });

    // 5. Trees on the grass, away from the spawn clearing and the vents.
    const trees = [];
    let guard = 0;
    while (trees.length < 16 && guard++ < 400) {
      const x = rng.int(4, S - 5);
      const z = rng.int(4, S - 5);
      if (Math.hypot(x - spawnX, z - spawnZ) < 7) continue;
      const h = this.heights[z * S + x];
      if (h < 16 || h > 29) continue;
      if (this.get(x, h, z) !== GRASS) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
      const trunk = rng.int(4, 6);
      for (let y = 1; y <= trunk; y++) this.data[this.index(x, h + y, z)] = LOG;
      const crownY = h + trunk;
      for (let dy = -1; dy <= 2; dy++) {
        const r = dy === 2 ? 1 : dy === 1 ? 2 : 2;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dz) > r + (dy === 2 ? 0 : 1)) continue;
            if (dx === 0 && dz === 0 && dy <= 1) continue;
            const yy = crownY + dy;
            if (!this.inBounds(x + dx, yy, z + dz)) continue;
            if (this.data[this.index(x + dx, yy, z + dz)] === AIR) {
              this.data[this.index(x + dx, yy, z + dz)] = LEAVES;
            }
          }
        }
      }
      trees.push({ x, z });
    }

    // 6. Flipstone vents: small amber outcrops on the surface, one right by the spawn.
    const ventSpots = [
      [spawnX + 3, spawnZ - 1],
      [spawnX - 9, spawnZ + 6],
      [spawnX + 12, spawnZ + 10],
      [S - 14, 14],
      [14, S - 16],
    ];
    for (const [vx, vz] of ventSpots) {
      if (vx < 1 || vz < 1 || vx >= S - 1 || vz >= S - 1) continue;
      const h = this.heights[vz * S + vx];
      for (let dz = 0; dz < 2; dz++) {
        for (let dx = 0; dx < 2; dx++) {
          const x = vx + dx;
          const z = vz + dz;
          const hh = this.heights[z * S + x];
          this.data[this.index(x, hh, z)] = FLIPSTONE;
          this.data[this.index(x, hh + 1, z)] = AIR;
          this.flipVents.push({ x, y: hh, z });
        }
      }
    }

    // 7. Three shards buried in the cave chambers.
    const caveShards = [
      { x: chambers[0].x + 0.5, y: chambers[0].y + 0.4, z: chambers[0].z + 0.5, cave: true },
      { x: chambers[1].x + 1.5, y: chambers[1].y + 0.4, z: chambers[1].z - 0.5, cave: true },
      { x: chambers[2].x - 0.5, y: chambers[2].y + 0.4, z: chambers[2].z + 1.5, cave: true },
    ];
    for (const shard of caveShards) {
      const x = Math.floor(shard.x);
      const y = Math.floor(shard.y);
      const z = Math.floor(shard.z);
      if (this.inBounds(x, y, z)) {
        this.data[this.index(x, y, z)] = AIR;
        this.data[this.index(x, y + 1, z)] = AIR;
      }
      this.shardSpawns.push(shard);
    }

    this.spawnPoint = {
      x: spawnX + 0.5,
      y: this.surfaceHeight(spawnX, spawnZ) + 1.001,
      z: spawnZ + 0.5,
    };
    this.spawnHeight = spawnHeight;
  }

  /** Turn exposed grass to ash behind the Gloom front, sparing ground near any lantern. */
  applyGloom(frontZ, lanternRadius) {
    let changed = false;
    const lanterns = this.lanterns;
    for (let z = 0; z < Math.min(S, Math.ceil(frontZ)); z++) {
      for (let x = 0; x < S; x++) {
        const h = this.heights[z * S + x];
        if (h <= 0 || h >= H - 1) continue;
        if (this.get(x, h, z) !== GRASS) continue;
        if (this.isSolid(x, h + 1, z)) continue;
        let lit = false;
        for (let i = 0; i < lanterns.length; i++) {
          const l = lanterns[i];
          const dx = l.x - (x + 0.5);
          const dz = l.z - (z + 0.5);
          if (dx * dx + dz * dz <= lanternRadius * lanternRadius) {
            lit = true;
            break;
          }
        }
        if (lit) continue;
        this.set(x, h, z, ASH);
        changed = true;
      }
    }
    return changed;
  }

  countShardSpawns() {
    return this.shardSpawns.length;
  }
}
