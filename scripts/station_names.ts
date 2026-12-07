// Dumps every city's stations (id, English name, aliases, lines) as JSON, for data scripts.
import { CITIES } from '../src/cities';

const out: Record<string, Record<string, { en: string; alias?: string[]; lines: string[]; geo?: [number, number] }>> = {};
for (const meta of CITIES) {
  const c = await meta.load();
  out[c.id] = {};
  for (const [id, s] of Object.entries(c.stations)) out[c.id][id] = { en: s.name.en, alias: s.alias, lines: s.lines, geo: s.geo };
}
console.log(JSON.stringify(out));
