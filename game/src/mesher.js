// Turns the voxel volume into triangles: one quad per exposed face, with the texture tile
// and the face's directional shade baked into each vertex. Top faces are brightest, sides
// mid, bottoms darkest, which is what keeps the world from reading as flat green walls.
import { FACE_SHADE, blockDef } from './config.js';
import { ATLAS_SIZE } from './textures.js';

const TS = 16;

// Vertices of each face, counter-clockwise seen from outside the block.
const FACE_VERTS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], // +X
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], // -X
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], // +Y
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], // -Y
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], // +Z
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], // -Z
];

const FACE_UVS = [
  [[0, 1], [1, 1], [1, 0], [0, 0]],
  [[0, 1], [1, 1], [1, 0], [0, 0]],
  [[0, 1], [1, 1], [1, 0], [0, 0]],
  [[0, 0], [1, 0], [1, 1], [0, 1]],
  [[0, 1], [1, 1], [1, 0], [0, 0]],
  [[0, 1], [1, 1], [1, 0], [0, 0]],
];

const NEIGHBORS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const INSET = 0.6;
const SPAN = TS - INSET * 2;

export class MeshData {
  constructor(vertices, faces) {
    this.vertices = vertices;
    this.faces = faces;
  }
}

export function buildWorldMesh(world) {
  const values = [];
  const size = world.size;
  const height = world.height;
  const data = world.data;
  let faces = 0;

  for (let y = 0; y < height; y++) {
    for (let z = 0; z < size; z++) {
      let index = (y * size + z) * size;
      for (let x = 0; x < size; x++, index++) {
        const id = data[index];
        if (id === 0) continue;
        const def = blockDef(id);
        if (!def.solid) continue;

        for (let f = 0; f < 6; f++) {
          const n = NEIGHBORS[f];
          const nx = x + n[0];
          const ny = y + n[1];
          const nz = z + n[2];
          if (world.isSolid(nx, ny, nz)) continue;

          const tile = f === 2 ? def.tiles[0] : f === 3 ? def.tiles[2] : def.tiles[1];
          const tx = tile % 4;
          const ty = Math.floor(tile / 4);
          const u0 = (tx * TS + INSET) / ATLAS_SIZE;
          const v0 = (ty * TS + INSET) / ATLAS_SIZE;
          const u1 = (tx * TS + INSET + SPAN) / ATLAS_SIZE;
          const v1 = (ty * TS + INSET + SPAN) / ATLAS_SIZE;

          const verts = FACE_VERTS[f];
          const uvs = FACE_UVS[f];
          const shade = FACE_SHADE[f];
          // Two triangles per quad, each corner emitted in full: TRIANGLES, not a strip.
          for (const i of [0, 1, 2, 0, 2, 3]) {
            const v = verts[i];
            const uv = uvs[i];
            const u = u0 + (u1 - u0) * uv[0];
            const texV = v0 + (v1 - v0) * uv[1];
            values.push(x + v[0], y + v[1], z + v[2], u, texV, shade);
          }
          faces++;
        }
      }
    }
  }

  return new MeshData(new Float32Array(values), faces);
}

// A unit cube for the spinning shards and the block highlight.
export function buildCube() {
  const values = [];
  for (let f = 0; f < 6; f++) {
    const verts = FACE_VERTS[f];
    const n = NEIGHBORS[f];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const v = verts[i];
      values.push(v[0] - 0.5, v[1] - 0.5, v[2] - 0.5, n[0], n[1], n[2]);
    }
  }
  return new Float32Array(values);
}

export function buildCubeEdges() {
  const e = 0.502;
  const lines = [];
  const corners = [];
  for (let i = 0; i < 8; i++) {
    corners.push([(i & 1 ? 1 : 0) * 2 * e - e, (i & 2 ? 1 : 0) * 2 * e - e, (i & 4 ? 1 : 0) * 2 * e - e]);
  }
  for (let i = 0; i < 8; i++) {
    for (let bit = 1; bit <= 4; bit <<= 1) {
      if (i & bit) continue;
      const j = i | bit;
      lines.push(...corners[i], ...corners[j]);
    }
  }
  return new Float32Array(lines);
}
