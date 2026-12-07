/**
 * What the phone's accelerometer says the rider is doing: standing still (a stopped train feels the
 * same as a platform), riding a moving train, or walking. No GPS and no network: this is what is
 * left underground.
 *
 * A moving train shakes the phone across a wide band (a few Hz up to the 25 Hz a browser can see);
 * a stopped one is quiet; a walker swings it hard near 2 Hz. So the detector measures two things
 * about once a second: how strong the shake is between 3 and 20 Hz, and how strong it is between
 * 1 and 3 Hz. It compares the first with the quietest level it has seen on this phone in this hand,
 * because phones, pockets and hands differ more than trains do.
 *
 * The numbers in DEFAULTS are first values from the physics, NOT yet tuned on recorded rides: see
 * scripts/ride_eval.ts, which replays recordings made in the app against the rider's own marks.
 *
 * Pure: no DOM. The page feeds it samples (src/core/sensors.ts), tests feed it made-up ones.
 */

/** One accelerometer reading, gravity included. `t` in milliseconds, axes in m/s². */
export interface MotionSample { t: number; x: number; y: number; z: number }

export type MotionState = 'unknown' | 'still' | 'riding' | 'walking';

/** The state changed. `t` is when the change began, not when the detector became sure of it. */
export interface MotionChange { t: number; from: MotionState; to: MotionState }

/** The detector's reading, twice a second. */
export interface MotionStep {
  t: number;
  state: MotionState;
  /** Shake between 3 and 20 Hz, m/s² RMS over about a second. */
  vib: number;
  /** Swing between 1 and 3 Hz, m/s² RMS. */
  walk: number;
  /** Slow push sideways to gravity (braking, pulling away), m/s². Recorded, not yet used to decide. */
  surge: number;
  /** The level `vib` must pass to count as moving, right now. */
  threshold: number;
  change?: MotionChange;
}

export interface MotionParams {
  /** Samples a second the signal is brought to before filtering. */
  rate: number;
  /** A walker's swing: on above, off below (m/s² RMS, 1–3 Hz). */
  walkOn: number;
  walkOff: number;
  /** Never call it moving below this shake (m/s² RMS, 3–20 Hz), however quiet the phone has been. */
  vibMin: number;
  /** Moving is this many times the quiet level. */
  ratio: number;
  /** Quiet again below this fraction of the moving threshold. */
  release: number;
  /** The quiet level is never taken to be above this. */
  quietMax: number;
  /** Seconds a new reading must last before the state changes. */
  holdRiding: number;
  holdStill: number;
  holdWalking: number;
}

export const DEFAULTS: MotionParams = {
  rate: 50,
  walkOn: 0.6,
  walkOff: 0.4,
  vibMin: 0.05,
  ratio: 2.5,
  release: 0.6,
  quietMax: 0.08,
  holdRiding: 3,
  holdStill: 3,
  holdWalking: 1.5,
};

