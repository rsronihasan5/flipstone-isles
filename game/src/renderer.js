// Raw WebGL 1 renderer. No libraries: two shader programs for the world and sky, one for
// the spinning shards, one for additive glows, one for the mining highlight.
import { makeAtlasCanvas } from './textures.js';
import { modelSpin, modelTranslation } from './mat4.js';

const WORLD_VS = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uCam;
uniform float uFogStart;
uniform float uFogEnd;
varying vec2 vUV;
varying float vShade;
varying float vFog;
void main() {
  vUV = aUV;
  vShade = aShade;
  float dist = length(aPos - uCam);
  vFog = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const WORLD_FS = `
precision mediump float;
uniform sampler2D uAtlas;
uniform vec3 uFogColor;
varying vec2 vUV;
varying float vShade;
varying float vFog;
void main() {
  vec4 tex = texture2D(uAtlas, vUV);
  vec3 lit = tex.rgb * vShade;
  gl_FragColor = vec4(mix(lit, uFogColor, vFog), 1.0);
}`;

const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUV;
void main() {
  vUV = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec2 uSun;
uniform float uSunStrength;
varying vec2 vUV;
void main() {
  float t = smoothstep(0.0, 0.85, vUV.y);
  vec3 col = mix(uBottom, uTop, t);
  vec2 d = (vUV - uSun) * vec2(1.62, 1.0);
  float glow = smoothstep(0.26, 0.0, length(d));
  col += vec3(1.0, 0.78, 0.46) * glow * 0.5 * uSunStrength;
  col += vec3(0.98, 0.86, 0.62) * smoothstep(0.035, 0.0, length(d)) * uSunStrength;
  gl_FragColor = vec4(col, 1.0);
}`;

const CUBE_VS = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform vec3 uCam;
uniform float uFogStart;
uniform float uFogEnd;
varying vec3 vNormal;
varying float vFog;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vNormal = aNormal;
  float dist = length(world.xyz - uCam);
  vFog = clamp((dist - uFogStart) / (uFogEnd - uFogStart), 0.0, 1.0);
  gl_Position = uProj * uView * world;
}`;

const CUBE_FS = `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uFogColor;
uniform float uPulse;
varying vec3 vNormal;
varying float vFog;
void main() {
  float d = max(dot(normalize(vNormal), normalize(vec3(0.35, 0.9, 0.25))), 0.0);
  vec3 lit = uColor * (0.5 + d * 0.75) * uPulse;
  gl_FragColor = vec4(mix(lit, uFogColor, vFog * 0.85), 1.0);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
void main() {
  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
}`;

const LINE_FS = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(uColor, uAlpha);
}`;

const GLOW_VS = `
attribute vec2 aCorner;
uniform mat4 uProj;
uniform mat4 uView;
uniform vec3 uCenter;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uSize;
varying vec2 vCorner;
void main() {
  vCorner = aCorner;
  vec3 world = uCenter + (uRight * aCorner.x + uUp * aCorner.y) * uSize;
  gl_Position = uProj * uView * vec4(world, 1.0);
}`;

const GLOW_FS = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
varying vec2 vCorner;
void main() {
  float d = length(vCorner);
  float a = pow(max(0.0, 1.0 - d), 2.2) * uAlpha;
  gl_FragColor = vec4(uColor * a, a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`shader failed: ${log}`);
  }
  return shader;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link failed: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true });
    if (!gl) throw new Error('WebGL is not available in this browser');
    this.gl = gl;
    this.programs = {
      world: program(gl, WORLD_VS, WORLD_FS),
      sky: program(gl, SKY_VS, SKY_FS),
      cube: program(gl, CUBE_VS, CUBE_FS),
      line: program(gl, LINE_VS, LINE_FS),
      glow: program(gl, GLOW_VS, GLOW_FS),
    };

    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlasCanvas(11));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Sky: a full-screen triangle pair.
    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    // Glow quad.
    this.glowBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]),
      gl.STATIC_DRAW,
    );

    // Unit cube for shards, and its edge lines.
    this.cubeBuffer = gl.createBuffer();
    this.cubeVertexCount = 0;
    this.edgeBuffer = gl.createBuffer();
    this.edgeVertexCount = 0;
    this.setCubeGeometry(
      new Float32Array([]),
      0,
      new Float32Array([]),
      0,
    );

    this.meshBuffer = gl.createBuffer();
    this.meshVertexCount = 0;
    this.width = 0;
    this.height = 0;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.depthFunc(gl.LEQUAL);
  }

  setCubeGeometry(cubeData, cubeCount, edgeData, edgeCount) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cubeData, gl.STATIC_DRAW);
    this.cubeVertexCount = cubeCount;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.edgeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, edgeData, gl.STATIC_DRAW);
    this.edgeVertexCount = edgeCount;
  }

  setMesh(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);
    this.meshVertexCount = mesh.vertices.length / 6;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  draw(scene) {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(scene.fogColor[0], scene.fogColor[1], scene.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    this.drawSky(scene);
    this.drawWorld(scene);
    this.drawShards(scene);
    this.drawGlows(scene);
    this.drawHighlight(scene);
  }

  drawSky(scene) {
    const gl = this.gl;
    const p = this.programs.sky;
    gl.useProgram(p);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniform3fv(gl.getUniformLocation(p, 'uTop'), scene.skyTop);
    gl.uniform3fv(gl.getUniformLocation(p, 'uBottom'), scene.skyBottom);
    gl.uniform2f(gl.getUniformLocation(p, 'uSun'), scene.sunX, scene.sunY);
    gl.uniform1f(gl.getUniformLocation(p, 'uSunStrength'), scene.sunStrength);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  drawWorld(scene) {
    const gl = this.gl;
    if (this.meshVertexCount === 0) return;
    const p = this.programs.world;
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProj'), false, scene.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uView'), false, scene.view);
    gl.uniform3fv(gl.getUniformLocation(p, 'uCam'), scene.eye);
    gl.uniform3fv(gl.getUniformLocation(p, 'uFogColor'), scene.fogColor);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogStart'), scene.fogStart);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogEnd'), scene.fogEnd);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(gl.getUniformLocation(p, 'uAtlas'), 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuffer);
    const stride = 6 * 4;
    const aPos = gl.getAttribLocation(p, 'aPos');
    const aUV = gl.getAttribLocation(p, 'aUV');
    const aShade = gl.getAttribLocation(p, 'aShade');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(aUV);
    gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(aShade);
    gl.vertexAttribPointer(aShade, 1, gl.FLOAT, false, stride, 20);
    gl.drawArrays(gl.TRIANGLES, 0, this.meshVertexCount);
  }

  drawShards(scene) {
    if (!scene.shards || scene.shards.length === 0 || this.cubeVertexCount === 0) return;
    const gl = this.gl;
    const p = this.programs.cube;
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProj'), false, scene.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uView'), false, scene.view);
    gl.uniform3fv(gl.getUniformLocation(p, 'uCam'), scene.eye);
    gl.uniform3fv(gl.getUniformLocation(p, 'uFogColor'), scene.fogColor);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogStart'), scene.fogStart);
    gl.uniform1f(gl.getUniformLocation(p, 'uFogEnd'), scene.fogEnd);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuffer);
    const stride = 6 * 4;
    const aPos = gl.getAttribLocation(p, 'aPos');
    const aNormal = gl.getAttribLocation(p, 'aNormal');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(aNormal);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, stride, 12);

    const model = new Float32Array(16);
    const color = gl.getUniformLocation(p, 'uColor');
    const pulse = gl.getUniformLocation(p, 'uPulse');
    const uModel = gl.getUniformLocation(p, 'uModel');
    for (const shard of scene.shards) {
      const t = scene.time * 1.8 + shard.phase;
      const bob = Math.sin(scene.time * 2.1 + shard.phase) * 0.12;
      modelSpin(model, shard.x, shard.y + bob, shard.z, t, t * 0.6, 0.46);
      gl.uniformMatrix4fv(uModel, false, model);
      gl.uniform3f(color, 0.55, 0.94, 1.0);
      gl.uniform1f(pulse, 1.15 + Math.sin(scene.time * 3 + shard.phase) * 0.18);
      gl.drawArrays(gl.TRIANGLES, 0, this.cubeVertexCount);
    }
  }

  drawGlows(scene) {
    if (!scene.glowPoints || scene.glowPoints.length === 0) return;
    const gl = this.gl;
    const p = this.programs.glow;
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProj'), false, scene.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uView'), false, scene.view);
    gl.uniform3fv(gl.getUniformLocation(p, 'uRight'), scene.right);
    gl.uniform3fv(gl.getUniformLocation(p, 'uUp'), scene.up);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuffer);
    const loc = gl.getAttribLocation(p, 'aCorner');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    const center = gl.getUniformLocation(p, 'uCenter');
    const size = gl.getUniformLocation(p, 'uSize');
    const color = gl.getUniformLocation(p, 'uColor');
    const alpha = gl.getUniformLocation(p, 'uAlpha');
    for (const g of scene.glowPoints) {
      gl.uniform3f(center, g.x, g.y, g.z);
      gl.uniform1f(size, g.size);
      gl.uniform3fv(color, g.color);
      gl.uniform1f(alpha, g.alpha);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  drawHighlight(scene) {
    if (!scene.highlight || this.edgeVertexCount === 0) return;
    const gl = this.gl;
    const p = this.programs.line;
    gl.useProgram(p);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uProj'), false, scene.proj);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uView'), false, scene.view);
    const model = new Float32Array(16);
    modelTranslation(model, scene.highlight.x + 0.5, scene.highlight.y + 0.5, scene.highlight.z + 0.5, 1.004, 1.004, 1.004);
    gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uModel'), false, model);
    gl.uniform3f(gl.getUniformLocation(p, 'uColor'), 0.06, 0.05, 0.03);
    gl.uniform1f(gl.getUniformLocation(p, 'uAlpha'), scene.highlight.alpha ?? 0.85);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.edgeBuffer);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.LINES, 0, this.edgeVertexCount);
    gl.disable(gl.BLEND);
  }
}
