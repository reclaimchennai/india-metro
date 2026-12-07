import type { City } from '../../core/types';
import type { P } from '../../core/layout';
import type { GeoXform } from '../../core/network';
import { geoToMap } from './frame';
import { type AngleSystem, runKey, twoLeg } from './layout';

/**
 * Schematic from geography, by the rules the app's maps are drawn to:
 *
 *  1. Key stations: line ends, interchanges, and where a line really turns
 *     (Douglas–Peucker on the station sequence).
 *  2. Fisheye: the dense centre is enlarged and the suburbs drawn in
 *     (r' = d0·ln(1 + r/d0)), then everything scaled so each run has room
 *     for its stations at the chosen spacing.
 *  3. Hill climbing on the grid (after Stott & Rodgers / Chivers & Rodgers):
 *     each key station tries its eight neighbouring grid points and keeps a
 *     move when it lowers a cost of: legs off the allowed angles, uneven
 *     spacing, sharp turns at stations, runs flipped against geography,
 *     crossings that geography does not have, crowded stations, and drift
 *     from the real position.
 *  4. Each run's bend (diagonal or straight leg first) follows the side the
 *     real line runs on.
 */

export interface AutoOptions {
  angles: AngleSystem;
  /** Grid cells per station gap along a run. */
  spacing: number;
  /** Fisheye radius in km: smaller = stronger centre enlargement. */
  fisheye: number;
  /** 0 = tidy diagram, 1 = stay close to geography. */
  fidelity: number;
  /** Stations that must stay keys (pinned by the user), with fixed positions. */
  keep?: Record<string, [number, number]>;
  grid: number;
}

export interface AutoResult { nodes: Record<string, [number, number]>; runs: Record<string, 'diag' | 'ortho'>; cost: number }

const STEP: Record<string, number> = { oct: Math.PI / 4, rect: Math.PI / 2, hex: Math.PI / 3, curve: Math.PI / 4, free: Math.PI / 4 };

interface Run { a: string; b: string; n: number; line: string; ga: P; gb: P; mid: P }

