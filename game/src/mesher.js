// Turns a 16x16x16 chunk of blocks into one drawable buffer, dropping every face that
// sits against another solid block. Each vertex carries a colour with three things baked
// in: the block's own palette, which way the face turns, and corner ambient occlusion.
// That is what makes a flat-coloured voxel wall read as carved stone.
import { BLOCK, BLOCKS, CHUNK } from './config.js';
import { hash3 } from './random.js';

// One entry per face: its normal, the two axes that span it, and its four corners in
// perimeter order (so two triangles cover the quad without a seam).
const FACES = [
  { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], corners: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.74 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], corners: [[1, 0], [0, 0], [0, 1], [1, 1]], shade: 0.74 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], corners: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 1.0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], corners: [[0, 1], [1, 1], [1, 0], [0, 0]], shade: 0.52 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], corners: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.88 },
  { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], corners: [[1, 0], [0, 0], [0, 1], [1, 1]], shade: 0.88 },
];

const sign = (c) => (c === 0 ? -1 : 1);

/** One corner's ambient occlusion: 1 when open, 0.46 when wedged into two walls. */
function cornerOcclusion(world, x, y, z, face, corner) {
  const n = face.n;
  const u = face.u;
  const v = face.v;
  const du = sign(corner[0]);
  const dv = sign(corner[1]);
  const sx = x + n[0] + du * u[0];
  const sy = y + n[1] + du * u[1];
  const sz = z + n[2] + du * u[2];
  const tx = x + n[0] + dv * v[0];
  const ty = y + n[1] + dv * v[1];
  const tz = z + n[2] + dv * v[2];
  const cx = sx + dv * v[0];
  const cy = sy + dv * v[1];
  const cz = sz + dv * v[2];
  const side1 = world.isSolid(sx, sy, sz) ? 1 : 0;
  const side2 = world.isSolid(tx, ty, tz) ? 1 : 0;
  const wedge = world.isSolid(cx, cy, cz) ? 1 : 0;
  if (side1 && side2) return 0.46;
  return 1 - 0.19 * (side1 + side2 + wedge);
}

/**
 * Builds the chunk at chunk coordinates (cx, cy, cz).
 * Returns null for a chunk with nothing to draw, else interleaved vertex data and indices.
 */
export function buildChunkMesh(world, cx, cy, cz) {
  const verts = [];
  const indices = [];
  const ox = cx * CHUNK;
  const oy = cy * CHUNK;
  const oz = cz * CHUNK;

  for (let ly = 0; ly < CHUNK; ly++) {
    for (let lz = 0; lz < CHUNK; lz++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = ox + lx;
        const y = oy + ly;
        const z = oz + lz;
        const id = world.get(x, y, z);
        if (id === BLOCK.AIR) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const tint = 0.94 + hash3(world.seed ^ 0x99, x, y, z) * 0.12;

        for (const face of FACES) {
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          if (world.isSolid(nx, ny, nz)) continue;

          const base = face.n[1] === 1 ? def.colors.top : face.n[1] === -1 ? def.colors.bottom : def.colors.side;
          const open = world.isSkyOpen(nx, ny, nz);
          const sky = def.glow ? 1.0 : open ? 1.0 : 0.34;
          const emissive = def.glow ? 1.28 : 1.0;
          const start = verts.length / 7;

          for (const corner of face.corners) {
            const ao = cornerOcclusion(world, x, y, z, face, corner);
            const along = corner[0] * face.u[0] + corner[1] * face.v[0];
            const alongY = corner[0] * face.u[1] + corner[1] * face.v[1];
            const alongZ = corner[0] * face.u[2] + corner[1] * face.v[2];
            const px = x + (face.n[0] > 0 ? 1 : 0) + along;
            const py = y + (face.n[1] > 0 ? 1 : 0) + alongY;
            const pz = z + (face.n[2] > 0 ? 1 : 0) + alongZ;
            const lit = sky * face.shade * ao * tint * emissive;
            verts.push(px, py, pz, base[0] * tint, base[1] * tint, base[2] * tint, Math.min(1.25, lit));
          }
          indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
      }
    }
  }

  if (indices.length === 0) return null;
  return {
    vertices: new Float32Array(verts),
    indices: new Uint32Array(indices),
    vertexCount: verts.length / 7,
    indexCount: indices.length,
  };
}

export const STRIDE_FLOATS = 7; // x, y, z, r, g, b, light
