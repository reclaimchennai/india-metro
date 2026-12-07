/**
 * Network data for the analysis dashboard (/db): every system's lines,
 * stations, track distances, section statuses and opening dates, and fare
 * tables, as public/db/network.json.   npx tsx scripts/db_export.ts
 */
import { writeFileSync } from 'node:fs';
import { CITIES } from '../src/cities/index';
import { edgeStatus, todayISO } from '../src/core/network';

const out: unknown[] = [];
for (const meta of CITIES) {
  const city = await meta.load();
  const seg = new Map<string, { km: number; min: number }>();
  for (const s of city.segments) { seg.set(`${s.from}|${s.to}`, { km: s.distance, min: s.time }); seg.set(`${s.to}|${s.from}`, { km: s.distance, min: s.time }); }
  const hav = (a: [number, number], b: [number, number]) => {
    const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  // a metro comparison: suburban and regional railways (drawn as rails, bar Chennai's MRTS, long counted here) stay out
  const metro = city.lines.filter((l) => l.style !== 'rail' || l.id === 'mrts');
  const metroIds = new Set(metro.map((l) => l.id));
  const lines = metro.map((l) => ({
    id: l.id, short: l.short ?? '', color: l.color, name: l.name.en, loop: !!l.loop,
    headway: l.headway, stations: l.stations,
    edges: l.stations.slice(1).map((b, i) => {
      const a = l.stations[i];
      const st = edgeStatus(l, i);
      const s = seg.get(`${a}|${b}`);
      const ga = city.stations[a]?.geo, gb = city.stations[b]?.geo;
      const km = s?.km ?? (ga && gb ? hav(ga, gb) * 1.12 : 0);
      return { a, b, km: Math.round(km * 1000) / 1000, min: s?.min ?? null, status: st.status, opens: st.opens ?? null };
    }),
  }));
  const stations = Object.fromEntries(Object.values(city.stations).filter((s) => s.lines.some((l) => metroIds.has(l))).map((s) => [s.id, {
    n: s.name.en, geo: s.geo ?? null, lines: s.lines.filter((l) => metroIds.has(l)), approx: !!(s as { geoApprox?: boolean }).geoApprox,
    parking: s.facilities?.parking ?? null, stepFree: s.facilities?.stepFree ?? null, connects: s.connects ?? [],
  }]));
  out.push({ id: city.id, name: city.name.en, local: city.name, agency: city.agency, asOf: city.asOf ?? null, sources: city.sources ?? [], fares: city.fares, lines, stations });
}
writeFileSync('public/db/network.json', JSON.stringify({ generated: todayISO(), cities: out }));
console.log('cities', out.length);
