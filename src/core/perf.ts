/**
 * `?perf=1`: a hidden overlay that measures how the map keeps up on a real phone.
 *
 * - Frame times while a gesture runs, per kind (pan, pinch, fling, wheel, double-tap zoom, fly,
 *   intro), from the main thread's own frames: during a gesture the map's transform is set from
 *   script every frame, so these are the frames the user sees.
 * - What a redraw costs: `settle` (the full sharp redraw when a gesture ends) and `sharp` (the
 *   mid-pinch redraw past 1.6×), as the time from the redraw to the next frame, and the worst
 *   frame in the 600 ms after a gesture ends (that window includes the names' new layout).
 * - React renders of the map and the names' layout, in ms; long tasks and long animation frames
 *   (Chrome), with their style, layout and paint share.
 * - A scripted benchmark (Bench) that pans, pinches and settles the same way every run, so two
 *   builds (or two renderers) can be compared on the same phone.
 *
 * Copy puts a plain-text report on the clipboard to paste into a chat. Off unless the page was
 * opened with `?perf=1` (remembered for the tab's session; `?perf=0` turns it off).
 */

export type Phase = 'pan' | 'pinch' | 'fling' | 'wheel' | 'zoom' | 'fly' | 'intro'
  | 'bench pan' | 'bench pinch' | 'bench fling';

export interface PerfDriver {
  get(): { x: number; y: number; s: number };
  /** Move the camera as a gesture does (composited, redrawn sharp past 1.6×). */
  live(c: { x: number; y: number; s: number }): void;
  /** End the gesture: full redraw and the names' layout. */
  settle(): void;
  size(): { w: number; h: number };
  info(): Record<string, string | number>;
}

const read = (): boolean => {
  if (typeof location === 'undefined') return false;
  const q = new URLSearchParams(location.search).get('perf');
  try {
    if (q === '1') sessionStorage.setItem('metro-perf', '1');
    if (q === '0') sessionStorage.removeItem('metro-perf');
    return q === '1' || (q !== '0' && sessionStorage.getItem('metro-perf') === '1');
  } catch { return q === '1'; }
};
export const perfOn = read();

const now = () => performance.now();
const stats = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, med: q(0.5), p95: q(0.95), max: s[s.length - 1], sum: s.reduce((a, b) => a + b, 0) };
};
const f1 = (x: number) => (x >= 100 ? x.toFixed(0) : x.toFixed(1));

class Perf {
  /** Frame intervals (ms) by phase. */
  frames = new Map<string, number[]>();
  /** Redraw cost: from the redraw to the next frame (ms). */
  redraws = new Map<string, number[]>();
  /** Worst frame in the 600 ms after each gesture ended. */
  after: number[] = [];
  renders: number[] = [];
  labels: number[] = [];
  longTasks: number[] = [];
  loaf: { dur: number; script: number; render: number }[] = [];
  /** All frame intervals seen while anything was measured, to find the display's refresh. */
  vsync = 1000 / 60;
  driver: PerfDriver | null = null;
  private phase: string | null = null;
  private last = 0;
  private raf = 0;
  private afterUntil = 0;
  private afterMax = 0;
  private pending: { kind: string; t0: number }[] = [];
  private box: HTMLDivElement | null = null;
  private text: HTMLPreElement | null = null;
  private benching = false;

