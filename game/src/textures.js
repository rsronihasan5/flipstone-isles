// A 64x64 pixel-art atlas drawn into a 2D canvas at load time: no image files, no network.
// Each of the 16 tiles is 16x16. Top faces, sides and bottoms are separate tiles so the
// directional face shading in the mesher has real texture detail to work with.
import { Rng } from './random.js';

const TS = 16;
export const ATLAS_TILES = 4;
export const ATLAS_SIZE = TS * ATLAS_TILES;

function tile(ctx, index, paint) {
  const x = (index % ATLAS_TILES) * TS;
  const y = Math.floor(index / ATLAS_TILES) * TS;
  for (let py = 0; py < TS; py++) {
    for (let px = 0; px < TS; px++) {
      const [r, g, b] = paint(px, py);
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(x + px, y + py, 1, 1);
    }
  }
}

function noiseFill(rng, base, spread, extra) {
  return (px, py) => {
    const n = (rng.next() - 0.5) * spread;
    const e = extra ? extra(px, py, rng) : 0;
    return [base[0] + n + e, base[1] + n + e, base[2] + n + e];
  };
}

export function makeAtlasCanvas(seed = 7) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = new Rng(seed * 7919 + 13);

  // Grass top: deep green with lighter blades.
  tile(ctx, 0, (px, py) => {
    const n = (rng.next() - 0.5) * 22;
    const blade = (px * 7 + py * 13 + ((px * py) % 5)) % 11 === 0 ? 20 : 0;
    return [74 + n + blade * 0.6, 126 + n + blade, 62 + n * 0.7];
  });

  // Grass side: dirt below a ragged green fringe.
  tile(ctx, 1, (px, py) => {
    const fringe = 4 + ((px * 5 + 3) % 3);
    const n = (rng.next() - 0.5) * 18;
    if (py < fringe) return [76 + n, 128 + n, 64 + n * 0.6];
    return [116 + n, 84 + n * 0.8, 56 + n * 0.6];
  });

  // Dirt.
  tile(ctx, 2, (px, py) => {
    const n = (rng.next() - 0.5) * 26;
    const pebble = rng.next() > 0.93 ? 14 : 0;
    return [112 + n + pebble, 80 + n * 0.8 + pebble, 54 + n * 0.6 + pebble];
  });

  // Stone with two darker cracks.
  tile(ctx, 3, (px, py) => {
    const n = (rng.next() - 0.5) * 20;
    const crack = (px === 4 && py > 3 && py < 12) || (px === 5 && py > 6 && py < 10) || (py === 12 && px > 9) ? -26 : 0;
    return [124 + n + crack, 126 + n + crack, 132 + n + crack];
  });

  // Flipstone: amber ore with a bright core and dark facets.
  tile(ctx, 4, (px, py) => {
    const dx = px - 7.5;
    const dy = py - 7.5;
    const d = Math.hypot(dx, dy);
    const facet = (px + py) % 7 === 0 ? -34 : 0;
    const core = d < 4.2 ? 44 : d < 6.4 ? 18 : 0;
    const n = (rng.next() - 0.5) * 12;
    return [204 + core + n + facet, 128 + core * 0.8 + n + facet, 30 + n * 0.4];
  });

  // Log top: rings.
  tile(ctx, 5, (px, py) => {
    const d = Math.hypot(px - 7.5, py - 7.5);
    const ring = Math.floor(d) % 3 === 0 ? -16 : 10;
    const n = (rng.next() - 0.5) * 10;
    return [138 + ring + n, 102 + ring + n, 62 + ring * 0.5 + n];
  });

  // Log side: vertical bark grooves.
  tile(ctx, 6, (px, py) => {
    const groove = px % 5 === 0 ? -24 : px % 3 === 0 ? 8 : 0;
    const n = (rng.next() - 0.5) * 14;
    return [96 + groove + n, 70 + groove + n, 46 + groove * 0.6 + n];
  });

  // Leaves: dark green with airy gaps.
  tile(ctx, 7, (px, py) => {
    const gap = rng.next() > 0.86 ? -26 : 0;
    const n = (rng.next() - 0.5) * 24;
    return [48 + n + gap, 104 + n + gap, 50 + n * 0.7 + gap];
  });

  // Ash: cold violet-grey.
  tile(ctx, 8, (px, py) => {
    const n = (rng.next() - 0.5) * 18;
    const speck = rng.next() > 0.94 ? 20 : 0;
    return [84 + n + speck, 76 + n + speck, 88 + n + speck];
  });

  // Lantern face: dark frame, hot amber window.
  tile(ctx, 9, (px, py) => {
    const frame = px < 2 || px > 13 || py < 2 || py > 13;
    const n = (rng.next() - 0.5) * 8;
    if (frame) return [64 + n, 48 + n, 34 + n];
    const bar = px === 7 || px === 8 || py === 7 || py === 8;
    if (bar) return [120 + n, 78 + n, 36 + n];
    return [255 + n, 208 + n, 108 + n];
  });

  // Sky isle side: pale layered rock.
  tile(ctx, 10, (px, py) => {
    const n = (rng.next() - 0.5) * 18;
    const layer = py % 4 === 0 ? -18 : 0;
    return [136 + n + layer, 118 + n + layer, 106 + n + layer * 0.8];
  });

  // Mossy top for the sky isles.
  tile(ctx, 11, (px, py) => {
    const n = (rng.next() - 0.5) * 22;
    const flower = rng.next() > 0.95 ? 26 : 0;
    return [70 + n + flower, 128 + n + flower * 0.6, 78 + n];
  });

  // Dark underside rock.
  tile(ctx, 12, (px, py) => {
    const n = (rng.next() - 0.5) * 14;
    const crack = (px * 3 + py * 5) % 13 === 0 ? -12 : 0;
    return [54 + n + crack, 50 + n + crack, 62 + n + crack];
  });

  // Gold seam for the deep bed's rim.
  tile(ctx, 13, (px, py) => {
    const n = (rng.next() - 0.5) * 16;
    return [212 + n, 168 + n * 0.6, 72 + n * 0.4];
  });

  // Unused tiles stay flat dark so a bad UV is obvious.
  for (let i = 14; i < 15; i++) tile(ctx, i, () => [20, 20, 26]);

  return canvas;
}
