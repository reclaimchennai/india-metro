/*
 * Propose a schematic layout spec from geography.
 *
 *   npx tsx scripts/autolayout.ts <city> [centerStation] [d0km] [extra,key,stations]
 *
 * Key stations = termini, interchanges, plus any listed extras. Their real
 * positions get a fisheye transform (r' = d0·ln(1 + r/d0)) that enlarges the
 * dense core and compresses the suburbs, are scaled so every run has room for
 * its stations, relaxed apart where runs are still too short, and snapped to a
 * half-grid. Prints a `nodes` block to paste into the city file and refine by hand.
 */
import type { City } from '../src/core/types';

const [cityId, centerId, d0Arg, extraArg] = process.argv.slice(2);
// SUBURBAN=1: a city of the suburban map (src/suburban)
const city = (await import(`../src/${process.env.SUBURBAN ? 'suburban' : 'cities'}/${cityId}.ts`)).default as City;
if (!city) throw new Error(`unknown city ${cityId}`);
const D0 = Number(d0Arg ?? 4);
const SPACING = 1.3; // grid cells per station gap

const keys = new Set<string>();
for (const l of city.lines) { keys.add(l.stations[0]); keys.add(l.stations[l.stations.length - 1]); }
for (const s of Object.values(city.stations)) if (s.lines.length > 1) keys.add(s.id);
for (const e of (extraArg ?? '').split(',').filter(Boolean)) keys.add(e);

// km-space positions
const lat0 = city.stations[centerId ?? [...keys][0]].geo![0];
const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180), ky = 110.57;
const c = city.stations[centerId ?? [...keys][0]].geo!;
const km = (id: string) => {
  const g = city.stations[id].geo!;
  return { x: (g[1] - c[1]) * kx, y: -(g[0] - c[0]) * ky };
};
const fish = (p: { x: number; y: number }) => {
  const r = Math.hypot(p.x, p.y);
  if (r < 1e-9) return { x: 0, y: 0 };
  const r2 = D0 * Math.log(1 + r / D0);
  return { x: (p.x / r) * r2, y: (p.y / r) * r2 };
};

// runs between consecutive key stations
interface Run { a: string; b: string; n: number }
const runs: Run[] = [];
for (const l of city.lines) {
  let last = 0;
  for (let i = 1; i < l.stations.length; i++) {
    if (keys.has(l.stations[i])) { runs.push({ a: l.stations[last], b: l.stations[i], n: i - last }); last = i; }
  }
}

const P: Record<string, { x: number; y: number }> = {};
for (const k of keys) P[k] = fish(km(k));

// Octilinear one-bend route length for a vector (what the layout engine draws).
const routeLen = (dx: number, dy: number) => {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  return Math.min(ax, ay) * Math.SQRT2 + Math.abs(ax - ay);
};
// Scale so the 80th-percentile run has exactly enough room.
const need = runs.map((r) => (r.n * SPACING) / Math.max(1e-6, routeLen(P[r.b].x - P[r.a].x, P[r.b].y - P[r.a].y))).sort((x, y) => x - y);
const scale = need[Math.floor(need.length * 0.8)];
for (const k of keys) P[k] = { x: P[k].x * scale, y: P[k].y * scale };

// Relax: push run endpoints apart along their vector until each run fits.
for (let it = 0; it < 400; it++) {
  let worst = 0;
  for (const r of runs) {
    const dx = P[r.b].x - P[r.a].x, dy = P[r.b].y - P[r.a].y;
    const len = routeLen(dx, dy);
    const want = r.n * SPACING;
    if (len >= want) continue;
    worst = Math.max(worst, want - len);
    const d = Math.hypot(dx, dy) || 1;
    const push = ((want - len) / 2) * 0.25;
    P[r.a].x -= (dx / d) * push; P[r.a].y -= (dy / d) * push;
    P[r.b].x += (dx / d) * push; P[r.b].y += (dy / d) * push;
  }
  // keep distinct key stations at least 1.5 cells apart
  const ks = [...keys];
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = P[ks[i]], b = P[ks[j]];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < 1.5) { const f = (1.5 - d) / 2 / (d || 1); a.x -= (b.x - a.x) * f; a.y -= (b.y - a.y) * f; b.x += (b.x - a.x) * f; b.y += (b.y - a.y) * f; }
  }
  if (worst < 0.05) break;
}

// Snap to half-grid and shift so the minimum is ~2.
const minX = Math.min(...[...keys].map((k) => P[k].x)), minY = Math.min(...[...keys].map((k) => P[k].y));
const snap = (v: number) => Math.round(v * 2) / 2;
const out = [...keys].sort().map((k) => `      ${k}: [${snap(P[k].x - minX + 2)}, ${snap(P[k].y - minY + 2)}],`);
console.log(`// ${keys.size} key stations, ${runs.length} runs, scale ${scale.toFixed(2)}, d0 ${D0} km`);
console.log(out.join('\n'));
