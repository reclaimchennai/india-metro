/*
 * Builds the data for the experimental 3D view: public/3d/<city>.json.
 *
 *   npx tsx scripts/build_3d.ts chennai
 *
 * Track geometry and levels come from OpenStreetMap: every railway=subway /
 * light_rail / monorail way (and ones under construction) near the network,
 * fetched from Overpass in small tiles — the servers are flaky, so each tile is
 * retried across mirrors and cached in scripts/data/osm_3d/<city>/. A way is
 * underground when tagged tunnel=* or layer<0, elevated when bridge=* or
 * layer>0, otherwise at grade. Between each pair of consecutive stations the
 * track is the shortest path through the way graph; where OSM has no path the
 * segment falls back to a straight line at the stations' level.
 *
 * Entrances: OSM railway=subway_entrance / train_station_entrance nodes near a
 * station (ref A1, B3…), joined by letter to the operator's entrance list in
 * public/stations/<city>.json (cmrl.entrances: where it leads, step-free).
 *
 * Data © OpenStreetMap contributors, ODbL.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { City } from '../src/core/types';

const cityId = process.argv[2] ?? 'chennai';
const CACHE = `scripts/data/osm_3d/${cityId}`;
mkdirSync(CACHE, { recursive: true });

const MIRRORS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const UA = 'india-metro-map-dev/0.3 (3D view build script; metro.reclaimchennai.city)';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface OsmEl { type: 'node' | 'way'; id: number; lat?: number; lon?: number; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[]; nodes?: number[] }

async function overpass(q: string): Promise<{ elements: OsmEl[] }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const m of MIRRORS) {
      try {
        const res = await fetch(m, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout(90_000) });
        const text = await res.text();
        if (res.ok && text.trimStart().startsWith('{')) {
          const j = JSON.parse(text);
          if (j.remark && /runtime error|timed out/i.test(j.remark)) throw new Error(j.remark);
          // some mirrors lag the main database by months: their tags can be long fixed upstream
          const base = Date.parse(j.osm3s?.timestamp_osm_base ?? '');
          if (!(Date.now() - base < 14 * 864e5)) throw new Error(`stale snapshot ${j.osm3s?.timestamp_osm_base}`);
          return j;
        }
        console.warn(`  ${res.status} ${m}`);
      } catch (e) { console.warn(`  ${(e as Error).message.slice(0, 80)} ${m}`); }
      await sleep(1500);
    }
    await sleep(5000 * (attempt + 1));
  }
  throw new Error('all Overpass mirrors failed');
}

// ---------- tiles around the network ----------
const city: City = (await import(`../src/cities/${cityId}.ts`)).default;
const T = 0.05;
const tiles = new Set<string>();
for (const st of Object.values(city.stations)) {
  if (!st.geo) continue;
  const [la, lo] = st.geo;
  for (const dy of [-0.012, 0, 0.012]) for (const dx of [-0.012, 0, 0.012]) tiles.add(`${Math.floor((la + dy) / T)}_${Math.floor((lo + dx) / T)}`);
}
console.log(`${tiles.size} tiles`);

const els = new Map<string, OsmEl>();
const elTime = new Map<string, number>();
for (const key of [...tiles].sort()) {
  const file = `${CACHE}/${key}.json`;
  let data: { elements: OsmEl[] };
  if (existsSync(file)) data = JSON.parse(readFileSync(file, 'utf8'));
  else {
    const [ty, tx] = key.split('_').map(Number);
    const b = `(${(ty * T).toFixed(3)},${(tx * T).toFixed(3)},${((ty + 1) * T).toFixed(3)},${((tx + 1) * T).toFixed(3)})`;
    const q = `[out:json][timeout:60];(
way["railway"~"^(subway|light_rail|monorail)$"]${b};
way["railway"="construction"]["construction"~"^(subway|light_rail|monorail)$"]${b};
way["construction:railway"~"^(subway|light_rail|monorail)$"]${b};
node["railway"~"^(subway_entrance|train_station_entrance)$"]${b};
);out tags geom;`;
    console.log(`fetch ${key}`);
    data = await overpass(q);
    writeFileSync(file, JSON.stringify(data));
    await sleep(800);
  }
  // the same way in two tiles: keep the newer snapshot's copy
  const ts = Date.parse((data as { osm3s?: { timestamp_osm_base?: string } }).osm3s?.timestamp_osm_base ?? '') || 0;
  for (const e of data.elements) {
    const k = `${e.type}${e.id}`;
    if ((elTime.get(k) ?? -1) <= ts) { els.set(k, e); elTime.set(k, ts); }
  }
}

// ---------- local metric frame ----------
const lat0 = Object.values(city.stations).reduce((a, s) => a + (s.geo?.[0] ?? 0), 0) / Object.values(city.stations).filter((s) => s.geo).length;
const KX = 111320 * Math.cos((lat0 * Math.PI) / 180), KY = 110540;
type P = [number, number]; // [lon, lat]
const dist = (a: P, b: P) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);

// ---------- way graph ----------
const levelOf = (t: Record<string, string> = {}): number => {
  const layer = Number(t.layer ?? 0);
  if ((t.tunnel && t.tunnel !== 'no') || t.location === 'underground' || layer < 0) return -1;
  if ((t.bridge && t.bridge !== 'no') || layer > 0 || t.location === 'overground' || t.embankment === 'yes' && layer > 0) return 1;
  return 0;
};
interface Edge { to: string; w: number; lvl: number; pts: P[]; way: number }
const graph = new Map<string, Edge[]>();
const nodePos = new Map<string, P>();
const nkey = (p: P) => `${p[0].toFixed(7)},${p[1].toFixed(7)}`;
const ways = [...els.values()].filter((e) => e.type === 'way' && e.geometry);
for (const w of ways) {
  const t = w.tags ?? {};
  if (/^(yard|siding|spur)$/.test(t.service ?? '')) continue; // depots and sidings are not the line
  const lvl = levelOf(t);
  const g = w.geometry!.map((p) => [p.lon, p.lat] as P);
  for (let i = 0; i + 1 < g.length; i++) {
    const a = nkey(g[i]), b = nkey(g[i + 1]);
    nodePos.set(a, g[i]); nodePos.set(b, g[i + 1]);
    const d = dist(g[i], g[i + 1]);
    if (!graph.has(a)) graph.set(a, []);
    if (!graph.has(b)) graph.set(b, []);
    graph.get(a)!.push({ to: b, w: d, lvl, pts: [g[i], g[i + 1]], way: w.id });
    graph.get(b)!.push({ to: a, w: d, lvl, pts: [g[i + 1], g[i]], way: w.id });
  }
}
console.log(`${ways.length} ways, ${graph.size} nodes`);

// Grid index of graph nodes for nearest lookups.
const G = 0.004;
const grid = new Map<string, string[]>();
for (const [k, p] of nodePos) {
  const c = `${Math.floor(p[0] / G)}:${Math.floor(p[1] / G)}`;
  if (!grid.has(c)) grid.set(c, []);
  grid.get(c)!.push(k);
}
const nearNodes = (p: P, r: number): string[] => {
  const out: string[] = [];
  const cx = Math.floor(p[0] / G), cy = Math.floor(p[1] / G);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const k of grid.get(`${cx + dx}:${cy + dy}`) ?? []) if (dist(nodePos.get(k)!, p) < r) out.push(k);
  return out;
};

/** Shortest track path from near station a to near station b (A*), as [lon,lat] points with a level each. */
function trackPath(a: P, b: P): { pts: P[]; lvl: number[] } | null {
  const starts = nearNodes(a, 300), goals = new Set(nearNodes(b, 300));
  if (!starts.length || !goals.size) return null;
  const direct = dist(a, b);
  const gScore = new Map<string, number>();
  const prev = new Map<string, { from: string; e: Edge }>();
  const open: [number, string][] = [];
  for (const s of starts) { const g0 = dist(nodePos.get(s)!, a); gScore.set(s, g0); open.push([g0 + dist(nodePos.get(s)!, b), s]); }
  let end: string | null = null, endCost = Infinity;
  while (open.length) {
    open.sort((x, y) => y[0] - x[0]);
    const [f, k] = open.pop()!;
    if (f >= endCost) break;
    const gk = gScore.get(k)!;
    if (gk > direct * 2.2 + 800) continue;
    if (goals.has(k)) { const c = gk + dist(nodePos.get(k)!, b); if (c < endCost) { endCost = c; end = k; } }
    for (const e of graph.get(k) ?? []) {
      const ng = gk + e.w;
      if (ng < (gScore.get(e.to) ?? Infinity)) { gScore.set(e.to, ng); prev.set(e.to, { from: k, e }); open.push([ng + dist(nodePos.get(e.to)!, b), e.to]); }
    }
  }
  if (!end) return null;
  const pts: P[] = [], lvl: number[] = [];
  let k = end;
  pts.push(nodePos.get(k)!); lvl.push(prev.get(k)?.e.lvl ?? 0);
  while (prev.has(k)) { const { from, e } = prev.get(k)!; pts.push(nodePos.get(from)!); lvl.push(e.lvl); k = from; }
  pts.reverse(); lvl.reverse();
  if (process.env.DEBUG3D) { const ws = new Set<number>(); let kk = end; while (prev.has(kk)) { ws.add(prev.get(kk)!.e.way); kk = prev.get(kk)!.from; } console.log('   ways', [...ws].join(' ')); }
  return { pts, lvl };
}

