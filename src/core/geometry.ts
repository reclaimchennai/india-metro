import type { P } from './layout';

export const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const norm = (a: P, b: P): P => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
};

/**
 * Offset a polyline sideways by per-edge amounts (parallel lines sharing a
 * corridor). Joins use a miter; where the offset changes between edges the
 * line jogs at the vertex. Returns the new points and, per input vertex, the
 * index of its (first) output point.
 */
export const offsetPolyline = (pts: P[], off: number[], gap: number): { out: P[]; at: number[] } => {
  const out: P[] = [];
  const at: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const oIn = i > 0 ? off[i - 1] * gap : null;
    const oOut = i < n - 1 ? off[i] * gap : null;
    const nIn = i > 0 ? norm(pts[i - 1], pts[i]) : null;
    const nOut = i < n - 1 ? norm(pts[i], pts[i + 1]) : null;
    at.push(out.length);
    if (nIn && nOut && oIn !== null && oOut !== null && Math.abs(oIn - oOut) < 1e-6) {
      if (oIn === 0) { out.push(pts[i]); continue; }
      const d = 1 + nIn.x * nOut.x + nIn.y * nOut.y;
      if (d < 0.2) { // hairpin: fall back to the incoming normal
        out.push({ x: pts[i].x + nIn.x * oIn, y: pts[i].y + nIn.y * oIn });
      } else {
        out.push({ x: pts[i].x + ((nIn.x + nOut.x) / d) * oIn, y: pts[i].y + ((nIn.y + nOut.y) / d) * oIn });
      }
      continue;
    }
    // the offset changes here (a shared stretch begins or ends): ease across over a short
    // run either side instead of a sideways step, so it draws as a smooth S
    if (nIn && nOut && oIn !== null && oOut !== null) {
      const ease = Math.abs(oIn - oOut) * 1.6;
      const li = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y), lo = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      const ti = Math.min(ease, li * 0.4), to = Math.min(ease, lo * 0.4);
      const di = { x: (pts[i].x - pts[i - 1].x) / (li || 1), y: (pts[i].y - pts[i - 1].y) / (li || 1) };
      const dout = { x: (pts[i + 1].x - pts[i].x) / (lo || 1), y: (pts[i + 1].y - pts[i].y) / (lo || 1) };
      out.push({ x: pts[i].x - di.x * ti + nIn.x * oIn, y: pts[i].y - di.y * ti + nIn.y * oIn });
      out.push({ x: pts[i].x + dout.x * to + nOut.x * oOut, y: pts[i].y + dout.y * to + nOut.y * oOut });
      continue;
    }
    if (nIn && oIn !== null) out.push({ x: pts[i].x + nIn.x * oIn, y: pts[i].y + nIn.y * oIn });
    if (nOut && oOut !== null) out.push({ x: pts[i].x + nOut.x * oOut, y: pts[i].y + nOut.y * oOut });
  }
  return { out, at };
};

/** SVG path through points with per-vertex corner radius (0 = sharp). */
export const pathD = (pts: P[], radius: (i: number) => number): string => {
  if (pts.length < 2) return '';
  const f = (v: number) => Math.round(v * 10) / 10;
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1], c = pts[i], n = pts[i + 1];
    const r = radius(i);
    const l1 = Math.hypot(c.x - p.x, c.y - p.y), l2 = Math.hypot(n.x - c.x, n.y - c.y);
    const cross = (c.x - p.x) * (n.y - c.y) - (c.y - p.y) * (n.x - c.x);
    if (r <= 0.5 || l1 < 1e-6 || l2 < 1e-6 || Math.abs(cross) < 1e-6 * l1 * l2) {
      d += `L${f(c.x)} ${f(c.y)}`;
      continue;
    }
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const a = { x: c.x - ((c.x - p.x) / l1) * rr, y: c.y - ((c.y - p.y) / l1) * rr };
    const b = { x: c.x + ((n.x - c.x) / l2) * rr, y: c.y + ((n.y - c.y) / l2) * rr };
    d += `L${f(a.x)} ${f(a.y)}Q${f(c.x)} ${f(c.y)} ${f(b.x)} ${f(b.y)}`;
  }
  const last = pts[pts.length - 1];
  return d + `L${f(last.x)} ${f(last.y)}`;
};

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export const rectsOverlap = (a: Rect, b: Rect, pad = 0) =>
  a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

/** Liang–Barsky: does segment pq intersect rect r? */
export const segHitsRect = (p: P, q: P, r: Rect): boolean => {
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  const clip = (pp: number, qq: number) => {
    if (Math.abs(pp) < 1e-12) return qq >= 0;
    const t = qq / pp;
    if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, p.x - r.x0) && clip(dx, r.x1 - p.x) && clip(-dy, p.y - r.y0) && clip(dy, r.y1 - p.y) && t0 <= t1;
};

const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
const ctx = canvas?.getContext('2d') ?? null;
const widthCache = new Map<string, number>();

/** Text width at 100px in the app font (cached); falls back to an estimate. */
let measureFont = `'Schibsted Grotesk', 'Noto Sans Tamil', 'Noto Sans Devanagari', sans-serif`;
/** Measure labels in the current language's script font. */
export const setMeasureFont = (stack: string) => { if (stack !== measureFont) { measureFont = stack; widthCache.clear(); inkCache.clear(); } };
const inkCache = new Map<string, { asc: number; desc: number; left: number; right: number }>();
/**
 * How far the letters reach above and below the baseline, in em (cached). Most scripts stay within
 * the 1.1 em a name's line is given; Nastaliq (Urdu) reaches up to ~1.95 em above and ~0.65 below.
 */
export const textInkEm = (text: string, weight: number): { asc: number; desc: number; left: number; right: number } => {
  const key = `${weight}|${text}`;
  const hit = inkCache.get(key);
  if (hit) return hit;
  // (left, right: how far the letters overhang the start and the end of the text's advance)
  let r = { asc: 0.75, desc: 0.2, left: 0, right: 0 };
  if (ctx) {
    ctx.font = `${weight} 100px ${measureFont}`;
    const m = ctx.measureText(text);
    if (Number.isFinite(m.actualBoundingBoxAscent)) r = {
      asc: m.actualBoundingBoxAscent / 100, desc: m.actualBoundingBoxDescent / 100,
      left: Math.max(0, m.actualBoundingBoxLeft / 100), right: Math.max(0, (m.actualBoundingBoxRight - m.width) / 100),
    };
  }
  inkCache.set(key, r);
  return r;
};
export const textWidth100 = (text: string, weight: number): number => {
  const key = `${weight}|${text}`;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  let w: number;
  if (ctx) {
    ctx.font = `${weight} 100px ${measureFont}`;
    w = ctx.measureText(text).width;
  } else {
    w = text.length * 56;
  }
  widthCache.set(key, w);
  return w;
};

/** Fonts finished loading → widths change; drop cached measurements. */
export const clearTextCache = () => { widthCache.clear(); inkCache.clear(); };
