// Dumps every city's line station orders as JSON, for data scripts.
import { CITIES } from '../src/cities';

const out: Record<string, Record<string, string[]>> = {};
for (const meta of CITIES) {
  const c = await meta.load();
  out[c.id] = Object.fromEntries(c.lines.map((l) => [l.id, l.stations]));
}
console.log(JSON.stringify(out));