// Douglas–Peucker keeping level changes.
function simplify(pts: P[], lvl: number[], tol = 2.5): { pts: P[]; lvl: number[] } {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  for (let i = 1; i < pts.length; i++) if (lvl[i] !== lvl[i - 1]) keep[i] = keep[i - 1] = 1;
  const segDist = (p: P, a: P, b: P) => {
    const ax = (p[0] - a[0]) * KX, ay = (p[1] - a[1]) * KY, bx = (b[0] - a[0]) * KX, by = (b[1] - a[1]) * KY;
    const L = bx * bx + by * by, u = L ? Math.max(0, Math.min(1, (ax * bx + ay * by) / L)) : 0;
    return Math.hypot(ax - u * bx, ay - u * by);
  };
  const rec = (i: number, j: number) => {
    let m = -1, md = tol;
    for (let k = i + 1; k < j; k++) { const d = segDist(pts[k], pts[i], pts[j]); if (d > md) { md = d; m = k; } }
    if (m > 0) { keep[m] = 1; rec(i, m); rec(m, j); }
  };
  const idx = [...keep.keys()].filter((i) => keep[i]);
  for (let n = 0; n + 1 < idx.length; n++) rec(idx[n], idx[n + 1]);
  const o = { pts: [] as P[], lvl: [] as number[] };
  keep.forEach((k, i) => { if (k) { o.pts.push(pts[i]); o.lvl.push(lvl[i]); } });
  return o;
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const st2p = (id: string): P => { const g = city.stations[id].geo!; return [g[1], g[0]]; };
const depthLvl = (d?: string) => (d === 'underground' ? -1 : d === 'elevated' ? 1 : d === 'at-grade' ? 0 : undefined);

// ---------- lines ----------
const statusAt = (line: City['lines'][number], i: number) => {
  let s = line.status ?? 'open';
  for (const sec of line.sections ?? []) {
    const a = line.stations.indexOf(sec.from), b = line.stations.indexOf(sec.to);
    if (a < 0 || b < 0) continue;
    if (i >= Math.min(a, b) && i + 1 <= Math.max(a, b)) s = sec.status;
  }
  return s;
};
const stationLvlVotes = new Map<string, number[]>();
const vote = (id: string, l: number) => { if (!stationLvlVotes.has(id)) stationLvlVotes.set(id, []); stationLvlVotes.get(id)!.push(l); };
let found = 0, missing = 0;
const lines = city.lines.map((line) => {
  const segs: { a: string; b: string; status: string; osm: boolean; pts: number[][]; lvl: number[] }[] = [];
  for (let i = 0; i + 1 < line.stations.length; i++) {
    const a = line.stations[i], b = line.stations[i + 1];
    if (!city.stations[a]?.geo || !city.stations[b]?.geo) continue;
    const pa = st2p(a), pb = st2p(b);
    if (process.env.DEBUG3D) console.log(line.id, a, b);
    const tp = trackPath(pa, pb);
    let pts: P[], lvl: number[], osm = true;
    if (tp && tp.pts.length > 1) { found++; ({ pts, lvl } = simplify([pa, ...tp.pts, pb], [tp.lvl[0], ...tp.lvl, tp.lvl[tp.lvl.length - 1]])); }
    else {
      missing++; osm = false;
      const la = depthLvl(city.stations[a].depth) ?? 1, lb = depthLvl(city.stations[b].depth) ?? 1;
      pts = [pa, pb]; lvl = [la, lb];
    }
    if (osm) { vote(a, lvl[0]); vote(b, lvl[lvl.length - 1]); }
    segs.push({ a, b, status: statusAt(line, i), osm, pts: pts.map((p) => [r6(p[0]), r6(p[1])]), lvl });
  }
  return { id: line.id, color: line.color, colorDark: line.colorDark, segs };
});
console.log(`track paths: ${found} from OSM, ${missing} straight fallbacks`);

// ---------- stations + entrances ----------
const details: Record<string, { cmrl?: { entrances?: { id: string; to?: string[]; access?: string[] }[] }; osm?: { hall?: [number, number][]; entrances?: { geo: [number, number]; ref?: string; name?: string }[] } }> =
  existsSync(`public/stations/${cityId}.json`) ? JSON.parse(readFileSync(`public/stations/${cityId}.json`, 'utf8')) : {};
const entranceNodes = [...els.values()].filter((e) => e.type === 'node');
const stationIds = Object.keys(city.stations).filter((id) => city.stations[id].geo);

/** Track bearing through a station (degrees from east, counter-clockwise), from the line geometry nearest it. */
const bearingAt = (id: string): number => {
  const p = st2p(id);
  let best: [P, P] | null = null, bd = Infinity;
  for (const l of lines) for (const s of l.segs) for (let i = 0; i + 1 < s.pts.length; i++) {
    const a = s.pts[i] as P, b = s.pts[i + 1] as P;
    const d = Math.min(dist(a, p), dist(b, p));
    if (d < bd && dist(a, b) > 5) { bd = d; best = [a, b]; }
  }
  if (!best) return 0;
  return (Math.atan2((best[1][1] - best[0][1]) * KY, (best[1][0] - best[0][0]) * KX) * 180) / Math.PI;
};

const byStation = new Map<string, { ref: string; name?: string; p: P }[]>();
for (const n of entranceNodes) {
  const p: P = [n.lon!, n.lat!];
  let best = '', bd = 320;
  for (const id of stationIds) { const d = dist(p, st2p(id)); if (d < bd) { bd = d; best = id; } }
  if (!best) continue;
  const t = n.tags ?? {};
  const ref = (t.ref ?? t['ref:en'] ?? '').trim() || (/^(?:entrance|exit|gate)?\s*([A-H]\d?)$/i.exec((t.name ?? '').trim())?.[1] ?? '');
  if (!byStation.has(best)) byStation.set(best, []);
  byStation.get(best)!.push({ ref: ref.toUpperCase(), name: t.name, p });
}

const stations = stationIds.map((id) => {
  const st = city.stations[id];
  const votes = stationLvlVotes.get(id) ?? [];
  const tally = [-1, 0, 1].map((l) => votes.filter((v) => v === l).length);
  const lvl = depthLvl(st.depth) ?? (votes.length ? [-1, 0, 1][tally.indexOf(Math.max(...tally))] : 1);
  const d = details[id] ?? {};
  // OSM nodes, plus entrances mapped on the station detail file, de-duplicated by position.
  const ents = [...(byStation.get(id) ?? [])];
  for (const e of d.osm?.entrances ?? []) {
    const p: P = [e.geo[1], e.geo[0]];
    if (!ents.some((x) => dist(x.p, p) < 8)) ents.push({ ref: (e.ref ?? '').toUpperCase(), name: e.name, p });
  }
  const op = d.cmrl?.entrances ?? [];
  const entrances = ents.map((e) => {
    const o = op.find((x) => x.id.toUpperCase() === e.ref) ?? op.find((x) => e.ref && x.id.toUpperCase() === e.ref[0]);
    return {
      ref: e.ref || undefined,
      p: [r6(e.p[0]), r6(e.p[1])],
      to: o?.to?.slice(0, 3),
      stepFree: o ? o.access?.includes('lift') || o.access?.includes('wheelchair') : undefined,
    };
  }).sort((a, b) => (a.ref ?? '~').localeCompare(b.ref ?? '~'));
  const hall = d.osm?.hall?.map(([la, lo]) => [r6(lo), r6(la)]);
  return { id, p: st2p(id).map(r6), lvl, bearing: Math.round(bearingAt(id)), lines: st.lines, entrances, hall, opEntrances: op.length || undefined };
});
const nEnt = stations.reduce((a, s) => a + s.entrances.length, 0);
console.log(`${stations.length} stations (${stations.filter((s) => s.lvl < 0).length} underground, ${stations.filter((s) => s.lvl > 0).length} elevated), ${nEnt} entrances at ${stations.filter((s) => s.entrances.length).length} stations`);

mkdirSync('public/3d', { recursive: true });
writeFileSync(`public/3d/${cityId}.json`, JSON.stringify({ v: 1, city: cityId, built: new Date().toISOString().slice(0, 10), source: '© OpenStreetMap contributors (ODbL)', lines, stations }));
console.log(`wrote public/3d/${cityId}.json`);
