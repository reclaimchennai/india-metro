/*
 * Score the motion detector against rides recorded in the app ("Record this ride" on the ride-along
 * screen), and show what its thresholds should be.
 *
 *   npx tsx scripts/ride_eval.ts ride-chennai-*.json [vibMin=0.05 ratio=2.5 release=0.6 holdRiding=3 …]
 *
 * A recording holds the raw accelerometer and the rider's own marks: "Doors open at a station",
 * "Train moving", "Stopped, not at a station". A mark is tapped a moment after the fact, so a change
 * of the detector counts as matching one when it falls from 12 s before the tap to 6 s after it.
 *
 * Prints, for each file and in all: how many marks the detector matched and how far off in time, how
 * many of its changes no mark explains, and how strong the shake was while the rider says the train
 * stood and while it moved. The last is what vibMin and ratio should be read from: they belong
 * between the two.
 */
import { readFileSync } from 'node:fs';
import { DEFAULTS, MotionDetector, type MotionParams, type MotionState } from '../src/core/motion';

interface Recording { v: number; city: string; started: string; device: string; samples: number[]; marks: [number, string][] }

const files = process.argv.slice(2).filter((a) => !a.includes('='));
const params: Partial<MotionParams> = {};
for (const a of process.argv.slice(2).filter((x) => x.includes('='))) {
  const [k, v] = a.split('=');
  if (!(k in DEFAULTS) || !Number.isFinite(+v)) { console.error(`unknown setting ${a}; the settings are ${Object.keys(DEFAULTS).join(', ')}`); process.exit(2); }
  (params as Record<string, number>)[k] = +v;
}
if (!files.length) { console.error('usage: npx tsx scripts/ride_eval.ts recording.json … [setting=value …]'); process.exit(2); }

const BEFORE = 12000, AFTER = 6000;
const pctl = (xs: number[], f: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : NaN; };
const f3 = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : '—');

const all = { marks: 0, hit: 0, lag: [] as number[], stray: 0, still: [] as number[], moving: [] as number[] };
for (const file of files) {
  const rec = JSON.parse(readFileSync(file, 'utf8')) as Recording;
  const det = new MotionDetector(params);
  const changes: [number, MotionState][] = [];
  const vib: [number, number][] = [];
  for (let i = 0; i + 3 < rec.samples.length; i += 4) {
    for (const st of det.push({ t: rec.samples[i], x: rec.samples[i + 1], y: rec.samples[i + 2], z: rec.samples[i + 3] })) {
      vib.push([st.t, st.vib]);
      if (st.change) changes.push([st.change.t, st.change.to]);
    }
  }
  // what the rider says the train was doing, between one mark and the next
  const marks = [...rec.marks].sort((a, b) => a[0] - b[0]);
  const still: number[] = [], moving: number[] = [];
  marks.forEach(([t, what], i) => {
    const end = marks[i + 1]?.[0] ?? t + 20000;
    // leave out the seconds either side of a tap, where the train is neither
    for (const [vt, v] of vib) if (vt > t + 6000 && vt < end - 12000) (what === 'moving' ? moving : still).push(v);
  });
  const used = new Set<number>();
  let hit = 0;
  const lag: number[] = [];
  for (const [t, what] of marks) {
    const want: MotionState = what === 'moving' ? 'riding' : 'still';
    const k = changes.findIndex(([ct, to], i) => !used.has(i) && to === want && ct >= t - BEFORE && ct <= t + AFTER);
    if (k >= 0) { used.add(k); hit++; lag.push((changes[k][0] - t) / 1000); }
  }
  const stray = changes.filter(([, to], i) => !used.has(i) && (to === 'riding' || to === 'still')).length - (changes[0] && !used.has(0) ? 1 : 0);
  const secs = rec.samples.length >= 8 ? (rec.samples[rec.samples.length - 4] - rec.samples[0]) / 1000 : 0;
  console.log(`\n${file}\n  ${rec.city}, ${rec.started}, ${(secs / 60).toFixed(1)} min, ${(rec.samples.length / 4 / Math.max(1, secs)).toFixed(0)} samples a second, ${marks.length} marks\n  ${rec.device}`);
  console.log(`  marks matched ${hit} of ${marks.length}; detector early (−) or late (+) by a median ${f3(pctl(lag, 0.5))} s, 9 in 10 within ${f3(pctl(lag.map(Math.abs), 0.9))} s; changes no mark explains: ${Math.max(0, stray)}`);
  console.log(`  shake 3–20 Hz, m/s²: standing  median ${f3(pctl(still, 0.5))}  19 in 20 below ${f3(pctl(still, 0.95))}   |   moving  median ${f3(pctl(moving, 0.5))}  19 in 20 above ${f3(pctl(moving, 0.05))}`);
  all.marks += marks.length; all.hit += hit; all.lag.push(...lag); all.stray += Math.max(0, stray); all.still.push(...still); all.moving.push(...moving);
}
if (files.length > 1) {
  console.log(`\nall ${files.length} recordings: marks matched ${all.hit} of ${all.marks}; median ${f3(pctl(all.lag, 0.5))} s, 9 in 10 within ${f3(pctl(all.lag.map(Math.abs), 0.9))} s; unexplained changes ${all.stray}`);
  console.log(`shake: standing 19 in 20 below ${f3(pctl(all.still, 0.95))}, moving 19 in 20 above ${f3(pctl(all.moving, 0.05))}`);
}
const lo = pctl(all.still, 0.95), hi = pctl(all.moving, 0.05);
if (Number.isFinite(lo) && Number.isFinite(hi)) {
  console.log(hi > lo * 1.3
    ? `\nThe two are apart: a threshold near ${f3(Math.sqrt(lo * hi))} m/s² separates them (settings now: ${JSON.stringify({ ...DEFAULTS, ...params })}).`
    : '\nThe two overlap: the shake alone does not tell standing from moving in these recordings. Look at how the phone was held, and at the slow push (surge).');
}
