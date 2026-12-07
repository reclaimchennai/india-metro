/*
 * Checks for riding along (src/core/motion.ts, src/core/ride.ts). Run: npx tsx scripts/ride_check.ts [city ...]
 *
 * 1. The motion detector on a made-up accelerometer (src/core/ridesim.ts).
 * 2. The ride tracker on set cases: a hold in the tunnel, a missed stand, no sensor, GPS, a tap.
 * 3. Every open line of every city end to end, and trips with changes, ridden many times by trains
 *    that keep time badly, stand at signals, and whose stops the sensor sometimes misses; counted
 *    against the same rides followed by the clock alone.
 *
 * All of it is simulated. It shows the logic holds for every network in the app; it does not show
 * that a real phone on a real train gives the events assumed here. That needs recorded rides
 * (scripts/ride_eval.ts).
 */
import type { City, ServiceState } from '../src/core/types';
import { CITIES } from '../src/cities';
import { findRoutes } from '../src/core/routing';
import { edgeStatus, isServed } from '../src/core/network';
import { MotionDetector, type MotionChange, type MotionState } from '../src/core/motion';
import { synth, rng, type SimSpan } from '../src/core/ridesim';
import { RideTracker, planRide, type RideLegPlan, type RideAlert } from '../src/core/ride';

let failed = 0;
let dbg = 0;
const ok = (pass: boolean, name: string, detail = '') => {
  console.log(`${pass ? '✓' : '✗'} ${name}${detail ? `\n    ${detail}` : ''}`);
  if (!pass) failed++;
};

// ── 1. the detector ─────────────────────────────────────────────────────────────────────────────
{
  const spans: SimSpan[] = [
    { kind: 'still', dur: 20 }, { kind: 'ride', dur: 90 }, { kind: 'still', dur: 25 }, { kind: 'ride', dur: 60 },
    { kind: 'still', dur: 30 }, { kind: 'walk', dur: 20 }, { kind: 'still', dur: 15 }, { kind: 'ride', dur: 100 }, { kind: 'still', dur: 20 },
  ];
  const want: [number, MotionState][] = [];
  let at = 0;
  for (const s of spans) { want.push([at, s.kind === 'ride' ? 'riding' : s.kind === 'walk' ? 'walking' : 'still']); at += s.dur; }
  const det = new MotionDetector();
  const got: MotionChange[] = [];
  for (const smp of synth(spans, 7)) for (const st of det.push(smp)) if (st.change) got.push(st.change);
  const lags = got.map((c, i) => (want[i] && want[i][1] === c.to ? c.t / 1000 - want[i][0] : NaN));
  ok(got.length === want.length && lags.every((l) => Math.abs(l) <= 8), 'detector: made-up ride, walk and stands are told apart, each within 8 s',
    `changes ${got.map((c) => `${c.to}@${(c.t / 1000).toFixed(1)}`).join(' ')}\n    late by (s): ${lags.map((l) => l.toFixed(1)).join(' ')}`);

  // a phone lying on a table never rides or walks
  const flat = new MotionDetector();
  const states = new Set<MotionState>();
  for (const smp of synth([{ kind: 'still', dur: 300 }], 3)) for (const st of flat.push(smp)) states.add(st.state);
  ok(!states.has('riding') && !states.has('walking'), 'detector: five minutes standing still stays still');

  // the page hidden for half a minute: the detector says it no longer knows, then recovers
  const gap = new MotionDetector();
  const seen: string[] = [];
  for (const smp of synth([{ kind: 'ride', dur: 40 }], 5)) for (const st of gap.push(smp)) if (st.change) seen.push(st.change.to);
  for (const smp of synth([{ kind: 'still', dur: 20 }], 6, 70000)) for (const st of gap.push(smp)) if (st.change) seen.push(st.change.to);
  ok(seen.join(' ') === 'still riding unknown still', 'detector: a gap in the samples is "unknown", not a stand', seen.join(' '));
}

