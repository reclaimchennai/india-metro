/**
 * The phone's side of riding along: the accelerometer, GPS, keeping the screen awake, and the buzz.
 * Everything here stays on the phone; nothing is sent anywhere.
 *
 * What a web page can and cannot do:
 * - Motion: Android gives it without asking; an iPhone asks once, and only when asked from a tap.
 *   Both stop it when the page is hidden or the screen locks, so the ride screen keeps the screen on.
 * - Buzz: Android only. An iPhone's browser has no vibration at all: there the screen has to do.
 * - GPS: asked for separately; useless underground, and it settles everything on a viaduct.
 */
import type { MotionSample } from './motion';
import type { RideLegPlan } from './ride';

/** on: samples are coming. denied: the rider or the browser refused. none: this device has no motion sensor (a desktop). */
export type SensorStatus = 'on' | 'denied' | 'none';

export interface Source {
  status: SensorStatus;
  /** The time the ride runs on (ms): the wall clock, or a made-up one when trying the screen at a desk. */
  now: () => number;
  stop: () => void;
}

type MotionCtor = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Ask for the motion sensor and start it. Call from a tap (an iPhone refuses otherwise). */
export const startMotion = async (onSample: (s: MotionSample) => void): Promise<Source> => {
  const now = () => Date.now();
  const none = (status: SensorStatus): Source => ({ status, now, stop: () => {} });
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return none('none');
  const ask = (DeviceMotionEvent as unknown as MotionCtor).requestPermission;
  if (typeof ask === 'function') {
    try { if ((await ask.call(DeviceMotionEvent)) !== 'granted') return none('denied'); } catch { return none('denied'); }
  }
  let got = false;
  const on = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    got = true;
    onSample({ t: e.timeStamp ? performance.timeOrigin + e.timeStamp : Date.now(), x: a.x, y: a.y, z: a.z });
  };
  window.addEventListener('devicemotion', on);
  // a desktop browser has the event's name but never sends one
  await new Promise((r) => setTimeout(r, 1200));
  if (!got) { window.removeEventListener('devicemotion', on); return none('none'); }
  return { status: 'on', now, stop: () => window.removeEventListener('devicemotion', on) };
};

/**
 * A made-up phone riding the plan, `speed` times faster than life, for trying the screen at a desk
 * (/?ridefake=20). Trains run a little slower than planned and stand 25 s at each station.
 */
export const startFake = async (legs: RideLegPlan[], speed: number, onSample: (s: MotionSample) => void): Promise<Source> => {
  const { synth } = await import('./ridesim');
  const spans: { kind: 'still' | 'ride' | 'walk'; dur: number }[] = [{ kind: 'still', dur: 20 }];
  legs.forEach((L, i) => {
    if (i > 0) spans.push({ kind: 'walk', dur: Math.max(40, L.walk) }, { kind: 'still', dur: 40 });
    L.run.forEach((r, k) => { spans.push({ kind: 'ride', dur: r * 1.1 }); spans.push({ kind: 'still', dur: k === L.run.length - 1 ? 12 : 25 }); });
  });
  spans.push({ kind: 'walk', dur: 30 }, { kind: 'still', dur: 600 });
  const t0 = Date.now(), p0 = performance.now();
  const now = () => t0 + (performance.now() - p0) * speed;
  const gen = synth(spans, 11, t0);
  let next = gen.next(), stopped = false;
  const pump = () => {
    if (stopped) return;
    const until = now();
    while (!next.done && next.value.t <= until) { onSample(next.value); next = gen.next(); }
    if (!next.done) setTimeout(pump, 50);
  };
  pump();
  return { status: 'on', now, stop: () => { stopped = true; } };
};

/** Watch the phone's position. Returns a function that stops it. Silent when refused or absent. */
export const watchPosition = (onFix: (lat: number, lon: number, accuracy: number) => void): (() => void) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return () => {};
  const id = navigator.geolocation.watchPosition(
    (p) => onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy),
    () => {},
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  return () => navigator.geolocation.clearWatch(id);
};

/** Keep the screen on while the ride screen shows (the sensor stops when it locks). Returns a function that lets it sleep again. */
export const keepAwake = (): (() => void) => {
  type Lock = { release: () => Promise<void> };
  const wl = (navigator as unknown as { wakeLock?: { request: (k: 'screen') => Promise<Lock> } }).wakeLock;
  if (!wl) return () => {};
  let lock: Lock | null = null, off = false;
  const take = () => { if (!off && document.visibilityState === 'visible') wl.request('screen').then((l) => { if (off) l.release().catch(() => {}); else lock = l; }).catch(() => {}); };
  take();
  document.addEventListener('visibilitychange', take);      // the lock is dropped whenever the page is hidden
  return () => { off = true; document.removeEventListener('visibilitychange', take); lock?.release().catch(() => {}); };
};

/** Whether this browser can buzz the phone. */
export const canBuzz = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

/** Buzz: milliseconds on, off, on… False where the phone cannot. */
export const buzz = (pattern: number[]): boolean => {
  try { return canBuzz && navigator.vibrate(pattern); } catch { return false; }
};