  start() {
    if (!perfOn || this.box) return;
    try {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) this.longTasks.push(e.duration); })
        .observe({ type: 'longtask', buffered: false });
    } catch { /* not in this browser */ }
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries() as unknown as { duration: number; startTime: number; styleAndLayoutStart: number; renderStart: number; scripts?: { duration: number }[] }[]) {
          const script = (e.scripts ?? []).reduce((a, s) => a + s.duration, 0);
          const end = e.startTime + e.duration;
          this.loaf.push({ dur: e.duration, script, render: e.renderStart ? end - e.renderStart : 0 });
        }
      }).observe({ type: 'long-animation-frame', buffered: false });
    } catch { /* not in this browser */ }
    this.mount();
    this.measureVsync();
    setInterval(() => this.paint(), 1000);
  }

  /** Estimate the display's refresh from 40 idle frames. */
  private measureVsync() {
    const ds: number[] = [];
    let t = 0;
    const step = (ts: number) => {
      if (t) ds.push(ts - t);
      t = ts;
      if (ds.length < 40) requestAnimationFrame(step);
      else this.vsync = stats(ds)!.med;
    };
    requestAnimationFrame(step);
  }

  private loop = (ts: number) => {
    this.raf = 0;
    if (this.last) {
      const d = ts - this.last;
      if (this.phase) (this.frames.get(this.phase) ?? this.frames.set(this.phase, []).get(this.phase)!).push(d);
      if (this.afterUntil) this.afterMax = Math.max(this.afterMax, d);
    }
    this.last = ts;
    for (const p of this.pending.splice(0)) (this.redraws.get(p.kind) ?? this.redraws.set(p.kind, []).get(p.kind)!).push(now() - p.t0);
    if (this.afterUntil && ts > this.afterUntil) { this.after.push(this.afterMax); this.afterUntil = 0; this.afterMax = 0; }
    if (this.phase || this.afterUntil || this.pending.length) this.raf = requestAnimationFrame(this.loop);
    else this.last = 0;
  };
  private run() { if (!this.raf) this.raf = requestAnimationFrame(this.loop); }

  /** A gesture (or camera animation) of this kind is running. */
  begin(p: Phase) {
    if (!perfOn || (this.benching && !p.startsWith('bench'))) return;
    if (this.phase !== p) { this.phase = p; }
    this.afterUntil = 0; this.afterMax = 0;
    this.run();
  }
  /** The gesture ended; watch the next 600 ms. True if one was running. */
  end(): boolean {
    if (!perfOn || !this.phase) return false;
    this.phase = null;
    this.afterUntil = performance.now() + 600; this.afterMax = 0;
    this.run();
    return true;
  }
  /** The map was redrawn (`settle` or `sharp`): time it to the next frame. */
  redraw(kind: 'settle' | 'sharp') {
    if (!perfOn) return;
    this.pending.push({ kind: (this.benching ? 'bench ' : '') + kind, t0: now() });
    this.run();
  }
  render(ms: number) { if (perfOn) this.renders.push(ms); }
  layout(ms: number) { if (perfOn) this.labels.push(ms); }
  /** Any other named cost (ms). */
  costs = new Map<string, number[]>();
  cost(name: string, ms: number) { if (perfOn) (this.costs.get(name) ?? this.costs.set(name, []).get(name)!).push(ms); }

  reset() {
    this.measureVsync();
    this.frames.clear(); this.redraws.clear();
    this.costs.clear();
    this.after = []; this.renders = []; this.labels = []; this.longTasks = []; this.loaf = [];
    this.paint();
  }

  report(): string {
    // the display's interval: from frames during gestures if any (an adaptive screen idles at 24 Hz)
    const all = [...this.frames.values()].flat().sort((x, y) => x - y);
    const v = all.length > 30 ? all[Math.floor(all.length * 0.1)] : this.vsync;
    const out: string[] = [];
    const d = this.driver?.info() ?? {};
    out.push(`metro perf ${new Date().toISOString().slice(0, 16)} ${Object.entries(d).map(([k, x]) => `${k}=${x}`).join(' ')}`);
    out.push(`screen ${screen.width}x${screen.height} dpr=${devicePixelRatio} refresh≈${(1000 / v).toFixed(0)}Hz`);
    out.push(navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').replace(/ AppleWebKit\S+ \(KHTML, like Gecko\)/, ''));
    out.push('frames (ms apart)  n   med   p95   max  janky');
    for (const [k, xs] of this.frames) {
      const s = stats(xs)!;
      const janky = xs.filter((x) => x > v * 1.5).length;
      out.push(`${k.padEnd(13)} ${String(s.n).padStart(5)} ${f1(s.med).padStart(5)} ${f1(s.p95).padStart(5)} ${f1(s.max).padStart(5)}  ${((janky / s.n) * 100).toFixed(0)}%`);
    }
    const line = (name: string, xs: number[]) => {
      const s = stats(xs);
      if (s) out.push(`${name.padEnd(15)} ${String(s.n).padStart(3)} ${f1(s.med).padStart(5)} ${f1(s.p95).padStart(5)} ${f1(s.max).padStart(5)}`);
    };
    out.push('costs (ms)          n   med   p95   max');
    for (const [k, xs] of this.redraws) line(`${k.replace('bench ', 'b.')} redraw`, xs);
    line('after (worst)', this.after);
    line('React render', this.renders);
    line('names layout', this.labels);
    for (const [k, xs] of this.costs) line(k, xs);
    line('long tasks', this.longTasks);
    line('LoAF', this.loaf.map((x) => x.dur));
    line(' LoAF script', this.loaf.map((x) => x.script));
    line(' LoAF render', this.loaf.map((x) => x.render));
    out.push('redraw: to the next frame; after: worst frame in the 600 ms after a gesture ends');
    return out.join('\n');
  }

  private mount() {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:4px;top:calc(env(safe-area-inset-top) + 4px);z-index:2147483647;max-width:calc(100vw - 72px);'
      + 'background:rgba(0,0,0,.78);color:#e8ffe8;font:10px/1.25 ui-monospace,Menlo,monospace;border-radius:6px;'
      + 'padding:4px 6px;pointer-events:none;white-space:pre;overflow:hidden';
    const pre = document.createElement('pre');
    pre.style.cssText = 'margin:0;font:inherit;max-height:60vh;overflow:hidden;white-space:pre-wrap';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;margin-top:4px;pointer-events:auto';
    const btn = (label: string, fn: (b: HTMLButtonElement) => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'font:600 12px system-ui;padding:6px 10px;border-radius:5px;border:0;background:#3a7;color:#fff';
      b.onclick = (e) => { e.stopPropagation(); fn(b); };
      b.onpointerdown = (e) => e.stopPropagation();
      bar.appendChild(b);
    };
    let small = false;
    btn('Copy', async (b) => {
      const t = this.report();
      try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; }
      catch { try { await navigator.share?.({ text: t }); } catch { /* cancelled */ } }
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });
    btn('Reset', () => this.reset());
    btn('Bench', (b) => { if (!this.benching) void this.bench(b); });
    btn('–', (b) => { small = !small; pre.style.display = small ? 'none' : ''; b.textContent = small ? '+' : '–'; });
    box.append(pre, bar);
    document.body.appendChild(box);
    this.box = box; this.text = pre;
    this.paint();
  }
  private paint() { if (this.text && !this.phase) this.text.textContent = this.report(); }

  /** Pan, pinch, fling and settle the map the same way each time. */
  async bench(b: HTMLButtonElement) {
    const dr = this.driver;
    if (!dr) return;
    this.benching = true;
    b.textContent = '…';
    this.measureVsync();
    const home = dr.get();
    const { w, h } = dr.size();
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const anim = async (phase: Phase, ms: number, at: (u: number) => { x: number; y: number; s: number }) => {
      this.begin(phase);
      const t0 = await frame();
      for (;;) {
        const t = await frame();
        const u = Math.min(1, (t - t0) / ms);
        dr.live(at(u));
        if (u >= 1) break;
      }
      // (the map's settle ends the phase and times its redraw)
      dr.settle();
      await wait(900);
    };
    const about = (c: { x: number; y: number; s: number }, k: number, px: number, py: number) =>
      ({ s: c.s * k, x: px - (px - c.x) * k, y: py - (py - c.y) * k });
    try {
      for (let rep = 0; rep < 2; rep++) {
        // pan: two circles of 140 px in 2 s
        const c0 = dr.get();
        await anim('bench pan', 2000, (u) => ({ ...c0, x: c0.x + 140 * Math.sin(u * 4 * Math.PI), y: c0.y + 140 * (1 - Math.cos(u * 4 * Math.PI)) }));
        // pinch: 1× → 3× → 1× about the centre in 2.4 s (past 1.6× the map is redrawn sharp)
        const c1 = dr.get();
        await anim('bench pinch', 2400, (u) => about(c1, 3 ** Math.sin(u * Math.PI), w / 2, h / 2));
        // fling: a 600 px throw, slowing as a real fling does, in 1.2 s
        const c2 = dr.get();
        await anim('bench fling', 1200, (u) => ({ ...c2, x: c2.x - 600 * (1 - (1 - u) ** 3), y: c2.y + 200 * (1 - (1 - u) ** 3) }));
        dr.live(home); dr.settle(); await wait(600);
      }
    } finally {
      this.benching = false;
      b.textContent = 'Bench';
      this.paint();
    }
  }
}

export const perf = new Perf();
if (perfOn && typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => perf.start());
  else perf.start();
}
if (perfOn && typeof window !== 'undefined') (window as unknown as { __perf: Perf }).__perf = perf;
