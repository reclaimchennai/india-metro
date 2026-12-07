import type { City, LayoutSpec } from '../../core/types';
import type { P } from '../../core/layout';

/**
 * Schematic layout for the builder: the app's run-based model (key stations
 * pinned on a grid, every other station spaced evenly along the run between
 * them) generalised to five angle systems:
 *
 *   oct    45°  — Beck: every leg horizontal, vertical or diagonal
 *   rect   90°  — legs horizontal or vertical only
 *   hex    60°  — legs at multiples of 60°
 *   curve        — Lebedev 2030: one smooth spline per line through its key
 *                  stations, shared exactly by every line in a corridor
 *   free         — straight legs at any angle
 */

export type AngleSystem = NonNullable<LayoutSpec['angles']>;
export type RunShape = 'diag' | 'ortho' | [number, number][];

export interface Layout {
  pos: Record<string, P>;
  /** Extra polyline vertices inside edge i of a line: key "lineId|i". */
  bends: Record<string, P[]>;
  warnings: string[];
}

const STEP: Record<string, number> = { oct: Math.PI / 4, rect: Math.PI / 2, hex: Math.PI / 3 };
/** Stations keep this far (map units) from a corner. */
const CORNER_CLEAR = 16;

export const runKey = (a: string, b: string) => `${a}>${b}`;

/**
 * Two-leg route from a to b along allowed directions. `first` picks which leg
 * comes first: 'diag' = the leg further from horizontal, 'ortho' = the other.
 */
export const twoLeg = (a: P, b: P, step: number, first: 'diag' | 'ortho'): P[] => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [a, b];
  const th = Math.atan2(dy, dx);
  const k = Math.floor(th / step + 1e-9);
  const t1 = k * step, t2 = (k + 1) * step;
  // aligned with an allowed direction: straight
  if (Math.abs(th - t1) < 1e-3 || Math.abs(t2 - th) < 1e-3) return [a, b];
  // v = u·d1 + w·d2
  const d1 = { x: Math.cos(t1), y: Math.sin(t1) }, d2 = { x: Math.cos(t2), y: Math.sin(t2) };
  const det = d1.x * d2.y - d1.y * d2.x;
  const u = (dx * d2.y - dy * d2.x) / det, w = (d1.x * dy - d1.y * dx) / det;
  // 'diag' = the leg that is neither horizontal nor vertical; when both or
  // neither are (90° and some 60° runs), the steeper leg.
  const axis = (t: number) => Math.abs(Math.sin(t)) < 1e-6 || Math.abs(Math.cos(t)) < 1e-6;
  const a1 = axis(t1), a2 = axis(t2);
  const prefer1 = a1 !== a2 ? !a1 : Math.abs(Math.sin(t1)) >= Math.abs(Math.sin(t2));
  const firstIs1 = first === 'diag' ? prefer1 : !prefer1;
  const corner = firstIs1 ? { x: a.x + d1.x * u, y: a.y + d1.y * u } : { x: a.x + d2.x * w, y: a.y + d2.y * w };
  return [a, corner, b];
};

/** Cubic Bézier samples from a to b with unit tangents ta (leaving a) and tb (arriving at b). */
const bezier = (a: P, b: P, ta: P, tb: P, n: number): P[] => {
  const d = Math.hypot(b.x - a.x, b.y - a.y) / 3;
  const c1 = { x: a.x + ta.x * d, y: a.y + ta.y * d }, c2 = { x: b.x - tb.x * d, y: b.y - tb.y * d };
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push({
      x: s * s * s * a.x + 3 * s * s * t * c1.x + 3 * s * t * t * c2.x + t * t * t * b.x,
      y: s * s * s * a.y + 3 * s * s * t * c1.y + 3 * s * t * t * c2.y + t * t * t * b.y,
    });
  }
  return out;
};
const unit = (v: P): P => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };

