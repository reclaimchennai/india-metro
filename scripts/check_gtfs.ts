/**
 * Checks on exported metro GTFS feeds that the MobilityData validator does not make: the feed against the app's own
 * data and against the rules the export promises.
 *
 *   npx tsx scripts/check_gtfs.ts EXPORT_DIR [--release] [city ...]      reads EXPORT_DIR/<city>/*.txt; exit 1 on any failure
 *
 * 1 colour      route_text_color is black or white, whichever reads better on route_color, and reaches 4.5:1 (WCAG AA)
 * 2 agencies    every agency is a real operator with a known id; every route's agency is the line's operator
 * 3 interchange where the app has a change between two lines at a station, the feed has a platform stop for each and
 *               transfers.txt gives the app's walking time both ways; platforms hang off a location_type=1 station
 *               unless a line's platforms are a separate station (StationDef.lineGeo)
 * 4 names       translations.txt holds every non-English name the city's data spells, under a BCP-47 code
 * 5 fares       every fare is charged by an agency of the feed, each rule joins two zones that agency's routes serve,
 *               and no pair of zones has two fares
 * 6 monorail    Mumbai: route `mono` (route_type 12) with its 17 stops and a track shape; while suspended its trips
 *               run on no day
 * 7 chennai     Blue and Green real trains Monday to Saturday (as many as the Chennai One import holds), headways on
 *               Sunday and no real train that day; Yellow with exactly its open stations; MRTS; 212 entrances, each
 *               with a pathway to its station's platforms
 * 8 version     feed_version is <date>-<commit>, the commit is this checkout's HEAD; with --release, not "-dirty"
 * 9 stop ids    every app station trains call at is a stop_id of the feed (location_type 0 or 1), so alerts resolve
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { CITIES } from '../src/cities/index';
import { servesLine } from '../src/core/network';
import { contrastRatio } from '../src/core/contrast';
import { agencyId, agencyOf, loadCity, MONORAIL } from './gtfs_export';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const release = args.includes('--release');
const [out, ...only] = args.filter((a) => !a.startsWith('--'));
if (!out) { console.error('usage: check_gtfs.ts EXPORT_DIR [--release] [city ...]'); process.exit(2); }

const table = (dir: string, name: string): Record<string, string>[] => {
  const f = join(dir, name);
  if (!existsSync(f)) return [];
  const text = readFileSync(f, 'utf8');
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
  const head = rows.shift() ?? [];
  return rows.filter((r) => r.some((v) => v !== '')).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};

/** agency ids a feed may carry (scripts/gtfs_export.ts AGENCY). */
const KNOWN_AGENCIES = new Set(['cmrl', 'dmrc', 'dmrc-airport-express', 'rapid-metro-gurugram', 'bmrcl', 'mmopl', 'mmmocl', 'mmrcl', 'maha-metro', 'pitcmrl',
  'metro-railway', 'hmr', 'gmrc', 'upmrc', 'kmrl', 'jmrc', 'ncrtc', 'pmrcl', 'mpmrcl', 'nmrc', 'sr', 'cidco']);
const BCP47 = new Set(['ta', 'hi', 'kn', 'pa', 'ur', 'mr', 'bn', 'te', 'ml', 'gu', 'or', 'as']);
const head = (() => { try { return execSync('git rev-parse --short HEAD', { encoding: 'utf8', cwd: HERE }).trim(); } catch { return ''; } })();

