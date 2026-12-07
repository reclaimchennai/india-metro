/**
 * Riding along: where the rider's own train is on a planned trip, stop by stop, without anyone
 * hearing an announcement.
 *
 * The plan gives the order of the stops and about how long each hop takes. The phone's motion
 * (src/core/motion.ts) gives the moments the train pulls away and comes to a stand. Neither is
 * enough alone: the clock drifts by a train's worth of seconds at every stop, and a train also
 * stands between stations, at signals. Together: a stand that comes about when the next station is
 * due is that station; one that comes much too early is a hold in the tunnel; and when a stand was
 * missed, the time on the move says how many stations went by. GPS, where there is sky, and the
 * rider's own tap settle it outright.
 *
 * Every stand is placed by the time the train has spent moving since the rider boarded, against the
 * plan's running times stretched by this ride's own pace (learned as it goes). Measuring from the
 * boarding station, not from the stand before, is what keeps one misread stand from throwing off
 * all the ones after it: the next station still falls where it should.
 *
 * Pure: no DOM, and time is whatever the caller passes in (milliseconds).
 */
import type { City, Route } from './types';
import type { MotionChange, MotionState } from './motion';

/** One train ridden, boarding to getting off. */
export interface RideLegPlan {
  line: string;
  towards: string;
  /** Station ids, boarding first, getting off last. */
  stops: string[];
  /** Seconds on the move from stops[i] to stops[i + 1]. */
  run: number[];
  /** Where each stop is, [lat, lon], when known. */
  geo: ([number, number] | undefined)[];
  /** Seconds of walking from the train before to this one's platform. */
  walk: number;
  /** When the train of this plan leaves the boarding station, if the plan knows (epoch ms). */
  departs?: number;
}

/** Seconds a train stands at a station, when nothing better is known. */
export const DWELL = 25;

/**
 * Seconds from pulling away to standing again over `km` of track: up to speed at 0.8 m/s², along,
 * and down again. The cruising speed is the line's (metro about 60 km/h between stations; the RRTS
 * runs at 160).
 */
export const hopSeconds = (km: number, lineId = ''): number => {
  const v = /rrts/.test(lineId) ? 44 : 17, a = 0.8, d = Math.max(50, km * 1000);
  return d >= (v * v) / a ? d / v + v / a : 2 * Math.sqrt(d / a);
};

/**
 * The trains of a planned route, with a running time for every hop. The app's own times are whole
 * minutes a hop, too coarse to tell a station from a signal, so each hop is timed from its length;
 * on a ride of four hops or more the hops are then stretched together so that the ride takes as
 * long as the app says (its minutes add up well even where one of them is rounded).
 */
export const planRide = (city: City, route: Route): RideLegPlan[] => {
  const km = new Map<string, number>();
  for (const s of city.segments) { km.set(`${s.from}|${s.to}`, s.distance); km.set(`${s.to}|${s.from}`, s.distance); }
  const legs: RideLegPlan[] = [];
  let walk = 0, through = false;
  for (const leg of route.legs) {
    if (leg.kind === 'transfer') { through = !!leg.through; walk = through ? 0 : leg.time * 60; continue; }
    let run = leg.stations.slice(1).map((b, i) => hopSeconds(km.get(`${leg.stations[i]}|${b}`) ?? 1.2, leg.lineId));
    if (run.length >= 4) {
      const f = (leg.time * 60 - run.length * DWELL) / run.reduce((a, b) => a + b, 0);
      if (f > 0.7 && f < 1.5) run = run.map((x) => x * f);
    }
    run = run.map(Math.round);
    const geo = leg.stations.map((id) => city.stations[id]?.lineGeo?.[leg.lineId] ?? city.stations[id]?.geo);
    const last = legs[legs.length - 1];
    if (through && last) {
      // the same train runs on (a loop in two pieces): one ride
      last.stops.push(...leg.stations.slice(1)); last.run.push(...run); last.geo.push(...geo.slice(1)); last.towards = leg.towards;
    } else {
      legs.push({ line: leg.lineId, towards: leg.towards, stops: [...leg.stations], run, geo, walk, departs: leg.departures?.[0] });
    }
    through = false; walk = 0;
  }
  return legs;
};

/**
 * wait: on the platform, before the train moves. run: between stations, moving. held: between
 * stations, standing. dwell: standing at a station. change: off one train, walking to the next.
 */
export type RidePhase = 'wait' | 'run' | 'held' | 'dwell' | 'change' | 'done';

/** What the position rests on. */
export type RideSource = 'sensor' | 'gps' | 'rider' | 'clock';

export interface RideAlert {
  t: number;
  /** soon: the next stop is where you get off. now: this is it. notyet: an alert just given was too early (the train had stopped short of the station). */
  kind: 'soon' | 'now' | 'notyet';
  station: string;
  /** Getting off here to change trains, not at the end of the trip. */
  change: boolean;
}

