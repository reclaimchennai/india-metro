/**
 * Chennai Metro's real Blue and Green Line trains and its station entrances, from Chennai One's GTFS, onto this map's
 * station ids, for scripts/gtfs_export.ts (the Chennai feed).
 *
 *   npx tsx scripts/chennai_one_import.ts [CMRL_GTFS_DIR]     default ~/Desktop/projects/chennai_one/dataset/gtfs_clean/cmrl (read only)
 *   → scripts/data/chennai_one/cmrl.json
 *
 * Chennai One's feed is built from CMRL's station departure boards, so it needs cleaning before it is a timetable:
 * - Stations: each of its platforms (S000nn) is matched to the nearest station of the Blue, Green and Yellow Lines here
 *   (it must lie within 300 m; the crosswalk is written out and checked by name).
 * - Line: a train belongs to the line all its stops lie on (the feed labels some early Green trains "Blue"); trains on
 *   the Airport–Alandur stretch that run on to Koyambedu and Central are Green Line trains over Blue Line track.
 * - Direction: from the order of the stops along the line here, not the feed's flag (wrong on the peak short workings).
 * - A departure board never shows a train arriving at its last stop, so every train in the feed ends one station
 *   short. Where the next station is the terminus the train's headsign names, that stop is added, timed by this map's
 *   running time for the hop and marked approximate (`ext`).
 * - Dropped: trains with fewer than two stops, a repeated stop, times that do not increase, or a hop between stations
 *   that are not neighbours on the line.
 * Yellow Line trains are not taken from Chennai One (four headway templates there); the export times them itself.
 * Sundays: Chennai One runs this weekday timetable on Sundays too; its 1 Sep 2026 build has Sunday trains only from
 * 15:25, so there is no whole Sunday timetable in the sources and the export uses this map's Sunday headways.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { CITIES } from '../src/cities/index';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2] ?? join(homedir(), 'Desktop', 'projects', 'chennai_one', 'dataset', 'gtfs_clean', 'cmrl');
const OUT = join(HERE, 'data', 'chennai_one', 'cmrl.json');

const parseCsv = (text: string): Record<string, string>[] => {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const head = rows.shift()!.map((h) => h.replace(/^\uFEFF/, ''));
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};
const read = (name: string) => parseCsv(readFileSync(join(SRC, name), 'utf8'));
const sec = (t: string) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + s; };
const haversineKm = (a: [number, number], b: [number, number]) => {
  const p = Math.PI / 180, h = Math.sin(((b[0] - a[0]) * p) / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin(((b[1] - a[1]) * p) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const flat = (s: string) => s.toLowerCase().replace(/metro|station|\bst\b|[^a-z0-9]/g, '');

const city = await CITIES.find((c) => c.id === 'chennai')!.load();
const lineOf = (id: string) => city.lines.find((l) => l.id === id)!;
const BLUE = lineOf('blue').stations, GREEN = lineOf('green').stations, YELLOW = lineOf('yellow').stations;
const metro = [...new Set([...BLUE, ...GREEN, ...YELLOW])].filter((id) => city.stations[id]?.geo);
const seg = new Map<string, number>();
for (const s of city.segments) { seg.set(`${s.from}|${s.to}`, s.time); seg.set(`${s.to}|${s.from}`, s.time); }

// ── stations ──
const stops = read('stops.txt');
const byId = new Map(stops.map((s) => [s.stop_id, s]));
const cross: Record<string, string> = {};
const far: string[] = [], names: string[] = [];
for (const s of stops.filter((r) => r.location_type === '0')) {
  const g: [number, number] = [Number(s.stop_lat), Number(s.stop_lon)];
  const [best] = metro.map((id) => [id, haversineKm(city.stations[id].geo!, g) * 1000] as const).sort((a, b) => a[1] - b[1]);
  if (best[1] > 300) { far.push(`${s.stop_id} ${s.stop_name}: nearest ${best[0]} at ${Math.round(best[1])} m`); continue; }
  cross[s.stop_id] = best[0];
  const st = city.stations[best[0]];
  const known = [st.name.en, ...(st.alias ?? []), st.id].map(flat);
  if (!known.some((k) => k === flat(s.stop_name) || k.includes(flat(s.stop_name)) || flat(s.stop_name).includes(k))) names.push(`${s.stop_name} → ${st.name.en} (${Math.round(best[1])} m)`);
}
if (far.length) throw new Error(`platforms with no station within 300 m:\n${far.join('\n')}`);
if (new Set(Object.values(cross)).size !== Object.keys(cross).length) throw new Error('two Chennai One platforms map to one station');
const parentOf = new Map(stops.filter((r) => r.location_type === '0').map((r) => [r.parent_station, cross[r.stop_id]]));

// ── trains ──
const tripRows = new Map(read('trips.txt').map((t) => [t.trip_id, t]));
const st = new Map<string, { seq: number; stop: string; arr: number; dep: number }[]>();
for (const r of read('stop_times.txt')) {
  if (!st.has(r.trip_id)) st.set(r.trip_id, []);
  st.get(r.trip_id)!.push({ seq: Number(r.stop_sequence), stop: cross[r.stop_id], arr: sec(r.arrival_time), dep: sec(r.departure_time) });
}
// the track a Green Line train takes when it runs through to the Airport: Green to Alandur, then the Blue Line south
const alB = BLUE.indexOf('alandur'), alG = GREEN.indexOf('alandur');
const blueSouth = BLUE.indexOf('airport') > alB ? BLUE.slice(alB) : BLUE.slice(0, alB + 1).reverse();   // alandur … airport
const greenNorth = GREEN.indexOf('central') < alG ? GREEN.slice(0, alG + 1) : GREEN.slice(alG).reverse(); // central … alandur
const THROUGH = [...greenNorth, ...blueSouth.slice(1)];                                                     // central … alandur … airport
const PATHS: [string, string[]][] = [['blue', BLUE], ['green', GREEN], ['green', THROUGH]];
/** Position of the stops along one of the paths, when they are consecutive stations of it in one direction. */
const along = (ids: string[], path: string[]): number[] | undefined => {
  const k = ids.map((id) => path.indexOf(id));
  if (k.some((x) => x < 0)) return undefined;
  const d = k[1] - k[0];
  if (Math.abs(d) !== 1) return undefined;
  for (let i = 1; i < k.length; i++) if (k[i] - k[i - 1] !== d) return undefined;
  return k;
};

