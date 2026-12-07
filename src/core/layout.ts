import type { City, LayoutSpec } from './types';

/**
 * Run-based schematic layout.
 *
 * Key stations (termini, junctions, deliberate bends) are pinned to grid
 * coordinates in `city.layout.nodes`. Each line is split into runs between
 * consecutive key stations; a run is drawn as an octilinear polyline (straight,
 * one bend, or explicit via-points) and its intermediate stations are spaced
 * evenly along it, pushed clear of the bends so rounded corners never pass
 * through a station.
 */

export interface P { x: number; y: number }

export interface SchematicLayout {
  pos: Record<string, P>;
  /** Extra polyline vertices between consecutive stations: key "lineId|i" = edge i. */
  bends: Record<string, P[]>;
  /** A line's own point at a shared station (`LayoutSpec.lineNodes`): key "lineId|station". */
  linePos: Record<string, P>;
  warnings: string[];
}

/** Corner keep-out: stations stay at least this far (map units) from a bend. */
const CORNER_CLEAR = 16;

const runKey = (a: string, b: string) => `${a}>${b}`;

const oneBend = (a: P, b: P, diagFirst: boolean): P[] => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx < 0.01 || ady < 0.01 || Math.abs(adx - ady) < 0.01) return [a, b];
  const m = Math.min(adx, ady);
  const diag = { x: Math.sign(dx) * m, y: Math.sign(dy) * m };
  const corner = diagFirst
    ? { x: a.x + diag.x, y: a.y + diag.y }
    : { x: b.x - diag.x, y: b.y - diag.y };
  return [a, corner, b];
};

const routeRun = (spec: LayoutSpec, a: string, b: string, pa: P, pb: P, line = ''): P[] => {
  const g = spec.grid;
  // a hint for one line ('mrts:a>b') wins over one shared by every line between a and b
  const fwd = spec.runs?.[`${line}:${runKey(a, b)}`] ?? spec.runs?.[runKey(a, b)];
  const rev = spec.runs?.[`${line}:${runKey(b, a)}`] ?? spec.runs?.[runKey(b, a)];
  if (Array.isArray(fwd)) return [pa, ...fwd.map(([x, y]) => ({ x: x * g, y: y * g })), pb];
  if (Array.isArray(rev)) return [pa, ...[...rev].reverse().map(([x, y]) => ({ x: x * g, y: y * g })), pb];
  // 'diag' means the diagonal leg leaves `a` first. A reversed key flips it.
  let diagFirst = true;
  if (fwd) diagFirst = fwd === 'diag';
  else if (rev) diagFirst = rev !== 'diag';
  return oneBend(pa, pb, diagFirst);
};

const isOctilinear = (a: P, b: P) => {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  return dx < 0.5 || dy < 0.5 || Math.abs(dx - dy) < 0.5;
};

