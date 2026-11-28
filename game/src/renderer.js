// Raw WebGL, no library. Two programs: a full-screen sky (gradient, sun, stars) and the
// voxel world (one buffer per chunk, lit by baked vertex light plus nearby lanterns).
// The camera can roll a full half-turn, which is how the world flips when gravity does.
import { CHUNK, FOG_FAR, FOG_NEAR } from './config.js';
import { invert, multiply, perspective, viewFromBasis } from './mat4.js';

const WORLD_VERT = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aLight;
uniform mat4 uMVP;
varying vec3 vColor;
varying float vLight;
varying vec3 vWorld;
void main() {
  vColor = aColor;
  vLight = aLight;
  vWorld = aPos;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const WORLD_FRAG = `
precision highp float;
varying vec3 vColor;
varying float vLight;
varying vec3 vWorld;
uniform vec3 uFog;
uniform vec3 uEye;
uniform float uFogNear;
uniform float uFogFar;
uniform vec4 uLamps[12];
uniform int uLampCount;
uniform float uGloomFront;
uniform float uGloomStrength;
void main() {
  vec3 col = vColor * (0.17 + 0.86 * vLight);
  for (int i = 0; i < 12; i++) {
    if (i >= uLampCount) break;
    float d = distance(vWorld, uLamps[i].xyz);
    float f = max(0.0, 1.0 - d / uLamps[i].w);
    col += vec3(1.0, 0.72, 0.36) * f * f * 0.85;
  }
  // The Gloom is a front moving along z: everything behind it loses its colour.
  float edge = smoothstep(0.0, 5.0, uGloomFront - vWorld.z);
  col = mix(col, col * vec3(0.28, 0.20, 0.34), edge * uGloomStrength);
  float dist = distance(vWorld, uEye);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
}`;

const SKY_VERT = `
attribute vec2 aQuad;
uniform mat4 uInvVP;
varying vec3 vRay;
void main() {
  vec4 far = uInvVP * vec4(aQuad, 1.0, 1.0);
  vRay = far.xyz / far.w;
  gl_Position = vec4(aQuad, 1.0, 1.0);
}`;

const SKY_FRAG = `
precision highp float;
varying vec3 vRay;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform float uNight;
uniform float uGloomStrength;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  vec3 d = normalize(vRay);
  vec3 col = mix(uHorizon, uZenith, smoothstep(-0.08, 0.8, d.y));
  // Stars only at night, and only above the horizon.
  if (uNight > 0.04 && d.y > -0.05) {
    vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0)));
    float s = step(0.9977, hash(floor(uv * 190.0)));
    col += vec3(0.85, 0.9, 1.0) * s * uNight * 0.9;
  }
  float sun = dot(d, uSunDir);
  col += vec3(1.0, 0.93, 0.72) * smoothstep(0.996, 0.9992, sun) * (1.0 - uNight * 0.85);
  col += vec3(1.0, 0.62, 0.32) * pow(max(0.0, sun), 8.0) * 0.18;
  col = mix(col, col * vec3(0.35, 0.22, 0.42), uGloomStrength * 0.7);
  gl_FragColor = vec4(col, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  return p;
}

/** An orthonormal camera basis; roll turns the whole view over when gravity flips. */
export function cameraBasis(yaw, pitch, roll) {
  const cp = Math.cos(pitch);
  const forward = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const horizontal = [Math.cos(yaw), 0, Math.sin(yaw)];
  // up0 = horizontal x forward, then rotate right/up around forward by roll.
  const up0 = [
    horizontal[1] * forward[2] - horizontal[2] * forward[1],
    horizontal[2] * forward[0] - horizontal[0] * forward[2],
    horizontal[0] * forward[1] - horizontal[1] * forward[0],
  ];
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right = [
    horizontal[0] * cr + up0[0] * sr,
    horizontal[1] * cr + up0[1] * sr,
    horizontal[2] * cr + up0[2] * sr,
  ];
  const up = [
    up0[0] * cr - horizontal[0] * sr,
    up0[1] * cr - horizontal[1] * sr,
    up0[2] * cr - horizontal[2] * sr,
  ];
  return { forward, right, up };
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true });
    if (!gl) throw new Error('WebGL is not available');
    gl.getExtension('OES_element_index_uint');
    this.gl = gl;
    this.canvas = canvas;
    this.worldProgram = program(gl, WORLD_VERT, WORLD_FRAG);
    this.skyProgram = program(gl, SKY_VERT, SKY_FRAG);
    this.chunks = new Map();
    this.projection = new Float32Array(16);
    this.view = new Float32Array(16);
    this.mvp = new Float32Array(16);
    this.invViewProjection = new Float32Array(16);

    this.worldUniforms = {
      mvp: gl.getUniformLocation(this.worldProgram, 'uMVP'),
      fog: gl.getUniformLocation(this.worldProgram, 'uFog'),
      eye: gl.getUniformLocation(this.worldProgram, 'uEye'),
      fogNear: gl.getUniformLocation(this.worldProgram, 'uFogNear'),
      fogFar: gl.getUniformLocation(this.worldProgram, 'uFogFar'),
      lamps: gl.getUniformLocation(this.worldProgram, 'uLamps[0]'),
      lampCount: gl.getUniformLocation(this.worldProgram, 'uLampCount'),
      gloomFront: gl.getUniformLocation(this.worldProgram, 'uGloomFront'),
      gloomStrength: gl.getUniformLocation(this.worldProgram, 'uGloomStrength'),
    };
    this.worldAttribs = {
      pos: gl.getAttribLocation(this.worldProgram, 'aPos'),
      color: gl.getAttribLocation(this.worldProgram, 'aColor'),
      light: gl.getAttribLocation(this.worldProgram, 'aLight'),
    };
    this.skyUniforms = {
      invVP: gl.getUniformLocation(this.skyProgram, 'uInvVP'),
      zenith: gl.getUniformLocation(this.skyProgram, 'uZenith'),
      horizon: gl.getUniformLocation(this.skyProgram, 'uHorizon'),
      sunDir: gl.getUniformLocation(this.skyProgram, 'uSunDir'),
      night: gl.getUniformLocation(this.skyProgram, 'uNight'),
      gloom: gl.getUniformLocation(this.skyProgram, 'uGloomStrength'),
    };
    this.skyAttrib = gl.getAttribLocation(this.skyProgram, 'aQuad');
    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
  }

  resize(width, height) {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(width * ratio));
    const h = Math.max(1, Math.floor(height * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return { width: w, height: h };
  }

  /** Drops every chunk buffer, for a fresh world. */
  clear() {
    for (const key of Array.from(this.chunks.keys())) this.setChunk(key, null);
  }

  /** Projects a world point onto the 2D overlay; null when it is behind the camera. */
  project(point, width, height) {
    const m = this.mvp;
    const cx = m[0] * point.x + m[4] * point.y + m[8] * point.z + m[12];
    const cy = m[1] * point.x + m[5] * point.y + m[9] * point.z + m[13];
    const cw = m[3] * point.x + m[7] * point.y + m[11] * point.z + m[15];
    if (cw <= 0.15) return null;
    const x = (cx / cw * 0.5 + 0.5) * width;
    const y = (1 - (cy / cw * 0.5 + 0.5)) * height;
    if (x < -80 || y < -80 || x > width + 80 || y > height + 80) return null;
    return { x, y, depth: cw, sky: point.sky };
  }

  /** Replaces a chunk's buffers; pass null for an empty chunk. */
  setChunk(key, mesh) {
    const gl = this.gl;
    let entry = this.chunks.get(key);
    if (!mesh) {
      if (entry) {
        gl.deleteBuffer(entry.vbo);
        gl.deleteBuffer(entry.ibo);
        this.chunks.delete(key);
      }
      return;
    }
    if (!entry) {
      entry = { vbo: gl.createBuffer(), ibo: gl.createBuffer(), count: 0, key };
      this.chunks.set(key, entry);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    entry.count = mesh.indexCount;
  }

  render(camera, env) {
    const gl = this.gl;
    const width = this.canvas.width;
    const height = this.canvas.height;
    const aspect = width / height;

    gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    perspective(this.projection, camera.fov, aspect, 0.08, 220);
    viewFromBasis(this.view, camera.eye, camera.forward, camera.right, camera.up);
    multiply(this.mvp, this.projection, this.view);
    invert(this.invViewProjection, this.mvp);

    // Sky first, with depth writes off so the world always covers it.
    gl.useProgram(this.skyProgram);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.uniformMatrix4fv(this.skyUniforms.invVP, false, this.invViewProjection);
    gl.uniform3fv(this.skyUniforms.zenith, env.zenith);
    gl.uniform3fv(this.skyUniforms.horizon, env.horizon);
    gl.uniform3fv(this.skyUniforms.sunDir, env.sunDir);
    gl.uniform1f(this.skyUniforms.night, env.night);
    gl.uniform1f(this.skyUniforms.gloom, env.gloomStrength);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.enableVertexAttribArray(this.skyAttrib);
    gl.vertexAttribPointer(this.skyAttrib, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(this.skyAttrib);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    gl.useProgram(this.worldProgram);
    gl.uniformMatrix4fv(this.worldUniforms.mvp, false, this.mvp);
    gl.uniform3fv(this.worldUniforms.fog, env.fog);
    gl.uniform3fv(this.worldUniforms.eye, camera.eye);
    gl.uniform1f(this.worldUniforms.fogNear, env.fogNear ?? FOG_NEAR);
    gl.uniform1f(this.worldUniforms.fogFar, env.fogFar ?? FOG_FAR);
    gl.uniform1f(this.worldUniforms.gloomFront, env.gloomFront);
    gl.uniform1f(this.worldUniforms.gloomStrength, env.gloomStrength);

    const lampData = new Float32Array(12 * 4);
    const near = [];
    for (const lamp of env.lamps) {
      const dx = lamp.x - camera.eye[0];
      const dy = lamp.y - camera.eye[1];
      const dz = lamp.z - camera.eye[2];
      near.push({ lamp, d: dx * dx + dy * dy + dz * dz });
    }
    near.sort((a, b) => a.d - b.d);
    const count = Math.min(12, near.length);
    for (let i = 0; i < count; i++) {
      const l = near[i].lamp;
      lampData[i * 4] = l.x;
      lampData[i * 4 + 1] = l.y;
      lampData[i * 4 + 2] = l.z;
      lampData[i * 4 + 3] = 9.5;
    }
    gl.uniform4fv(this.worldUniforms.lamps, lampData);
    gl.uniform1i(this.worldUniforms.lampCount, count);

    const a = this.worldAttribs;
    const stride = 7 * 4;
    for (const entry of this.chunks.values()) {
      const [cx, cy, cz] = entry.key.split(',').map(Number);
      const centerX = cx * CHUNK + CHUNK / 2;
      const centerY = cy * CHUNK + CHUNK / 2;
      const centerZ = cz * CHUNK + CHUNK / 2;
      const dx = centerX - camera.eye[0];
      const dy = centerY - camera.eye[1];
      const dz = centerZ - camera.eye[2];
      if (dx * dx + dy * dy + dz * dz > 94 * 94) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ibo);
      gl.enableVertexAttribArray(a.pos);
      gl.vertexAttribPointer(a.pos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(a.color);
      gl.vertexAttribPointer(a.color, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(a.light);
      gl.vertexAttribPointer(a.light, 1, gl.FLOAT, false, stride, 24);
      gl.drawElements(gl.TRIANGLES, entry.count, gl.UNSIGNED_INT, 0);
    }
  }
}
