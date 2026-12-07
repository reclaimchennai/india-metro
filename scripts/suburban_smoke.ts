/* Routing checks for the suburban map. Run: npx tsx scripts/suburban_smoke.ts */
import chennai from '../src/suburban/chennai';
import mumbai from '../src/suburban/mumbai';
import delhi from '../src/suburban/delhi';
import kolkata from '../src/suburban/kolkata';
import type { City, Route, ServiceState } from '../src/core/types';
import { findRoutes } from '../src/core/routing';
import { layoutSchematic } from '../src/core/layout';

const none: ServiceState = { closures: {}, headways: {}, alerts: [] };
let failed = 0;
const ok = (name: string, err: string | null, info = '') => { console.log(`${err ? '✗' : '✓'} ${name}${info ? `\n    ${info}` : ''}${err ? `\n    → ${err}` : ''}`); if (err) failed++; };
const describe = (r?: Route) => (r ? r.legs.map((l) => (l.kind === 'ride' ? `${l.lineId}:${l.stations[0]}→${l.stations[l.stations.length - 1]} train ${l.train ?? '-'} towards ${l.towards}` : `change@${l.station}${l.through ? ' (same train)' : ''}`)).join(' | ') + `  = ${r.totalTime} min, ₹${r.fare}` : 'no route');
const check = (city: City, from: string, to: string, want: (r: Route) => boolean) => {
  const r = findRoutes(city, none, from, to, new Date('2026-10-29T09:00:00+05:30'))[0];
  ok(`${city.id}: ${from} → ${to}`, r && want(r) ? null : 'unexpected route', describe(r));
};
const rides = (r: Route) => r.legs.filter((l) => l.kind === 'ride');
for (const c of [chennai, mumbai, delhi, kolkata]) {
  const w = layoutSchematic(c).warnings.filter((x) => !/cramped/.test(x));
  ok(`${c.id}: layout`, w.length ? w.slice(0, 5).join('; ') : null);
  // every station can be reached from the city's first station
  // (a suspended line, such as the monorail, is on the map but carries nobody yet)
  const ids = Object.keys(c.stations).filter((id) => !c.stations[id].opens && c.stations[id].lines.some((l) => c.lines.find((x) => x.id === l)?.status !== 'construction'));
  const lost = ids.filter((id) => id !== ids[0] && !findRoutes(c, none, ids[0], id, new Date('2026-10-29T09:00:00+05:30')).length);
  ok(`${c.id}: all ${ids.length} stations connected`, lost.length ? lost.slice(0, 8).join(', ') : null);
}
check(chennai, 'chennai_beach', 'chengalpattu_rly', (r) => rides(r).length === 1 && !!(rides(r)[0] as { train?: string }).train);
check(chennai, 'chennai_beach', 'thiruvanmiyur', (r) => rides(r)[0].kind === 'ride' && rides(r)[0].lineId === 'mrts');
check(mumbai, 'churchgate', 'virar', (r) => rides(r).length === 1);
check(mumbai, 'csmt', 'panvel', (r) => rides(r).length === 1);
check(delhi, 'new_delhi', 'palwal', (r) => rides(r).at(-1)?.kind === 'ride' && (rides(r).at(-1) as { lineId: string }).lineId === 'palwal');
check(delhi, 'old_delhi', 'rohtak', (r) => rides(r).length === 1);
check(delhi, 'new_delhi', 'hazrat_nizamuddin', (r) => rides(r).every((l) => l.kind === 'ride' && !/^ring/.test(l.lineId)));
check(delhi, 'sarojini_nagar', 'kirti_nagar', (r) => rides(r).length === 1 && rides(r)[0].kind === 'ride' && rides(r)[0].lineId === 'ring');
check(delhi, 'old_delhi', 'gurugram', (r) => rides(r).length === 1);
check(kolkata, 'sealdah', 'canning', (r) => r.legs.length >= 1);
check(kolkata, 'howrah', 'bandel', (r) => rides(r).length === 1);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
