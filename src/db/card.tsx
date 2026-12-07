import React, { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createCapture } from './capture';

/**
 * A dashboard card with the reclaimchennai kit's capture buttons: a picture
 * (PNG) of the chart with its title, legend, author and sources, and — for
 * charts that move through time — a video (MP4, WebM where MP4 can't be made).
 */

export interface Capture {
  kicker?: string;
  /** Plain text for the picture (the card's sub may hold markup). */
  subtitle?: string;
  legend?: { label: string; color: string }[];
  source: string;
  notes?: string[];
  /** Big date in the picture's corner (for moving charts). */
  year?: () => string | number | null;
  record?: { frames: number; onFrame: (i: number) => void; onDone?: () => void };
}

const Ico: React.FC<{ d: React.ReactNode }> = ({ d }) => (
  <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>
);
export const CAMERA = <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></>;
export const VIDEO = <><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" /><rect x="2" y="6" width="14" height="12" rx="2" /></>;
export const STOP = <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />;

export const Card: React.FC<{
  title: string; sub?: React.ReactNode; children: React.ReactNode; wide?: boolean; id?: string; tools?: React.ReactNode; cap?: Capture;
}> = ({ title, sub, children, wide, id, tools, cap }) => {
  const body = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<null | 'snap' | number>(null);
  const [toast, setToast] = useState<string | null>(null);
  const capRef = useRef(cap);
  capRef.current = cap;
  const engine = useMemo(() => createCapture({
    getSvgs: () => [...(body.current?.querySelectorAll('svg.chart') ?? [])],
    meta: () => {
      const c = capRef.current!;
      return { kicker: c.kicker ?? "India's metros in numbers", title, subtitle: c.subtitle ?? (typeof sub === 'string' ? sub : ''), legend: c.legend, source: c.source, notes: c.notes, year: c.year?.() ?? null };
    },
    name: `india-metro-${(id ?? title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`,
  }), [title, sub, id]);
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(null), 3200); };
  const snap = async () => {
    setBusy('snap');
    try { const r = await engine.snapshot(); say(r === 'shared' ? 'Shared' : 'Picture saved'); } catch { say('Could not save the picture'); }
    setBusy(null);
  };
  const rec = async () => {
    if (engine.recording) { engine.stop(); return; }
    const r = cap?.record;
    if (!r) return;
    setBusy(0);
    try {
      const res = await engine.record({
        frames: r.frames,
        onFrame: async (i: number) => {
          flushSync(() => r.onFrame(i));
          await new Promise((ok) => requestAnimationFrame(() => ok(null)));
        },
        onProgress: (p: number) => setBusy(p),
      });
      say(res === 'shared' ? 'Shared' : 'Video saved');
    } catch (e) { say(`Could not record: ${(e as Error).message}`); }
    r.onDone?.();
    setBusy(null);
  };
  return (
    <section className={`card${wide ? ' wide' : ''}`} id={id}>
      <header>
        <div><h2>{title}</h2>{sub && <p className="sub">{sub}</p>}</div>
        <div className="tools">
          {tools}
          {cap && <button type="button" className="ib" title="Save a picture of this chart" aria-label="Save a picture of this chart" onClick={snap} disabled={busy !== null}><Ico d={CAMERA} /></button>}
          {cap?.record && (
            <button type="button" className={`ib${typeof busy === 'number' ? ' recording' : ''}`} title={typeof busy === 'number' ? 'Stop recording' : 'Record a video of this chart through time'}
              aria-label="Record a video" onClick={rec} disabled={busy === 'snap'}>
              <Ico d={typeof busy === 'number' ? STOP : VIDEO} />
              {typeof busy === 'number' && <span className="pct">{Math.round(busy * 100)}%</span>}
            </button>
          )}
        </div>
      </header>
      <div ref={body}>{children}</div>
      {toast && <p className="toast" role="status">{toast}</p>}
    </section>
  );
};