let failed = 0;
const totals: Record<string, number> = {};
for (const meta of CITIES) {
  if (only.length && !only.includes(meta.id)) continue;
  const dir = join(out, meta.id);
  if (!existsSync(join(dir, 'routes.txt'))) { if (only.length) { console.log(`${meta.id}: no feed in ${dir}`); failed++; } continue; }
  const { city, names } = await loadCity(meta);
  const fails: string[] = [];
  const fail = (check: string, msg: string) => { fails.push(`${check}: ${msg}`); totals[check] = (totals[check] ?? 0) + 1; };

  const agencies = table(dir, 'agency.txt'), routes = table(dir, 'routes.txt'), stops = table(dir, 'stops.txt'), trips = table(dir, 'trips.txt');
  const stopTimes = table(dir, 'stop_times.txt'), transfers = table(dir, 'transfers.txt'), translations = table(dir, 'translations.txt');
  const fareAttrs = table(dir, 'fare_attributes.txt'), fareRules = table(dir, 'fare_rules.txt'), calendar = table(dir, 'calendar.txt');
  const freqs = table(dir, 'frequencies.txt'), info = table(dir, 'feed_info.txt')[0] ?? {};
  const routeIds = new Set(routes.map((r) => r.route_id));
  const stopById = new Map(stops.map((s) => [s.stop_id, s]));
  const tripRoute = new Map(trips.map((t) => [t.trip_id, t.route_id]));
  const routeAgency = new Map(routes.map((r) => [r.route_id, r.agency_id]));
  const stationOf = (id: string) => stopById.get(id)?.parent_station || id.split(':')[0];
  /** stop_id → routes whose trips call there */
  const routesAt = new Map<string, Set<string>>();
  for (const st of stopTimes) { const r = tripRoute.get(st.trip_id)!; if (!routesAt.has(st.stop_id)) routesAt.set(st.stop_id, new Set()); routesAt.get(st.stop_id)!.add(r); }

  // 1 colour
  for (const r of routes) {
    const black = contrastRatio(r.route_color, '000000'), white = contrastRatio(r.route_color, 'FFFFFF');
    const got = contrastRatio(r.route_color, r.route_text_color || 'FFFFFF');
    if (got < 4.5) fail('colour', `${r.route_id}: ${r.route_text_color} on ${r.route_color} is ${got.toFixed(2)}:1`);
    else if (got < Math.max(black, white) - 0.01) fail('colour', `${r.route_id}: ${r.route_text_color} on ${r.route_color} is not the better of black and white`);
  }

  // 2 agencies
  for (const a of agencies) if (!KNOWN_AGENCIES.has(a.agency_id)) fail('agencies', `agency_id ${a.agency_id} ("${a.agency_name}") is not an operator`);
  for (const r of routes) {
    const want = agencyId(agencyOf(city, r.route_id));
    if (r.agency_id !== want) fail('agencies', `${r.route_id}: agency ${r.agency_id}, the line's operator is ${want}`);
    if (!agencies.some((a) => a.agency_id === r.agency_id)) fail('agencies', `${r.route_id}: agency ${r.agency_id} is not in agency.txt`);
  }

  // 3 interchanges
  const platform = (station: string, line: string) => [...routesAt].find(([id, rs]) => stationOf(id) === station && rs.has(line) && (stopById.get(id)?.location_type || '0') === '0' && (id === station || id.startsWith(`${station}:`)))?.[0];
  let changes = 0;
  for (const s of Object.values(city.stations)) {
    const ls = s.lines.filter((l) => routeIds.has(l) && servesLine(city, s.id, l) && platform(s.id, l));
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const a = ls[i], b = ls[j];
      const def = city.transfers.find((t) => t.station === s.id && ((t.from === a && t.to === b) || (t.from === b && t.to === a)));
      // one line run in pieces (a change in no time, directly or by way of a third piece): the same platforms
      const same = new Set([a]);
      for (let grew = true; grew;) { grew = false; for (const t of city.transfers) if (t.station === s.id && t.time === 0) for (const [x, y] of [[t.from, t.to], [t.to, t.from]]) if (same.has(x) && !same.has(y)) { same.add(y); grew = true; } }
      if (same.has(b)) { if (platform(s.id, a) !== platform(s.id, b)) fail('interchange', `${s.id}: ${a} and ${b} are one line run in pieces and must share a platform stop`); continue; }
      changes++;
      const pa = platform(s.id, a)!, pb = platform(s.id, b)!;
      if (pa === pb) { fail('interchange', `${s.id}: ${a} and ${b} share stop ${pa}; each line needs its own platform stop`); continue; }
      const notYet = def?.opens && /^\d{4}-\d{2}-\d{2}$/.test(def.opens) && new Date().toISOString().slice(0, 10) < def.opens;
      const want = notYet ? ['3', ''] : ['2', String((def?.time ?? 4) * 60)];
      for (const [x, y] of [[pa, pb], [pb, pa]]) {
        const t = transfers.find((r) => r.from_stop_id === x && r.to_stop_id === y);
        if (!t) fail('interchange', `${s.id}: no transfer ${x} → ${y}`);
        else if (t.transfer_type !== want[0] || t.min_transfer_time !== want[1]) fail('interchange', `${s.id}: transfer ${x} → ${y} is type ${t.transfer_type} ${t.min_transfer_time}s, the app says type ${want[0]} ${want[1]}s`);
      }
      for (const [p, l] of [[pa, a], [pb, b]]) {
        const row = stopById.get(p)!;
        if (s.lineGeo?.[l]) { if (row.parent_station) fail('interchange', `${p}: a separate station must not hang off ${row.parent_station}`); }
        else if (p !== s.id && (row.parent_station !== s.id || stopById.get(s.id)?.location_type !== '1')) fail('interchange', `${p}: its station ${s.id} is not a location_type=1 parent`);
      }
    }
  }

  // 4 names
  if (!translations.length) fail('names', 'no translations.txt');
  const have = new Set(translations.map((t) => `${t.table_name}|${t.record_id}|${t.language}|${t.translation}`));
  for (const t of translations) if (!BCP47.has(t.language)) fail('names', `language code ${t.language}`);
  let wanted = 0;
  for (const s of stops) {
    if ((s.location_type || '0') === '2') continue;
    const st = city.stations[stationOf(s.stop_id)];
    const line = s.stop_id.includes(':') ? s.stop_id.split(':')[1] : undefined;
    const real = (line && st?.lineGeo?.[line] && st.lineName?.[line]) || names.stations[stationOf(s.stop_id)] || {};
    for (const [lang, v] of Object.entries(real)) {
      if (lang === 'en' || !v) continue;
      wanted++;
      if (!have.has(`stops|${s.stop_id}|${lang}|${v}`)) fail('names', `${s.stop_id}: ${lang} name "${v}" is not in translations.txt`);
    }
  }
  for (const r of routes) for (const [lang, v] of Object.entries(names.lines[r.route_id] ?? {})) {
    if (lang === 'en' || !v) continue;
    wanted++;
    if (!have.has(`routes|${r.route_id}|${lang}|${v}`)) fail('names', `route ${r.route_id}: ${lang} name is not in translations.txt`);
  }

  // 5 fares
  const zoneAgencies = new Map<string, Set<string>>();
  for (const s of stops) {
    if (!s.zone_id) continue;
    if (!zoneAgencies.has(s.zone_id)) zoneAgencies.set(s.zone_id, new Set());
    for (const r of routesAt.get(s.stop_id) ?? []) zoneAgencies.get(s.zone_id)!.add(routeAgency.get(r)!);
  }
  const fareAgency = new Map(fareAttrs.map((f) => [f.fare_id, f.agency_id]));
  for (const f of fareAttrs) if (!agencies.some((a) => a.agency_id === f.agency_id)) fail('fares', `${f.fare_id}: agency ${f.agency_id || '(none)'} is not in agency.txt`);
  const seen = new Map<string, string>();
  let wrongAgency = 0, twice = 0;
  for (const r of fareRules) {
    const ag = fareAgency.get(r.fare_id)!;
    if (!zoneAgencies.get(r.origin_id)?.has(ag) || !zoneAgencies.get(r.destination_id)?.has(ag)) { if (wrongAgency++ < 3) fail('fares', `${r.fare_id} ${r.origin_id} → ${r.destination_id}: ${ag} does not serve both ends`); }
    const k = `${r.origin_id}|${r.destination_id}`;
    if (seen.has(k) && seen.get(k) !== r.fare_id) { if (twice++ < 3) fail('fares', `${k}: two fares (${seen.get(k)}, ${r.fare_id})`); }
    seen.set(k, r.fare_id);
  }
  if (wrongAgency > 3) fail('fares', `… ${wrongAgency} rules in all whose agency does not serve both ends`);
  if (twice > 3) fail('fares', `… ${twice} pairs in all with two fares`);
  const running = new Set(trips.filter((t) => t.service_id !== 'NONE').map((t) => routeAgency.get(t.route_id)!));
  for (const a of running) if (fareRules.length && ![...fareAgency.values()].includes(a)) fail('fares', `agency ${a} runs trains and has no fare`);

  // 6 monorail
  if (meta.id === 'mumbai') {
    const mono = routes.find((r) => r.route_id === 'mono');
    if (!mono) fail('monorail', 'route mono is not in the feed');
    else {
      if (mono.route_type !== '12') fail('monorail', `route_type ${mono.route_type}, a monorail is 12`);
      if (mono.agency_id !== 'mmmocl') fail('monorail', `agency ${mono.agency_id}`);
      const mt = trips.filter((t) => t.route_id === 'mono');
      const called = new Set(stopTimes.filter((s) => tripRoute.get(s.trip_id) === 'mono').map((s) => stationOf(s.stop_id)));
      const want = city.lines.find((l) => l.id === 'mono')!.stations;
      if (called.size !== want.length || want.some((s) => !called.has(s))) fail('monorail', `${called.size} of its ${want.length} stops are in the feed`);
      if (!mt.length || mt.some((t) => !t.shape_id)) fail('monorail', 'a monorail trip has no track shape');
      const active = (svc: string) => { const c = calendar.find((r) => r.service_id === svc); return !!c && ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].some((d) => c[d] === '1'); };
      const runs = mt.some((t) => active(t.service_id)) || existsSync(join(dir, 'calendar_dates.txt'));
      if (MONORAIL === 'suspended' && runs) fail('monorail', 'suspended, yet a monorail trip runs on some day');
      if (MONORAIL === 'running' && !runs) fail('monorail', 'running, yet no monorail trip runs on any day');
    }
  }

  // 7 chennai
  if (meta.id === 'chennai') {
    const src = JSON.parse(readFileSync(join(HERE, 'data', 'chennai_one', 'cmrl.json'), 'utf8')) as { trips: [string, string][]; entrances: unknown[]; crosswalk: Record<string, string> };
    const templ = new Set(freqs.map((f) => f.trip_id));
    for (const line of ['blue', 'green']) {
      const want = src.trips.filter((t) => t[1] === line).length;
      const realTrips = trips.filter((t) => t.route_id === line && !templ.has(t.trip_id) && t.service_id === 'MS');
      if (realTrips.length !== want) fail('chennai', `${line}: ${realTrips.length} real trains Monday to Saturday, Chennai One's import has ${want}`);
      const sun = trips.filter((t) => t.route_id === line && calendar.find((c) => c.service_id === t.service_id)?.sunday === '1');
      if (!sun.length) fail('chennai', `${line}: no Sunday service`);
      const theirs = new Set(src.trips.filter((t) => t[1] === line).map((t) => `${line}-${t[0]}`));
      if (sun.some((t) => theirs.has(t.trip_id))) fail('chennai', `${line}: Chennai One's weekday trains run on Sunday`);
      if (!sun.some((t) => templ.has(t.trip_id))) fail('chennai', `${line}: Sunday has no headway service`);
    }
    const yellow = city.lines.find((l) => l.id === 'yellow')!;
    const open = yellow.stations.filter((s, i) => servesLine(city, s, 'yellow') && routesAt.get(platform(s, 'yellow') ?? '')?.has('yellow'));
    const called = new Set(stopTimes.filter((s) => tripRoute.get(s.trip_id) === 'yellow').map((s) => stationOf(s.stop_id)));
    if (called.size !== 11 || open.length !== 11) fail('chennai', `yellow: ${called.size} stations with trains, 11 are open (Poonamallee Bypass–Vadapalani)`);
    if (!trips.some((t) => t.route_id === 'yellow' && !templ.has(t.trip_id))) fail('chennai', 'yellow: no timed trains');
    if (!routes.some((r) => r.route_id === 'mrts' && r.agency_id === 'sr')) fail('chennai', 'no MRTS route under Southern Railway');
    const ents = stops.filter((s) => s.location_type === '2');
    if (ents.length !== src.entrances.length) fail('chennai', `${ents.length} entrances, Chennai One has ${src.entrances.length}`);
    for (const e of ents) if (stopById.get(e.parent_station)?.location_type !== '1') fail('chennai', `entrance ${e.stop_id}: parent ${e.parent_station} is not a station`);
    const paths = table(dir, 'pathways.txt');
    for (const e of ents) if (!paths.some((p) => p.from_stop_id === e.stop_id && stopById.get(p.to_stop_id)?.parent_station === e.parent_station)) fail('chennai', `entrance ${e.stop_id}: no pathway to a platform of its station`);
    for (const [theirs, ours] of Object.entries(src.crosswalk)) if (!stopById.has(ours)) fail('chennai', `Chennai One ${theirs} → ${ours}, which is not a stop of the feed`);
    for (const r of routes) if (!r.route_color) fail('chennai', `${r.route_id}: no colour`);
  }

  // 8 version
  const m = /^(\d{4}-\d{2}-\d{2})-([0-9a-f]{7,})(-dirty)?$/.exec(info.feed_version ?? '');
  if (!m) fail('version', `feed_version "${info.feed_version}" is not <date>-<commit>`);
  else {
    if (head && m[2] !== head) fail('version', `feed_version names commit ${m[2]}, this checkout is at ${head}`);
    if (release && m[3]) fail('version', 'built from a working tree with uncommitted changes');
  }

  // 9 stop ids
  for (const [id] of routesAt) {
    const st = stationOf(id), row = stopById.get(st);
    if (!city.stations[st]) fail('stop ids', `${id}: ${st} is not a station of the app`);
    else if (!row || !['', '0', '1'].includes(row.location_type)) fail('stop ids', `${st}: trains call at ${id}, and ${st} itself is not a stop or station of the feed`);
  }

  console.log(`${meta.id}: ${fails.length ? `FAIL (${fails.length})` : 'ok'} — ${routes.length} routes, ${changes} changes between lines, ${wanted} names, ${fareRules.length} fare rules`);
  for (const f of fails.slice(0, 12)) console.log(`  ${f}`);
  if (fails.length > 12) console.log(`  … ${fails.length - 12} more`);
  failed += fails.length;
}
console.log(failed ? `FAILED: ${failed} problems (${Object.entries(totals).map(([k, n]) => `${k} ${n}`).join(', ')})` : 'all checks pass');
process.exit(failed ? 1 : 0);
