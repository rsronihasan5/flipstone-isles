// Seeded randomness for Flipstone Isles: a small integer hash, one PRNG, and value noise.
// Nothing here touches Math.random, so a seed always builds the same world.

/** A 32-bit integer hash of up to three coordinates plus the world seed. */
export function hash3(seed, x, y, z) {
  let h = seed | 0;
  h = Math.imul(h ^ (x | 0), 0x27d4eb2d);
  h = Math.imul(h ^ (y | 0), 0x165667b1);
  h = Math.imul(h ^ (z | 0), 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Mulberry32: a tiny deterministic generator for placements. */
export function makeRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth 2D value noise in 0..1. */
export function noise2(seed, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const zf = smooth(z - zi);
  const a = hash3(seed, xi, 0, zi);
  const b = hash3(seed, xi + 1, 0, zi);
  const c = hash3(seed, xi, 0, zi + 1);
  const d = hash3(seed, xi + 1, 0, zi + 1);
  return lerp(lerp(a, b, xf), lerp(c, d, xf), zf);
}

/** Smooth 3D value noise in 0..1, used to hollow caves. */
export function noise3(seed, x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const zf = smooth(z - zi);
  const c000 = hash3(seed, xi, yi, zi);
  const c100 = hash3(seed, xi + 1, yi, zi);
  const c010 = hash3(seed, xi, yi + 1, zi);
  const c110 = hash3(seed, xi + 1, yi + 1, zi);
  const c001 = hash3(seed, xi, yi, zi + 1);
  const c101 = hash3(seed, xi + 1, yi, zi + 1);
  const c011 = hash3(seed, xi, yi + 1, zi + 1);
  const c111 = hash3(seed, xi + 1, yi + 1, zi + 1);
  const x00 = lerp(c000, c100, xf);
  const x10 = lerp(c010, c110, xf);
  const x01 = lerp(c001, c101, xf);
  const x11 = lerp(c011, c111, xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}

/** Two octaves of 2D noise, still 0..1. */
export function fbm2(seed, x, z) {
  return noise2(seed, x, z) * 0.65 + noise2(seed + 101, x * 2.17, z * 2.17) * 0.35;
}

/** Two octaves of 3D noise, still 0..1. */
export function fbm3(seed, x, y, z) {
  return noise3(seed, x, y, z) * 0.7 + noise3(seed + 733, x * 2.03, y * 2.03, z * 2.03) * 0.3;
}
