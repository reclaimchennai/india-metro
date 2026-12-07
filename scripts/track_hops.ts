/**
 * The hops scripts/osm_tracks.py finds track for: every pair of neighbouring stations on a stretch of line that is
 * open today (and the whole of a line named in ALWAYS, whatever its status), with both stations' coordinates (a line's
 * own platforms where StationDef.lineGeo sets them apart) and the map's own distance between them.
 *
 * `through` lists the stops that are neighbours only because trains pass the stations between them without calling.
 *
 *   npx tsx scripts/track_hops.ts OUT.json
 */
import { writeFileSync } from 'node:fs';
import { CITIES } from '../src/cities/index';
import { edgeStatus, servesLine, todayISO } from '../src/core/network';

/** Lines whose track is kept although they are not in service (the Mumbai Monorail, suspended). */
const ALWAYS: Record<string, string[]> = { mumbai: ['mono'] };

const today = todayISO();
const out: Record<string, unknown> = {};
for (const meta of CITIES) {
  const city = await meta.load();
  const km = new Map<string, number>();
  for (const s of city.segments) km.set([s.from, s.to].sort().join('|'), s.distance);
  const hops: Record<string, { lines: string[]; a: [number, number]; b: [number, number]; km: number | null; rail: boolean; had: boolean; ends?: Record<string, [[number, number], [number, number]]> }> = {};
  const lines: { id: string; rail: boolean; stations: string[]; open: boolean[] }[] = [];
  for (const line of city.lines) {
    if (line.drawOnly) continue;
    const always = ALWAYS[city.id]?.includes(line.id) ?? false;
    const open = line.stations.slice(0, -1).map((_, i) => always || edgeStatus(line, i, today).status === 'open');
    if (!open.some(Boolean)) continue;
    const rail = line.style === 'rail';
    lines.push({ id: line.id, rail, stations: line.stations, open });
    open.forEach((o, i) => {
      if (!o) return;
      const [a, b] = [line.stations[i], line.stations[i + 1]].sort();
      // a line's own platforms where they stand apart from the station's point (StationDef.lineGeo)
      const at = (id: string) => city.stations[id]?.lineGeo?.[line.id] ?? city.stations[id]?.geo;
      const ga = at(a), gb = at(b);
      if (!ga || !gb) return;
      const k = `${a}|${b}`;
      const h = (hops[k] ??= { lines: [], a: ga, b: gb, km: km.get(k) ?? null, rail, had: !!city.tracks?.[k] });
      h.lines.push(line.id);
      h.rail ||= rail;
      // lines sharing the hop but stopping at different points: one track for the hop, each line's ends checked against it
      if (ga !== h.a || gb !== h.b) (h.ends ??= {})[line.id] = [ga, gb];
    });
  }
  // Trains run through a station that is not served yet (not open, or this line's platforms not open) without
  // calling: the stops either side are neighbours in the timetable, and get the track through it.
  const through: Record<string, { line: string; run: string[] }> = {};
  for (const l of lines) {
    const served = (i: number) => servesLine(city, l.stations[i], l.id, today);
    for (let i = 0; i < l.stations.length - 1; i++) {
      if (!l.open[i] || !served(i) || served(i + 1)) continue;
      let j = i + 1;
      while (j < l.stations.length - 1 && l.open[j] && !served(j)) j++;
      if (j <= i + 1 || !l.open[j - 1] || !served(j)) continue;
      const run = l.stations.slice(i, j + 1);
      if (run[0] > run[run.length - 1]) run.reverse();
      through[`${run[0]}|${run[run.length - 1]}`] ??= { line: l.id, run };
    }
  }
  if (lines.length) out[city.id] = { hops, lines, through };
}
writeFileSync(process.argv[2], JSON.stringify(out));
for (const [c, v] of Object.entries(out) as [string, { hops: Record<string, { had: boolean }> }][])
  console.log(c, Object.keys(v.hops).length, 'hops,', Object.values(v.hops).filter((h) => h.had).length, 'with track');