/** A second-order filter (RBJ's cookbook forms), one channel. */
class Biquad {
  private z1 = 0;
  private z2 = 0;
  constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}
  static lowpass(fc: number, fs: number, q = Math.SQRT1_2) {
    const w = (2 * Math.PI * fc) / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    return new Biquad((1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0);
  }
  static highpass(fc: number, fs: number, q = Math.SQRT1_2) {
    const w = (2 * Math.PI * fc) / fs, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    return new Biquad((1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0);
  }
  step(x: number) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
  /** Start as if the input had always been `x` (no step at switch-on). */
  settle(x: number, gain: number) { const y = gain * x; this.z1 = y - this.b0 * x; this.z2 = this.b2 * x - this.a2 * y; }
}

/** One axis through the three bands. */
class Axis {
  private vh: Biquad; private vl: Biquad; private wh: Biquad; private wl: Biquad; private slow: Biquad; private grav: Biquad;
  constructor(fs: number) {
    this.vh = Biquad.highpass(3, fs); this.vl = Biquad.lowpass(20, fs);
    this.wh = Biquad.highpass(1, fs); this.wl = Biquad.lowpass(3, fs);
    this.slow = Biquad.lowpass(0.3, fs); this.grav = Biquad.lowpass(0.03, fs);
  }
  settle(x: number) { this.vh.settle(x, 0); this.wh.settle(x, 0); this.slow.settle(x, 1); this.grav.settle(x, 1); }
  step(x: number): [number, number, number, number] {
    return [this.vl.step(this.vh.step(x)), this.wl.step(this.wh.step(x)), this.slow.step(x), this.grav.step(x)];
  }
}

/** Seconds between readings. */
const STEP = 0.5;
/** A gap this long in the samples (page hidden, sensor paused) starts the detector afresh. */
const GAP_MS = 1000;

export class MotionDetector {
  readonly p: MotionParams;
  state: MotionState = 'unknown';
  private axes: Axis[] = [];
  private prev: MotionSample | null = null;
  private next = 0;                // time of the next resampled point
  private n = 0;                   // resampled points since the last reading
  private settled = 0;             // resampled points since (re)start
  private vib2 = 0;                // running mean squares
  private walk2 = 0;
  private quiet: number | null = null;
  private raw: MotionState = 'unknown';
  private rawSince = 0;

  constructor(params: Partial<MotionParams> = {}) {
    this.p = { ...DEFAULTS, ...params };
    this.reset();
  }

  private reset() {
    this.axes = [new Axis(this.p.rate), new Axis(this.p.rate), new Axis(this.p.rate)];
    this.prev = null; this.n = 0; this.settled = 0; this.vib2 = 0; this.walk2 = 0;
    this.raw = 'unknown'; this.rawSince = 0;
  }

  /** Feed one sensor sample; returns the readings it completes (usually none, at most a few). */
  push(s: MotionSample): MotionStep[] {
    const out: MotionStep[] = [];
    const dt = 1000 / this.p.rate;
    if (this.prev && (s.t - this.prev.t > GAP_MS || s.t < this.prev.t)) {
      const was = this.state;
      this.reset();
      if (was !== 'unknown') {
        this.state = 'unknown';
        out.push({ t: s.t, state: 'unknown', vib: 0, walk: 0, surge: 0, threshold: this.threshold(), change: { t: s.t, from: was, to: 'unknown' } });
      }
    }
    if (!this.prev) {
      this.prev = s; this.next = s.t;
      this.axes[0].settle(s.x); this.axes[1].settle(s.y); this.axes[2].settle(s.z);
      return out;
    }
    // bring the sensor's uneven samples to an even rate, by straight lines between neighbours
    const a = this.prev;
    while (this.next <= s.t) {
      const f = s.t === a.t ? 1 : (this.next - a.t) / (s.t - a.t);
      const step = this.point(this.next, a.x + (s.x - a.x) * f, a.y + (s.y - a.y) * f, a.z + (s.z - a.z) * f);
      if (step) out.push(step);
      this.next += dt;
    }
    this.prev = s;
    return out;
  }

  private threshold() { return Math.max(this.p.vibMin, (this.quiet ?? 0) * this.p.ratio); }

  private point(t: number, x: number, y: number, z: number): MotionStep | null {
    const [vx, wx, sx, gx] = this.axes[0].step(x);
    const [vy, wy, sy, gy] = this.axes[1].step(y);
    const [vz, wz, sz, gz] = this.axes[2].step(z);
    // mean squares over about a second (vib) and two (walk: at least three steps)
    const kv = 1 / this.p.rate, kw = 0.5 / this.p.rate;
    this.vib2 += (vx * vx + vy * vy + vz * vz - this.vib2) * kv;
    this.walk2 += (wx * wx + wy * wy + wz * wz - this.walk2) * kw;
    this.settled++;
    if (++this.n < STEP * this.p.rate) return null;
    this.n = 0;
    const vib = Math.sqrt(this.vib2), walk = Math.sqrt(this.walk2);
    // the slow push across gravity: what is left of the 0.3 Hz signal once its part along gravity is taken out
    const g = Math.hypot(gx, gy, gz) || 1;
    const dx = sx - gx, dy = sy - gy, dz = sz - gz;
    const along = (dx * gx + dy * gy + dz * gz) / g;
    const surge = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    // the filters need two seconds before their output means anything
    if (this.settled < 2 * this.p.rate) return { t, state: this.state, vib, walk, surge, threshold: this.threshold() };

    // the quiet level: follows the shake down at once, and up only slowly and only while standing still
    if (this.quiet === null) this.quiet = Math.min(vib, this.p.quietMax);
    else if (vib < this.quiet) this.quiet += (vib - this.quiet) * 0.3;
    else if (this.state === 'still' && this.raw === 'still') this.quiet = Math.min(this.p.quietMax, this.quiet + (vib - this.quiet) * 0.02);
    const hi = this.threshold(), lo = hi * this.p.release;

    const walking = walk >= (this.state === 'walking' ? this.p.walkOff : this.p.walkOn);
    const raw: MotionState = walking ? 'walking' : vib >= hi ? 'riding' : vib <= lo ? 'still' : (this.raw === 'walking' || this.raw === 'unknown' ? 'still' : this.raw);
    if (raw !== this.raw) { this.raw = raw; this.rawSince = t; }
    const step: MotionStep = { t, state: this.state, vib, walk, surge, threshold: hi };
    if (raw !== this.state) {
      const hold = raw === 'riding' ? this.p.holdRiding : raw === 'walking' ? this.p.holdWalking : this.p.holdStill;
      if (this.state === 'unknown' || t - this.rawSince >= hold * 1000) {
        step.change = { t: this.rawSince, from: this.state, to: raw };
        this.state = step.state = raw;
      }
    }
    return step;
  }
}
