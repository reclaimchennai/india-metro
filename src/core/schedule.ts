/**
 * The clock times of a planned trip, stop by stop, and where its train is by the timetable alone.
 *
 * Each ride leg starts at the train the plan catches (`RideLeg.departures[0]`); every hop after it
 * is timed as Ride along times it (src/core/ride.ts: each hop from its length, stretched over the
 * leg to the app's own minutes) with a standard stand at each station. A leg the plan has no
 * departure for (the same train running on) starts where the leg before it ends.
 *
 * Progress is the clock against those times: stops already left are behind; the stop the train
 * stands at is "at"; the one it is running to is "next", and "near" in its last half minute. The
 * boarding stop of a leg only lights up once its train is two minutes away, so a long wait or a
 * walk between lines does not blink. Once riders send recorded rides (scripts/ride_eval.ts), the
 * hop times here are what they tune.
 *
 * Pure: no DOM; time is whatever the caller passes (epoch ms).
 */
import type { City, Route } from './types';
import { DWELL, hopSeconds } from './ride';

export interface StopTime {
  id: string;
  /** Epoch ms the train comes to a stand here (for the boarding stop: a stand before it leaves). */
  arr: number;
  /** Epoch ms it leaves (the last stop of a leg: when it stands, `arr`). */
  dep: number;
}

export interface LegTimes {
  /** Index of the ride leg in `route.legs`. */
  leg: number;
  line: string;
  stops: StopTime[];
}

export type StopState = 'passed' | 'at' | 'next' | 'near';

/** How soon a stop starts to blink fast, and how soon a leg's boarding stop starts to blink at all (ms). */
export const NEAR_MS = 30_000;
export const BOARD_SOON_MS = 120_000;

export const tripTimes = (city: City, route: Route): LegTimes[] => {
  const km = new Map<string, number>();
  for (const s of city.segments) { km.set(`${s.from}|${s.to}`, s.distance); km.set(`${s.to}|${s.from}`, s.distance); }
  const out: LegTimes[] = [];
  let prevEnd: number | undefined;
  route.legs.forEach((leg, li) => {
    if (leg.kind !== 'ride') return;
    let run = leg.stations.slice(1).map((b, i) => hopSeconds(km.get(`${leg.stations[i]}|${b}`) ?? 1.2, leg.lineId));
    if (run.length >= 4) {
      const f = (leg.time * 60 - run.length * DWELL) / run.reduce((a, b) => a + b, 0);
      if (f > 0.7 && f < 1.5) run = run.map((x) => x * f);
    }
    const start = leg.departures?.[0] ?? prevEnd;
    if (start === undefined) return;
    const stops: StopTime[] = [{ id: leg.stations[0], arr: start - DWELL * 1000, dep: start }];
    let t = start;
    run.forEach((s, k) => {
      const arr = t + Math.round(s) * 1000;
      const last = k === run.length - 1;
      stops.push({ id: leg.stations[k + 1], arr, dep: last ? arr : arr + DWELL * 1000 });
      t = last ? arr : arr + DWELL * 1000;
    });
    prevEnd = t;
    out.push({ leg: li, line: leg.lineId, stops });
  });
  return out;
};

/** When the trip ends (epoch ms), or undefined if it has no times. */
export const tripEnd = (legs: LegTimes[]): number | undefined => {
  const l = legs[legs.length - 1];
  return l ? l.stops[l.stops.length - 1].arr : undefined;
};

/**
 * Where the train is at `now`, as a state per stop, keyed `${leg}:${k}` (k = index in that leg's
 * stops). Empty before the first train is due and after the trip is over.
 */
export const stopStates = (legs: LegTimes[], now: number): Map<string, StopState> => {
  const m = new Map<string, StopState>();
  const end = tripEnd(legs);
  if (end === undefined || now > end + 60_000) return m;
  let found = false;
  for (const l of legs) {
    l.stops.forEach((s, k) => {
      const key = `${l.leg}:${k}`;
      const last = k === l.stops.length - 1;
      if (found) return;
      if (now >= s.dep && !(last && now < s.arr + 60_000)) { m.set(key, 'passed'); return; }
      found = true;
      if (now >= s.arr) { m.set(key, 'at'); return; }
      const eta = s.arr - now;
      // a leg's first stop lights up only as its train comes in (not through a wait or a walk)
      if (k === 0 && eta > BOARD_SOON_MS) return;
      m.set(key, eta <= NEAR_MS ? 'near' : 'next');
    });
  }
  return m;
};

/** True while the trip is under way by the clock: from its first train leaving until a minute after it ends. */
export const underway = (legs: LegTimes[], now: number): boolean => {
  const first = legs[0]?.stops[0]?.dep, end = tripEnd(legs);
  return first !== undefined && end !== undefined && now >= first && now <= end + 60_000;
};
