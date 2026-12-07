import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from './card';
import { fmt } from './model';

/**
 * Ridership: what each metro was promised in its project report against
 * what it carries, and Chennai Metro month by month.
 */

interface DprRow { id: string; name: string; urbanAreaKm2: number; popLakh: number; density: number; operationalKm: number; plannedUcKm: number; dprLakh: number; dprYear: string | null; actualLakh: number; actualYear: string; pct: number }
interface Monthly { month: string; riders: number; src?: string; partial?: { days: number; sofar: number; ratio?: number } }
/** CMRL Commuter Archive, aggregated on the server every hour (scripts/cmrl_ridership.py). */
export interface CmrlLive { fetchedAt: string; source: string; url: string; note: string; days: { date: string; total: number; phase1: number; phase2: number; byLine: Record<string, number>; partial?: boolean }[] }
/** Promised against carried, per system and phase (research, Oct 2026). */
export interface PromisedRow {
  id: string; name: string; scope?: string; operator?: string; urbanAreaKm2?: number | null; popLakh?: number | null; density?: number | null;
  operationalKm?: number | null; plannedUcKm?: number | null; dprLakh: number | null; dprYear?: string | number | null; dprSource?: { title: string; url: string } | null;
  dprHorizons?: { year: string | number; lakh: number }[]; actualLakh: number | null; actualPeriod?: string; actualSource?: { title: string; url: string } | null;
  pct?: number | null; note?: string; confidence?: string;
}
interface Base { cmrlMonthly: Monthly[]; dprTable: { title: string; note: string; rows: DprRow[] } }
export interface Extra {
  table_source?: { title: string; url: string; note?: string };
  systems?: Record<string, { name: string; km?: number; stations?: number; note?: string | null; latest?: { daily: number; period: string; url: string } | null; record?: { daily: number; date?: string; url: string } | null;
    history?: { period: string; daily: number | null; annual: number | null; url: string }[]; dpr?: { phase: string; daily: number; year: number | string; url: string }[] }>;
  chennai_monthly?: { month: string; riders: number; url: string }[];
  official?: { system: string; period: string; daily: number; source: string; url: string }[];
  official_note?: string;
  promised?: { title: string; asOf: string; note?: string; rows: PromisedRow[] };
}

const SHORT: Record<string, string> = {
  delhi: 'Delhi (DMRC)', bengaluru: 'Bengaluru', kolkata: 'Kolkata', mumbai_l1: 'Mumbai Line 1', hyderabad: 'Hyderabad', chennai: 'Chennai',
  mumbai_2a7: 'Mumbai Lines 2A + 7', pune: 'Pune', mumbai_l3: 'Mumbai Line 3', ahmedabad: 'Ahmedabad', kochi: 'Kochi', lucknow: 'Lucknow',
  chennai_p2: 'Chennai Phase 2 (Yellow)', nagpur: 'Nagpur', meerut: 'Meerut', noida_aqua: 'Noida Aqua Line', navi_mumbai: 'Navi Mumbai', gurugram_rapid: 'Rapid Metro Gurugram',
  jaipur: 'Jaipur', kanpur: 'Kanpur', mumbai_mono: 'Mumbai Monorail', agra: 'Agra', indore: 'Indore', bhopal: 'Bhopal', patna: 'Patna', surat: 'Surat',
};
const shortPeriod = (p: string) => p.split(/[(;]/)[0].trim().slice(0, 40);
const useW = (ref: React.RefObject<HTMLDivElement | null>) => {
  const [w, setW] = useState(800);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, [ref]);
  return w;
};
const niceMax = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)); const m = v / p; return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => m <= k) ?? 10) * p; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const lakh = (n: number) => `${fmt(n / 1e5, n >= 1e6 ? 1 : 2)} lakh`;

// ---------- a table drawn as SVG: the saved picture shows the whole table ----------
const SvgTable: React.FC<{ cols: { label: string; num?: boolean }[]; rows: (string | number)[][]; onScreen?: boolean }> = ({ cols, rows, onScreen }) => {
  const px = 12.5, cw = px * 0.56, pad = 14, rowH = 24;
  const w = cols.map((c, i) => Math.min(340, Math.max(c.label.length * cw * 1.05, ...rows.map((r) => String(r[i] ?? '').length * cw)) + pad));
  const W = w.reduce((a, b) => a + b, 0), H = (rows.length + 1) * rowH + 8;
  const x0 = w.map((_, i) => w.slice(0, i).reduce((a, b) => a + b, 0));
  const clip = (t: string, i: number) => { const m = Math.floor((w[i] - pad) / cw); return t.length > m ? `${t.slice(0, m - 1)}…` : t; };
  const svg = (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
      {cols.map((c, i) => <text key={i} x={c.num ? x0[i] + w[i] - pad / 2 : x0[i] + pad / 2} y={rowH - 8} className="axis title" textAnchor={c.num ? 'end' : 'start'}>{c.label}</text>)}
      <line x1={0} x2={W} y1={rowH} y2={rowH} className="grid" />
      {rows.map((r, k) => (
        <g key={k} transform={`translate(0 ${(k + 1) * rowH})`}>
          {k % 2 === 1 && <rect x={0} y={0} width={W} height={rowH} fill="var(--grid)" opacity={0.45} />}
          {cols.map((c, i) => <text key={i} x={c.num ? x0[i] + w[i] - pad / 2 : x0[i] + pad / 2} y={rowH - 8} className="val" textAnchor={c.num ? 'end' : 'start'}>{clip(String(r[i] ?? '–'), i)}</text>)}
        </g>
      ))}
    </svg>
  );
  // off screen unless asked: the card's picture finds it (svg.chart) and draws it under the chart
  return onScreen ? svg : <div aria-hidden style={{ position: 'absolute', left: -100000, top: 0 }}>{svg}</div>;
};

