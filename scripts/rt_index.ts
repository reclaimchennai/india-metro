/**
 * What scripts/gtfs_rt.py needs to turn operator notices into GTFS-Realtime alerts whose ids exist in the city's
 * GTFS Schedule feed. The index is read back from an export of that feed (scripts/gtfs_export.ts), so it holds only
 * what the feed holds: a line that is not open, a planned station or an agency that runs nothing is not in it, and an
 * alert cannot name it.
 *
 *   npx tsx scripts/rt_index.ts [OUT.json] [--feeds DIR]
 *
 * writes scripts/rt_index.json (deploy.sh copies it to the server); with --feeds the exports it was read from are kept
 * in DIR/<city>/ (the tests in scripts/rt/ check every alert against them).
 *
 * Per city:
 *   feeds     the notice files it reads (src/core/official.ts FEEDS)
 *   lang      the operator's second language (decides whether Devanagari text is Hindi or Marathi)
 *   agencies  agency_id → agency_name, from agency.txt
 *   agency    the city's own operator when agency.txt has it, else null (Mumbai has four operators and no common one)
 *   lines     route_id → { agency, type }, from routes.txt
 *   stops     stop_id → { lines, agencies }: the stations an alert may name. Only rows of stops.txt that are stations of
 *             the app (location_type 0 or 1); a platform of an interchange ("station:line") and an entrance are left out
 *   names     normalised name → [[stop_id, rank], …]: every station in the feed that answers to the name, rank 0 its
 *             official name, 1 an alias or former name, 2 its id. Several stations can share a name (Mumbai's
 *             "Mahalaxmi": the Line 3 station, and an alias of the monorail's Sant Gadge Maharaj Chowk); gtfs_rt.py
 *             picks by the notice's lines and operator and drops the selector when it still cannot tell
 *   built     the feed_version of the export the index was read from
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CITIES } from '../src/cities/index';
import { FEEDS } from '../src/core/official';
import { agencyId, exportCity } from './gtfs_export';

/** As src/core/official.ts and gtfs_rt.py normalise a station name. */
export const norm = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/\bmetro( station)?\b/g, '').replace(/[^a-z0-9]+/g, '');

/** A GTFS table as objects keyed by its header (quoted fields with commas, quotes and line breaks). */
export const readTable = (file: string): Record<string, string>[] => {
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.some((v) => v !== '')).map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] ?? ''])));
};

export interface CityIndex {
  agency: string | null;
  lang: string | null;
  feeds: string[];
  agencies: Record<string, string>;
  lines: Record<string, { agency: string; type: number }>;
  stops: Record<string, { lines: string[]; agencies: string[] }>;
  names: Record<string, [string, number][]>;
  built: string;
}

/** The index of one city, read back from its exported feed in `dir`. */
export const indexFromFeed = (city: Awaited<ReturnType<(typeof CITIES)[number]['load']>>, dir: string, feeds: string[]): CityIndex => {
  const agencies = Object.fromEntries(readTable(join(dir, 'agency.txt')).map((r) => [r.agency_id, r.agency_name]));
  const lines: CityIndex['lines'] = {};
  for (const r of readTable(join(dir, 'routes.txt'))) lines[r.route_id] = { agency: r.agency_id, type: Number(r.route_type) };
  const stopRows = readTable(join(dir, 'stops.txt'));
  const parent = new Map(stopRows.map((r) => [r.stop_id, r.parent_station || r.stop_id]));
  // the lines that call at each station, from the feed's own trips (a platform counts for its station)
  const tripRoute = new Map(readTable(join(dir, 'trips.txt')).map((r) => [r.trip_id, r.route_id]));
  const serves = new Map<string, Set<string>>();
  for (const r of readTable(join(dir, 'stop_times.txt'))) {
    const st = parent.get(r.stop_id) ?? r.stop_id, route = tripRoute.get(r.trip_id);
    if (!route) continue;
    if (!serves.has(st)) serves.set(st, new Set());
    serves.get(st)!.add(route);
  }
  const stops: CityIndex['stops'] = {};
  for (const r of stopRows) {
    const type = r.location_type || '0';
    if ((type !== '0' && type !== '1') || !city.stations[r.stop_id]) continue;
    // a station no trip calls at (a route written without trips) still belongs to the app's lines that the feed has
    const ls = [...(serves.get(r.stop_id) ?? city.stations[r.stop_id].lines.filter((l) => lines[l]))].sort();
    stops[r.stop_id] = { lines: ls, agencies: [...new Set(ls.map((l) => lines[l].agency))].sort() };
  }
  const names: CityIndex['names'] = {};
  for (const id of Object.keys(stops)) {
    const st = city.stations[id];
    const forms: [string, number][] = [[st.name.en, 0], ...(st.alias ?? []).map((a): [string, number] => [a, 1]), [id.replace(/_/g, ' '), 2]];
    for (const [n, rank] of forms) {
      const k = norm(n);
      if (!k) continue;
      const list = (names[k] ??= []);
      const had = list.find((c) => c[0] === id);
      if (had) had[1] = Math.min(had[1], rank); else list.push([id, rank]);
    }
  }
  for (const list of Object.values(names)) list.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  const own = agencyId(city.agency);
  return {
    agency: agencies[own] ? own : null,
    lang: city.languages?.[0] ?? null,
    feeds,
    agencies,
    lines,
    stops,
    names,
    built: readTable(join(dir, 'feed_info.txt'))[0]?.feed_version ?? '',
  };
};

if (process.argv[1]?.endsWith('rt_index.ts')) {
  const args = process.argv.slice(2);
  const k = args.indexOf('--feeds');
  const keep = k >= 0 ? args.splice(k, 2)[1] : undefined;
  const out: Record<string, CityIndex> = {};
  for (const meta of CITIES) {
    if (!FEEDS[meta.id]) continue;
    const city = await meta.load();
    const dir = keep ? join(keep, meta.id) : mkdtempSync(join(tmpdir(), `rt-index-${meta.id}-`));
    try {
      exportCity(city, dir, undefined, false);
      out[meta.id] = indexFromFeed(city, dir, FEEDS[meta.id].map((u) => u.replace(/^\/service\//, '')));
    } finally { if (!keep) rmSync(dir, { recursive: true, force: true }); }
  }
  const file = args[0] ?? new URL('./rt_index.json', import.meta.url);
  writeFileSync(file, JSON.stringify(out));
  console.log('rt_index.json:', Object.entries(out).map(([c, v]) => `${c} ${Object.keys(v.lines).length} lines ${Object.keys(v.stops).length} stations`).join(', '));
}
