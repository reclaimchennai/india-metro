import type { GeoFeature, L10n } from './types';
import type { P } from './layout';

/**
 * Geography for the schematic. Rivers, lakes, sea and forests are carried
 * from their real positions into schematic space by the same distortion the
 * stations went through (inverse-distance weighting of nearby stations'
 * displacements), then smoothed, so a river still crosses each line between
 * the right pair of stations.
 */

export interface ArtFeature {
  kind: GeoFeature['kind'];
  name?: string;
  /** Major river: drawn as the wide ribbon (Lebedev's Moskva). */
  major: boolean;
  s: P[];
  g: P[];
  closed: boolean;
}

/**
 * A landmark drawn the way the best metro maps draw theirs: part of the map, at one
 * scale for every monument, standing at its real place (warped into the
 * schematic), beneath the lines. `s`/`g` are the sprite's bottom-centre in
 * each view, `w`/`h` its size in map units.
 */
export interface PlacedLandmark {
  icon: string;
  name: L10n;
  station: string;
  s: P;
  g: P;
  w: number;
  h: number;
  /** Bridge deck ends, in both views. */
  span?: { s: [P, P]; g: [P, P] };
}

type Box4 = { x0: number; y0: number; x1: number; y1: number };
const segHitsBox = (a: P, b: P, r: Box4) => {
  if (Math.max(a.x, b.x) < r.x0 || Math.min(a.x, b.x) > r.x1 || Math.max(a.y, b.y) < r.y0 || Math.min(a.y, b.y) > r.y1) return false;
  // Liang–Barsky
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dy, a.y - r.y0], [dy, r.y1 - a.y]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
};

/**
 * Nearest spot to `target` (bottom-centre) where a w×h sprite clears every
 * line by `margin` and every sprite already placed; searched outward up to
 * `maxR`. Falls back to the target itself: the sprite then sits under the lines.
 */
export const nudgeSprite = (target: P, w: number, h: number, segs: [P, P][], taken: Box4[], margin: number, maxR: number): P => {
  for (let r = 0; r <= maxR; r += 3) {
    const steps = r === 0 ? 1 : Math.max(8, Math.ceil((2 * Math.PI * r) / 6));
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const p = { x: target.x + r * Math.cos(a), y: target.y + r * Math.sin(a) };
      const box = { x0: p.x - w / 2 - margin, y0: p.y - h - margin, x1: p.x + w / 2 + margin, y1: p.y + margin };
      if (taken.some((t) => !(t.x1 < box.x0 || t.x0 > box.x1 || t.y1 < box.y0 || t.y0 > box.y1))) continue;
      if (segs.some((sg) => segHitsBox(sg[0], sg[1], box))) continue;
      return p;
    }
  }
  return target;
};

type Anchor = { s: P; g: P };

/** Inverse-distance-weighted displacement field from geo → schematic. */
export const makeWarp = (anchors: Anchor[], k = 10) => (p: P): P => {
  const near: { d2: number; a: Anchor }[] = [];
  for (const a of anchors) {
    const d2 = (a.g.x - p.x) ** 2 + (a.g.y - p.y) ** 2;
    if (near.length < k) { near.push({ d2, a }); near.sort((x, y) => x.d2 - y.d2); }
    else if (d2 < near[k - 1].d2) { near[k - 1] = { d2, a }; near.sort((x, y) => x.d2 - y.d2); }
  }
  let wx = 0, wy = 0, ws = 0;
  for (const { d2, a } of near) {
    if (d2 < 1e-6) return { x: p.x + a.s.x - a.g.x, y: p.y + a.s.y - a.g.y };
    const w = 1 / d2;
    wx += w * (a.s.x - a.g.x); wy += w * (a.s.y - a.g.y); ws += w;
  }
  return ws ? { x: p.x + wx / ws, y: p.y + wy / ws } : p;
};

const densify = (pts: P[], closed: boolean, maxLen: number): P[] => {
  const out: P[] = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / maxLen));
    for (let j = 0; j < steps; j++) out.push({ x: a.x + ((b.x - a.x) * j) / steps, y: a.y + ((b.y - a.y) * j) / steps });
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
};

/** Chaikin corner cutting, applied in lockstep to both views so they stay index-aligned. */
const chaikin = (pts: P[], closed: boolean): P[] => {
  if (pts.length < 3) return pts;
  const out: P[] = closed ? [] : [pts[0]];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
    out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
};

