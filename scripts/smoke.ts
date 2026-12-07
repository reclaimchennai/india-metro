/* Routing smoke tests. Run: npx tsx scripts/smoke.ts */
import chennai from '../src/cities/chennai';
import delhi from '../src/cities/delhi';
import bengaluru from '../src/cities/bengaluru';
import pune from '../src/cities/pune';
import type { City, Route, ServiceState } from '../src/core/types';
import { findRoutes, pastLastTrain } from '../src/core/routing';

const none: ServiceState = { closures: {}, headways: {}, alerts: [] };
let failed = 0;

const describe = (city: City, r: Route) =>
  r.legs.map((l) => (l.kind === 'ride'
    ? `${l.lineId}:${l.stations[0]}→${l.stations[l.stations.length - 1]} (towards ${l.towards}, ${l.stations.length - 1} stops)`
    : `change@${l.station}`)).join(' | ') + `  = ${r.totalTime} min, ₹${r.fare}`;

const check = (name: string, city: City, from: string, to: string, at: string,
  expect: (r: Route[]) => string | null, service = none) => {
  const routes = findRoutes(city, service, from, to, new Date(`${at}T10:00:00`));
  const err = expect(routes);
  console.log(`${err ? '✗' : '✓'} ${name}\n    ${routes[0] ? describe(city, routes[0]) : 'no route'}${err ? `\n    → ${err}` : ''}`);
  if (err) failed++;
};
const rides = (r: Route) => r.legs.filter((l) => l.kind === 'ride');
const visits = (r: Route) => r.legs.flatMap((l) => (l.kind === 'ride' ? l.stations : []));

// Deepavali 2026 (CMRL): last Blue/Green trains at midnight on 6 Nov instead of 23:00, Yellow at 23:00 instead of 21:00
for (const [from, to, at, past] of [['airport', 'central', '2026-11-06T23:30', false], ['airport', 'central', '2026-11-04T23:30', true],
  ['poonamallee_bypass', 'vadapalani', '2026-11-06T22:15', false], ['poonamallee_bypass', 'vadapalani', '2026-11-05T22:15', true]] as const) {
  const r = findRoutes(chennai, none, from, to, new Date(at))[0];
  const ok = !!r && pastLastTrain(chennai, r, new Date(at)) === past;
  console.log(`${ok ? '✓' : '✗'} Chennai: ${from} → ${to} at ${at}: ${past ? 'after' : 'before'} the last train`);
  if (!ok) failed++;
}
const fareIs = (fare: number) => (r: Route[]) => (r[0]?.fare === fare ? null : `expected ₹${fare}, got ₹${r[0]?.fare}`);
check('Pune: Line 3 not open before 4 Nov 2026', pune, 'maan', 'district_court', '2026-11-03',
  (r) => (r.length === 0 ? null : 'should have no route yet'));
check('Pune: Line 3 end to end, ₹62', pune, 'maan', 'district_court', '2026-11-04', fareIs(62));
check('Pune: Line 3 one stop, ₹12', pune, 'hinjawadi_ph1', 'wakad_chowk', '2026-11-04', fareIs(12));
check('Pune: Line 3 and Line 1 are separate tickets', pune, 'aundh', 'swargate', '2026-11-04',
  (r) => (r[0] && r[0].fare > 37 ? null : `expected two fares, got ₹${r[0]?.fare}`));
check('Pune: Line 2 keeps its own fares', pune, 'vanaz', 'ramwadi', '2026-11-04', (r) => (r[0] && r[0].fare <= 35 ? null : `got ₹${r[0]?.fare}`));

check('Chennai Phase I: Airport → Egmore', chennai, 'airport', 'egmore', '2026-10-10',
  (r) => (r.length ? null : 'expected a route'));
check('Chennai: Yellow not open before 11 Oct 2026', chennai, 'poonamallee_bypass', 'central', '2026-10-10',
  (r) => (r.length === 0 ? null : 'should have no route yet'));
check('Chennai: Yellow opens 11 Oct, change at Vadapalani', chennai, 'poonamallee_bypass', 'central', '2026-10-12',
  (r) => {
    if (!r.length) return 'expected a route';
    const y = rides(r[0])[0];
    if (y.kind !== 'ride' || y.lineId !== 'yellow') return 'first leg should be Yellow';
    if (y.towards !== 'vadapalani') return `Yellow should be signed to Vadapalani, got ${y.towards}`;
    return r[0].transfers.includes('vadapalani') ? null : 'expected change at Vadapalani';
  });
check('Chennai: trains pass Saligramam (not yet served)', chennai, 'saligramam', 'vadapalani', '2026-10-12',
  (r) => (r.length === 0 ? null : 'unserved station must not start a trip'));
check('Chennai: Red Line not routable in 2026', chennai, 'koyambedu', 'alandur', '2026-10-12',
  (r) => (r.length && !rides(r[0]).some((l) => l.kind === 'ride' && l.lineId === 'red') ? null : 'must use Green, not Red'));
check('Chennai: 24-min Blue headway spaces the trains', chennai, 'airport', 'central', '2026-10-10',
  (r) => {
    const d = r[0]?.legs[0]?.kind === 'ride' ? r[0].legs[0].departures ?? [] : [];
    const gap = d.length > 1 ? (d[1] - d[0]) / 60000 : 0;
    return gap === 24 && r[0].waitTime <= 24 ? null : `expected trains 24 min apart, got ${gap} (wait ${r[0]?.waitTime})`;
  },
  { closures: {}, headways: { blue: 24 }, alerts: [] });
check('Chennai: Guindy closed (skip) still rideable through', chennai, 'airport', 'saidapet', '2026-10-10',
  (r) => (r.length && visits(r[0]).includes('guindy') ? null : 'expected to ride through Guindy'),
  { closures: { guindy: { mode: 'skip' } }, headways: {}, alerts: [] });

check('Delhi: Samaypur Badli → Botanical Garden', delhi, 'samaypur_badli', 'botanical_garden', '2026-10-10',
  (r) => (r.length ? null : 'expected a route'));
check('Delhi: Pink ring closes Majlis Park → Maujpur via Burari', delhi, 'majlis_park', 'yamuna_vihar', '2026-10-10',
  (r) => (r.length && visits(r[0]).includes('burari') && !r[0].transfers.length ? null : 'expected direct Pink via Burari'));
check('Delhi: Magenta gap closed until Dec 2026', delhi, 'janakpuri_west', 'deepali_chowk', '2026-10-10',
  (r) => (r.length && !visits(r[0]).includes('keshopur') ? null : 'must not use the unfinished gap'));
check('Delhi: Rajiv Chowk closed (blocked) forces a detour', delhi, 'karol_bagh', 'mandi_house', '2026-10-10',
  (r) => (r.length && !visits(r[0]).includes('rajiv_chowk') ? null : 'route must avoid Rajiv Chowk'),
  { closures: { rajiv_chowk: { mode: 'blocked' } }, headways: {}, alerts: [] });

check('Bengaluru: Whitefield → Bommasandra', bengaluru, 'whitefield', 'bommasandra', '2026-10-10',
  (r) => (r.length ? null : 'expected a route'));
check('Bengaluru: Blue line not open yet', bengaluru, 'central_silk_board', 'krishnarajapura', '2026-10-10',
  (r) => (r.length && !rides(r[0]).some((l) => l.kind === 'ride' && l.lineId === 'blue') ? null : 'must not use Blue'));

console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
