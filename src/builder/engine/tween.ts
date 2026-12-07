import type { P } from '../../core/layout';
import type { Scene, ScenePiece } from './scene';

/**
 * In-between frames for a change of layout (generate, a new angle system,
 * undo): every edge of every line is resampled by length in both scenes and
 * blended point by point, so lines bend smoothly from one diagram into the
 * other. Only for scenes with the same network (same lines through the same
 * stations); anything else just cuts.
 */
export const topoKey = (sc: Scene) => sc.lines.map((l) => `${l.id}:${l.pieces.map((pc) => pc.verts.filter((v) => v.station).map((v) => v.station).join(',')).join('/')}`).join('|') + '#' + Object.keys(sc.geo).length;

const resample = (pts: P[], n: number): P[] => {
  if (pts.length < 2) return Array.from({ length: n }, () => pts[0]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[cum.length - 1] || 1;
  const out: P[] = [];
  let k = 1;
  for (let j = 0; j < n; j++) {
    const s = (total * j) / (n - 1);
    while (k < pts.length - 1 && cum[k] < s) k++;
    const u = (s - cum[k - 1]) / Math.max(1e-9, cum[k] - cum[k - 1]);
    out.push({ x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * u, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * u });
  }
  return out;
};

/** Per line edge (line|edge index): its schematic and geographic polylines. */
const edges = (sc: Scene) => {
  const m = new Map<string, { s: P[]; g: P[] }>();
  for (const l of sc.lines) for (const pc of l.pieces) {
    let start = 0;
    for (let k = 1; k < pc.verts.length; k++) {
      if (!pc.verts[k].station) continue;
      const vs = pc.verts.slice(start, k + 1);
      m.set(`${l.id}|${pc.seg[k - 1]}`, { s: vs.map((v) => v.s), g: vs.map((v) => v.g) });
      start = k;
    }
  }
  return m;
};

const N = 9;
const mix = (a: P, b: P, e: number): P => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e });

export const tweenScene = (a: Scene, b: Scene, e: number): Scene => {
  if (e >= 1) return b;
  const ea = edges(a);
  const lines = b.lines.map((l) => ({
    ...l,
    pieces: l.pieces.map((pc): ScenePiece => {
      const verts: ScenePiece['verts'] = [];
      const off: number[] = [], seg: number[] = [];
      let start = 0;
      for (let k = 1; k < pc.verts.length; k++) {
        if (!pc.verts[k].station) continue;
        const vs = pc.verts.slice(start, k + 1);
        const edge = pc.seg[k - 1];
        const from = ea.get(`${l.id}|${edge}`);
        const sB = resample(vs.map((v) => v.s), N), gB = resample(vs.map((v) => v.g), N);
        const sA = from ? resample(from.s, N) : sB, gA = from ? resample(from.g, N) : gB;
        for (let j = verts.length ? 1 : 0; j < N; j++) {
          verts.push({ s: mix(sA[j], sB[j], e), g: mix(gA[j], gB[j], e), station: j === 0 ? vs[0].station : j === N - 1 ? vs[vs.length - 1].station : undefined });
          if (verts.length > 1) { off.push(pc.off[k - 1]); seg.push(edge); }
        }
        start = k;
      }
      return { ...pc, verts, off, seg };
    }),
  }));
  const schem: Record<string, P> = {}, geo: Record<string, P> = {};
  for (const id of Object.keys(b.schem)) {
    schem[id] = a.schem[id] ? mix(a.schem[id], b.schem[id], e) : b.schem[id];
    geo[id] = a.geo[id] ? mix(a.geo[id], b.geo[id], e) : b.geo[id];
  }
  return { ...b, schem, geo, lines };
};