type Out = { id: string; line: string; dir: 0 | 1; stops: string[]; arr: number[]; dep: number[]; ext?: true };
const out: Out[] = [];
const dropped: Record<string, string[]> = {};
const drop = (why: string, id: string) => { (dropped[why] ??= []).push(id); };
const relabelled: string[] = [], redirected: string[] = [];
let extended = 0;
for (const [id, rows] of st) {
  const t = tripRows.get(id)!;
  if (t.route_id === 'Yellow') continue;
  rows.sort((a, b) => a.seq - b.seq);
  const ids = rows.map((r) => r.stop);
  if (ids.length < 2) { drop('fewer than two stops', id); continue; }
  if (new Set(ids).size !== ids.length) { drop('a stop repeated', id); continue; }
  if (rows.some((r, i) => r.dep < r.arr || (i > 0 && r.arr <= rows[i - 1].dep))) { drop('times do not increase', id); continue; }
  // the line: the feed's own label first, when the stops fit it
  const label = t.route_id === 'Blue' ? 'blue' : 'green';
  const fits = PATHS.map(([line, path]) => ({ line, path, k: along(ids, path) })).filter((f) => f.k);
  const pick = fits.find((f) => f.line === label) ?? fits[0];
  if (!pick) { drop('stops are not neighbours on a line', id); continue; }
  if (pick.line !== label) relabelled.push(`${id}: ${t.route_id} → ${pick.line}`);
  const k = pick.k!, step = k[1] - k[0];
  const o: Out = { id, line: pick.line, dir: 0, stops: ids, arr: rows.map((r) => r.arr), dep: rows.map((r) => r.dep) };
  // one stop short of the terminus the headsign names: add it
  const next = pick.path[k[k.length - 1] + step];
  if (next) {
    const ends = t.trip_headsign.split(' - ').map(flat);
    const st2 = city.stations[next];
    const known = [st2.name.en, ...(st2.alias ?? [])].map(flat);
    const named = ends.some((e) => known.some((n) => n === e || e.includes(n) || n.includes(e)));
    const isEnd = next === pick.path[0] || next === pick.path[pick.path.length - 1] || next === 'st_thomas_mount';
    if (named || isEnd) {
      const run = (seg.get(`${ids[ids.length - 1]}|${next}`) ?? 2) * 60;
      const at = o.dep[o.dep.length - 1] + run;
      o.stops.push(next); o.arr.push(at); o.dep.push(at); o.ext = true; extended++;
    }
  }
  // direction along the line's own station order here (0 = towards the last station of LineDef.stations)
  const own = lineOf(o.line).stations;
  const a = own.indexOf(o.stops[0]), b = own.indexOf(o.stops.find((s, i) => i > 0 && own.includes(s) && own.indexOf(s) !== a) ?? o.stops[1]);
  // a through train's stops beyond Alandur are not on the Green Line: judge it by its Green part, else by the Blue order
  const dirBy = (order: string[]) => { const x = o.stops.filter((s) => order.includes(s)); return x.length > 1 ? (order.indexOf(x[1]) > order.indexOf(x[0]) ? 0 : 1) : undefined; };
  o.dir = (a >= 0 && b >= 0 && a !== b ? (b > a ? 0 : 1) : dirBy(own) ?? dirBy(BLUE) ?? 0) as 0 | 1;
  if (String(o.dir) !== t.direction_id) redirected.push(id);
  out.push(o);
}
out.sort((x, y) => x.line.localeCompare(y.line) || x.dir - y.dir || x.dep[0] - y.dep[0] || x.id.localeCompare(y.id));

