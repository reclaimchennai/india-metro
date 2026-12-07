import type { City, DaySchedule, LineDef, ServiceState } from './types';
import { edgeStatus, todayISO } from './network';

/**
 * Train departures at any station, from the line's timetable:
 * - exact departure lists from the terminals, where the operator publishes them;
 * - otherwise official headway bands between the first and last train;
 * - otherwise the line's peak/off-peak headway (marked approximate).
 * Departures at a station are terminal departures plus the running time to it.
 * Times are minutes after the service day's midnight (may run past 24:00).
 */

export type DayType = 'weekday' | 'saturday' | 'sunday';
export const dayType = (d: Date): DayType => (d.getDay() === 0 ? 'sunday' : d.getDay() === 6 ? 'saturday' : 'weekday');

export const hm = (s: string): number => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

const PEAK: [number, number][] = [[8 * 60, 11 * 60], [17 * 60, 20 * 60]];

/** The schedule for a day type, with Saturday/Sunday falling back to weekday. */
export const scheduleFor = (line: LineDef, day: DayType): DaySchedule | undefined => {
  const tt = line.timetable;
  if (!tt) return undefined;
  return tt[day] ?? (day === 'sunday' ? tt.saturday : undefined) ?? tt.weekday;
};

/** First and last train on a date: that date's special timings, else that day's own timetable (either end), else the line's. */
export const serviceHours = (line: LineDef, date = todayISO()): { first: string; last: string } => {
  const sp = line.specialDays?.[date];
  if (sp) return { first: sp.first ?? line.service.first, last: sp.last ?? line.service.last };
  const s = scheduleFor(line, dayType(new Date(`${date}T12:00:00`)));
  // times after midnight belong to the evening before
  const late = (t: string) => (hm(t) < 4 * 60 ? hm(t) + 24 * 60 : hm(t));
  const firsts = [s?.first?.up, s?.first?.down, s?.departures?.up?.[0], s?.departures?.down?.[0]].filter((t): t is string => !!t);
  const lasts = [s?.last?.up, s?.last?.down, s?.departures?.up?.slice(-1)[0], s?.departures?.down?.slice(-1)[0]].filter((t): t is string => !!t);
  return {
    first: firsts.length ? firsts.reduce((a, b) => (late(b) < late(a) ? b : a)) : line.service.first,
    last: lasts.length ? lasts.reduce((a, b) => (late(b) > late(a) ? b : a)) : line.service.last,
  };
};

export const terminalDepartures = (line: LineDef, dir: 'up' | 'down', day: DayType, override?: number, date?: string): { times: number[]; exact: boolean } => {
  const s = override ? undefined : scheduleFor(line, day);
  if (s?.closed) return { times: [], exact: true };
  // a special day keeps the line's headways but moves its peak hours and first/last train
  const sp = date ? line.specialDays?.[date] : undefined;
  const list = sp ? undefined : s?.departures?.[dir];
  if (list?.length) return { times: list.map(hm), exact: true };
  const first = hm(sp?.first ?? s?.first?.[dir] ?? line.service.first);
  let last = hm(sp?.last ?? s?.last?.[dir] ?? line.service.last);
  if (last < first) last += 24 * 60;
  const bands = sp ? undefined : s?.bands;
  const every = (t: number): number => {
    if (override) return override;
    if (bands?.length) {
      const m = t % (24 * 60);
      const b = bands.find((x) => m >= hm(x.from) && m < hm(x.to)) ?? bands.reduce((a, x) => (Math.abs(hm(x.from) - m) < Math.abs(hm(a.from) - m) ? x : a));
      return b.every;
    }
    const m = t % (24 * 60);
    const peak = sp?.peak ? sp.peak.some(([a, b]) => m >= hm(a) && m < hm(b)) : day !== 'sunday' && PEAK.some(([a, b]) => m >= a && m < b);
    return peak ? line.headway.peak : line.headway.offPeak;
  };
  const times: number[] = [];
  for (let t = first; t <= last && times.length < 600; t += Math.max(1, every(t))) times.push(t);
  if (times[times.length - 1] !== last) times.push(last);
  return { times, exact: !!(sp ? s?.bands : bands)?.length && !override && !line.timetable?.estimated };
};