// ---------- promised vs carried ----------
const Promised: React.FC<{ base: Base; extra: Extra | null }> = ({ base, extra }) => {
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const pr = extra?.promised;
  // the 2026 research table when present (each system and phase against its latest riders), else the 2023 study
  const rows: DprRow[] = pr
    ? pr.rows.filter((r) => r.dprLakh && r.actualLakh).map((r) => ({
      id: r.id, name: r.name, urbanAreaKm2: r.urbanAreaKm2 ?? NaN, popLakh: r.popLakh ?? NaN, density: r.density ?? NaN,
      operationalKm: r.operationalKm ?? NaN, plannedUcKm: r.plannedUcKm ?? NaN, dprLakh: r.dprLakh!, dprYear: r.dprYear != null ? String(r.dprYear) : null,
      actualLakh: r.actualLakh!, actualYear: r.actualPeriod ?? '', pct: r.pct ?? (r.actualLakh! / r.dprLakh!) * 100 }))
    : base.dprTable.rows;
  const sorted = [...rows].sort((a, b) => a.pct - b.pct);
  const narrow = W < 560;
  const longest = Math.max(...sorted.map((r) => (narrow ? r.name.replace(/ Metro/, '') : r.name).length));
  const L = Math.min(W * (narrow ? 0.46 : 0.4), longest * (narrow ? 6.4 : 7) + 14), R = narrow ? 86 : 190, rowH = 30;
  const nm = (n: string) => (narrow ? n.replace(/ Metro/, '').replace(/\(Phase-([\d+]+)\)/, 'Ph $1').replace('(Line-1)', 'L1') : n);
  const max = niceMax(Math.max(...sorted.map((r) => r.dprLakh)));
  const x = (v: number) => L + ((W - L - R) * v) / max;
  const H = sorted.length * rowH + 30;
  const src = extra?.table_source;
  const note = pr?.note ?? base.dprTable.note;
  const source = pr
    ? `Forecasts: each project's detailed project report (DPR) or its official appraisal; riders: operators, MoHUA/PIB, Parliament answers and news, latest period per row (sources on metro.reclaimchennai.city/db). Compiled ${pr.asOf} by @reclaimchennai.`
    : `Forecast and actual daily ridership: ${src?.title ? `${src.title}${src.url ? ` (${src.url})` : ''}` : base.dprTable.title}. Chart by @reclaimchennai.`;
  const f = (v: number, d = 0) => (Number.isFinite(v) ? fmt(v, d) : '–');
  const tableRows = pr ? pr.rows : null;
  const cols = [{ label: 'Metro' }, { label: 'Urban area km²', num: true }, { label: 'Population (lakh)', num: true }, { label: 'Density /km²', num: true }, { label: 'Open km', num: true },
    { label: 'Planned / building km', num: true }, { label: 'DPR forecast (lakh/day)', num: true }, { label: 'Forecast year', num: true }, { label: 'Actual (lakh/day)', num: true }, { label: 'Actual period' }, { label: '% of forecast', num: true }];
  const cells = rows.map((r) => [r.name, f(r.urbanAreaKm2), f(r.popLakh, 2), f(r.density), f(r.operationalKm, 1), f(r.plannedUcKm, 1), f(r.dprLakh, 2), r.dprYear ?? '–', f(r.actualLakh, 3), r.actualYear, `${f(r.pct, 1)}%`]);
  return (
    <Card wide title="Promised riders against real riders" id="promised"
      sub={<>Daily riders forecast in each project's detailed project report (DPR), against what the metro carries now{pr ? `, system by system and phase by phase (as of ${pr.asOf})` : ''}. {note}</>}
      cap={{ source, subtitle: `Daily riders forecast in each metro's project report against riders actually carried${pr ? `, as of ${pr.asOf}` : ''}. ${note}`, legend: [{ label: 'Forecast (DPR)', color: 'var(--plan)' }, { label: 'Actual', color: 'var(--critical)' }] }}>
      <div className="legend"><span><i style={{ background: 'var(--plan)' }} />Forecast in the project report</span><span><i style={{ background: 'var(--critical)' }} />Actually carried</span></div>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {(narrow ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((t) => <g key={t}><line x1={x(max * t)} x2={x(max * t)} y1={0} y2={sorted.length * rowH} className="grid" /><text x={x(max * t)} y={sorted.length * rowH + 16} className="axis" textAnchor="middle">{fmt(max * t)}</text></g>)}
          <text x={x(max) + 14} y={sorted.length * rowH + 16} className="axis">lakh a day</text>
          {sorted.map((r, i) => (
            <g key={r.id + i} transform={`translate(0 ${i * rowH})`}>
              <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{nm(r.name)}</text>
              <rect x={L} y={5} width={x(r.dprLakh) - L} height={rowH - 10} rx={3} fill="var(--plan)" />
              <rect x={L} y={9} width={Math.max(2, x(Math.min(r.actualLakh, max)) - L)} height={rowH - 18} rx={2} fill="var(--critical)" />
              <text x={x(Math.max(r.dprLakh, Math.min(r.actualLakh, max))) + 6} y={rowH / 2 + 4} className="val"><tspan fontWeight={700}>{fmt(r.pct, 1)}%</tspan> <tspan className="muted">{narrow ? `of ${fmt(r.dprLakh, 1)}L` : `${fmt(r.actualLakh, 2)} of ${fmt(r.dprLakh, 1)} lakh`}</tspan></text>
              <title>{`${r.name}: forecast ${r.dprLakh} lakh/day${r.dprYear ? ` by ${r.dprYear}` : ''}; actual ${r.actualLakh} lakh/day, ${r.actualYear} (${fmt(r.pct, 1)}%)`}</title>
            </g>
          ))}
        </svg>
      </div>
      <SvgTable cols={cols} rows={cells} />
      <div className="tablewrap"><table>
        <thead><tr>{cols.map((c) => <th key={c.label}>{c.label}</th>)}{tableRows && <><th>Sources</th><th>Scope and notes</th></>}</tr></thead>
        <tbody>{rows.map((r, i) => {
          const t = tableRows?.find((x) => x.id === r.id);
          return (
            <tr key={r.id + i}>{cells[i].map((c, k) => <td key={k} className={cols[k].num ? 'num' : undefined}>{c}</td>)}
              {tableRows && <><td>{t?.dprSource?.url && <a href={t.dprSource.url} target="_blank" rel="noreferrer">forecast</a>}{t?.dprSource?.url && t?.actualSource?.url && ' · '}{t?.actualSource?.url && <a href={t.actualSource.url} target="_blank" rel="noreferrer">riders</a>}</td>
                <td>{[t?.scope, t?.confidence && t.confidence !== 'high' ? `${t.confidence} confidence` : '', t?.note].filter(Boolean).join('. ')}</td></>}
            </tr>
          );
        })}</tbody>
      </table></div>
      {pr && <p className="note">Rows without both a forecast and a current figure are left out. Earlier comparison (2023): {base.dprTable.title}.</p>}
    </Card>
  );
};

// ---------- Chennai month by month ----------
const EVENTS: { month: string; label: string }[] = [
  { month: '2015-06', label: 'First stretch opens: Koyambedu–Alandur' },
  { month: '2017-05', label: 'First underground section' },
  { month: '2019-02', label: 'Phase 1 complete' },
  { month: '2020-04', label: 'COVID-19 shutdown' },
  { month: '2021-02', label: 'Wimco Nagar extension' },
  { month: '2021-05', label: 'Second wave lockdown' },
  { month: '2026-10', label: 'Phase 2 opens: Yellow Line, Poonamallee–Vadapalani' },
];

const Chennai: React.FC<{ months: Monthly[] }> = ({ months }) => {
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const data = months.filter((m, i) => i >= months.findIndex((x) => x.riders > 0));
  const [pos, setPos] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const end = pos ?? data.length - 1;
  useEffect(() => {
    if (!playing) return;
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => { const p = ((now - t0) / 1000) * 14; if (p >= data.length - 1) { setPos(null); setPlaying(false); return; } setPos(p); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, data.length]);
  const H = 340, L = 54, B = 34, T = 16, R = 16;
  const max = niceMax(Math.max(...data.map((m) => m.riders)));
  const X = (i: number) => L + ((W - L - R) * i) / Math.max(1, data.length - 1);
  const Y = (v: number) => T + (H - T - B) * (1 - v / max);
  const k = Math.floor(end), f = end - k;
  const pts = data.slice(0, k + 1).filter((m) => !m.partial).map((m, i) => `${X(i)},${Y(m.riders)}`);
  // the month under way: projected from its days so far, drawn dashed
  const last = data[data.length - 1], prev = data[data.length - 2];
  const proj = last?.partial && end >= data.length - 1 ? { x0: X(data.length - 2), y0: Y(prev.riders), x1: X(data.length - 1), y1: Y(last.riders) } : null;
  if (k + 1 < data.length && f > 0) pts.push(`${X(k + f)},${Y(data[k].riders + (data[k + 1].riders - data[k].riders) * f)}`);
  const cur = data[Math.min(data.length - 1, Math.round(end))];
  const [cy, cm] = cur.month.split('-').map(Number);
  const curLabel = `${MON[cm - 1]} ${cy}`;
  const years = [...new Set(data.map((m) => m.month.slice(0, 4)))];
  const yearTotal = (y: string) => data.filter((m) => m.month.startsWith(y)).reduce((s, m) => s + (m.partial ? m.partial.sofar : m.riders), 0);
  const daysIn = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)), 0).getDate();
  const FPM = 3;
  return (
    <Card wide title="Chennai Metro riders, month by month" id="cmrl"
      sub={(() => {
        const full = [...data].reverse().find((m) => !m.partial)!, run = data[data.length - 1].partial ? data[data.length - 1] : null;
        return <>Passengers carried each month by Chennai Metro Rail, from the first stretch in June 2015. Latest full month: <b>{lakh(full.riders)}</b> in {MON[Number(full.month.slice(5)) - 1]} {full.month.slice(0, 4)}, about {lakh(full.riders / daysIn(full.month))} a day.
          {run && <> {MON[Number(run.month.slice(5)) - 1]} so far: <b>{lakh(run.partial!.sofar)}</b> in {run.partial!.days} days ({lakh(run.partial!.sofar / run.partial!.days)} a day), dashed at that rate for the month{run.partial!.ratio && Math.abs(run.partial!.ratio - 1) > 0.005 ? ` (live-feed counts scaled by ${fmt(run.partial!.ratio, 3)}, the ratio of CMRL's ${MON[Number(full.month.slice(5)) - 1]} release to the feed)` : ''}; CMRL's own figure replaces it when released.</>}</>;
      })()}
      tools={<button className="btn" onClick={() => { setPos(0); setPlaying(true); }}>{playing ? 'Playing…' : 'Play'}</button>}
      cap={{
        source: 'Monthly ridership: Chennai Metro Rail Ltd (CMRL), compiled by @reclaimchennai; 2026 months from CMRL releases; the month under way from the CMRL Commuter Archive (cmrl.reclaimchennai.city), projected.',
        subtitle: `Passengers carried by Chennai Metro Rail each month, from the first stretch in June 2015 to ${MON[Number(data[data.length - 1].month.slice(5)) - 1]} ${data[data.length - 1].month.slice(0, 4)}.`,
        year: () => curLabel,
        notes: EVENTS.map((e) => `${MON[Number(e.month.slice(5)) - 1]} ${e.month.slice(0, 4)}: ${e.label}`),
        record: { frames: (data.length - 1) * FPM + 45, onFrame: (i) => setPos(Math.min(data.length - 1, i / FPM)), onDone: () => setPos(null) },
      }}>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(max * t)} y2={Y(max * t)} className="grid" /><text x={L - 6} y={Y(max * t) + 4} className="axis" textAnchor="end">{fmt((max * t) / 1e5)}L</text></g>)}
          {years.map((y) => { const i = data.findIndex((m) => m.month.startsWith(y)); return <text key={y} x={X(i)} y={H - 12} className="axis">{y}</text>; })}
          {EVENTS.map((e) => {
            const i = data.findIndex((m) => m.month === e.month);
            if (i < 0 || i > end) return null;
            return <g key={e.month}><line x1={X(i)} x2={X(i)} y1={T} y2={H - B} className="evline" /><circle cx={X(i)} cy={Y(data[i].riders)} r={3.5} className="evdot" /></g>;
          })}
          <polyline points={pts.join(' ')} fill="none" stroke="var(--critical)" strokeWidth={2.4} strokeLinejoin="round" />
          {proj && <><line x1={proj.x0} y1={proj.y0} x2={proj.x1} y2={proj.y1} stroke="var(--critical)" strokeWidth={2.4} strokeDasharray="4 4" />
            <circle cx={proj.x1} cy={proj.y1} r={4.5} fill="var(--bg, #fff)" stroke="var(--critical)" strokeWidth={2} /></>}
          {pts.length > 0 && <circle cx={Number(pts[pts.length - 1].split(',')[0])} cy={Number(pts[pts.length - 1].split(',')[1])} r={4.5} fill="var(--critical)" />}
          {data.map((m, i) => (
            <rect key={m.month} x={X(i) - (W - L - R) / data.length / 2} y={T} width={(W - L - R) / data.length} height={H - T - B} fill="transparent">
              <title>{m.partial ? `${MON[Number(m.month.slice(5)) - 1]} ${m.month.slice(0, 4)}: ${fmt(m.partial.sofar)} riders in the first ${m.partial.days} days (${fmt(m.partial.sofar / m.partial.days)} a day); about ${fmt(m.riders)} for the month at that rate`
                : `${MON[Number(m.month.slice(5)) - 1]} ${m.month.slice(0, 4)}: ${fmt(m.riders)} riders (${fmt(m.riders / daysIn(m.month))} a day)`}</title>
            </rect>
          ))}
        </svg>
      </div>
      <div className="yeartotals">{years.map((y) => <div key={y}><b>{lakh(yearTotal(y))}</b><span>{y}</span></div>)}</div>
      <ul className="events">{EVENTS.map((e) => <li key={e.month}><b>{MON[Number(e.month.slice(5)) - 1]} {e.month.slice(0, 4)}</b> {e.label}</li>)}</ul>
    </Card>
  );
};