// ── 2. the tracker, set cases ───────────────────────────────────────────────────────────────────
const leg = (n: number, run = 90, line = 'blue'): RideLegPlan => ({
  line, towards: `${line}${n - 1}`, stops: Array.from({ length: n }, (_, i) => `${line}${i}`), run: Array(n - 1).fill(run),
  geo: Array.from({ length: n }, (_, i) => [13 + i * 0.01, 80] as [number, number]), walk: 0,
});
/** Drive a tracker second by second through sensor changes (times in seconds). */
const drive = (tr: RideTracker, changes: [number, MotionState][], until: number, blind = false, each?: (t: number) => void) => {
  let state: MotionState = 'still', i = 0;
  const alerts: RideAlert[] = [];
  for (let s = 0; s <= until; s++) {
    while (i < changes.length && changes[i][0] <= s) {
      const to = changes[i][1];
      if (!blind) tr.motion({ t: changes[i][0] * 1000, from: state, to });
      state = to; i++;
    }
    tr.tick(s * 1000, blind ? null : state);
    each?.(s);
    alerts.push(...tr.takeAlerts());
  }
  return alerts;
};
{
  // five stops, 90 s hops, 25 s stands, the train leaving after 30 s
  const plain: [number, MotionState][] = [];
  let t = 30;
  for (let i = 0; i < 4; i++) { plain.push([t, 'riding']); t += 90; plain.push([t, 'still']); t += 25; }
  let tr = new RideTracker([leg(5)], 0);
  const where: string[] = [];
  let alerts = drive(tr, plain, 500, false, (s) => { if ((s - 30) % 115 === 100) where.push(tr.view(s * 1000).at); });
  ok(where.join(' ') === 'blue1 blue2 blue3 blue4' && tr.phase === 'done', 'tracker: a plain ride is followed stop by stop', where.join(' '));
  const soon = alerts.find((a) => a.kind === 'soon'), now = alerts.find((a) => a.kind === 'now');
  ok(!!soon && soon.t === 375000 && !!now && now.t >= 375000 + 60000 && now.t <= 465000,
    'tracker: "next stop is yours" as the train leaves the stop before, "get off" as it runs in',
    `soon at ${soon ? soon.t / 1000 : '—'} s (train leaves the stop before at 375), now at ${now ? now.t / 1000 : '—'} s (arrives 465)`);

  // a hold 30 s into the first hop, 40 s long
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding'], [60, 'still'], [100, 'riding'], [160, 'still']], 165);
  ok(tr.at === 1 && tr.phase === 'dwell', 'tracker: a stand a third of the way along is a hold, the next one is the station', `at ${tr.at}, ${tr.phase}`);
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding'], [60, 'still']], 80);
  ok(tr.at === 0 && tr.phase === 'held', 'tracker: during the hold it still shows the stop before', `at ${tr.at}, ${tr.phase}`);

  // the stand at the second stop is not seen at all
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding'], [235, 'still']], 240);
  ok(tr.at === 2 && tr.phase === 'dwell', 'tracker: a missed stand is made up from the time on the move', `at ${tr.at}, ${tr.phase}`);
  // …and before the next stand comes, the screen has already moved on
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding']], 200);
  ok(tr.at === 1 && tr.phase === 'run', 'tracker: still moving long after a stop was due: it shows the hop after', `at ${tr.at}, ${tr.phase}`);

  // no sensor: the rider says the train has left, the clock does the rest, and says so
  tr = new RideTracker([leg(5)], 0);
  tr.setAt(30000, 0, true);
  alerts = drive(tr, [], 500, true);
  ok(tr.phase === 'done' && alerts.length === 2, 'tracker: with no sensor the clock carries the ride to the end', `${tr.phase}, ${alerts.length} alerts`);
  tr = new RideTracker([leg(5)], 0);
  tr.setAt(30000, 0, true);
  drive(tr, [], 200, true);
  ok(tr.view(200000).confidence === 'low' && tr.at === 1, 'tracker: …and shows it as a guess', `${tr.view(200000).confidence}, at ${tr.at}`);

  // GPS beside the fourth stop while the plan thinks the second
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding'], [120, 'still']], 125);
  tr.fix(126000, 13.03, 80.0002, 20, 'still');
  ok(tr.at === 3 && tr.source === 'gps', 'tracker: a good GPS fix beside a station ahead settles it', `at ${tr.at}, ${tr.source}`);
  tr.fix(127000, 13.04, 80, 400, 'still');
  ok(tr.at === 3, 'tracker: a poor fix (400 m) moves nothing');

  // the rider's tap
  tr = new RideTracker([leg(5)], 0);
  drive(tr, [[30, 'riding'], [120, 'still']], 125);
  tr.setAt(126000, 2, false);
  ok(tr.at === 2 && tr.source === 'rider' && tr.view(126000).confidence === 'high', 'tracker: the rider can put it right');

  // a change: off the first train, an escalator that shakes for 20 s, a walk, a wait, the second train
  tr = new RideTracker([leg(2), { ...leg(3, 90, 'green'), walk: 180 }], 0);
  drive(tr, [[30, 'riding'], [120, 'still'], [124, 'walking'], [135, 'riding'], [155, 'walking'], [260, 'still'], [400, 'riding'], [490, 'still']], 495);
  ok(tr.leg === 1 && tr.at === 1 && tr.phase === 'dwell', 'tracker: an escalator on the way does not start the second train', `leg ${tr.leg}, at ${tr.at}, ${tr.phase}`);
}