/** Minutes from the terminal a train starts at (in direction `dir`) to `station`. */
export const runOffset = (city: City, line: LineDef, station: string, dir: 'up' | 'down'): number => {
  const seg = new Map<string, number>();
  for (const s of city.segments) { seg.set(`${s.from}|${s.to}`, s.time); seg.set(`${s.to}|${s.from}`, s.time); }
  const st = dir === 'up' ? line.stations : [...line.stations].reverse();
  const k = st.indexOf(station);
  // trains start at the first open station, not a terminus still being built
  const openAt = (i: number) => edgeStatus(line, dir === 'up' ? i : line.stations.length - 2 - i).status === 'open';
  let start = 0;
  while (start < k && !openAt(start)) start++;
  let t = 0;
  for (let i = start; i < k; i++) t += seg.get(`${st[i]}|${st[i + 1]}`) ?? 2;
  return Math.round(t);
};

export interface Departures {
  /** Epoch ms of the next departures from the station, soonest first. */
  times: number[];
  /** True when the times come from an official timetable (list or bands). */
  exact: boolean;
  /** From a stop-by-stop timetable: each train's arrival at the destination (epoch ms), its number and the station it ends at. */
  trains?: { arrive?: number; no: string; end: string }[];
}

/**
 * The next trains of a line with a stop-by-stop timetable that call at `station` in direction `dir`
 * and, when `to` is given, call there afterwards (a train ending short or running fast past it
 * does not count).
 */
const tripDepartures = (line: LineDef, station: string, dir: 'up' | 'down', after: Date, n: number, to?: string): Departures => {
  const tt = line.trips!;
  const i = line.stations.indexOf(station), j = to ? line.stations.indexOf(to) : -1;
  const all: { dep: number; arrive?: number; no: string; end: string }[] = [];
  for (const shift of [-1, 0, 1]) {
    const base = new Date(after);
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() + shift);
    const dow = (base.getDay() + 6) % 7;
    for (const [p, t0, days, no, runsTo] of tt.trips) {
      if (!((days >> dow) & 1)) continue;
      const pat = tt.patterns[p];
      const last = pat.stops.length - 1;
      if ((pat.stops[last] > pat.stops[0]) !== (dir === 'up')) continue;
      const a = pat.stops.indexOf(i);
      if (a < 0 || a === last) continue;
      const b = j >= 0 ? pat.stops.indexOf(j) : last;
      if (b <= a) continue;
      const dep = base.getTime() + (t0 + pat.at[a]) * 60000;
      if (dep < after.getTime() - 15000) continue;
      all.push({ dep, arrive: j >= 0 ? base.getTime() + (t0 + pat.at[b]) * 60000 : undefined, no, end: runsTo ?? line.stations[pat.stops[last]] });
    }
  }
  all.sort((x, y) => x.dep - y.dep);
  const next = all.slice(0, n);
  return { times: next.map((x) => x.dep), exact: true, trains: next.map(({ arrive, no, end }) => ({ arrive, no, end })) };
};

/** The next `n` departures from `station` towards `dir`, at or after `after` (for a ride to `to`, where trains differ in where they stop). */
export const nextDepartures = (city: City, line: LineDef, station: string, dir: 'up' | 'down', after: Date, service: ServiceState, n = 3, to?: string): Departures => {
  if (line.trips && !service.headways[line.id]) return tripDepartures(line, station, dir, after, n, to);
  if (line.loop) {
    const out: number[] = [];
    // A ring has no terminus to count from: use the headway.
    const h = service.headways[line.id] ?? line.headway.offPeak;
    for (let k = 0; k < n; k++) out.push(after.getTime() + (k * h + h / 2) * 60000);
    return { times: out, exact: false };
  }
  const off = runOffset(city, line, station, dir);
  const order = dir === 'up' ? line.stations : [...line.stations].reverse();
  const here = order.indexOf(station);
  const all: [number, boolean][] = [];
  // today's service day, then yesterday's (after midnight), then tomorrow's
  for (const shift of [-1, 0, 1]) {
    const base = new Date(after);
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() + shift);
    const { times, exact: ex } = terminalDepartures(line, dir, dayType(base), service.headways[line.id], todayISO(base));
    for (const t of times) {
      const at = base.getTime() + (t + off) * 60000;
      if (at >= after.getTime() - 15000) all.push([at, ex]);
    }
    // short workings: trains starting at an intermediate station, seen only beyond it
    if (!service.headways[line.id]) {
      for (const [from, d] of Object.entries(scheduleFor(line, dayType(base))?.startsAt ?? {})) {
        const k = order.indexOf(from);
        if (k < 0 || k > here) continue;
        const delta = off - runOffset(city, line, from, dir);
        for (const t of d[dir] ?? []) {
          const at = base.getTime() + (hm(t) + delta) * 60000;
          if (at >= after.getTime() - 15000) all.push([at, true]);
        }
      }
    }
  }
  all.sort((a, b) => a[0] - b[0]);
  return { times: all.slice(0, n).map((x) => x[0]), exact: all[0]?.[1] ?? false };
};