const pathLen = (pts: P[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

export const warpFeatures = (
  features: { kind: GeoFeature['kind']; name?: string; pts: P[] }[],
  warp: (p: P) => P,
  core: { minX: number; minY: number; maxX: number; maxY: number },
): ArtFeature[] => {
  // The main river is the one with the most length through the network's core.
  const inCore = (p: P) => p.x > core.minX && p.x < core.maxX && p.y > core.minY && p.y < core.maxY;
  const riverLen = new Map<string, number>();
  for (const f of features) if (f.kind === 'river' && !/canal|kaalvaai|kalvai|nala|nullah|drain/i.test(f.name ?? '')) {
    const inside = f.pts.filter((p, i) => i > 0 && inCore(p) && inCore(f.pts[i - 1]));
    riverLen.set(f.name ?? '', (riverLen.get(f.name ?? '') ?? 0) + pathLen(f.pts) * 0.05 + inside.reduce((s2, p) => {
      const i = f.pts.indexOf(p);
      return s2 + Math.hypot(p.x - f.pts[i - 1].x, p.y - f.pts[i - 1].y);
    }, 0));
  }
  // the main river, and any other that runs nearly as far through the network (Chennai: Cooum and Adyar)
  const ranked = [...riverLen.entries()].sort((a, b) => b[1] - a[1]);
  const majors = new Set(ranked.filter(([, l], i) => i === 0 || l >= ranked[0][1] * 0.45).map(([n]) => n));
  return features.map((f) => {
    const closed = f.kind === 'lake' || f.kind === 'sea' || f.kind === 'green' || f.kind === 'beach';
    let g = densify(f.pts, closed, 14);
    let s = g.map(warp);
    for (let it = 0; it < 2; it++) { s = chaikin(s, closed); g = chaikin(g, closed); }
    return { kind: f.kind, name: f.name, major: f.kind === 'river' && majors.has(f.name ?? ''), s, g, closed };
  });
};

const inPoly = (p: P, poly: P[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x) inside = !inside;
  }
  return inside;
};
const nearestOnPoly = (p: P, poly: P[]): P => {
  let best = poly[0], bd = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const u = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0;
    const q = { x: a.x + dx * u, y: a.y + dy * u };
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  return best;
};

/**
 * The warp can carry the sea over coastal stations on the schematic. Where a
 * station ends up in the sea (or within `margin` of it), the coast nearby is
 * pushed out past it, fading with distance, so stations always stand on land.
 */
export const keepOffWater = (art: ArtFeature[], pts: P[], margin = 16) => {
  const R = 150;
  for (const f of art) {
    if (f.kind !== 'sea' || !f.closed || f.s.length < 3) continue;
    for (let pass = 0; pass < 6; pass++) {
      // each station that is wet or too close says how far, and which way, the coast must go
      const pushes: { p: P; v: P }[] = [];
      for (const p of pts) {
        const inside = inPoly(p, f.s);
        const q = nearestOnPoly(p, f.s);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (!inside && d >= margin) continue;
        let vx = q.x - p.x, vy = q.y - p.y;
        if (inside) { vx = -vx; vy = -vy; }
        const vl = Math.hypot(vx, vy) || 1;
        const need = (inside ? d + margin : margin - d) * 1.05;
        pushes.push({ p, v: { x: (vx / vl) * need, y: (vy / vl) * need } });
      }
      if (!pushes.length) break;
      // a smooth field (Gaussian, radius R) moves the coast as a whole, not in notches
      const move = (v: P): P => {
        let sx = 0, sy = 0, wmax = 0;
        for (const { p, v: d } of pushes) {
          const w = Math.exp(-((v.x - p.x) ** 2 + (v.y - p.y) ** 2) / (R * R));
          if (w < 1e-3) continue;
          sx += d.x * w; sy += d.y * w; wmax = Math.max(wmax, w);
        }
        const tot = Math.hypot(sx, sy);
        if (!tot) return v;
        // no more than the largest single push, scaled by how close the nearest pusher is
        const cap = Math.max(...pushes.map((u) => Math.hypot(u.v.x, u.v.y))) * wmax;
        const k = Math.min(1, cap / tot);
        return { x: v.x + sx * k, y: v.y + sy * k };
      };
      f.s = f.s.map(move);
      // the drawn coastline follows the sea
      for (const c of art) if (c.kind === 'coast') c.s = c.s.map(move);
    }
  }
};

/** A picture standing in the sea moves onto the nearest land. */
export const ontoLand = (p: P, art: ArtFeature[], h: number, w = 0): P => {
  // the picture's base (bottom-centre p, its corners and middle) must all be dry
  const probes = (q: P) => [q, { x: q.x - w / 2, y: q.y }, { x: q.x + w / 2, y: q.y }, { x: q.x, y: q.y - h / 2 }];
  let cur = p;
  for (let it = 0; it < 6; it++) {
    let moved = false;
    for (const f of art) {
      if (f.kind !== 'sea' || !f.closed) continue;
      const wet = probes(cur).find((q) => inPoly(q, f.s));
      if (!wet) continue;
      const q = nearestOnPoly(wet, f.s);
      const vx = q.x - wet.x, vy = q.y - wet.y, l = Math.hypot(vx, vy) || 1;
      const step = l + 3 + (it === 0 ? h * 0.3 : 0);
      cur = { x: cur.x + (vx / l) * step, y: cur.y + (vy / l) * step };
      moved = true;
    }
    if (!moved) break;
  }
  return cur;
};
