import type { CustomLayerInterface, Map as MLMap } from 'maplibre-gl';
import { STRIDE, LEVEL_M, type Mesh } from './mesh';

/**
 * The metro in 3D as one MapLibre custom layer: four draws per frame.
 *  1. below ground (tunnels, underground stations, passages), solid;
 *  2. the ground: a translucent plane in the map colour, so everything
 *     underground reads as seen through the street;
 *  3. viaduct shadows on the street;
 *  4. above ground (viaducts, piers, at-grade track, stations, entrances).
 */

const VS = `
attribute vec2 a_pos; attribute vec2 a_dir; attribute vec4 a_off; attribute float a_z; attribute vec3 a_nrm; attribute vec4 a_col; attribute float a_k;
uniform mat4 u_matrix; uniform float u_m2; uniform float u_px; uniform float u_level; uniform vec3 u_light; uniform float u_zk;
varying vec4 v_col;
void main() {
  float px = u_px * mix(1.0, u_zk, a_k);
  float a = sign(a_off.x + a_off.y) * max(abs(a_off.x) * u_m2, abs(a_off.y) * px);
  float s = sign(a_off.z + a_off.w) * max(abs(a_off.z) * u_m2, abs(a_off.w) * px);
  vec2 side = vec2(-a_dir.y, a_dir.x);
  vec2 p = a_pos + a_dir * a + side * s;
  gl_Position = u_matrix * vec4(p, a_z * u_level, 1.0);
  vec3 n = normalize(vec3(a_dir * a_nrm.x + side * a_nrm.y, a_nrm.z));
  float l = 0.6 + 0.4 * max(dot(n, u_light), 0.0);
  v_col = vec4(a_col.rgb * l * a_col.a, a_col.a);
}`;
const FS = `
precision mediump float;
varying vec4 v_col;
void main() { gl_FragColor = v_col; }`;

export interface LayerHooks {
  /** Called every frame with the projection, for the DOM labels. */
  onFrame(project: (x: number, y: number, z: number) => [number, number, number] | null, level: number, zoom: number): void;
}

export class Metro3DLayer implements CustomLayerInterface {
  id = 'metro-3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: MLMap;
  private prog: WebGLProgram | null = null;
  private buf: WebGLBuffer | null = null;
  private loc: Record<string, number> = {};
  private uni: Record<string, WebGLUniformLocation | null> = {};
  private dirty = true;
  /** 0..1: heights rise from the flat map when the view opens and sink when it closes. */
  grow = 0;

  constructor(public mesh: Mesh, private hooks: LayerHooks) {}

  setMesh(m: Mesh) { this.mesh = m; this.dirty = true; this.map?.triggerRepaint(); }

  onAdd(map: MLMap, gl: WebGLRenderingContext) {
    this.map = map;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    this.prog = p;
    for (const a of ['a_pos', 'a_dir', 'a_off', 'a_z', 'a_nrm', 'a_col', 'a_k']) this.loc[a] = gl.getAttribLocation(p, a);
    for (const u of ['u_matrix', 'u_m2', 'u_px', 'u_level', 'u_light', 'u_zk']) this.uni[u] = gl.getUniformLocation(p, u);
    this.buf = gl.createBuffer();
  }

  onRemove(_map: MLMap, gl: WebGLRenderingContext) {
    if (this.buf) gl.deleteBuffer(this.buf);
    if (this.prog) gl.deleteProgram(this.prog);
  }

  render(gl: WebGLRenderingContext, matrix: ArrayLike<number>) {
    const m = this.mesh, map = this.map;
    if (!this.prog || !this.buf) return;
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    if (this.dirty) { gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW); this.dirty = false; }

    // matrix × translate(origin), in float64 before handing it to the GPU
    const [ox, oy] = m.origin;
    const M = new Float32Array(16);
    for (let i = 0; i < 16; i++) M[i] = matrix[i];
    for (let r = 0; r < 4; r++) M[12 + r] = matrix[r] * ox + matrix[4 + r] * oy + matrix[12 + r];
    const zoom = map.getZoom();
    const px = 1 / (512 * Math.pow(2, zoom));
    // zoomed out the city is a model on a table: shallow levels, small stations; close in, true scale or more
    const zk = Math.min(1, Math.max(0.3, (zoom - 9.6) / 4.4));
    const level = Math.max(LEVEL_M * m.m2, 34 * zk * px) * this.grow;
    gl.uniformMatrix4fv(this.uni.u_matrix, false, M);
    gl.uniform1f(this.uni.u_m2, m.m2);
    gl.uniform1f(this.uni.u_px, px);
    gl.uniform1f(this.uni.u_level, level);
    gl.uniform1f(this.uni.u_zk, zk);
    // light from the north-west, high (Mercator y points south)
    const L = [-0.38, -0.52, 0.76], ll = Math.hypot(...L);
    gl.uniform3f(this.uni.u_light, L[0] / ll, L[1] / ll, L[2] / ll);

    const F = 4, S = STRIDE * F;
    const attr = (name: string, size: number, offset: number) => {
      const l = this.loc[name];
      if (l < 0) return;
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, S, offset * F);
    };
    attr('a_pos', 2, 0); attr('a_dir', 2, 2); attr('a_off', 4, 4); attr('a_z', 1, 8); attr('a_nrm', 3, 9); attr('a_col', 4, 12); attr('a_k', 1, 16);

    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    const draw = (r: [number, number]) => { if (r[1]) gl.drawArrays(gl.TRIANGLES, r[0], r[1]); };
    // 1. below ground
    if (this.grow > 0.02) draw(m.under);
    // 2. ground, 3. shadows
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (this.grow > 0.02) draw(m.ground);
    gl.disable(gl.DEPTH_TEST);
    draw(m.shadow);
    // 4. above ground
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    draw(m.over);
    const lod = zoom < 12.6 ? 0 : zoom < 13.6 ? 1 : zoom < 14.6 ? 2 : 3;
    if (this.grow > 0.3) draw([m.pierStart, m.piers[lod]]);

    for (const a of Object.values(this.loc)) if (a >= 0) gl.disableVertexAttribArray(a);

    // labels follow the same projection
    const W = gl.drawingBufferWidth / (map.getPixelRatio?.() ?? devicePixelRatio), H = gl.drawingBufferHeight / (map.getPixelRatio?.() ?? devicePixelRatio);
    const lv = level;
    this.hooks.onFrame((x, y, z) => {
      const cx = M[0] * x + M[4] * y + M[8] * z * lv + M[12];
      const cy = M[1] * x + M[5] * y + M[9] * z * lv + M[13];
      const cw = M[3] * x + M[7] * y + M[11] * z * lv + M[15];
      if (cw <= 0) return null;
      return [(cx / cw + 1) * 0.5 * W, (1 - cy / cw) * 0.5 * H, cw];
    }, lv, zoom);
  }
}