export interface RideView {
  phase: RidePhase;
  leg: number;
  line: string;
  towards: string;
  /** The stop the train is at, or the last one it left. */
  at: string;
  /** The stop it reaches next (none at the last stop). */
  next: string | null;
  /** Where the rider gets off this train. */
  alight: string;
  /** Stops still to come on this train, the one to get off at included. */
  stopsLeft: number;
  /** Seconds to the next stop, as far as can be told (run and held only). */
  toNext: number | null;
  /** How far along the hop, 0 to 1. */
  progress: number;
  source: RideSource;
  /** high: seen by the sensor, GPS or the rider, and it fits the plan. medium: seen, fits loosely. low: by the clock alone. */
  confidence: 'high' | 'medium' | 'low';
  /** Index of `at` in the leg's stops. */
  index: number;
}

/** A stand this early in a hop (fraction of its running time) is a hold, not the station. */
const HOLD_BELOW = 0.55;
/** …on the hop into the rider's own stop the bar is lower: better told early, and put right if the train moves on, than not told. */
const HOLD_LAST = 0.45;
/** Seconds of steady motion before a train is taken to have left the platform (escalators and lifts shake too). */
const BOARD_HOLD = 8;
/** GPS: how near a station and how good a fix. */
const NEAR_M = 180;
const FIX_M = 80;

const metres = (a: [number, number], b: [number, number]) => {
  const k = Math.PI / 180, x = (b[1] - a[1]) * k * Math.cos(((a[0] + b[0]) / 2) * k), y = (b[0] - a[0]) * k;
  return Math.hypot(x, y) * 6371000;
};

export class RideTracker {
  leg = 0;
  /** Index in the leg's stops of the station the train is at or last left. */
  at = 0;
  phase: RidePhase = 'wait';
  /** When this phase began. */
  since: number;
  source: RideSource = 'clock';
  /** Running times on this ride against the plan's, learned stand by stand. */
  scale = 1;
  private moved = 0;               // ms on the move on this train, up to `mark`
  private mark = 0;                // when `moved` was last brought up to date (it grows only in phase run)
  private extra = 0;               // seconds of standing at stations that went by unseen, counted in `moved`
  private pending: number | null = null;   // a start of motion on the platform, waiting to be believed
  private loose = false;           // the last stand fitted the plan only loosely
  private short = 0;               // seconds of running by which the last station was reached sooner than its time (0: not sooner)
  private shortAt = 0;             // seconds on the move when it was
  private seenAt = 0;              // index of the last station the train was seen (not just reckoned) to stand at
  private fits = 0;                // stands this ride's pace has been learned from
  private walked = false;          // the rider has walked since the last stand
  /** The stand taken for the rider's stop, kept in case the train moves on with the rider still aboard. */
  private tent: { leg: number; moved: number; extra: number; scale: number; t: number } | null = null;
  private alerts: RideAlert[] = [];
  private fired = new Set<string>();

  constructor(readonly legs: RideLegPlan[], t: number) {
    this.since = t;
    if (!legs.length) this.phase = 'done';
  }

  private get L() { return this.legs[Math.min(this.leg, this.legs.length - 1)]; }
  private get last() { return this.L.stops.length - 1; }
  private hop(i: number) { return (this.L.run[i] ?? 90) * this.scale; }
  /** Seconds on the move by `t`, since boarding this train. */
  private on(t: number) { return (this.moved + (this.phase === 'run' ? Math.max(0, t - this.mark) : 0)) / 1000; }
  /** Seconds on the move at which the train should stand at stops[k]. */
  private due(k: number) {
    let c = 0;
    for (let i = 0; i < k; i++) c += this.L.run[i] ?? 90;
    return c * this.scale + this.extra;
  }

  private alert(kind: 'soon' | 'now' | 'notyet', t: number) {
    const key = `${this.leg}:${kind}`;
    if (kind !== 'notyet' && this.fired.has(key)) return;
    this.fired.add(key);
    this.alerts.push({ t, kind, station: this.L.stops[this.last], change: this.leg < this.legs.length - 1 });
  }

  /** Take back alerts given for this train on the strength of a stand that turned out to be a hold. */
  private retract(t: number, kinds: ('soon' | 'now')[]) {
    let any = false;
    for (const k of kinds) any = this.fired.delete(`${this.leg}:${k}`) || any;
    if (any) this.alert('notyet', t);
  }

  /** Alerts raised since the last call. */
  takeAlerts(): RideAlert[] { const a = this.alerts; this.alerts = []; return a; }