// ── 3. every city ───────────────────────────────────────────────────────────────────────────────
const NONE: ServiceState = { closures: {}, headways: {}, alerts: [] };
const WHEN = new Date('2026-12-07T10:00:00');
const RIDES = 10;
/** How hard the simulated rides are: the share of hops with a stand at a signal, and of station stands the sensor does not see. */
const HOLDS = +(process.env.HOLDS ?? 0.08), MISSED = +(process.env.MISSED ?? 0.05);

interface Truth { leg: number; stop: number; arrive: number; depart: number; seen?: boolean }
interface Tally { tookBack: number; unseen: number; unseenRight: number; behind: number; ahead: number; arrivals: number; right: number; late: number[]; nowOk: number; nowEarly: number; nowLate: number; soonOk: number; soonBad: number; legs: number }
const tally = (): Tally => ({ tookBack: 0, unseen: 0, unseenRight: 0, behind: 0, ahead: 0, arrivals: 0, right: 0, late: [], nowOk: 0, nowEarly: 0, nowLate: 0, soonOk: 0, soonBad: 0, legs: 0 });

/** One ride of `legs` by a train that keeps its own time; what a sensor would report; scored for both trackers. */
const rideOnce = (legs: RideLegPlan[], seed: number, fused: Tally, clock: Tally) => {
  const r = rng(seed), u = (a: number, b: number) => a + r() * (b - a);
  const pace = u(0.8, 1.3);                       // this ride's trains against the plan
  const truth: Truth[] = [];
  const changes: [number, MotionState][] = [];   // what the sensor sees (seconds)
  const boards: number[] = [];                    // true departure from each leg's first stop
  let t = u(20, 120);
  legs.forEach((L, li) => {
    if (li > 0) {
      const walk = L.walk * u(0.7, 1.4);
      changes.push([t + 3, 'walking']);
      if (r() < 0.5) { changes.push([t + 15, 'riding']); changes.push([t + 35, 'walking']); }   // an escalator on the way
      changes.push([t + Math.max(45, walk), 'still']);
      t += Math.max(45, walk) + u(20, 240);
    }
    boards.push(t);
    truth.push({ leg: li, stop: 0, arrive: t - 20, depart: t });
    let seen = true;                              // was the last stand seen (so the pulling away is a change)?
    changes.push([t + u(1, 4), 'riding']);
    for (let i = 1; i < L.stops.length; i++) {
      const run = L.run[i - 1] * pace * (1 + (r() - 0.5) * 0.25);
      if (r() < HOLDS) {                           // a stand at a signal, part of the way along
        const f = u(0.2, 0.75), hold = u(10, 45);
        if (seen) { changes.push([t + run * f, 'still']); changes.push([t + run * f + hold + u(1, 4), 'riding']); }
        t += hold + 8;
      }
      t += run;
      const lastStop = i === L.stops.length - 1;
      const dwell = u(18, 40);
      seen = lastStop || r() >= MISSED;
      truth.push({ leg: li, stop: i, arrive: t, depart: t + dwell, seen });             // one stand in twenty is not seen at all
      if (seen) { changes.push([t - u(0, 3), 'still']); if (!lastStop) changes.push([t + dwell + u(1, 4), 'riding']); }
      t += dwell;
    }
    t -= 10;                                      // the rider is off before the doors close
  });
  changes.sort((a, b) => a[0] - b[0]);
  const end = Math.ceil(t + 60);

  const base = legs.map((_, i) => legs.slice(0, i).reduce((n, L) => n + L.stops.length, 0));
  const total = legs.reduce((n, L) => n + L.stops.length, 0);
  const run = (blind: boolean, out: Tally) => {
    const tr = new RideTracker(legs, 0);
    const g: number[] = [];
    const alerts: RideAlert[] = [];
    let state: MotionState = 'still', ci = 0, bi = 0;
    for (let s = 0; s <= end; s++) {
      if (blind) {
        // the clock alone, given the best start it could have: told the moment each train leaves
        while (bi < boards.length && boards[bi] <= s) { if (tr.leg === bi) tr.setAt(boards[bi] * 1000, 0, true); bi++; }
      } else {
        while (ci < changes.length && changes[ci][0] <= s) { tr.motion({ t: changes[ci][0] * 1000, from: state, to: changes[ci][1] }); state = changes[ci][1]; ci++; }
      }
      tr.tick(s * 1000, blind ? null : state);
      alerts.push(...tr.takeAlerts());
      g.push(tr.phase === 'done' ? total : base[tr.leg] + tr.at);
    }
    for (const tu of truth) {
      if (tu.stop === 0) continue;
      const lastStop = tu.stop === legs[tu.leg].stops.length - 1;
      const need = lastStop ? (tu.leg === legs.length - 1 ? total : base[tu.leg + 1]) : base[tu.leg] + tu.stop;
      if (!tu.seen) { out.unseen++; if (g[Math.min(end, Math.round(tu.arrive + 6))] === need) out.unseenRight++; out.late.push((g.findIndex((x) => x >= need) + 1 || 1000) - 1 - tu.arrive); continue; }
      out.arrivals++;
      const shown = g[Math.min(end, Math.round(tu.arrive + 6))];
      if (process.env.DEBUG === 'AHEAD' && !blind && shown > need && dbg++ < 3) console.log('AHEAD', JSON.stringify({ seed, pace: +pace.toFixed(2), tu, need, shown, run: legs[tu.leg].run, truth: truth.map((x) => [x.leg, x.stop, Math.round(x.arrive), Math.round(x.depart)]), changes: changes.map((c) => [Math.round(c[0]), c[1]]), g: g.map((x, i) => (i && g[i - 1] !== x ? `${i}:${x}` : '')).filter(Boolean) }));
      if (shown === need) out.right++; else if (shown < need) out.behind++; else out.ahead++;
      const first = g.findIndex((x) => x >= need);
      out.late.push(first < 0 ? 999 : first - tu.arrive);
    }
    legs.forEach((L, li) => {
      out.legs++;
      const lastT = truth.find((x) => x.leg === li && x.stop === L.stops.length - 1)!;
      const prev = truth.find((x) => x.leg === li && x.stop === L.stops.length - 2)!;
      // the last alert of each kind counts: one given too early and taken back ("not yet") is counted apart
      const mine = alerts.filter((a) => a.station === L.stops[L.stops.length - 1] && a.change === li < legs.length - 1);
      const now = mine.filter((a) => a.kind === 'now').pop(), soon = mine.filter((a) => a.kind === 'soon').pop();
      if (mine.some((a) => a.kind === 'notyet')) out.tookBack++;
      // "get off": right from the train leaving the stop before until ten seconds after it stands at the stop
      const show = (why: string) => { if (process.env.DEBUG === why && !blind && dbg++ < 4) console.log(why, JSON.stringify({ seed, li, pace: +pace.toFixed(2), now: now && now.t / 1000, soon: soon && soon.t / 1000, run: L.run, truth: truth.filter((x) => x.leg === li).map((x) => [x.stop, Math.round(x.arrive), Math.round(x.depart), x.seen ? 1 : 0]), changes: changes.map((c) => [Math.round(c[0]), c[1][0]]).filter((c) => c[0] > truth.find((x) => x.leg === li)!.arrive - 30 && c[0] < lastT.depart + 60), g: g.map((x, i) => (i && g[i - 1] !== x ? `${i}:${x - base[li]}` : '')).filter(Boolean) })); };
      if (!now || now.t / 1000 > lastT.arrive + 10) { out.nowLate++; show('LATE'); }
      else if (now.t / 1000 < prev.depart) { out.nowEarly++; show('EARLY'); }
      else out.nowOk++;
      // "next stop is yours": right from standing at the stop before until arriving
      if (soon && soon.t / 1000 >= prev.arrive - 20 && soon.t / 1000 <= lastT.arrive) out.soonOk++; else out.soonBad++;
    });
  };
  run(false, fused);
  run(true, clock);
};

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '—');
const q = (xs: number[], f: number) => { const s = xs.map(Math.abs).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : 0; };