export const layoutSchematic = (city: City): SchematicLayout => {
  const spec = city.layout;
  const pos: Record<string, P> = {};
  const bends: Record<string, P[]> = {};
  const warnings: string[] = [];
  const owner: Record<string, string> = {};
  const linePos: Record<string, P> = {};

  // Explicit coordinates first (legacy cities / manual overrides).
  for (const st of Object.values(city.stations)) {
    if (st.x !== undefined && st.y !== undefined) pos[st.id] = { x: st.x, y: st.y };
  }
  if (!spec) return { pos, bends, warnings, linePos };

  const g = spec.grid;
  for (const [id, [gx, gy]] of Object.entries(spec.nodes)) {
    if (!city.stations[id]) warnings.push(`layout node '${id}' is not a station`);
    pos[id] = { x: gx * g, y: gy * g };
  }

  for (const line of city.lines) {
    const ids = line.stations;
    // the line's own point where it stops apart from the others at a shared station
    const own = (id: string) => spec.lineNodes?.[`${line.id}:${id}`];
    for (const id of ids) { const o = own(id); if (o) linePos[`${line.id}|${id}`] = { x: o[0] * g, y: o[1] * g }; }
    const at0 = (id: string): P => linePos[`${line.id}|${id}`] ?? pos[id];
    const keys = ids.map((id, i) => (spec.nodes[id] || own(id) ? i : -1)).filter((i) => i >= 0);
    if (keys[0] !== 0 || keys[keys.length - 1] !== ids.length - 1) {
      // a planned line without pinned ends is placed later from its geography (prepareCity)
      if (line.status !== 'planned') warnings.push(`line ${line.id}: both termini must be layout nodes`);
      continue;
    }
    // a planned line that would be squeezed between its pins, or that calls at other lines' stations
    // without pinning them, is placed from its geography instead
    if (line.status === 'planned' && ids.some((id) => pos[id] && !spec.nodes[id])) continue;
    if (line.status === 'planned' && keys.some((i0, k) => {
      if (k === keys.length - 1) return false;
      const i1 = keys[k + 1], a = pos[ids[i0]], b = pos[ids[i1]];
      return Math.hypot(b.x - a.x, b.y - a.y) * 1.25 / (i1 - i0) < 14;
    })) continue;
    for (let k = 0; k < keys.length - 1; k++) {
      const i0 = keys[k];
      const i1 = keys[k + 1];
      const a = ids[i0];
      const b = ids[i1];
      const route = routeRun(spec, a, b, at0(a), at0(b), line.id);
      for (let r = 0; r < route.length - 1; r++) {
        if (!isOctilinear(route[r], route[r + 1])) {
          warnings.push(`line ${line.id}: run ${a}→${b} leg ${r} is not octilinear`);
        }
      }

      // Arc-length parameterisation of the run.
      const cum = [0];
      for (let r = 1; r < route.length; r++) {
        cum.push(cum[r - 1] + Math.hypot(route[r].x - route[r - 1].x, route[r].y - route[r - 1].y));
      }
      const total = cum[cum.length - 1];
      const n = i1 - i0; // number of edges in run
      const at = (s: number): P => {
        for (let r = 1; r < route.length; r++) {
          if (s <= cum[r] + 1e-9) {
            const u = (s - cum[r - 1]) / Math.max(1e-9, cum[r] - cum[r - 1]);
            return {
              x: route[r - 1].x + (route[r].x - route[r - 1].x) * u,
              y: route[r - 1].y + (route[r].y - route[r - 1].y) * u,
            };
          }
        }
        return route[route.length - 1];
      };

      const spacing = total / n;
      const clear = Math.min(CORNER_CLEAR, spacing * 0.42);
      const corners = cum.slice(1, -1);
      if (spacing < 22) warnings.push(`line ${line.id}: run ${a}→${b} is cramped (${spacing.toFixed(1)} per stop)`);

      // Evenly spaced arc positions, nudged away from corners.
      const arc: number[] = [0];
      for (let s = 1; s < n; s++) {
        let v = s * spacing;
        for (const c of corners) {
          if (Math.abs(v - c) < clear) v = v < c ? c - clear : c + clear;
        }
        arc.push(v);
      }
      arc.push(total);

      for (let s = 1; s < n; s++) {
        const id = ids[i0 + s];
        const p = at(arc[s]);
        const prev = pos[id];
        if (prev && !spec.nodes[id]) {
          if (Math.hypot(prev.x - p.x, prev.y - p.y) > 1) {
            warnings.push(`station ${id} placed differently by ${owner[id]} and ${line.id} — make it a layout node`);
          }
          continue;
        }
        pos[id] = p;
        owner[id] = line.id;
      }

      // Bend vertices that fall inside each edge.
      for (let s = 0; s < n; s++) {
        const lo = arc[s];
        const hi = arc[s + 1];
        const inside = corners
          .map((c, ci) => ({ c, p: route[ci + 1] }))
          .filter(({ c }) => c > lo + 1e-6 && c < hi - 1e-6)
          .map(({ p }) => p);
        if (inside.length) bends[`${line.id}|${i0 + s}`] = inside;
      }
    }
  }

  for (const id of Object.keys(city.stations)) {
    // stations only on planned lines are placed from their geography (prepareCity)
    const onlyPlanned = city.stations[id].lines.every((l) => city.lines.find((x) => x.id === l)?.status === 'planned');
    if (!pos[id] && !onlyPlanned) warnings.push(`station ${id} has no schematic position`);
  }
  return { pos, bends, warnings, linePos };
};