  /** The train pulls away from stops[at]. */
  private startRun(t: number, source: RideSource) {
    if (this.phase === 'wait' || this.phase === 'change') { this.moved = 0; this.extra = 0; this.seenAt = 0; }
    this.phase = 'run'; this.since = t; this.mark = t; this.source = source; this.pending = null;
    if (this.at + 1 === this.last) this.alert('soon', t);
  }

  /** The train stands at stops[index]. */
  private reach(index: number, t: number, source: RideSource) {
    this.at = Math.min(index, this.last); this.source = source; this.since = t; this.pending = null; this.walked = false;
    if (source !== 'clock') this.seenAt = this.at;
    if (this.at < this.last) { this.phase = 'dwell'; return; }
    this.alert('now', t);
    if (this.leg >= this.legs.length - 1) { this.phase = 'done'; return; }
    this.leg++; this.at = 0; this.phase = 'change';
  }

  /** Put the train at stops[index] by something better than timing (GPS, the rider): the count of time starts again from there. */
  private place(index: number, t: number) { this.at = index; this.moved = this.due(index) * 1000; this.mark = t; this.loose = false; this.short = 0; this.tent = null; this.seenAt = index; }

  /** A change of the motion detector's state. */
  motion(c: MotionChange) {
    const t = c.t;
    if (c.to === 'walking') this.walked = true;
    if (c.to === 'riding') {
      // Moving again straight after the stand that was taken for the rider's stop, and nobody walked:
      // the rider is still aboard, so that stand was a hold just short of the station.
      const p = this.tent;
      if (p && (this.phase === 'done' || this.phase === 'change') && !this.walked && t - p.t < 120000) {
        this.leg = p.leg; this.at = this.last - 1; this.moved = p.moved; this.extra = p.extra; this.scale = p.scale;
        this.phase = 'run'; this.mark = t; this.since = t; this.tent = null; this.loose = true; this.short = 0; this.source = 'sensor';
        this.retract(t, ['now']);
        return;
      }
      if (this.phase === 'wait' || this.phase === 'change') this.pending = t;
      else if (this.phase === 'dwell') this.startRun(Math.max(t, this.since), 'sensor');
      else if (this.phase === 'held') { this.phase = 'run'; this.mark = t; }
      return;
    }
    if (this.pending !== null && c.from === 'riding') { this.pending = null; return; }
    // Standing still while the plan has the train between stations: it has come to a stand (seen
    // directly, or found standing once the rider stopped walking). At which station, if any?
    if (c.to !== 'still' || this.phase !== 'run') return;
    const m = this.on(t), j = this.at;
    this.moved = m * 1000; this.mark = t;
    const past = m - this.due(j);                 // seconds of running since stops[j] was due
    // Was stops[j] itself called too soon (a hold late in the hop before, taken for it), and has the
    // train only now run in? Then it has run about the seconds it was short, not a whole hop more.
    if (this.short > 0) {
      const asSame = Math.abs(m - this.shortAt - this.short) / this.short, asNext = Math.abs(past - this.hop(j)) / this.hop(j);
      this.short = 0;
      if (asSame < asNext && asSame <= 0.6) {
        this.learn(m, j); this.loose = false; this.phase = 'dwell'; this.since = t; this.source = 'sensor';
        this.retract(t, ['soon', 'now']);
        return;
      }
    }
    if (past < (j + 1 === this.last ? HOLD_LAST : HOLD_BELOW) * this.hop(j)) { this.phase = 'held'; return; }
    // Which station? Nearly always the next one. A further one only if the time fits it much better:
    // a stand goes unseen about one time in twenty, while a hop running a quarter over its time is
    // ordinary. (Misfit counted in units of the likely error in the running since the last stand that
    // was seen: 15% of it once this ride's pace is known, 25% before. Squared, plus 6 a station skipped.)
    const from = this.due(Math.min(this.seenAt, j)), sigma = this.fits >= 2 ? 0.15 : 0.25;
    const misfit = (k: number) => ((m - this.due(k) - (k - j - 1) * DWELL) / (sigma * (this.due(k) - from))) ** 2 + 6 * (k - j - 1);
    let k = j + 1;
    for (let n = j + 2; n <= this.last && n <= j + 4; n++) if (misfit(n) < misfit(k)) k = n;
    this.extra += (k - j - 1) * DWELL;
    const off = (m - this.due(k)) / this.hop(k - 1);
    this.loose = k > j + 1 || Math.abs(off) > 0.3;
    this.tent = k === this.last && off < -0.1 ? { leg: this.leg, moved: this.moved, extra: this.extra, scale: this.scale, t } : null;
    // sooner than its time by more than a sixth of the hop: remember by how much, in case this was a hold
    this.short = k === j + 1 && off < -0.16 ? -off * this.hop(k - 1) : 0;
    this.shortAt = m;
    this.learn(m, k);
    this.reach(k, t, 'sensor');
  }