export const autoLayout = (city: City, frame: GeoXform, o: AutoOptions, onStep?: (r: AutoResult) => void): AutoResult => {
  const ids = Object.keys(city.stations).filter((id) => city.stations[id].geo && city.stations[id].lines.length);
  const m: Record<string, P> = {};
  for (const id of ids) { const g = city.stations[id].geo!; m[id] = geoToMap(frame, g[0], g[1]); }
  if (!ids.length) return { nodes: {}, runs: {}, cost: 0 };

  // metres per map unit (frame is Web Mercator × scale)
  const lat0 = city.stations[ids[0]].geo![0];
  const unitKm = (40075.016 * Math.cos((lat0 * Math.PI) / 180)) / frame.scale;

  // ---- 1. key stations ----
  const keys = new Set<string>();
  const deg: Record<string, Set<string>> = {};
  for (const l of city.lines) {
    const st = l.stations.filter((id) => m[id]);
    if (st.length < 1) continue;
    keys.add(st[0]); keys.add(st[st.length - 1]);
    st.forEach((id, i) => {
      (deg[id] ??= new Set());
      if (i > 0) deg[id].add(st[i - 1]);
      if (i < st.length - 1) deg[id].add(st[i + 1]);
    });
  }
  for (const id of ids) if (city.stations[id].lines.length > 1 || (deg[id]?.size ?? 0) > 2) keys.add(id);
  for (const id of Object.keys(o.keep ?? {})) if (m[id]) keys.add(id);
  // turns: Douglas–Peucker over each line's stations, tolerance ~ 6% of the line's extent
  for (const l of city.lines) {
    const st = l.stations.filter((id) => m[id]);
    if (st.length < 4) continue;
    const ext = Math.hypot(m[st[0]].x - m[st[st.length - 1]].x, m[st[0]].y - m[st[st.length - 1]].y);
    const tol = Math.max(ext * 0.06, 1.2 / unitKm);
    const dp = (i0: number, i1: number) => {
      if (i1 - i0 < 2) return;
      const a = m[st[i0]], b = m[st[i1]];
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      let best = 0, bi = -1;
      for (let i = i0 + 1; i < i1; i++) {
        const p = m[st[i]];
        const d = Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / L;
        if (d > best) { best = d; bi = i; }
      }
      if (best > tol && bi > 0) { keys.add(st[bi]); dp(i0, bi); dp(bi, i1); }
    };
    dp(0, st.length - 1);
  }

  // runs between consecutive keys on each line
  const runs: Run[] = [];
  for (const l of city.lines) {
    const st = l.stations.filter((id) => m[id]);
    let last = 0;
    for (let i = 1; i < st.length; i++) {
      if (!keys.has(st[i])) continue;
      const midIdx = Math.floor((last + i) / 2);
      runs.push({ a: st[last], b: st[i], n: i - last, line: l.id, ga: m[st[last]], gb: m[st[i]], mid: m[st[midIdx]] });
      last = i;
    }
  }
  const K = [...keys];

  // ---- 2. fisheye around the busiest interchange, then scale to fit spacing ----
  const centre = K.reduce((best, id) => (city.stations[id].lines.length > city.stations[best].lines.length ? id : best), K[0]);
  const c = m[centre];
  const d0 = o.fisheye / unitKm; // map units
  const fish = (p: P): P => {
    const dx = p.x - c.x, dy = p.y - c.y, r = Math.hypot(dx, dy);
    if (r < 1e-9) return { x: 0, y: 0 };
    const r2 = d0 * Math.log(1 + r / d0);
    return { x: (dx / r) * r2, y: (dy / r) * r2 };
  };
  const F: Record<string, P> = {};
  for (const id of K) F[id] = fish(m[id]);
  const routeLen = (dx: number, dy: number) => { const ax = Math.abs(dx), ay = Math.abs(dy); return Math.min(ax, ay) * Math.SQRT2 + Math.abs(ax - ay); };
  const need = runs.map((r) => (r.n * o.spacing) / Math.max(1e-6, routeLen(F[r.b].x - F[r.a].x, F[r.b].y - F[r.a].y))).sort((x, y) => x - y);
  // room for (almost) every run: the dense core decides the scale, not the suburbs
  const scale = need.length ? need[Math.min(need.length - 1, Math.floor(need.length * 0.92))] : 1 / 10;
  const P0: Record<string, P> = {};
  for (const id of K) P0[id] = { x: F[id].x * scale, y: F[id].y * scale };
  // shift so the schematic sits where the geography is (helps the morph)
  const gc = { x: c.x / o.grid, y: c.y / o.grid };
  for (const id of K) P0[id] = { x: P0[id].x + gc.x, y: P0[id].y + gc.y };

  const snap = (v: number) => Math.round(v * 2) / 2;
  const pos: Record<string, P> = {};
  for (const id of K) {
    const kept = o.keep?.[id];
    pos[id] = kept ? { x: kept[0], y: kept[1] } : { x: snap(P0[id].x), y: snap(P0[id].y) };
  }
  // separate exact duplicates
  const seen = new Map<string, string>();
  for (const id of K) {
    let key = `${pos[id].x},${pos[id].y}`;
    while (seen.has(key)) { pos[id] = { x: pos[id].x + 1, y: pos[id].y }; key = `${pos[id].x},${pos[id].y}`; }
    seen.set(key, id);
  }

  // ---- 3. cost ----
  const step = STEP[o.angles];
  const strict = o.angles === 'oct' || o.angles === 'rect' || o.angles === 'hex';
  const runsAt: Record<string, Run[]> = {};
  for (const r of runs) { (runsAt[r.a] ??= []).push(r); (runsAt[r.b] ??= []).push(r); }
  const linesAt: Record<string, { prev?: string; next?: string }[]> = {};
  for (const l of city.lines) {
    const st = l.stations.filter((id) => keys.has(id));
    st.forEach((id, i) => (linesAt[id] ??= []).push({ prev: st[i - 1], next: st[i + 1] }));
  }
  const wGeo = 0.02 + o.fidelity * 0.4;

  const runCost = (r: Run) => {
    const a = pos[r.a], b = pos[r.b];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return 60;
    let cost = 0;
    if (strict) {
      const th = Math.atan2(dy, dx);
      const dev = Math.abs(th / step - Math.round(th / step));
      if (dev > 1e-3) cost += 1.2 + dev * 2;                 // needs a bend
    }
    const want = r.n * o.spacing;
    const have = strict ? routeLen(dx, dy) : len;
    const ratio = have / want;
    cost += ratio < 1 ? (1 - ratio) * (1 - ratio) * 30 : Math.min(40, (ratio - 1) * (ratio - 1) * 5);
    // flipped against geography
    const gx = r.gb.x - r.ga.x, gy = r.gb.y - r.ga.y, gl = Math.hypot(gx, gy) || 1;
    if (Math.abs(gx) / gl > 0.35 && Math.sign(gx) !== Math.sign(dx) && Math.abs(dx) > 0.25) cost += 6;
    if (Math.abs(gy) / gl > 0.35 && Math.sign(gy) !== Math.sign(dy) && Math.abs(dy) > 0.25) cost += 6;
    return cost;
  };
  const turnCost = (id: string) => {
    let cost = 0;
    for (const { prev, next } of linesAt[id] ?? []) {
      if (!prev || !next) continue;
      const p = pos[id], a = pos[prev], b = pos[next];
      const v1 = { x: p.x - a.x, y: p.y - a.y }, v2 = { x: b.x - p.x, y: b.y - p.y };
      const l1 = Math.hypot(v1.x, v1.y), l2 = Math.hypot(v2.x, v2.y);
      if (l1 < 1e-6 || l2 < 1e-6) { cost += 20; continue; }
      const cos = (v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
      const turn = Math.acos(Math.max(-1, Math.min(1, cos)));            // 0 = straight on
      if (turn > Math.PI * 0.76) cost += 25;                              // hairpin
      else if (turn > Math.PI / 2 + 1e-3) cost += 5;                     // sharper than a right angle
      else if (turn > Math.PI / 4 + 1e-3) cost += 1.2;
      else if (turn > 1e-3) cost += 0.3;
    }
    return cost;
  };
  const cross = (p1: P, p2: P, p3: P, p4: P) => {
    const d = (a: P, b: P, c2: P) => (b.x - a.x) * (c2.y - a.y) - (b.y - a.y) * (c2.x - a.x);
    const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  };
  const geoCross = new Map<string, boolean>();
  const crossesGeo = (r: Run, s: Run) => {
    const k = r.a + r.b + '|' + s.a + s.b;
    let v = geoCross.get(k);
    if (v === undefined) { v = cross(r.ga, r.gb, s.ga, s.gb); geoCross.set(k, v); }
    return v;
  };
  const crossCost = (r: Run) => {
    let cost = 0;
    for (const s of runs) {
      if (s === r || s.a === r.a || s.a === r.b || s.b === r.a || s.b === r.b) continue;
      if (cross(pos[r.a], pos[r.b], pos[s.a], pos[s.b]) && !crossesGeo(r, s)) cost += 12;
    }
    return cost;
  };
  const sepCost = (id: string) => {
    let cost = 0;
    const p = pos[id];
    for (const j of K) {
      if (j === id) continue;
      const d = Math.hypot(pos[j].x - p.x, pos[j].y - p.y);
      if (d < 1.5) cost += (1.5 - d) * 40;
    }
    // a key sitting on another run it does not belong to
    for (const r of runs) {
      if (r.a === id || r.b === id) continue;
      const a = pos[r.a], b = pos[r.b];
      const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      if (L2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
      const d = Math.hypot(a.x + t * (b.x - a.x) - p.x, a.y + t * (b.y - a.y) - p.y);
      if (d < 0.8 && t > 0.02 && t < 0.98) cost += (0.8 - d) * 30;
    }
    return cost;
  };
  const localCost = (id: string) => {
    let cost = wGeo * ((pos[id].x - P0[id].x) ** 2 + (pos[id].y - P0[id].y) ** 2);
    for (const r of runsAt[id] ?? []) cost += runCost(r) + crossCost(r);
    cost += turnCost(id);
    for (const r of runsAt[id] ?? []) cost += turnCost(r.a === id ? r.b : r.a);
    cost += sepCost(id);
    return cost;
  };
  const total = () => K.reduce((s, id) => s + localCost(id), 0);

  // ---- 4. hill climbing ----
  const moves: P[] = [];
  for (const st of [2, 1, 0.5]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) moves.push({ x: dx * st, y: dy * st });
  const result = (): AutoResult => ({
    nodes: Object.fromEntries(K.map((id) => [id, [pos[id].x, pos[id].y] as [number, number]])),
    runs: chooseRuns(),
    cost: 0,
  });
  const chooseRuns = () => {
    const out: Record<string, 'diag' | 'ortho'> = {};
    if (!strict) return out;
    for (const r of runs) {
      const a = { x: pos[r.a].x * o.grid, y: pos[r.a].y * o.grid }, b = { x: pos[r.b].x * o.grid, y: pos[r.b].y * o.grid };
      // which corner sits on the side the real line bulges to
      const mid = { x: (r.mid.x - r.ga.x) / (Math.hypot(r.gb.x - r.ga.x, r.gb.y - r.ga.y) || 1), y: (r.mid.y - r.ga.y) / (Math.hypot(r.gb.x - r.ga.x, r.gb.y - r.ga.y) || 1) };
      const gdir = { x: r.gb.x - r.ga.x, y: r.gb.y - r.ga.y };
      const bulge = mid.x * -gdir.y + mid.y * gdir.x;     // signed side of the real midpoint
      const side = (shape: 'diag' | 'ortho') => {
        const route = twoLeg(a, b, step, shape);
        if (route.length < 3) return 0;
        const cn = route[1];
        return Math.sign((cn.x - a.x) * -(b.y - a.y) + (cn.y - a.y) * (b.x - a.x));
      };
      const sd = side('diag');
      out[runKey(r.a, r.b)] = sd === 0 || Math.sign(bulge) === sd || Math.abs(bulge) < 1e-9 ? 'diag' : 'ortho';
    }
    return out;
  };
  const kept = new Set(Object.keys(o.keep ?? {}));
  let improved = true;
  for (let sweep = 0; sweep < 60 && improved; sweep++) {
    improved = false;
    for (const id of K) {
      if (kept.has(id)) continue;
      const here = pos[id];
      let best = localCost(id), bestP = here;
      for (const mv of moves) {
        pos[id] = { x: here.x + mv.x, y: here.y + mv.y };
        const c2 = localCost(id);
        if (c2 < best - 1e-6) { best = c2; bestP = pos[id]; }
      }
      pos[id] = bestP;
      if (bestP !== here) improved = true;
    }
    if (onStep && sweep % 3 === 0) onStep(result());
  }
  const out = result();
  out.cost = total();
  return out;
};