export const layoutCity = (city: City): Layout => {
  const spec = city.layout;
  const pos: Record<string, P> = {};
  const bends: Record<string, P[]> = {};
  const warnings: string[] = [];
  if (!spec) return { pos, bends, warnings };
  const g = spec.grid;
  const angles: AngleSystem = spec.angles ?? 'oct';
  for (const [id, [gx, gy]] of Object.entries(spec.nodes)) pos[id] = { x: gx * g, y: gy * g };

  // Curves: one tangent per (run, end), averaged over every line using that run,
  // so lines sharing a corridor share one curve.
  const tangents = new Map<string, P>();
  if (angles === 'curve') {
    const acc = new Map<string, P>();
    const add = (k: string, v: P) => { const o = acc.get(k) ?? { x: 0, y: 0 }; acc.set(k, { x: o.x + v.x, y: o.y + v.y }); };
    for (const line of city.lines) {
      const keys = line.stations.filter((id) => spec.nodes[id]);
      for (let k = 0; k < keys.length; k++) {
        const p = pos[keys[k]], prev = pos[keys[k - 1]] ?? p, next = pos[keys[k + 1]] ?? p;
        const t = unit({ x: next.x - prev.x, y: next.y - prev.y });
        if (k < keys.length - 1) add(`${runKey(keys[k], keys[k + 1])}|a`, t);
        if (k > 0) add(`${runKey(keys[k - 1], keys[k])}|b`, t);
      }
    }
    for (const [k, v] of acc) tangents.set(k, unit(v));
  }

  const routeRun = (a: string, b: string): { route: P[]; smooth: boolean } => {
    const pa = pos[a], pb = pos[b];
    const fwd = spec.runs?.[runKey(a, b)], rev = spec.runs?.[runKey(b, a)];
    if (Array.isArray(fwd)) return { route: [pa, ...fwd.map(([x, y]) => ({ x: x * g, y: y * g })), pb], smooth: false };
    if (Array.isArray(rev)) return { route: [pa, ...[...rev].reverse().map(([x, y]) => ({ x: x * g, y: y * g })), pb], smooth: false };
    if (angles === 'free') return { route: [pa, pb], smooth: false };
    if (angles === 'curve') {
      const ta = tangents.get(`${runKey(a, b)}|a`) ?? tangents.get(`${runKey(b, a)}|b`) ?? unit({ x: pb.x - pa.x, y: pb.y - pa.y });
      const tb = tangents.get(`${runKey(a, b)}|b`) ?? tangents.get(`${runKey(b, a)}|a`) ?? unit({ x: pb.x - pa.x, y: pb.y - pa.y });
      // the reverse key stores tangents pointing the other way
      const fwdKnown = tangents.has(`${runKey(a, b)}|a`);
      const A = fwdKnown ? ta : { x: -ta.x, y: -ta.y }, B = fwdKnown ? tb : { x: -tb.x, y: -tb.y };
      const n = Math.max(6, Math.round(Math.hypot(pb.x - pa.x, pb.y - pa.y) / 8));
      return { route: bezier(pa, pb, A, B, n), smooth: true };
    }
    let first: 'diag' | 'ortho' = 'diag';
    if (fwd) first = fwd;
    else if (rev) first = rev === 'diag' ? 'ortho' : 'diag';
    return { route: twoLeg(pa, pb, STEP[angles], first), smooth: false };
  };

  const owner: Record<string, string> = {};
  for (const line of city.lines) {
    const ids = line.stations;
    const keys = ids.map((id, i) => (spec.nodes[id] ? i : -1)).filter((i) => i >= 0);
    if (!keys.length || keys[0] !== 0 || keys[keys.length - 1] !== ids.length - 1) {
      warnings.push(`line ${line.id}: both ends must be pinned`);
      continue;
    }
    for (let k = 0; k < keys.length - 1; k++) {
      const i0 = keys[k], i1 = keys[k + 1];
      const { route, smooth } = routeRun(ids[i0], ids[i1]);
      const cum = [0];
      for (let r = 1; r < route.length; r++) cum.push(cum[r - 1] + Math.hypot(route[r].x - route[r - 1].x, route[r].y - route[r - 1].y));
      const total = cum[cum.length - 1];
      const n = i1 - i0;
      const at = (s: number): P => {
        for (let r = 1; r < route.length; r++) {
          if (s <= cum[r] + 1e-9) {
            const u = (s - cum[r - 1]) / Math.max(1e-9, cum[r] - cum[r - 1]);
            return { x: route[r - 1].x + (route[r].x - route[r - 1].x) * u, y: route[r - 1].y + (route[r].y - route[r - 1].y) * u };
          }
        }
        return route[route.length - 1];
      };
      const spacing = total / n;
      const corners = smooth ? [] : cum.slice(1, -1);
      const clear = Math.min(CORNER_CLEAR, spacing * 0.42);
      if (spacing < 18 && n > 1) warnings.push(`line ${line.id}: run ${ids[i0]}→${ids[i1]} is cramped`);
      const arc: number[] = [0];
      for (let s = 1; s < n; s++) {
        let v = s * spacing;
        for (const c of corners) if (Math.abs(v - c) < clear) v = v < c ? c - clear : c + clear;
        arc.push(v);
      }
      arc.push(total);
      for (let s = 1; s < n; s++) {
        const id = ids[i0 + s];
        if (pos[id] && !spec.nodes[id]) {
          if (owner[id] !== line.id) warnings.push(`station ${id} placed by two lines — pin it`);
          continue;
        }
        pos[id] = at(arc[s]);
        owner[id] = line.id;
      }
      const inner = route.slice(1, -1).map((p, ci) => ({ c: cum[ci + 1], p }));
      for (let s = 0; s < n; s++) {
        const inside = inner.filter(({ c }) => c > arc[s] + 1e-6 && c < arc[s + 1] - 1e-6).map(({ p }) => p);
        if (inside.length) bends[`${line.id}|${i0 + s}`] = inside;
      }
    }
  }
  return { pos, bends, warnings };
};
