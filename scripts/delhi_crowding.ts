/**
 * How full Delhi Metro trains usually are, stretch by stretch and hour by hour, from DMRC's own ridership.
 *
 *   npx tsx scripts/delhi_crowding.ts        writes src/cities/delhi.crowd.ts
 *
 * Inputs (scripts/data/delhi_ridership/, from scripts/delhi_ridership.py):
 * - hourly.json: each station's average entries per hour, weekdays and weekends apart (Sep 2024 – Feb 2025);
 * - od_flow_2023-04.csv: trips a month between every pair of stations (April 2023).
 * Every station's entries in an hour go to destinations in the shares of its April 2023 trips, and each
 * trip rides the route the app suggests first, reaching each stretch after its running time. Summed, that is
 * riders on every stretch in each direction for each hour; divided by the trains the timetable runs in that
 * hour and their capacity (cars × 290: DMRC's rating at 6 standing a square metre), it is the average load.
 *
 * Levels, by riders a car: 0 seats likely (under 40), 1 standing room (under 120), 2 crowded (under 220, about
 * 4 standing a square metre), 3 packed. An hour's average hides the busiest train in it, so read the level as typical, not a promise.
 * Stations opened after April 2023 have no trips from the flows: they are left out (the totals say how much).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../src/cities/index';
import { stationIndex } from '../src/core/official';
import { bestRoute, buildGraph } from '../src/core/routing';
import { isServed, todayISO } from '../src/core/network';
import { terminalDepartures, type DayType } from '../src/core/timetable';

const D = new URL('./data/delhi_ridership/', import.meta.url);
const hourly = JSON.parse(readFileSync(new URL('hourly.json', D), 'utf8'));
const odRows = readFileSync(new URL('od_flow_2023-04.csv', D), 'utf8').trim().split('\n').map((l) => l.split(','));

// codes the names do not match: interchange halves, spellings, Rapid Metro (checked by hand against the index sheet)
const MANUAL: Record<string, string> = {
  BYHM: 'raja_nahar_singh', CIPK: 'brigadier_hoshiyar_singh', LLQA: 'lal_qila', SVMB: 'moti_bagh', IIT: 'iit_delhi',
  SABR: 'sadar_bazaar_cantonment', 'Phase 2': 'dlf_phase_2', 'Phase 1': 'dlf_phase_1', RJNM: 'major_mohit_sharma',
  AVIT: 'anand_vihar', 'AVIT-7': 'anand_vihar', HCC: 'millennium_city_centre', SSTN: 'noida_sector_62', SFNN: 'noida_sector_59',
  SSON: 'noida_sector_61', SFTN: 'noida_sector_52', STFN: 'noida_sector_34', MVPE: 'mayur_vihar_ext', BCGN: 'botanical_garden',
  'KNR.': 'kirti_nagar', IT0: 'ito', 'MDHS-6': 'mandi_house', 'HKS-8': 'hauz_khas', 'INA-7': 'ina', 'LJPN-7': 'lajpat_nagar',
  MVPI: 'mayur_vihar_pocket_1', 'WC-7': 'welcome', DW9: 'dwarka',
};
// cars a train (DMRC's fleet as run in 2026; Rapid Metro 3, Noida Metro and the Grey Line 4)
const CARS: Record<string, number> = {
  red: 6, yellow: 8, blue: 8, blue_branch: 6, green: 6, green_branch: 6, violet: 6, pink: 6, pink_branch: 6, magenta: 6,
  grey: 4, airport: 6, rapid: 3, rapid_loop: 3, rapid_back: 3, aqua: 4,
};
// riders a car (a DMRC car seats about 50 and is rated for 290 at 6 standing a square metre): under SEATS most find
// a seat, under STANDING there is room to stand, under CROWDED it is about 4 standing a square metre, above it packed
const SEATS = 40, STANDING = 120, CROWDED = 220;
// trains in the busiest quarter of an hour carry about this much more than the hour's average (riders bunch)
const PEAK_IN_HOUR = 1.3;
const HOURS = Array.from({ length: 19 }, (_, i) => i + 5); // 05:00 to 23:00

const city = await CITIES.find((c) => c.id === 'delhi')!.load();
const find = stationIndex(city);
const idOf = (code: string): string | undefined => {
  const c = code.trim();
  if (MANUAL[c]) return MANUAL[c];
  const nm = hourly.names[c] ?? c;
  return find(nm) ?? find(nm.replace(/\s*\(.*\)/, '')) ?? find(c);
};

// destination shares per origin station (ids), from the April 2023 flows
const head = odRows[0].slice(1).map(idOf);
const share = new Map<string, Map<string, number>>();
for (const r of odRows.slice(1)) {
  const o = idOf(r[0]);
  if (!o) continue;
  const m = share.get(o) ?? new Map<string, number>();
  r.slice(1).forEach((v, j) => { const d = head[j], n = Number(v) || 0; if (d && d !== o && n > 0) m.set(d, (m.get(d) ?? 0) + n); });
  share.set(o, m);
}
for (const m of share.values()) { const s = [...m.values()].reduce((a, b) => a + b, 0); for (const [k, v] of m) m.set(k, v / s); }

// routes: one graph, every pair
const when = new Date(`${todayISO()}T12:00:00+05:30`);
while (when.getDay() === 0 || when.getDay() === 6) when.setDate(when.getDate() + 1);
const unserved: Record<string, { mode: 'skip' }> = {};
for (const id of Object.keys(city.stations)) if (!isServed(city, id)) unserved[id] = { mode: 'skip' };
const g = buildGraph(city, { closures: unserved, headways: {}, alerts: [] }, todayISO(when));
const segT = new Map<string, number>();
for (const s of city.segments) { segT.set(`${s.from}|${s.to}`, s.time); segT.set(`${s.to}|${s.from}`, s.time); }
type Hop = { key: string; at: number }; // directional stretch `${line}:${a}>${b}`, minutes after leaving the origin
const paths = new Map<string, Hop[]>();
let routed = 0;
for (const [o, m] of share) for (const d of m.keys()) {
  const r = bestRoute(g, o, d, when);
  if (!r) continue;
  const hops: Hop[] = [];
  let t = 0;
  for (const leg of r.legs) {
    if (leg.kind === 'transfer') { t += leg.time; continue; }
    for (let i = 0; i + 1 < leg.stations.length; i++) {
      const a = leg.stations[i], b = leg.stations[i + 1];
      hops.push({ key: `${leg.lineId}:${a}>${b}`, at: t });
      t += segT.get(`${a}|${b}`) ?? 2;
    }
  }
  paths.set(`${o}|${d}`, hops);
  routed++;
}

// riders on each stretch per hour
const entriesOf = (dk: string) => {
  const e = new Map<string, number[]>();
  for (const [code, v] of Object.entries(hourly.days[dk] as Record<string, { entry: number[] }>)) {
    const id = idOf(code);
    if (!id) continue;
    const a = e.get(id) ?? new Array(24).fill(0);
    v.entry.forEach((x, h) => { a[h] += x; });
    e.set(id, a);
  }
  return e;
};
const lineDir = (key: string) => {
  const [line, ab] = key.split(':'); const [a, b] = ab.split('>');
  const l = city.lines.find((x) => x.id === line)!;
  const ia = l.stations.indexOf(a), ib = l.stations.indexOf(b);
  return { l, dir: (ib > ia ? 'up' : 'down') as 'up' | 'down' };
};
const result: Record<string, Record<string, string>> = {};
const summary: string[] = [];
for (const [dk, day] of [['weekday', 'weekday'], ['weekend', 'sunday']] as [string, DayType][]) {
  const ent = entriesOf(dk);
  let total = 0, assigned = 0;
  const load = new Map<string, number[]>();
  for (const [o, e] of ent) {
    const m = share.get(o);
    total += e.reduce((a, b) => a + b, 0);
    if (!m) continue;
    for (const [d, p] of m) {
      const hops = paths.get(`${o}|${d}`);
      if (!hops) continue;
      e.forEach((n, h) => {
        if (!n) return;
        const trips = n * p;
        assigned += trips;
        for (const hp of hops) {
          // leaving within the hour (on average its middle), on this stretch `at` minutes later
          const t = h + 0.5 + hp.at / 60, b = Math.floor(t) % 24;
          const a = load.get(hp.key) ?? new Array(24).fill(0);
          a[b] += trips;
          load.set(hp.key, a);
        }
      });
    }
  }
  const trainsCache = new Map<string, number[]>();
  const trainsPerHour = (line: string, dir: 'up' | 'down', l: typeof city.lines[number]) => {
    const k = `${line}|${dir}`;
    if (!trainsCache.has(k)) {
      const n = new Array(24).fill(0);
      for (const t of terminalDepartures(l, dir, day).times) n[Math.floor(t / 60) % 24]++;
      trainsCache.set(k, n);
    }
    return trainsCache.get(k)!;
  };
  const out: Record<string, string> = {};
  const peaks: [number, string, number][] = [];
  for (const [key, a] of load) {
    const { l, dir } = lineDir(key);
    const cars = CARS[l.id] ?? 6;
    const tph = trainsPerHour(l.id, dir, l);
    out[key] = HOURS.map((h) => {
      // riders who boarded late in an hour ride trains of the hour before too, and the first and last hours of
      // service have few trains but trains of the next or previous hour carry part of their riders: never divide
      // by fewer trains than the neighbouring hours run (half of the next one's)
      const perCar = (a[h] / Math.max(1, tph[h], tph[(h + 23) % 24], tph[(h + 1) % 24] / 2) / cars) * PEAK_IN_HOUR;
      peaks.push([perCar, key, h]);
      return perCar < SEATS ? '0' : perCar < STANDING ? '1' : perCar < CROWDED ? '2' : '3';
    }).join('');
  }
  result[dk] = out;
  peaks.sort((x, y) => y[0] - x[0]);
  summary.push(`${dk}: ${Math.round(assigned).toLocaleString()} of ${Math.round(total).toLocaleString()} daily entries assigned (${Math.round((100 * assigned) / total)}%); busiest: ` +
    peaks.filter((x) => x[2] >= 7 && x[2] <= 21).slice(0, 8).map(([lf, k, h]) => `${k} ${h}:00 ${Math.round(lf)}/car`).join(', '));
}

const body = `// Generated by scripts/delhi_crowding.ts from DMRC's hourly station entries (${hourly.months[0]} – ${hourly.months[hourly.months.length - 1]})
// and its April 2023 origin–destination flows. Do not edit by hand.
import type { CrowdTable } from '../core/crowd';

export const DELHI_CROWD: CrowdTable = {
  source: ${JSON.stringify(`DMRC hourly entries ${hourly.months[0].replace('_', ' ')} – ${hourly.months[hourly.months.length - 1].replace('_', ' ')} and origin–destination flows April 2023 (Delhi transport stack)`)},
  firstHour: ${HOURS[0]},
  weekday: ${JSON.stringify(result.weekday)},
  weekend: ${JSON.stringify(result.weekend)},
};
`;
writeFileSync(new URL('../src/cities/delhi.crowd.ts', import.meta.url), body);
console.log(`${routed} station pairs routed; ${Object.keys(result.weekday).length} stretches`);
console.log(summary.join('\n'));
