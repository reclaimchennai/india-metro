/**
 * Hard-pixel drawing, after the Lighthouses of India scenes
 * (maps.reclaimchennai.city/lighthouses, js/scenes.js): sprites are tiny
 * bitmaps drawn one rectangle at a time and scaled up without smoothing.
 * Light comes from the left: left faces lift toward white, right faces
 * sink toward black.
 *
 * Pure data (no canvas) so the same sprites can be measured in core code
 * and rasterised in the browser.
 */

export type Hex = string;

const rgb = (c: Hex): [number, number, number, number] => {
  const n = parseInt(c.slice(1, 7), 16);
  const a = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};
const hex2 = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');

export const mix = (a: Hex, b: Hex, t: number): Hex => {
  const A = rgb(a), B = rgb(b);
  t = Math.max(0, Math.min(1, t));
  return '#' + [0, 1, 2].map((i) => hex2(A[i] + (B[i] - A[i]) * t)).join('') + (A[3] < 255 ? hex2(A[3]) : '');
};
/** k > 0 darkens toward black, k < 0 lightens toward white. */
export const shade = (c: Hex, k: number): Hex => (k >= 0 ? mix(c, '#000000', k) : mix(c, '#ffffff', -k));
export const alpha = (c: Hex, a: number): Hex => c.slice(0, 7) + hex2(a * 255);

export class Pix {
  readonly data: (Hex | null)[];
  constructor(readonly w: number, readonly h: number) {
    this.data = new Array(w * h).fill(null);
  }
  px(x: number, y: number, c: Hex) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }
  get(x: number, y: number): Hex | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: Hex) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }
  /** Lit box: left column and top row lifted, right column sunk. */
  block(x: number, y: number, w: number, h: number, c: Hex, top = true) {
    this.rect(x, y, w, h, c);
    for (let j = 0; j < h; j++) {
      this.px(x, y + j, shade(c, -0.2));
      if (w > 2) this.px(x + w - 1, y + j, shade(c, 0.24));
    }
    if (top) for (let i = 1; i < w - 1; i++) this.px(x + i, y, shade(c, -0.12));
  }
  /** Solid of revolution: half-width per row from `profile(u)`, u = 0 at the top … 1 at the base. */
  solid(cx: number, top: number, h: number, maxHalf: number, profile: (u: number) => number, c: Hex) {
    for (let j = 0; j < h; j++) {
      const u = h === 1 ? 1 : j / (h - 1);
      const hw = Math.max(0, Math.round(maxHalf * profile(u)));
      for (let i = -hw; i <= hw; i++) {
        const f = hw === 0 ? 0 : i / hw; // -1 left … 1 right
        const k = f < -0.45 ? -0.22 : f > 0.55 ? 0.22 : f > 0.2 ? 0.08 : 0;
        this.px(cx + i, top + j, shade(c, k));
      }
    }
  }
  /** Hemispherical dome sitting on `base` (row below the dome). */
  dome(cx: number, base: number, r: number, c: Hex) {
    this.solid(cx, base - r, r, r, (u) => Math.sqrt(Math.max(0, 1 - (1 - u) * (1 - u))), c);
  }
  /** Onion dome: bulges past its drum, then draws to a point. */
  onion(cx: number, base: number, half: number, h: number, c: Hex) {
    this.solid(cx, base - h, h, half, (u) => {
      if (u < 0.35) return Math.pow(u / 0.35, 1.4) * 0.75;
      if (u < 0.8) return 0.75 + 0.25 * Math.sin(((u - 0.35) / 0.45) * Math.PI * 0.5);
      return 1 - (u - 0.8) * 1.2;
    }, c);
  }
  /** Arched opening: rectangle with a round top, `w` wide, bottom at `base`. */
  arch(cx: number, base: number, w: number, h: number, c: Hex) {
    const r = w / 2;
    for (let j = 0; j < h; j++) {
      const y = base - j;
      const fromTop = h - 1 - j;
      let hw = r;
      if (fromTop < r) hw = Math.sqrt(Math.max(0, r * r - (r - fromTop - 0.5) ** 2));
      for (let x = Math.ceil(cx - hw); x < cx + hw; x++) this.px(x, y, c);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Hex, every = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    for (;;) {
      if (n++ % every === 0) this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  /** One-pixel silhouette outline so light sprites read on paper. */
  outline(c: Hex) {
    const add: [number, number][] = [];
    const solid = (x: number, y: number) => { const v = this.get(x, y); return !!v && v.length === 7; };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.px(x, y, c);
  }
}

/** Deterministic noise for scattering detail pixels. */
export const hash = (i: number, s = 0) => {
  const x = Math.sin(i * 12.9898 + s * 78.233 + 1.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Rasterise to a PNG data URL (browser only). */
export const toDataURL = (p: Pix): string => {
  const c = document.createElement('canvas');
  c.width = p.w; c.height = p.h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(p.w, p.h);
  p.data.forEach((v, i) => {
    if (!v) return;
    const [r, g, b, a] = rgb(v);
    img.data.set([r, g, b, a], i * 4);
  });
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
};