// ---------- Chennai day by day, Phase 1 and Phase 2 ----------
const ChennaiDaily: React.FC<{ live: CmrlLive }> = ({ live }) => {
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const days = live.days.filter((d) => !d.partial);
  const H = 300, L = 54, B = 34, T = 14, R = 12;
  const max = niceMax(Math.max(...days.map((d) => d.total)));
  const bw = (W - L - R) / Math.max(1, days.length);
  const Y = (v: number) => T + (H - T - B) * (1 - v / max);
  const p2 = days.filter((d) => d.phase2 > 0);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const last7 = days.slice(-7);
  const wd = (d: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T12:00:00').getDay()];
  const dm = (d: string) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`;
  return (
    <Card wide title="Chennai Metro riders, day by day" id="cmrl-daily"
      sub={<>Tickets each day on Phase 1 (Blue and Green Lines) and Phase 2 (the Yellow Line, Poonamallee–Vadapalani since 11 Oct 2026), from CMRL's passenger feeds. Last 7 days: <b>{lakh(avg(last7.map((d) => d.total)))}</b> a day.
        {p2.length > 0 && <> Phase 2: <b>{fmt(avg(p2.slice(-7).map((d) => d.phase2)))}</b> a day over its last {Math.min(7, p2.length)} days, best {fmt(Math.max(...p2.map((d) => d.phase2)))}.</>} Updated hourly; the day under way is left out.</>}
      cap={{ source: `Daily tickets: ${live.source} (${live.url}), aggregated ${live.fetchedAt.slice(0, 16).replace('T', ' ')} IST. Phase 2 = entries at Yellow Line stations. Compiled by @reclaimchennai.`,
        subtitle: 'Riders a day on Chennai Metro, Phase 1 and Phase 2 (Yellow Line).', legend: [{ label: 'Phase 1 (Blue, Green)', color: 'var(--accent)' }, { label: 'Phase 2 (Yellow Line)', color: '#e6b000' }] }}>
      <div className="legend"><span><i style={{ background: 'var(--accent)' }} />Phase 1 (Blue and Green Lines)</span><span><i style={{ background: '#e6b000' }} />Phase 2 (Yellow Line)</span></div>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(max * t)} y2={Y(max * t)} className="grid" /><text x={L - 6} y={Y(max * t) + 4} className="axis" textAnchor="end">{fmt((max * t) / 1e5, Number.isInteger((max * t) / 1e5) ? 0 : 2)}L</text></g>)}
          {days.map((d, i) => (
            <g key={d.date}>
              <rect x={L + i * bw + bw * 0.12} y={Y(d.phase1)} width={bw * 0.76} height={Y(0) - Y(d.phase1)} fill="var(--accent)" />
              {d.phase2 > 0 && <rect x={L + i * bw + bw * 0.12} y={Y(d.total)} width={bw * 0.76} height={Y(d.phase1) - Y(d.total)} fill="#e6b000" />}
              {(d.date.endsWith('-01') || i === 0 || d.date.slice(8) === '15') && <text x={L + i * bw + bw / 2} y={H - 12} className="axis" textAnchor="middle">{dm(d.date)}</text>}
              <rect x={L + i * bw} y={T} width={bw} height={H - T - B} fill="transparent" className="hit">
                <title>{`${wd(d.date)} ${dm(d.date)} ${d.date.slice(0, 4)}: ${fmt(d.total)} (Phase 1 ${fmt(d.phase1)}${d.phase2 ? `, Phase 2 ${fmt(d.phase2)}` : ''})`}</title>
              </rect>
            </g>
          ))}
        </svg>
      </div>
      <SvgTable cols={[{ label: 'Day' }, { label: 'All riders', num: true }, { label: 'Phase 1', num: true }, { label: 'Phase 2 (Yellow)', num: true }]}
        rows={days.slice(-14).reverse().map((d) => [`${wd(d.date)} ${dm(d.date)}`, fmt(d.total), fmt(d.phase1), d.phase2 ? fmt(d.phase2) : '–'])} />
      <div className="tablewrap"><table>
        <thead><tr><th>Day</th><th>All riders</th><th>Phase 1</th><th>Phase 2 (Yellow)</th><th>Blue</th><th>Green</th></tr></thead>
        <tbody>{[...days].reverse().map((d) => <tr key={d.date}><td>{wd(d.date)} {dm(d.date)} {d.date.slice(0, 4)}</td><td className="num">{fmt(d.total)}</td><td className="num">{fmt(d.phase1)}</td><td className="num">{d.phase2 ? fmt(d.phase2) : '–'}</td><td className="num">{fmt(d.byLine['01'] ?? 0)}</td><td className="num">{fmt(d.byLine['02'] ?? 0)}</td></tr>)}</tbody>
      </table></div>
      <p className="note">{live.note}</p>
    </Card>
  );
};

// ---------- latest daily ridership, all systems (research data) ----------
const Latest: React.FC<{ extra: Extra; kmOpen: Record<string, number>; stations: Record<string, number>; names: Record<string, string> }> = ({ extra, kmOpen, stations, names }) => {
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const [m, setM] = useState<'daily' | 'perkm' | 'perst'>('daily');
  const rows = Object.entries(extra.systems ?? {}).filter(([, s]) => s.latest?.daily).map(([id, s]) => {
    const km = s.km ?? kmOpen[id] ?? 0, st = s.stations ?? stations[id] ?? 0;
    return { id, name: SHORT[id] ?? s.name ?? names[id] ?? id, daily: s.latest!.daily, period: s.latest!.period, perkm: km ? s.latest!.daily / km : NaN, perst: st ? s.latest!.daily / st : NaN, url: s.latest!.url };
  });
  const val = (r: (typeof rows)[number]) => r[m];
  const sorted = rows.filter((r) => Number.isFinite(val(r))).sort((a, b) => val(b) - val(a));
  const L = Math.min(160, W * 0.32), R = 220, rowH = 26;
  const max = niceMax(Math.max(...sorted.map(val), 1));
  const H = sorted.length * rowH + 6;
  return (
    <Card wide title="How many ride today" id="latest"
      sub="Latest average daily ridership reported for each system, and the same per open km of line and per open station. Periods differ by system; see the table."
      tools={<div className="seg">{([['daily', 'Riders a day'], ['perkm', 'Per km'], ['perst', 'Per station']] as const).map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{l}</button>)}</div>}
      cap={{ source: 'Ridership: operators, PIB and parliamentary answers, news reports (sources per system on the page); route-km and stations: India Metro app data. Compiled by @reclaimchennai.', subtitle: m === 'daily' ? 'Latest average daily ridership of each Indian metro.' : m === 'perkm' ? 'Daily riders per open route-km.' : 'Daily riders per open station.' }}>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {sorted.map((r, i) => (
            <g key={r.id} transform={`translate(0 ${i * rowH})`}>
              <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{r.name}</text>
              <rect x={L} y={4} width={((W - L - R) * val(r)) / max} height={rowH - 8} rx={2} fill="var(--accent)" />
              <text x={L + ((W - L - R) * val(r)) / max + 6} y={rowH / 2 + 4} className="val">{m === 'daily' ? lakh(val(r)) : fmt(val(r))} <tspan className="muted">{shortPeriod(r.period)}</tspan></text>
            </g>
          ))}
        </svg>
      </div>
      <div className="tablewrap"><table>
        <thead><tr><th>System</th><th>Riders a day</th><th>Period</th><th>Record day</th><th>Project-report forecast</th><th>Source</th></tr></thead>
        <tbody>{Object.entries(extra.systems ?? {}).map(([id, s]) => (
          <tr key={id}><td title={s.name}>{SHORT[id] ?? s.name}</td><td className="num">{s.latest?.daily ? fmt(s.latest.daily) : '–'}</td><td>{s.latest?.period ?? '–'}</td>
            <td className="num">{s.record?.daily ? `${fmt(s.record.daily)}${s.record.date ? ` (${s.record.date})` : ''}` : '–'}</td>
            <td>{(s.dpr ?? []).map((d) => `${d.phase}: ${fmt(d.daily)} by ${d.year}`).join('; ') || '–'}</td>
            <td>{s.latest?.url ? <a href={s.latest.url} target="_blank" rel="noreferrer">link</a> : ''}</td></tr>
        ))}</tbody>
      </table></div>
    </Card>
  );
};

// ---------- riders over the years ----------
const yearOf = (p: string) => {
  const fy = p.match(/FY\s?(\d{4})\s*[-–]\s*(\d{2,4})/i);
  if (fy) return Number(fy[1]) + 1;
  const y = p.match(/(20\d{2}|19\d{2})/g);
  return y ? Number(y[y.length - 1]) : null;
};
const labelY = new Map<number, number>();
const History: React.FC<{ extra: Extra; color: (i: number) => string }> = ({ extra, color }) => {
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const series = Object.entries(extra.systems ?? {}).filter(([id]) => id !== 'delhi').map(([id, s]) => {
    const pts = new Map<number, number>();
    for (const h of s.history ?? []) { const y = yearOf(h.period); const d = h.daily ?? (h.annual ? h.annual / 365 : null); if (y && d && d >= 1000 && y >= 2014 && y <= 2026 && !/week|day,|days|first|Context/i.test(h.period)) pts.set(y, d); }
    if (s.latest?.daily) { const y = yearOf(s.latest.period); if (y && !pts.has(y)) pts.set(y, s.latest.daily); }
    return { id, name: SHORT[id] ?? s.name.split(/[(–]/)[0].trim(), pts: [...pts.entries()].sort((a, b) => a[0] - b[0]) };
  }).filter((x) => x.pts.length >= 3);
  const y0 = 2014, y1 = 2026;
  const [pos, setPos] = useState<number | null>(null);
  const [log, setLog] = useState(true);
  const end = pos ?? y1;
  const H = 380, L = 56, B = 30, T = 14, R = 120;
  const max = Math.max(...series.flatMap((x) => x.pts.map((p) => p[1])));
  const minV = 1000;
  const X = (y: number) => L + ((W - L - R) * (y - y0)) / (y1 - y0);
  const Y = (v: number) => log ? T + (H - T - B) * (1 - (Math.log10(Math.max(v, minV)) - 3) / (Math.log10(niceMax(max)) - 3)) : T + (H - T - B) * (1 - v / niceMax(max));
  const ticksV = log ? [1e3, 1e4, 1e5, 1e6].filter((t) => t <= niceMax(max)) : [0, 0.25, 0.5, 0.75, 1].map((f) => f * niceMax(max));
  const FPY = 20;
  return (
    <Card wide title="Riders over the years" id="history"
      sub="Average riders a day, year by year, for systems with at least three years of figures (financial years shown at the year they end). Delhi is left out: its older figures count station entries and newer ones count every line boarded."
      tools={<label className="chk"><input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /> log scale</label>}
      cap={{ source: 'Ridership: operators, annual reports, CAG, PIB and news (per-system sources at metro.reclaimchennai.city/db); compiled by @reclaimchennai.', subtitle: 'Average daily riders of Indian metros, year by year.', legend: series.map((x, i) => ({ label: x.name, color: color(i) })), year: () => Math.floor(end),
        record: { frames: (y1 - y0) * FPY + 30, onFrame: (i) => setPos(Math.min(y1, y0 + i / FPY)), onDone: () => setPos(null) } }}>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {ticksV.map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} className="grid" /><text x={L - 6} y={Y(t) + 4} className="axis" textAnchor="end">{t >= 1e5 ? `${fmt(t / 1e5)}L` : fmt(t)}</text></g>)}
          {Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map((y) => <text key={y} x={X(y)} y={H - 10} className="axis" textAnchor="middle">{y}</text>)}
          {(() => {
            // end labels pushed apart so none overlap
            const ends = series.map((sr, i) => { const pts = sr.pts.filter(([y]) => y <= end); return pts.length ? { i, y: Y(pts[pts.length - 1][1]) } : null; }).filter((e): e is { i: number; y: number } => !!e).sort((a, b) => a.y - b.y);
            for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
            labelY.clear(); ends.forEach((e) => labelY.set(e.i, e.y));
            return null;
          })()}
          {series.map((sr, i) => {
            const pts = sr.pts.filter(([y]) => y <= end);
            if (!pts.length) return null;
            const last = pts[pts.length - 1];
            return (
              <g key={sr.id}>
                <polyline points={pts.map(([y, v]) => `${X(y)},${Y(v)}`).join(' ')} fill="none" stroke={color(i)} strokeWidth={2.2} />
                {pts.map(([y, v]) => <circle key={y} cx={X(y)} cy={Y(v)} r={2.6} fill={color(i)}><title>{`${sr.name} ${y}: ${fmt(v)} a day`}</title></circle>)}
                <polyline points={`${X(last[0]) + 3},${Y(last[1])} ${X(y1) + 4},${labelY.get(i) ?? Y(last[1])}`} fill="none" stroke={color(i)} strokeWidth={0.8} opacity={0.6} />
                <text x={X(y1) + 8} y={(labelY.get(i) ?? Y(last[1])) + 4} className="val" style={{ fill: color(i), fontWeight: 600 }}>{sr.name}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
};

// ---------- what the ministry reports to Parliament ----------
const Official: React.FC<{ extra: Extra }> = ({ extra }) => {
  const rows = extra.official ?? [];
  const cols = [...new Set(rows.map((r) => r.period))].sort((a, b) => (a.startsWith('CY') === b.startsWith('CY') ? a.localeCompare(b) : a.startsWith('CY') ? 1 : -1));
  const systems = [...new Set(rows.map((r) => r.system))];
  const at = (sy: string, c: string) => rows.find((r) => r.system === sy && r.period === c)?.daily;
  const latest = (sy: string) => { for (let k = cols.length - 1; k >= 0; k--) { const v = at(sy, cols[k]); if (v) return v; } return 0; };
  systems.sort((a, b) => latest(b) - latest(a));
  const peak = Object.fromEntries(systems.map((sy) => [sy, Math.max(...cols.map((c) => at(sy, c) ?? 0))]));
  const srcs = [...new Map(rows.map((r) => [r.source, r.url])).entries()];
  const head = (c: string) => c.replace('FY20', 'FY ').replace(' (Apr–Dec)', '*').replace('CY', '');
  return (
    <Card wide title="What the ministry tells Parliament" id="official"
      sub="Average riders a day (lakh), from answers in the Lok Sabha and a Standing Committee report. Shading is against each system's own best year. FY 2025-26 covers April to December 2025."
      cap={{ source: srcs.map(([t]) => t).join('; ') + '.', subtitle: 'Average daily riders of Indian metros, in lakh, as reported by the Ministry of Housing and Urban Affairs.', notes: extra.official_note ? [extra.official_note] : undefined }}>
      <div className="tablewrap">
        <table className="heat">
          <thead><tr><th>System</th>{cols.map((c) => <th key={c} className="num">{head(c)}</th>)}</tr></thead>
          <tbody>
            {systems.map((sy) => (
              <tr key={sy}><td>{SHORT[sy] ?? extra.systems?.[sy]?.name ?? sy}</td>
                {cols.map((c) => { const v = at(sy, c); return <td key={c} className="num" style={v ? { background: `color-mix(in srgb, var(--accent) ${Math.round((v / peak[sy]) * 34)}%, transparent)` } : undefined}>{v ? fmt(v / 1e5, 2) : ''}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{cols.some((c) => c.startsWith('CY')) && 'Columns 2023 to 2025 are calendar years. '}{extra.official_note}</p>
      <p className="note">Sources: {srcs.map(([t, u], i) => <React.Fragment key={t}>{i > 0 && '; '}<a href={u} target="_blank" rel="noreferrer">{t}</a></React.Fragment>)}.</p>
    </Card>
  );
};

export const RidershipSection: React.FC<{ kmOpen: Record<string, number>; stations: Record<string, number>; names: Record<string, string> }> = (p) => {
  const [base, setBase] = useState<Base | null>(null);
  const [extra, setExtra] = useState<Extra | null>(null);
  const [live, setLive] = useState<CmrlLive | null>(null);
  useEffect(() => {
    fetch('/service/cmrl-ridership.json').then((r) => (r.ok ? r.json() : null)).then(setLive).catch(() => {});
    fetch('/db/ridership-base.json').then((r) => r.json()).then(setBase).catch(() => {});
    fetch('/db/ridership.json').then((r) => (r.ok ? r.json() : null)).then(setExtra).catch(() => {});
  }, []);
  const months = useMemo(() => {
    if (!base) return [];
    const m = new Map(base.cmrlMonthly.map((x) => [x.month, x]));
    for (const x of extra?.chennai_monthly ?? []) if (!m.has(x.month) || x.month >= '2026') m.set(x.month, { month: x.month, riders: x.riders, src: x.url });
    // months after CMRL's latest release, from the live feed: complete ones as they are, the one under way projected
    const lastOfficial = [...m.keys()].sort().pop() ?? '';
    const byMonth = new Map<string, { sum: number; days: number }>();
    for (const d of live?.days ?? []) {
      if (d.partial) continue;
      const k = d.date.slice(0, 7);
      if (k <= lastOfficial) continue;
      const v = byMonth.get(k) ?? { sum: 0, days: 0 };
      byMonth.set(k, { sum: v.sum + d.total, days: v.days + 1 });
    }
    // the feed counts a little more than CMRL's monthly release (which leaves out some ticket kinds): scale it by
    // the ratio seen in the last month both cover, so the running month is on CMRL's own footing
    let ratio = 1;
    if (live) {
      const off = m.get(lastOfficial);
      const feed = live.days.filter((d) => !d.partial && d.date.startsWith(lastOfficial));
      if (off && feed.length >= 7) {
        const dim0 = new Date(Number(lastOfficial.slice(0, 4)), Number(lastOfficial.slice(5)), 0).getDate();
        ratio = (off.riders / dim0) / (feed.reduce((a, d) => a + d.total, 0) / feed.length);
      }
    }
    for (const [k, v] of byMonth) {
      const dim = new Date(Number(k.slice(0, 4)), Number(k.slice(5)), 0).getDate();
      const sum = Math.round(v.sum * ratio);
      m.set(k, v.days >= dim ? { month: k, riders: sum, src: live!.url } : { month: k, riders: Math.round((sum / v.days) * dim), src: live!.url, partial: { days: v.days, sofar: sum, ratio } });
    }
    return [...m.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [base, extra, live]);
  // Chennai's latest daily figure from the live feed (last 7 full days), so 'How many ride today' is current
  const extraLive = useMemo(() => {
    if (!extra?.systems || !live) return extra;
    const full = live.days.filter((d) => !d.partial).slice(-7);
    if (!full.length) return extra;
    const avg = Math.round(full.reduce((a, d) => a + d.total, 0) / full.length);
    const p2 = live.days.filter((d) => !d.partial && d.phase2 > 0).slice(-7);
    const per = `7 days to ${full[full.length - 1].date} (CMRL live feed)`;
    const systems: NonNullable<Extra["systems"]> = { ...extra.systems, chennai: { ...extra.systems.chennai, latest: { daily: avg, period: per, url: live.url } } };
    if (p2.length) systems.chennai_p2 = { name: 'Chennai Metro Phase 2 (Yellow Line)', km: 14.64, stations: 11, latest: { daily: Math.round(p2.reduce((a, d) => a + d.phase2, 0) / p2.length), period: `${p2.length} days to ${p2[p2.length - 1].date} (CMRL live feed)`, url: live.url } };
    // Chennai Phase 2's actual from the feed (its opening day is only a few hours of counts in the research)
    const promised = extra.promised && p2.length ? { ...extra.promised, rows: extra.promised.rows.map((r) => {
      if (r.id !== 'chennai_p2_c4') return r;
      const a = p2.reduce((x, d) => x + d.phase2, 0) / p2.length / 1e5;
      return { ...r, actualLakh: Math.round(a * 1000) / 1000, actualPeriod: `${p2.length} days to ${p2[p2.length - 1].date} (CMRL live feed; open part only)`,
        actualSource: { title: 'CMRL Commuter Archive', url: live.url }, pct: r.dprLakh ? Math.round((a / r.dprLakh) * 1000) / 10 : null };
    }) } : extra.promised;
    return { ...extra, systems, promised };
  }, [extra, live]);
  if (!base) return null;
  return (
    <>
      <h2 className="section">Ridership</h2>
      <Promised base={base} extra={extraLive} />
      <Chennai months={months} />
      {live && live.days.length > 0 && <ChennaiDaily live={live} />}
      {extraLive?.systems && <Latest extra={extraLive} {...p} />}
      {extra?.official && <Official extra={extra} />}
      {extra?.systems && <History extra={extra} color={(i) => ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42a5c4', '#f032e6', '#9a9a1a', '#e3a21a', '#469990', '#c08a3e', '#8e8cd8', '#2d8a6b', '#808000', '#5c6bc0', '#e8708a'][i % 16]} />}
    </>
  );
};
