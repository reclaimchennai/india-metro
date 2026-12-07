/* Data integrity + layout checks for all city modules. Run: npx tsx scripts/validate.ts [city] */
import type { City } from '../src/core/types';
import { CITIES } from '../src/cities';
import { prepareCity, edgeStatus } from '../src/core/network';

let failures = 0;
let warnings = 0;
const fail = (city: string, msg: string) => { failures++; console.error(`  ✗ [${city}] ${msg}`); };
const warn = (city: string, msg: string) => { warnings++; console.warn(`  ! [${city}] ${msg}`); };

const validate = (city: City) => {
  const open = city.lines.reduce((n, l) => n + l.stations.filter((_, i) => i < l.stations.length - 1 && edgeStatus(l, i).status === 'open').length, 0);
  console.log(`\n${city.id}: ${city.lines.length} lines, ${Object.keys(city.stations).length} stations, ${open} open edges`);
  const segKey = new Set(city.segments.flatMap((s) => [`${s.from}|${s.to}`, `${s.to}|${s.from}`]));

  for (const line of city.lines) {
    const seen = new Set<string>();
    if (line.loop && line.stations[0] !== line.stations[line.stations.length - 1]) fail(city.id, `loop line ${line.id} must end at its first station`);
    for (const [k, id] of line.stations.entries()) {
      if (seen.has(id) && !(line.loop && k === line.stations.length - 1)) fail(city.id, `line ${line.id} lists '${id}' twice`);
      seen.add(id);
      const st = city.stations[id];
      if (!st) { fail(city.id, `line ${line.id} references missing station '${id}'`); continue; }
      if (!st.lines.includes(line.id)) fail(city.id, `station '${id}' missing line '${line.id}' in its lines[]`);
    }
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = line.stations[i], b = line.stations[i + 1];
      if (!segKey.has(`${a}|${b}`)) fail(city.id, `no segment for ${a} → ${b} (line ${line.id})`);
    }
    for (const s of line.sections ?? []) {
      if (!line.stations.includes(s.from) || !line.stations.includes(s.to)) fail(city.id, `line ${line.id} section ${s.from}→${s.to} not on line`);
    }
  }

  for (const st of Object.values(city.stations)) {
    for (const l of st.lines) {
      const line = city.lines.find((x) => x.id === l);
      if (!line) { fail(city.id, `station '${st.id}' references missing line '${l}'`); continue; }
      if (!line.stations.includes(st.id)) fail(city.id, `station '${st.id}' not in line '${l}' order`);
    }
    if (!st.name.en) fail(city.id, `station '${st.id}' missing English name`);
    if (!st.geo) warn(city.id, `station '${st.id}' has no geo position`);
  }

  for (const t of city.transfers) {
    const st = city.stations[t.station];
    if (!st) { fail(city.id, `transfer at missing station '${t.station}'`); continue; }
    if (!st.lines.includes(t.from) || !st.lines.includes(t.to)) fail(city.id, `transfer at '${t.station}' uses lines not at station (${t.from}→${t.to})`);
  }

  // Geo sanity: consecutive stations should be 0.3–6 km apart.
  for (const line of city.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const s = city.segments.find((x) => (x.from === line.stations[i] && x.to === line.stations[i + 1]) || (x.to === line.stations[i] && x.from === line.stations[i + 1]));
      if (s && (s.distance < 0.3 || s.distance > 6.5)) warn(city.id, `suspicious hop ${line.stations[i]}→${line.stations[i + 1]} = ${s.distance} km`);
    }
  }

  const prep = prepareCity(city);
  for (const w of prep.warnings) (w.includes('cramped') ? warn : fail)(city.id, `layout: ${w}`);

  // Distinct stations must not share a schematic position.
  const at = new Map<string, string>();
  for (const [id, p] of Object.entries(prep.schem)) {
    const k = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (at.has(k)) fail(city.id, `schematic: '${at.get(k)}' and '${id}' overlap at ${k}`);
    at.set(k, id);
  }
  // Stations too close in the schematic (label space).
  const ids = Object.keys(prep.schem);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = prep.schem[ids[i]], b = prep.schem[ids[j]];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 0.5 && d < 18) warn(city.id, `schematic: '${ids[i]}' and '${ids[j]}' only ${d.toFixed(1)} apart`);
  }

  if (city.fares.slabs.length === 0) fail(city.id, 'no fare slabs');
};

// `validate.ts [cityId]` — any module in src/cities/, registered or not.
const only = process.argv[2];
const ids = only ? [only] : CITIES.map((c) => c.id);
// registered cities are checked as the app loads them (planned lines merged in)
for (const id of ids) {
  const meta = CITIES.find((c) => c.id === id);
  validate(meta ? await meta.load() : (await import(`../src/cities/${id}.ts`)).default as City);
}

console.log(`\n${failures} error(s), ${warnings} warning(s).`);
if (failures) process.exit(1);