  /** This ride's pace against the plan: `m` seconds on the move to stand at stops[k]. */
  private learn(m: number, k: number) {
    let c = 0;
    for (let i = 0; i < k; i++) c += this.L.run[i] ?? 90;
    const seen = (m - this.extra) / c;
    this.scale = Math.min(1.6, Math.max(0.6, this.scale + 0.5 * (seen - this.scale)));
    this.fits++;
  }

  /**
   * Once a second or so. `state` is the motion detector's, or null when the phone gives no motion
   * (no sensor, permission refused): then the plan's clock carries the position alone.
   */
  tick(t: number, state: MotionState | null) {
    if (this.phase === 'done') return;
    const blind = state === null || state === 'unknown';
    if (this.phase === 'wait' || this.phase === 'change') {
      const ready = this.phase === 'wait' || t - this.since >= this.L.walk * 500;
      if (this.pending !== null && state === 'riding' && ready && t - this.pending >= BOARD_HOLD * 1000) this.startRun(this.pending, 'sensor');
      else if (blind && this.L.departs && ready && t >= this.L.departs) this.startRun(this.L.departs, 'clock');
      return;
    }
    if (this.phase === 'held' && blind) { this.phase = 'run'; this.mark = t; }
    if (this.phase === 'dwell' && blind && t - this.since >= DWELL * 1000) this.startRun(this.since + DWELL * 1000, 'clock');
    // a loop only because a long gap between ticks can cover more than one station
    for (let guard = 0; this.phase === 'run' && guard < 200; guard++) {
      const m = this.on(t), next = this.due(this.at + 1);
      if (this.at + 1 === this.last && m >= next - 20 + this.short) this.alert('now', t);
      if (blind) {
        if (m < next) break;
        const arrive = t - (m - next) * 1000;
        this.moved = next * 1000; this.mark = arrive;
        this.reach(this.at + 1, arrive, 'clock');
        if ((this.phase as RidePhase) === 'dwell' && t - arrive >= DWELL * 1000) this.startRun(arrive + DWELL * 1000, 'clock');
        continue;
      }
      // still moving well past the next station's time: its stand was missed, the train is on the hop after
      if (this.at + 1 >= this.last || m < next + Math.max(DWELL + this.hop(this.at + 1) * 0.5, this.hop(this.at) * 0.6)) break;
      this.at++; this.extra += DWELL; this.loose = true; this.source = 'clock';
      if (this.at + 1 === this.last) this.alert('soon', t);
    }
  }

  /** A position fix. Only a good one beside a station ahead on this train moves anything. */
  fix(t: number, lat: number, lon: number, accuracy: number, state: MotionState | null) {
    if (accuracy > FIX_M || this.phase === 'done' || this.phase === 'wait' || this.phase === 'change') return;
    let best = -1, bestD = NEAR_M;
    for (let i = this.at; i <= this.last; i++) {
      const g = this.L.geo[i];
      if (!g) continue;
      const d = metres(g, [lat, lon]);
      if (d < bestD) { best = i; bestD = d; }
    }
    if (best <= this.at) return;
    this.place(best, t);
    if (state === 'riding' && best < this.last) {
      // rolling into the station: the stand that follows will read as a short hold there, which is right
      this.source = 'gps'; this.phase = 'run'; this.since = t;
      if (this.at + 1 === this.last) this.alert('soon', t);
    } else this.reach(best, t, 'gps');
  }

  /** The rider says where the train is: at stops[index] of this train (`moving`: just left it). */
  setAt(t: number, index: number, moving: boolean) {
    if (this.phase === 'done') return;
    if (this.phase === 'wait' || this.phase === 'change') { this.at = 0; this.loose = false; this.startRun(t, 'rider'); return; }
    const i = Math.max(0, Math.min(this.last, index));
    this.place(i, t);
    if (moving && i < this.last) { this.phase = 'dwell'; this.startRun(t, 'rider'); } else this.reach(i, t, 'rider');
  }

  view(t: number): RideView {
    const L = this.L, done = this.phase === 'done';
    const at = done ? this.last : this.at;
    const between = this.phase === 'run' || this.phase === 'held';
    const past = between ? this.on(t) - this.due(at) : 0;
    return {
      phase: this.phase, leg: Math.min(this.leg, this.legs.length - 1), line: L.line, towards: L.towards,
      at: L.stops[at], next: at < this.last ? L.stops[at + 1] : null, alight: L.stops[this.last],
      stopsLeft: this.last - at, index: at,
      toNext: between ? Math.max(0, Math.round(this.hop(at) - past)) : null,
      progress: between ? Math.max(0, Math.min(0.97, past / this.hop(at))) : 0,
      source: this.source,
      confidence: this.source === 'clock' ? 'low' : this.loose ? 'medium' : 'high',
    };
  }
}
