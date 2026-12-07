/**
 * A made-up accelerometer, for the checks (scripts/ride_check.ts) and for trying the ride-along
 * screen at a desk (/?ridefake=20). It is an invention: a phone held in the hand, a train whose
 * shake grows with its speed, a walker at 1.9 steps a second. It proves the code path, not the
 * thresholds: those need rides recorded on real trains.
 */
import type { MotionSample } from './motion';

export interface SimSpan {
  /** still: standing (platform or stopped train). ride: one start-to-stop run. walk: on foot. */
  kind: 'still' | 'ride' | 'walk';
  /** Seconds. */
  dur: number;
}

/** A small seeded random source (mulberry32): the same seed gives the same ride. */
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
};

/** Samples for the spans one after another, from time `t0` (ms), about `hz` a second with a sensor's jitter. */
export function* synth(spans: SimSpan[], seed = 1, t0 = 0, hz = 60): Generator<MotionSample> {
  const r = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  // the train's shake: a dozen tones between 3 and 22 Hz, each on its own axis mix
  const tones = Array.from({ length: 12 }, () => ({ f: 3 + r() * 19, ph: r() * 6.283, ax: [gauss(), gauss(), gauss()] }));
  for (const tn of tones) { const n = Math.hypot(...tn.ax) || 1; tn.ax = tn.ax.map((v) => v / n); }
  const G = [0.6, 4.4, 8.75];                // how the phone is held: mostly flat, tilted towards the reader
  let t = t0;
  for (const span of spans) {
    const end = t + span.dur * 1000, T = span.dur, a = 0.9;
    const ramp = Math.min(20 / a, T / 2), top = a * ramp;       // up to speed, along, down
    for (; t < end; t += 1000 / hz + (r() - 0.5) * 3) {
      const s = (t - (end - T * 1000)) / 1000, w = (t / 1000) * 2 * Math.PI;
      let x = G[0] + gauss() * 0.012 + 0.02 * Math.sin(9 * w);
      let y = G[1] + gauss() * 0.012;
      let z = G[2] + gauss() * 0.012 + 0.015 * Math.sin(10.5 * w);
      if (span.kind === 'ride') {
        const v = s < ramp ? a * s : s > T - ramp ? a * (T - s) : top;
        const shake = 0.3 * (v / 20) * Math.sqrt(2 / tones.length);
        for (const tn of tones) { const q = shake * Math.sin(tn.f * w + tn.ph); x += q * tn.ax[0]; y += q * tn.ax[1]; z += q * tn.ax[2]; }
        x += 0.1 * (v / 20) * Math.sin(0.8 * w);                 // sway
        y += s < ramp ? a : s > T - ramp ? -a : 0;               // pulling away, braking
      } else if (span.kind === 'walk') {
        z += 2.5 * Math.sin(1.9 * w) + 0.8 * Math.sin(3.8 * w);
        x += 0.6 * Math.sin(0.95 * w);
      }
      yield { t, x, y, z };
    }
  }
}