// ── entrances ──
const entrances = stops.filter((r) => r.location_type === '2').map((r) => ({
  id: r.stop_id, station: parentOf.get(r.parent_station)!, name: r.stop_name, desc: r.stop_desc,
  geo: [Number(Number(r.stop_lat).toFixed(6)), Number(Number(r.stop_lon).toFixed(6))] as [number, number],
}));
const lost = entrances.filter((e) => !e.station);
if (lost.length) throw new Error(`entrances with no station: ${lost.map((e) => e.id).join(' ')}`);

const info = read('feed_info.txt')[0];
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({
  source: 'Chennai One GTFS (chennai_one/dataset/gtfs_clean/cmrl), built from CMRL station departure boards',
  feedVersion: info.feed_version, imported: new Date().toISOString().slice(0, 10),
  crosswalk: cross,
  counts: { sourceTrips: [...st.keys()].filter((id) => tripRows.get(id)!.route_id !== 'Yellow').length, kept: out.length, extended, dropped: Object.fromEntries(Object.entries(dropped).map(([k, v]) => [k, v.length])) },
  trips: out.map((o) => [o.id, o.line, o.dir, o.stops, o.arr, o.dep, o.ext ? 1 : 0]),
  entrances,
}) + '\n');

const per = (line: string, dir: number) => out.filter((o) => o.line === line && o.dir === dir).length;
console.log(`stations: ${Object.keys(cross).length} platforms matched; names that differ: ${names.length ? names.join('; ') : 'none'}`);
console.log(`trains: ${out.length} kept of ${st.size - 4} (blue ${per('blue', 0)} + ${per('blue', 1)}, green ${per('green', 0)} + ${per('green', 1)}); terminus added on ${extended}`);
console.log(`relabelled ${relabelled.length}: ${relabelled.join('; ')}`);
console.log(`direction corrected on ${redirected.length}`);
for (const [why, ids] of Object.entries(dropped)) console.log(`dropped (${why}) ${ids.length}: ${ids.join(' ')}`);
console.log(`entrances: ${entrances.length} at ${new Set(entrances.map((e) => e.station)).size} stations`);
console.log('→', OUT);
