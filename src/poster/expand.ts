import type { City } from '../core/types';
import { layoutSchematic } from '../core/layout';

/**
 * A poster names every station beside its stop, so crowded parts of the schematic need more
 * room than the app's map gives them. Every column and row of the layout grid is widened in
 * proportion to how many stations it holds: the centre spreads out, the long arms barely move.
 * Key stations and hand-drawn via points move with the grid; the runs between them are drawn
 * again by the layout rules (straight and 45°), so the lines keep their shape language.
 */
export const expandForPoster = (city: City, strength = 0.6): City => {
  const spec = city.layout;
  if (!spec) return city;
  const g = spec.grid;
  const { pos } = layoutSchematic(city);
  const xs = Object.values(pos).map((p) => p.x / g), ys = Object.values(pos).map((p) => p.y / g);
  if (!xs.length) return city;
  // stations per half grid step, smoothed over the neighbouring steps
  const STEP = 0.5;
  const stretch = (vals: number[]) => {
    const lo = Math.floor(Math.min(...vals) / STEP) - 2, hi = Math.ceil(Math.max(...vals) / STEP) + 2;
    const count = new Array(hi - lo + 1).fill(0);
    for (const v of vals) count[Math.round(v / STEP) - lo]++;
    const smooth = count.map((_, i) => (count[i - 1] ?? 0) * 0.25 + count[i] * 0.5 + (count[i + 1] ?? 0) * 0.25);
    const peak = Math.max(...smooth) || 1;
    // cumulative widths: each step is 1 + strength × its share of the busiest step
    const cum = [0];
    for (let i = 0; i < smooth.length; i++) cum.push(cum[i] + STEP * (1 + strength * Math.sqrt(smooth[i] / peak)));
    return (v: number) => {
      const t = v / STEP - lo;
      const i = Math.max(0, Math.min(smooth.length - 1, Math.floor(t)));
      return cum[i] + (cum[i + 1] - cum[i]) * (t - i);
    };
  };
  const fx = stretch(xs), fy = stretch(ys);
  const map = ([x, y]: [number, number]): [number, number] => [Math.round(fx(x) * 100) / 100, Math.round(fy(y) * 100) / 100];
  const nodes = Object.fromEntries(Object.entries(spec.nodes).map(([id, p]) => [id, map(p as [number, number])]));
  const lineNodes = spec.lineNodes && Object.fromEntries(Object.entries(spec.lineNodes).map(([k, p]) => [k, map(p)]));
  // a stretched via point may leave a leg off 45°: square every leg again with one extra corner
  const oct = (a: [number, number], b: [number, number]) => {
    const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
    return dx < 0.02 || dy < 0.02 || Math.abs(dx - dy) < 0.02;
  };
  const square = (pts: [number, number][]): [number, number][] => {
    const out: [number, number][] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = out[out.length - 1], b = pts[i];
      if (!oct(a, b)) {
        const m = Math.min(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
        out.push([Math.round((a[0] + Math.sign(b[0] - a[0]) * m) * 100) / 100, Math.round((a[1] + Math.sign(b[1] - a[1]) * m) * 100) / 100]);
      }
      out.push(b);
    }
    return out;
  };
  const runs = Object.fromEntries(Object.entries(spec.runs ?? {}).map(([k, v]) => {
    if (!Array.isArray(v)) return [k, v];
    const line = k.includes(':') ? k.split(':')[0] : '';
    const [from, to] = k.split(':').pop()!.split('>');
    const a = lineNodes?.[`${line}:${from}`] ?? nodes[from], b = lineNodes?.[`${line}:${to}`] ?? nodes[to];
    const vias = v.map((p) => map(p as [number, number]));
    if (!a || !b) return [k, vias];
    // one bend: drawn again between the stretched ends, its first leg diagonal or straight as before
    // (squaring the stretched corner would leave a short jog beside a station)
    const a0 = spec.lineNodes?.[`${line}:${from}`] ?? spec.nodes[from], b0 = spec.lineNodes?.[`${line}:${to}`] ?? spec.nodes[to];
    const diag = (p: [number, number], q: [number, number]) => Math.abs(Math.abs(q[0] - p[0]) - Math.abs(q[1] - p[1])) < 0.02 && Math.abs(q[0] - p[0]) > 0.02;
    // (a square corner stays square: the stretch moves columns and rows apart, never tilts them)
    if (vias.length === 1 && a0 && b0 && diag(a0, v[0] as [number, number]) !== diag(v[0] as [number, number], b0)) {
      const diagFirst = diag(a0, v[0] as [number, number]);
      const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.min(Math.abs(dx), Math.abs(dy));
      if (m < 0.02 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.02) return [k, []];
      const r = (x: number) => Math.round(x * 100) / 100;
      return [k, [diagFirst ? [r(a[0] + Math.sign(dx) * m), r(a[1] + Math.sign(dy) * m)] : [r(b[0] - Math.sign(dx) * m), r(b[1] - Math.sign(dy) * m)]]];
    }
    return [k, square([a, ...vias, b]).slice(1, -1)];
  }));
  return { ...city, layout: { ...spec, nodes, runs, ...(lineNodes ? { lineNodes } : {}) } };
};