const only = process.argv.slice(2);
const allF = tally(), allC = tally();
let trips = 0, cities = 0;
const noRoute: string[] = [];
console.log(`\nEvery city, simulated: a stand at a signal on ${HOLDS * 100} hops in 100, ${MISSED * 100} station stands in 100 not seen, trains 20% faster to 30% slower than planned`);
console.log('city            trips  stops   sensor+plan         clock alone         "get off" in time     late by (s), median / 9 in 10');
for (const meta of CITIES) {
  if (only.length && !only.includes(meta.id)) continue;
  const city: City = await meta.load();
  const today = '2026-12-07';
  const pairs: [string, string][] = [];
  const served = new Set<string>();
  for (const line of city.lines) {
    // each stretch of the line that is open today, end to end and back
    let from = -1;
    for (let i = 0; i <= line.stations.length - 1; i++) {
      const open = i < line.stations.length - 1 && edgeStatus(line, i, today).status === 'open';
      if (open && from < 0) from = i;
      if (!open && from >= 0) {
        const a = line.stations[from], b = line.stations[i];
        if (a !== b) pairs.push([a, b], [b, a]);
        for (let k = from; k <= i; k++) served.add(line.stations[k]);
        from = -1;
      }
    }
  }
  const ends = pairs.length, list = [...served].filter((id) => isServed(city, id, today));
  const r = rng(list.length * 7919 + 13);
  for (let i = 0; i < 25 && list.length > 2; i++) pairs.push([list[Math.floor(r() * list.length)], list[Math.floor(r() * list.length)]]);
  const f = tally(), c = tally();
  let n = 0;
  for (const [i, [a, b]] of pairs.entries()) {
    if (a === b) continue;
    const route = findRoutes(city, NONE, a, b, WHEN)[0];
    if (!route) { if (i < ends) noRoute.push(`${city.id}:${a}→${b}`); continue; }
    const legs = planRide(city, route).map((L) => ({ ...L, departs: undefined }));
    if (!legs.length) continue;
    n++;
    for (let k = 0; k < RIDES; k++) rideOnce(legs, n * 1000 + k, f, c);
  }
  if (!n) continue;
  cities++; trips += n;
  for (const [to, from] of [[allF, f], [allC, c]] as const) {
    to.arrivals += from.arrivals; to.right += from.right; to.behind += from.behind; to.unseen += from.unseen; to.tookBack += from.tookBack; to.unseenRight += from.unseenRight; to.ahead += from.ahead; to.late.push(...from.late); to.legs += from.legs;
    to.nowOk += from.nowOk; to.nowEarly += from.nowEarly; to.nowLate += from.nowLate; to.soonOk += from.soonOk; to.soonBad += from.soonBad;
  }
  console.log(`${city.id.padEnd(15)} ${String(n).padStart(5)} ${String(f.arrivals).padStart(6)}   ${pct(f.right, f.arrivals).padEnd(19)} ${pct(c.right, c.arrivals).padEnd(19)} ${`${pct(f.nowOk, f.legs)} / ${pct(c.nowOk, c.legs)}`.padEnd(21)} ${q(f.late, 0.5).toFixed(0)} / ${q(f.late, 0.9).toFixed(0)}   against ${q(c.late, 0.5).toFixed(0)} / ${q(c.late, 0.9).toFixed(0)}`);
}
console.log(`\n${cities} cities, ${trips} trips × ${RIDES} rides, ${allF.arrivals} arrivals at stations, ${allF.legs} trains ridden`);
console.log(`station right 6 s after arriving, where the sensor saw the stand (${allF.arrivals}):   sensor+plan ${pct(allF.right, allF.arrivals)}   clock alone ${pct(allC.right, allC.arrivals)}`);
console.log(`…and where it did not (${allF.unseen}):   sensor+plan ${pct(allF.unseenRight, allF.unseen)}   clock alone ${pct(allC.unseenRight, allC.unseen)}`);
console.log(`when wrong, behind / ahead:   sensor+plan ${allF.behind} / ${allF.ahead}   clock alone ${allC.behind} / ${allC.ahead}`);
console.log(`"get off" in time / too early / too late or never:   sensor+plan ${allF.nowOk} / ${allF.nowEarly} / ${allF.nowLate}   clock alone ${allC.nowOk} / ${allC.nowEarly} / ${allC.nowLate}`);
console.log(`trains on which an alert came too early and was taken back ("not yet"):   sensor+plan ${allF.tookBack} of ${allF.legs}`);
console.log(`"next stop is yours" in its window / not:   sensor+plan ${allF.soonOk} / ${allF.soonBad}   clock alone ${allC.soonOk} / ${allC.soonBad}`);
console.log(`seconds late or early showing an arrival, median / 9 in 10:   sensor+plan ${q(allF.late, 0.5).toFixed(0)} / ${q(allF.late, 0.9).toFixed(0)}   clock alone ${q(allC.late, 0.5).toFixed(0)} / ${q(allC.late, 0.9).toFixed(0)}`);
if (!only.length) {
  ok(cities === 18 && !noRoute.length, 'all 18 cities with a metro running are ridden, every open stretch of every line end to end', `${cities} cities${noRoute.length ? `; no route: ${noRoute.join(' ')}` : ''}`);
  ok(allF.right / allF.arrivals >= 0.96, 'with the sensor, the station shown is right at 96 in 100 arrivals or more', pct(allF.right, allF.arrivals));
  ok(allF.nowOk / allF.legs >= 0.97 && allF.nowEarly / allF.legs <= 0.03 && allF.nowLate / allF.legs <= 0.005,
    '"get off" comes in time on 97 in 100 trains or more, too early on no more than 3 in 100, too late on no more than 1 in 200',
    `${pct(allF.nowOk, allF.legs)} in time, ${pct(allF.nowEarly, allF.legs)} early, ${pct(allF.nowLate, allF.legs)} late or never`);
  ok(allF.right / allF.arrivals > allC.right / allC.arrivals + 0.2, 'the sensor beats the clock alone by a wide margin');
}

console.log(failed ? `\n${failed} FAILED` : '\nall ride-along checks pass');
process.exit(failed ? 1 : 0);
