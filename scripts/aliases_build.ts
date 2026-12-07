/**
 * Station aliases: what people call a station besides its name, from sourced research.
 *
 *   npx tsx scripts/aliases_build.ts
 *
 * Reads scripts/data/aliases/*.json ({city: {station_id: [{alias, kind, source}]}}: researched nicknames,
 * former names, short forms, landmarks and spellings, each with the URL or OpenStreetMap object that attests
 * it; local_usage.json holds the common nicknames people say but nobody writes down, source "local usage") and writes:
 * - src/cities/aliases/<city>.json: merged into the city's stations when it loads (src/cities/aliases.ts);
 * - public/data/station-aliases.json: every station of every city with its name, position, lines and all its
 *   aliases (the city file's own and the researched ones, with kind and source), for other apps (the bus
 *   maps) to match a stop or a typed place to a metro station.
 * An alias that is another station's name in the same city, or that two stations both claim, is dropped
 * (it would send a search to the wrong place); so is one that only repeats the station's own name.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../src/cities/index';
import type { AliasEntry, AliasTable } from '../src/cities/aliases';

const ROOT = new URL('../', import.meta.url);
const key = (s: string) => s.toLowerCase().replace(/\b(metro|station)\b/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const KINDS = new Set(['nickname', 'former', 'official', 'abbrev', 'landmark', 'spelling']);

// the research, all files together
const research: Record<string, AliasTable> = {};
const dir = new URL('scripts/data/aliases/', ROOT);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Record<string, AliasTable>;
  for (const [city, table] of Object.entries(d)) {
    const t = (research[city] ??= {});
    for (const [id, list] of Object.entries(table)) (t[id] ??= []).push(...list);
  }
}

const exportCities: Record<string, unknown[]> = {};
const report: string[] = [];
mkdirSync(new URL('public/data/', ROOT), { recursive: true });
for (const meta of CITIES) {
  // the city as it stands without researched aliases (they would otherwise count as its own)
  writeFileSync(new URL(`src/cities/aliases/${meta.id}.json`, ROOT), '{}\n');
  const city = await meta.load();
  const names = new Map<string, string>();
  for (const st of Object.values(city.stations)) names.set(key(st.name.en), st.id);
  const claims = new Map<string, Set<string>>();
  const table = research[meta.id] ?? {};
  for (const [id, list] of Object.entries(table)) for (const e of list) {
    const k = key(e.alias);
    if (!claims.has(k)) claims.set(k, new Set());
    claims.get(k)!.add(id);
  }
  const out: AliasTable = {};
  let kept = 0, dropped = 0, unknown = 0;
  for (const [id, list] of Object.entries(table)) {
    const st = city.stations[id];
    if (!st) { unknown += list.length; continue; }
    const seen = new Set([st.name.en, ...(st.alias ?? [])].map(key));
    for (const e of list) {
      const k = key(e.alias);
      const other = names.get(k);
      if (!k || seen.has(k) || (other && other !== id) || (claims.get(k)?.size ?? 0) > 1 || !e.source || !KINDS.has(e.kind)) { dropped++; continue; }
      seen.add(k);
      (out[id] ??= []).push({ alias: e.alias.trim(), kind: e.kind, source: e.source } as AliasEntry);
      kept++;
    }
  }
  const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
  writeFileSync(new URL(`src/cities/aliases/${meta.id}.json`, ROOT), JSON.stringify(sorted, null, 1) + '\n');
  exportCities[meta.id] = Object.values(city.stations).map((st) => ({
    id: st.id, name: st.name, geo: st.geo, lines: st.lines,
    aliases: [...(st.alias ?? []).map((a) => ({ alias: a, kind: 'app' })), ...(out[st.id] ?? [])],
  }));
  report.push(`${meta.id}: ${Object.keys(out).length} stations, ${kept} aliases${dropped ? `, ${dropped} dropped` : ''}${unknown ? `, ${unknown} for unknown ids` : ''}`);
}
writeFileSync(new URL('public/data/station-aliases.json', ROOT), JSON.stringify({
  about: 'Metro stations of India Metro (metro.reclaim.city) with what people call them: the name in each language, and aliases (nicknames, former names, short forms, landmarks, spellings) with the source of each. kind "app" is the app\'s own.',
  generated: new Date().toISOString().slice(0, 10), cities: exportCities,
}));
console.log(report.join('\n'));
