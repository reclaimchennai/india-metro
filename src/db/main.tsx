import React, { useEffect, useMemo, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { build, fmt, fmtM, type CityStats, type NetCity, type PopData, type Status } from './model';
import './db.css';
import { Card } from './card';
import { RidershipSection } from './ridership';
import { FinanceSection } from './finance';

/**
 * India's metros in numbers (/db): length built and planned, fares against
 * distance, station spacing, speed and frequency, and the people living
 * near stations — all 19 systems, recomputed in the browser from the app's
 * own network data and the demographics projections.
 */

const PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42a5c4', '#f032e6', '#9a9a1a', '#e3a21a', '#469990',
  '#9a6324', '#800000', '#2d8a6b', '#808000', '#000075', '#e8708a', '#6b6bd6', '#c08a5a', '#5a5a5a'];
const STATUS_COLOR: Record<Status, string> = { open: 'var(--open)', construction: 'var(--cons)', planned: 'var(--plan)' };
const STATUS_COLOR_HEX: Record<Status, string> = { open: 'var(--open)', construction: 'var(--cons)', planned: 'var(--plan)' };
const STATUS_LABEL: Record<Status, string> = { open: 'Open', construction: 'Under construction', planned: 'Planned / sanctioned' };

// ---------- tooltip ----------
interface Tip { x: number; y: number; html: React.ReactNode }
let setTipGlobal: (t: Tip | null) => void = () => {};
const tip = (e: React.MouseEvent | React.PointerEvent, html: React.ReactNode) => setTipGlobal({ x: e.clientX, y: e.clientY, html });
const untip = () => setTipGlobal(null);
const TipLayer: React.FC = () => {
  const [t, setT] = useState<Tip | null>(null);
  setTipGlobal = setT;
  if (!t) return null;
  const left = Math.min(t.x + 14, window.innerWidth - 260);
  return <div className="tip" style={{ left, top: t.y + 14 }}>{t.html}</div>;
};

const useWidth = (ref: React.RefObject<HTMLDivElement | null>, fallback = 800) => {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return w;
};

const niceMax = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)); const m = v / p; return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => m <= k) ?? 10) * p; };
const ticks = (max: number, n = 5) => Array.from({ length: n + 1 }, (_, i) => (max * i) / n);

// ---------- 1. length, stacked horizontal bars ----------
const LengthBars: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const [sort, setSort] = useState<'total' | 'open'>('total');
  const rows = [...cities].sort((a, b) => (sort === 'total' ? b.kmTotal - a.kmTotal : b.km.open - a.km.open));
  const L = Math.min(130, W * 0.3), R = 64, rowH = 26;
  const max = niceMax(Math.max(...rows.map((r) => r.kmTotal)));
  const x = (v: number) => (v / max) * (W - L - R);
  return (
    <Card cap={{ source: "Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai.", legend: (["open","construction","planned"] as Status[]).map((s) => ({ label: STATUS_LABEL[s], color: STATUS_COLOR_HEX[s] })) }} title="Length of every system" wide sub="Route-km: each stretch of track counted once even where lines share it. Open, under construction, and planned or sanctioned."
      tools={<div className="seg">{(['total', 'open'] as const).map((s) => <button key={s} className={sort === s ? 'on' : ''} onClick={() => setSort(s)}>{s === 'total' ? 'By total' : 'By open'}</button>)}</div>}>
      <Legend items={(['open', 'construction', 'planned'] as Status[]).map((s) => ({ label: STATUS_LABEL[s], color: STATUS_COLOR[s] }))} />
      <div ref={ref}>
        <svg width={W} height={rows.length * rowH + 30} viewBox={`0 0 ${W} ${rows.length * rowH + 30}`} className="chart">
          {ticks(max).map((t) => <g key={t}><line x1={L + x(t)} x2={L + x(t)} y1={0} y2={rows.length * rowH} className="grid" /><text x={L + x(t)} y={rows.length * rowH + 16} className="axis" textAnchor="middle">{fmt(t)}</text></g>)}
          {rows.map((r, i) => {
            let acc = 0;
            return (
              <g key={r.id} transform={`translate(0 ${i * rowH})`}>
                <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{r.name}</text>
                {(['open', 'construction', 'planned'] as Status[]).map((s) => {
                  const w = x(r.km[s]); const x0 = L + x(acc); acc += r.km[s];
                  return w > 0 ? <rect key={s} x={x0} y={4} width={w} height={rowH - 8} rx={2} fill={STATUS_COLOR[s]}
                    onPointerMove={(e) => tip(e, <><b>{r.name}</b><br />{STATUS_LABEL[s]}: {fmt(r.km[s], 1)} km</>)} onPointerLeave={untip} /> : null;
                })}
                <text x={L + x(r.kmTotal) + 6} y={rowH / 2 + 4} className="val">{fmt(r.kmTotal, 0)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
};

const Legend: React.FC<{ items: { label: string; color: string; dashed?: boolean }[] }> = ({ items }) => (
  <div className="legend">{items.map((it) => <span key={it.label}><i style={{ background: it.color }} />{it.label}</span>)}</div>
);

// ---------- 2. India total and growth timeline ----------
const Timeline: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const open = cities.reduce((s, c) => s + c.km.open, 0);
  const years = Array.from({ length: 2035 - 2026 + 1 }, (_, i) => 2026 + i);
  const add = (y: number, st: Status) => cities.reduce((s, c) => s + c.kmByYear.filter((k) => k.status === st && k.year === y).reduce((a, k) => a + k.km, 0), 0);
  const rows = years.map((y) => ({ y, cons: add(y, 'construction'), plan: add(y, 'planned') }));
  let cum = open;
  const series = rows.map((r) => { cum += r.cons + r.plan; return { ...r, cum }; });
  // play head: fractional index into the years (all shown when idle)
  const [pos, setPos] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const shownUpTo = pos ?? years.length - 1;
  React.useEffect(() => {
    if (!playing) return;
    let raf = 0, t0 = performance.now();
    const step = (now: number) => {
      const p = ((now - t0) / 1000) * 1.4;
      if (p >= years.length - 1) { setPos(null); setPlaying(false); return; }
      setPos(p); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const H = 280, L = 50, B = 26, T = 10;
  const max = niceMax(series[series.length - 1].cum);
  const bw = (W - L - 10) / years.length;
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const FPY = 24;   // video frames per year
  const curYear = years[Math.min(years.length - 1, Math.floor(shownUpTo))];
  const curKm = series[Math.min(series.length - 1, Math.floor(shownUpTo))].cum;
  return (
    <Card wide title="India's metro network, year by year"
      sub="Route-km open today, plus each under-construction and planned stretch in the year its operator targets. Stretches without a date are put in 2035. Targets usually slip."
      tools={<button className="btn" onClick={() => { setPos(0); setPlaying(true); }}>{playing ? 'Playing…' : 'Play'}</button>}
      cap={{
        source: 'Network and target years: India Metro app data (operators, Wikipedia, news), compiled by @reclaimchennai.',
        subtitle: `Route-km of metro in India: ${fmt(open)} km open today, growing by the year each operator targets for its stretches under construction and planned (undated stretches in 2035).`,
        legend: [{ label: 'Open now', color: 'var(--open)' }, { label: 'Opened since', color: 'var(--earlier)' }, { label: 'Under construction', color: 'var(--cons)' }, { label: 'Planned', color: 'var(--plan)' }],
        year: () => (curYear === 2035 ? '2035+' : curYear),
        record: { frames: (years.length - 1) * FPY + 36, onFrame: (i) => setPos(Math.min(years.length - 1, i / FPY)), onDone: () => setPos(null) },
      }}>
      <Legend items={[{ label: 'Open now', color: STATUS_COLOR.open }, { label: 'Opened since', color: 'var(--earlier)' }, { label: 'Under construction', color: STATUS_COLOR.construction }, { label: 'Planned', color: STATUS_COLOR.planned }]} />
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {ticks(max, 4).map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} className="axis" textAnchor="end">{fmt(t)}</text></g>)}
          {series.map((r, i) => {
            const grow = Math.max(0, Math.min(1, shownUpTo - i + 1));
            if (grow <= 0) return <text key={r.y} x={L + i * bw + bw / 2} y={H - 8} className="axis" textAnchor="middle">{r.y === 2035 ? '2035+' : r.y}</text>;
            const base = r.cum - r.cons - r.plan;
            const top = base + (r.cons + r.plan) * grow;
            const x0 = L + i * bw + 3, w = bw - 6;
            const consTop = base + Math.min(r.cons, r.cons * grow);
            return (
              <g key={r.y} onPointerMove={(e) => tip(e, <><b>{r.y === 2035 ? '2035 or no date' : r.y}</b><br />Network: {fmt(r.cum)} km<br />Added: {fmt(r.cons, 0)} km building, {fmt(r.plan, 0)} km planned</>)} onPointerLeave={untip}>
                <rect x={x0} y={y(Math.min(base, open))} width={w} height={y(0) - y(Math.min(base, open))} fill={STATUS_COLOR.open} />
                {base > open && <rect x={x0} y={y(base)} width={w} height={y(open) - y(base)} fill="var(--earlier)" />}
                <rect x={x0} y={y(consTop)} width={w} height={Math.max(0, y(base) - y(consTop))} fill={STATUS_COLOR.construction} />
                <rect x={x0} y={y(top)} width={w} height={Math.max(0, y(consTop) - y(top))} fill={STATUS_COLOR.planned} />
                {grow >= 1 && <text x={x0 + w / 2} y={y(r.cum) - 6} className="val" textAnchor="middle">{fmt(r.cum)}</text>}
                <text x={x0 + w / 2} y={H - 8} className="axis" textAnchor="middle">{r.y === 2035 ? '2035+' : r.y}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
};

// ---------- 3. fare vs distance ----------
const FareChart: React.FC<{ cities: CityStats[]; color: (id: string) => string }> = ({ cities, color }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const [on, setOn] = useState<Set<string>>(() => new Set(cities.map((c) => c.id)));
  const [hl, setHl] = useState<string | null>(null);
  const [maxKm, setMaxKm] = useState(40);
  const H = 360, L = 44, B = 30, T = 10, R = 10;
  const shown = cities.filter((c) => on.has(c.id));
  const maxFare = niceMax(Math.max(...shown.flatMap((c) => c.fareCurve.filter((p) => p.km <= maxKm).map((p) => p.fare)), 10));
  const x = (km: number) => L + ((W - L - R) * km) / maxKm, y = (f: number) => T + (H - T - B) * (1 - f / maxFare);
  const path = (c: CityStats) => {
    const pts = c.fareCurve.filter((p) => p.km <= maxKm);
    if (!pts.length) return '';
    let d = `M${x(0)} ${y(pts[0].fare)}`;
    let prevKm = 0;
    for (const p of pts) { d += `H${x(p.km)}`; const nx = pts[pts.indexOf(p) + 1]; if (nx) d += `V${y(nx.fare)}`; prevKm = p.km; }
    void prevKm;
    return d;
  };
  return (
    <Card cap={{ source: "Fares: operators' published token fare tables (smart-card discounts not applied). " + "Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai.", subtitle: "Token fare for a ride along one line, by distance travelled. Stop-based fares (dashed) are plotted from every station pair by real track distance.", legend: shown.map((c) => ({ label: c.name, color: color(c.id) })) }} title="Fare against distance" wide sub={<>The token fare for a ride along one line, by distance travelled. Cities that charge by stops travelled are plotted from every pair of stations on each line, by real track distance (median in each kilometre). Smart-card discounts are not applied.</>}
      tools={<div className="seg">{[20, 40, 70].map((k) => <button key={k} className={maxKm === k ? 'on' : ''} onClick={() => setMaxKm(k)}>{k} km</button>)}</div>}>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart" onPointerLeave={untip}>
          {ticks(maxFare, 5).map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} className="axis" textAnchor="end">₹{fmt(t)}</text></g>)}
          {ticks(maxKm, maxKm > 40 ? 7 : 8).map((t) => <text key={t} x={x(t)} y={H - 10} className="axis" textAnchor="middle">{fmt(t)} km</text>)}
          {shown.map((c) => (
            <path key={c.id} d={path(c)} fill="none" stroke={color(c.id)} strokeWidth={hl === c.id ? 3.4 : 2} opacity={hl && hl !== c.id ? 0.15 : 0.95}
              strokeDasharray={c.fareMode === 'stations' ? '5 3' : undefined}
              onPointerEnter={() => setHl(c.id)} onPointerLeave={() => setHl(null)}
              onPointerMove={(e) => { const km = Math.max(0, ((e.nativeEvent.offsetX - L) / (W - L - R)) * maxKm); tip(e, <><b>{c.name}</b><br />{fmt(km, 1)} km: ₹{fmt(c.fareAt(km))}<br /><span className="muted">{c.fareMode === 'stations' ? 'charged by stops' : 'charged by distance'}</span></>); }} />
          ))}
        </svg>
      </div>
      <div className="chips">
        <button className="chip" onClick={() => setOn(new Set(on.size === cities.length ? [] : cities.map((c) => c.id)))}>{on.size === cities.length ? 'None' : 'All'}</button>
        {cities.map((c) => (
          <button key={c.id} className={`chip${on.has(c.id) ? ' on' : ''}`} onPointerEnter={() => setHl(c.id)} onPointerLeave={() => setHl(null)}
            onClick={() => { const n = new Set(on); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); setOn(n); }}>
            <i style={{ background: color(c.id) }} />{c.name}{c.fareMode === 'stations' && <em>stops</em>}
          </button>
        ))}
      </div>
    </Card>
  );
};

// ---------- 4. fare for set trips ----------
const FareTrips: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const [trip, setTrip] = useState(10);
  const rows = cities.map((c) => ({ c, fare: c.fareAt(trip) })).filter((r) => Number.isFinite(r.fare)).sort((a, b) => b.fare - a.fare);
  const L = Math.min(130, W * 0.3), rowH = 24, R = 120;
  const max = niceMax(Math.max(...rows.map((r) => r.fare)));
  return (
    <Card cap={{ source: "Fares: operators' published token fare tables. Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai.", subtitle: `Token fare for a ${trip} km ride and what it works out to per kilometre.` }} title="What a trip costs" sub="Token fare for a ride of the chosen length, and what that works out to per kilometre."
      tools={<div className="seg">{[3, 5, 10, 15, 25].map((k) => <button key={k} className={trip === k ? 'on' : ''} onClick={() => setTrip(k)}>{k} km</button>)}</div>}>
      <div ref={ref}>
        <svg width={W} height={rows.length * rowH + 6} viewBox={`0 0 ${W} ${rows.length * rowH + 6}`} className="chart">
          {rows.map((r, i) => (
            <g key={r.c.id} transform={`translate(0 ${i * rowH})`} onPointerMove={(e) => tip(e, <><b>{r.c.name}</b><br />{trip} km: ₹{fmt(r.fare)} (₹{fmt(r.fare / trip, 2)}/km)<br />Fares ₹{r.c.minFare}–₹{r.c.maxFare}{r.c.cardDiscount ? `, card ${Math.round(r.c.cardDiscount * 100)}% off` : ''}</>)} onPointerLeave={untip}>
              <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{r.c.name}</text>
              <rect x={L} y={4} width={((W - L - R) * r.fare) / max} height={rowH - 8} rx={2} fill="var(--accent)" />
              <text x={L + ((W - L - R) * r.fare) / max + 6} y={rowH / 2 + 4} className="val">₹{fmt(r.fare)} <tspan className="muted">· ₹{fmt(r.fare / trip, 1)}/km</tspan></text>
            </g>
          ))}
        </svg>
      </div>
    </Card>
  );
};

// ---------- 5. station spacing ----------
const Spacing: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const rows = [...cities].sort((a, b) => b.medianSpacing - a.medianSpacing);
  const L = Math.min(130, W * 0.3), rowH = 24, R = 70;
  const max = 4;
  const x = (v: number) => L + ((W - L - R) * Math.min(v, max)) / max;
  const q = (a: number[], p: number) => { const s = [...a].sort((m, n) => m - n); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] ?? 0; };
  return (
    <Card cap={{ source: "Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai. Distances from published inter-station figures, else 1.12 × straight line." }} title="Distance between stations" sub="Every gap between neighbouring stations (dots), the middle half of them (box) and the median (bar). Gaps over 4 km sit at the right edge.">
      <div ref={ref}>
        <svg width={W} height={rows.length * rowH + 26} viewBox={`0 0 ${W} ${rows.length * rowH + 26}`} className="chart">
          {[0, 1, 2, 3, 4].map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={0} y2={rows.length * rowH} className="grid" /><text x={x(t)} y={rows.length * rowH + 16} className="axis" textAnchor="middle">{t}{t === 4 ? '+' : ''} km</text></g>)}
          {rows.map((c, i) => {
            const q1 = q(c.spacing, 0.25), q3 = q(c.spacing, 0.75);
            return (
              <g key={c.id} transform={`translate(0 ${i * rowH})`} onPointerMove={(e) => tip(e, <><b>{c.name}</b><br />Median {fmt(c.medianSpacing, 2)} km, mean {fmt(c.meanSpacing, 2)} km<br />Shortest {fmt(Math.min(...c.spacing), 2)}, longest {fmt(Math.max(...c.spacing), 2)} km<br />{c.spacing.length} gaps</>)} onPointerLeave={untip}>
                <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{c.name}</text>
                {c.spacing.map((s, k) => <circle key={k} cx={x(s)} cy={rowH / 2 + ((k * 7) % 9) - 4} r={1.6} className="dot" />)}
                <rect x={x(q1)} y={5} width={Math.max(1, x(q3) - x(q1))} height={rowH - 10} className="box" />
                <line x1={x(c.medianSpacing)} x2={x(c.medianSpacing)} y1={3} y2={rowH - 3} className="med" />
                <text x={W - R + 8} y={rowH / 2 + 4} className="val">{fmt(c.medianSpacing, 2)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
};

// ---------- 6. people ----------
const People: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const [m, setM] = useState<'share' | 'kmpm' | 'density'>('share');
  const val = (c: CityStats) => (m === 'share' ? c.shareWithin800 * 100 : m === 'kmpm' ? c.kmPerMillion : c.density2026);
  const rows = [...cities].sort((a, b) => val(b) - val(a));
  const L = Math.min(130, W * 0.3), rowH = 24, R = 90;
  const max = niceMax(Math.max(...rows.map(val)));
  const label = (c: CityStats) => (m === 'share' ? `${fmt(val(c), 1)}%` : m === 'kmpm' ? fmt(val(c), 1) : fmt(val(c)));
  return (
    <Card cap={{ source: "Population: Dhar (2022), IIPS district projections 2012–2031 (District Demographics of India); WorldPop 2020 1 km, scaled to 2026. Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai.", subtitle: m === "share" ? "Share of each metro's 2026 district population living within 800 m of an open station (light: once every planned station opens)." : m === "kmpm" ? "Open route-km per million people (2026 district projections)." : "People per km² in each metro's districts, 2026 projection." }} title="Metro and the people it serves" sub={<>Population of each metro's districts projected for 2026 (IIPS district projections). <b>Within walking distance</b>: residents within 800 m of an open station (WorldPop, scaled to 2026). District densities include rural parts of large districts.</>}
      tools={<div className="seg">{([['share', 'Walking distance'], ['kmpm', 'Km per million'], ['density', 'Density']] as const).map(([k, l]) => <button key={k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>{l}</button>)}</div>}>
      <div ref={ref}>
        <svg width={W} height={rows.length * rowH + 6} viewBox={`0 0 ${W} ${rows.length * rowH + 6}`} className="chart">
          {rows.map((c, i) => (
            <g key={c.id} transform={`translate(0 ${i * rowH})`} onPointerMove={(e) => tip(e, <><b>{c.name}</b> · {c.districts.join(', ')}<br />2026: {fmtM(c.pop2026)} people ({fmt(c.density2026)}/km²) · 2031: {fmtM(c.pop2031)}<br />Within 800 m of an open station: {fmtM(c.within800Open)} ({fmt(c.shareWithin800 * 100, 1)}%)<br />Of all stations incl. future: {fmtM(c.within800All)}<br />{fmt(c.kmPerMillion, 1)} km open per million people</>)} onPointerLeave={untip}>
              <text x={L - 8} y={rowH / 2 + 4} className="label" textAnchor="end">{c.name}</text>
              {m === 'share' && <rect x={L} y={4} width={((W - L - R) * (c.within800All / Math.max(1, c.pop2026)) * 100) / max} height={rowH - 8} rx={2} fill="var(--cons)" opacity={0.6} />}
              <rect x={L} y={4} width={((W - L - R) * val(c)) / max} height={rowH - 8} rx={2} fill={m === 'density' ? 'var(--pop)' : 'var(--open)'} />
              <text x={L + Math.max((W - L - R) * val(c) / max, m === 'share' ? ((W - L - R) * (c.within800All / Math.max(1, c.pop2026)) * 100) / max : 0) + 6} y={rowH / 2 + 4} className="val">{label(c)}</text>
            </g>
          ))}
        </svg>
      </div>
      {m === 'share' && <Legend items={[{ label: 'Open stations', color: 'var(--open)' }, { label: 'Once every planned station opens', color: 'var(--cons)' }]} />}
    </Card>
  );
};

// ---------- 7. compare anything ----------
interface Metric { key: string; label: string; unit?: string; get: (c: CityStats) => number; d?: number }
const METRICS: Metric[] = [
  { key: 'kmOpen', label: 'Open length', unit: 'km', get: (c) => c.km.open, d: 1 },
  { key: 'kmTotal', label: 'Length incl. future', unit: 'km', get: (c) => c.kmTotal, d: 1 },
  { key: 'stations', label: 'Open stations', get: (c) => c.openStations },
  { key: 'spacing', label: 'Median station gap', unit: 'km', get: (c) => c.medianSpacing, d: 2 },
  { key: 'fare5', label: 'Fare for 5 km', unit: '₹', get: (c) => c.fareAt(5) },
  { key: 'fare10', label: 'Fare for 10 km', unit: '₹', get: (c) => c.fareAt(10) },
  { key: 'fare20', label: 'Fare for 20 km', unit: '₹', get: (c) => c.fareAt(20) },
  { key: 'perKm10', label: 'Fare per km (10 km trip)', unit: '₹/km', get: (c) => c.fareAt(10) / 10, d: 2 },
  { key: 'maxFare', label: 'Highest fare', unit: '₹', get: (c) => c.maxFare },
  { key: 'speed', label: 'Average speed', unit: 'km/h', get: (c) => c.avgSpeed ?? NaN, d: 1 },
  { key: 'headway', label: 'Peak headway (median line)', unit: 'min', get: (c) => c.peakHeadway, d: 1 },
  { key: 'lines', label: 'Lines (incl. future)', get: (c) => c.lines },
  { key: 'interchanges', label: 'Interchanges', get: (c) => c.interchanges },
  { key: 'pop', label: 'Population 2026', get: (c) => c.pop2026 },
  { key: 'density', label: 'District density 2026', unit: '/km²', get: (c) => c.density2026 },
  { key: 'growth', label: 'Population growth 2021–31', unit: '%', get: (c) => (c.pop2031 / c.pop2021 - 1) * 100, d: 1 },
  { key: 'kmpm', label: 'Open km per million people', get: (c) => c.kmPerMillion, d: 1 },
  { key: 'spm', label: 'Open stations per million', get: (c) => c.stationsPerMillion, d: 1 },
  { key: 'walk', label: 'People within 800 m (open)', get: (c) => c.within800Open },
  { key: 'walkShare', label: 'Share within 800 m (open)', unit: '%', get: (c) => c.shareWithin800 * 100, d: 1 },
  { key: 'perStation', label: 'People per open station', get: (c) => (c.openStations ? c.within800Open / c.openStations : NaN) },
  { key: 'stPerKm', label: 'Stations per open km', get: (c) => (c.km.open ? c.openStations / c.km.open : NaN), d: 2 },
  { key: 'farePerStop', label: 'Fare per stop (10 km trip)', unit: '₹', get: (c) => c.fareAt(10) / Math.max(1, 10 / c.medianSpacing), d: 1 },
];

const Scatter: React.FC<{ cities: CityStats[]; color: (id: string) => string }> = ({ cities, color }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const W = useWidth(ref);
  const [xk, setX] = useState('spacing');
  const [yk, setY] = useState('fare10');
  const [logX, setLogX] = useState(false);
  const mx = METRICS.find((m) => m.key === xk)!, my = METRICS.find((m) => m.key === yk)!;
  const pts = cities.map((c) => ({ c, x: mx.get(c), y: my.get(c) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && (!logX || p.x > 0));
  const H = 380, L = 56, B = 40, T = 14, R = 20;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = logX ? Math.log10(Math.min(...xs)) : 0, x1 = logX ? Math.log10(Math.max(...xs)) : niceMax(Math.max(...xs));
  const y1 = niceMax(Math.max(...ys, 1e-9));
  const X = (v: number) => L + ((W - L - R) * ((logX ? Math.log10(v) : v) - x0)) / ((x1 - x0) || 1);
  const Y = (v: number) => T + (H - T - B) * (1 - v / y1);
  // least-squares line and correlation
  const n = pts.length, mxv = xs.reduce((a, b) => a + b, 0) / n, myv = ys.reduce((a, b) => a + b, 0) / n;
  const sxy = pts.reduce((s, p) => s + (p.x - mxv) * (p.y - myv), 0), sxx = pts.reduce((s, p) => s + (p.x - mxv) ** 2, 0), syy = pts.reduce((s, p) => s + (p.y - myv) ** 2, 0);
  const r = sxy / Math.sqrt(sxx * syy || 1);
  const slope = sxy / (sxx || 1), icpt = myv - slope * mxv;
  const rmax = Math.max(...cities.map((c) => c.pop2026));
  return (
    <Card cap={{ source: "Network: India Metro app data (operators, Wikipedia, OpenStreetMap contributors), compiled by @reclaimchennai. Population: Dhar (2022), IIPS district projections 2012–2031 (District Demographics of India); WorldPop 2020 1 km, scaled to 2026.", subtitle: `${my.label} against ${mx.label.toLowerCase()} for every system; bubbles sized by 2026 population. r = ${fmt(r, 2)}.` }} title="Compare any two measures" wide sub="Each bubble is a system, sized by its 2026 population. The line is a straight-line fit; r is the correlation (1 = move together, 0 = unrelated) — with 19 systems, treat it as a hint, not proof."
      tools={<>
        <label>Across <select value={xk} onChange={(e) => setX(e.target.value)}>{METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
        <label>Up <select value={yk} onChange={(e) => setY(e.target.value)}>{METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
        <label className="chk"><input type="checkbox" checked={logX} onChange={(e) => setLogX(e.target.checked)} /> log</label>
      </>}>
      <div ref={ref}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="chart">
          {ticks(y1, 5).map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} className="grid" /><text x={L - 6} y={Y(t) + 4} className="axis" textAnchor="end">{fmt(t, my.d && t < 10 ? 1 : 0)}</text></g>)}
          {(logX ? Array.from({ length: Math.floor(x1) - Math.ceil(x0) + 1 }, (_, i) => 10 ** (Math.ceil(x0) + i)) : ticks(x1, 6)).map((t) => <text key={t} x={X(t)} y={H - 20} className="axis" textAnchor="middle">{fmt(t, mx.d && t < 10 ? 1 : 0)}</text>)}
          <text x={(W + L) / 2} y={H - 4} className="axis title" textAnchor="middle">{mx.label}{mx.unit ? ` (${mx.unit})` : ''}</text>
          <text transform={`translate(12 ${(H - B) / 2}) rotate(-90)`} className="axis title" textAnchor="middle">{my.label}{my.unit ? ` (${my.unit})` : ''}</text>
          {!logX && n > 2 && <line x1={X(Math.min(...xs))} x2={X(Math.max(...xs))} y1={Y(icpt + slope * Math.min(...xs))} y2={Y(icpt + slope * Math.max(...xs))} className="fit" />}
          {(() => { taken.length = 0; return null; })()}
          {pts.sort((a, b) => b.c.pop2026 - a.c.pop2026).map((p) => (
            <g key={p.c.id} onPointerMove={(e) => tip(e, <><b>{p.c.name}</b><br />{mx.label}: {fmt(p.x, mx.d ?? 0)}{mx.unit ? ` ${mx.unit}` : ''}<br />{my.label}: {fmt(p.y, my.d ?? 0)}{my.unit ? ` ${my.unit}` : ''}</>)} onPointerLeave={untip}>
              <circle cx={X(p.x)} cy={Y(p.y)} r={5 + 20 * Math.sqrt(p.c.pop2026 / rmax)} fill={color(p.c.id)} fillOpacity={0.35} stroke={color(p.c.id)} strokeWidth={1.5} />
              {labelFits(X(p.x), Y(p.y), p.c.name) && <text x={X(p.x)} y={Y(p.y) + 4} className="blabel" textAnchor="middle">{p.c.name}</text>}
            </g>
          ))}
        </svg>
      </div>
      <p className="note">r = {fmt(r, 2)} across {n} systems{!logX ? ` · fit: ${my.label.toLowerCase()} ≈ ${fmt(icpt, 2)} ${slope >= 0 ? '+' : '−'} ${fmt(Math.abs(slope), 3)} × ${mx.label.toLowerCase()}` : ''}</p>
    </Card>
  );
};

const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
/** Bubble names that would overlap an earlier (bigger) one are left to the tooltip. */
const labelFits = (x: number, y: number, t: string) => {
  const w = t.length * 6.4, r = { x0: x - w / 2, x1: x + w / 2, y0: y - 7, y1: y + 7 };
  if (taken.some((q) => q.x0 < r.x1 && q.x1 > r.x0 && q.y0 < r.y1 && q.y1 > r.y0)) return false;
  taken.push(r); return true;
};

// ---------- 8. tables ----------
const COLS: { key: string; label: string; get: (c: CityStats) => number | string; d?: number }[] = [
  { key: 'name', label: 'System', get: (c) => c.name },
  { key: 'agency', label: 'Operator', get: (c) => c.agency },
  { key: 'open', label: 'Open km', get: (c) => c.km.open, d: 1 },
  { key: 'cons', label: 'Building km', get: (c) => c.km.construction, d: 1 },
  { key: 'plan', label: 'Planned km', get: (c) => c.km.planned, d: 1 },
  { key: 'st', label: 'Open stations', get: (c) => c.openStations },
  { key: 'stAll', label: 'All stations', get: (c) => c.stations },
  { key: 'gap', label: 'Median gap km', get: (c) => c.medianSpacing, d: 2 },
  { key: 'f10', label: '₹ 10 km', get: (c) => c.fareAt(10) },
  { key: 'max', label: 'Max fare ₹', get: (c) => c.maxFare },
  { key: 'mode', label: 'Fare by', get: (c) => (c.fareMode === 'stations' ? 'stops' : 'km') },
  { key: 'speed', label: 'Speed km/h', get: (c) => c.avgSpeed ?? NaN, d: 1 },
  { key: 'pop', label: 'Pop. 2026', get: (c) => c.pop2026 },
  { key: 'walk', label: '≤800 m (open)', get: (c) => c.within800Open },
  { key: 'share', label: 'Share %', get: (c) => c.shareWithin800 * 100, d: 1 },
  { key: 'kmpm', label: 'Km / million', get: (c) => c.kmPerMillion, d: 1 },
];
const Systems: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: 'open', dir: -1 });
  const col = COLS.find((c) => c.key === sort.k)!;
  const rows = [...cities].sort((a, b) => { const x = col.get(a), y = col.get(b); return (typeof x === 'string' ? String(x).localeCompare(String(y)) : (Number(x) || 0) - (Number(y) || 0)) * sort.dir; });
  const csv = () => {
    const head = COLS.map((c) => c.label).join(',');
    const body = rows.map((r) => COLS.map((c) => { const v = c.get(r); return typeof v === 'number' ? (Number.isFinite(v) ? v.toFixed(c.d ?? 0) : '') : `"${v}"`; }).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`${head}\n${body}\n`], { type: 'text/csv' }));
    a.download = 'india-metro-systems.csv'; a.click();
  };
  const tot = (f: (c: CityStats) => number) => cities.reduce((s, c) => s + f(c), 0);
  return (
    <Card title="Every system" wide sub="Tap a heading to sort." tools={<button className="btn" onClick={csv}>Download CSV</button>}>
      <div className="tablewrap">
        <table>
          <thead><tr>{COLS.map((c) => <th key={c.key} onClick={() => setSort({ k: c.key, dir: sort.k === c.key ? (sort.dir === 1 ? -1 : 1) : -1 })} className={sort.k === c.key ? 'on' : ''}>{c.label}{sort.k === c.key ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.id}>{COLS.map((c) => { const v = c.get(r); return <td key={c.key} className={typeof v === 'number' ? 'num' : ''}>{typeof v === 'number' ? fmt(v, c.d ?? 0) : v}</td>; })}</tr>)}
            <tr className="total"><td>India</td><td /><td className="num">{fmt(tot((c) => c.km.open), 1)}</td><td className="num">{fmt(tot((c) => c.km.construction), 1)}</td><td className="num">{fmt(tot((c) => c.km.planned), 1)}</td>
              <td className="num">{fmt(tot((c) => c.openStations))}</td><td className="num">{fmt(tot((c) => c.stations))}</td><td colSpan={5} /><td className="num">{fmt(tot((c) => c.pop2026))}</td><td className="num">{fmt(tot((c) => c.within800Open))}</td><td colSpan={2} /></tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
};

const Lines: React.FC<{ cities: CityStats[] }> = ({ cities }) => {
  const [city, setCity] = useState('all');
  const rows = cities.filter((c) => city === 'all' || c.id === city).flatMap((c) => c.linesStats.map((l) => ({ c, l })));
  return (
    <Card title="Every line" wide sub="Length by status, stations, the median gap between them, scheduled time end to end (where the timetable is known) and trains at peak."
      tools={<select value={city} onChange={(e) => setCity(e.target.value)}><option value="all">All systems</option>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}>
      <div className="tablewrap tall">
        <table>
          <thead><tr><th>System</th><th>Line</th><th>Open km</th><th>Building km</th><th>Planned km</th><th>Stations</th><th>Median gap</th><th>End to end</th><th>Every</th></tr></thead>
          <tbody>
            {rows.map(({ c, l }) => {
              const s = [...l.spacing].sort((a, b) => a - b);
              return (
                <tr key={`${c.id}|${l.id}`}>
                  <td>{c.name}</td>
                  <td><i className="lc" style={{ background: l.color }}>{l.short}</i>{l.name}</td>
                  <td className="num">{fmt(l.km.open, 1)}</td><td className="num">{fmt(l.km.construction, 1)}</td><td className="num">{fmt(l.km.planned, 1)}</td>
                  <td className="num">{l.stations}</td><td className="num">{fmt(s[s.length >> 1] ?? 0, 2)} km</td>
                  <td className="num">{l.endToEndMin ? `${Math.round(l.endToEndMin)} min` : '—'}</td><td className="num">{l.headway} min</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
};

// ---------- theme ----------
const THEME_KEY = 'metro-db-theme';
const applyTheme = (t: 'light' | 'dark') => { document.documentElement.dataset.theme = t; };
(() => {
  let stored: string | null = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch { /* private mode */ }
  applyTheme(stored === 'light' || stored === 'dark' ? stored : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
})();
const ThemeToggle: React.FC = () => {
  const [t, setT] = useState(document.documentElement.dataset.theme as 'light' | 'dark');
  const flip = () => { const n = t === 'dark' ? 'light' : 'dark'; applyTheme(n); setT(n); try { localStorage.setItem(THEME_KEY, n); } catch { /* ignore */ } };
  return (
    <button className="ib theme" onClick={flip} aria-label={`Switch to ${t === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${t === 'dark' ? 'light' : 'dark'} theme`}>
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {t === 'dark' ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></> : <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />}
      </svg>
    </button>
  );
};

// ---------- page ----------
const App: React.FC = () => {
  const [data, setData] = useState<{ cities: CityStats[]; pop: PopData; generated: string } | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    Promise.all([fetch('/db/network.json').then((r) => r.json()), fetch('/db/population.json').then((r) => r.json())])
      .then(([n, p]: [{ generated: string; cities: NetCity[] }, PopData]) => setData({ cities: build(n.cities, p), pop: p, generated: n.generated }))
      .catch(() => setErr(true));
  }, []);
  const colorOf = useMemo(() => {
    const m = new Map<string, string>();
    data?.cities.forEach((c, i) => m.set(c.id, PALETTE[i % PALETTE.length]));
    return (id: string) => m.get(id) ?? '#888';
  }, [data]);
  if (err) return <p className="pad">Could not load the data.</p>;
  if (!data) return <p className="pad muted">Loading…</p>;
  const { cities, pop } = data;
  const sum = (f: (c: CityStats) => number) => cities.reduce((s, c) => s + f(c), 0);
  const open = sum((c) => c.km.open), cons = sum((c) => c.km.construction), plan = sum((c) => c.km.planned);
  const chn = cities.find((c) => c.id === 'chennai');
  return (
    <div className="page">
      <header className="top">
        <div className="topbar"><a href="/" className="back">← India Metro</a><ThemeToggle /></div>
        <h1>India's metros in numbers</h1>
        <p className="lede">All {cities.length} metro systems, from the same network data as the <a href="/">map app</a>: how long they are and will be, what a trip costs, how far apart stations are, and how many people live within walking distance. Data as of {data.generated}.</p>
      </header>

      <div className="kpis">
        <div><b>{fmt(open, 0)} km</b><span>open today</span></div>
        <div><b>{fmt(cons, 0)} km</b><span>under construction</span></div>
        <div><b>{fmt(plan, 0)} km</b><span>planned or sanctioned</span></div>
        <div><b>{fmt(open + cons + plan, 0)} km</b><span>all of it together</span></div>
        <div><b>{fmt(sum((c) => c.openStations))}</b><span>open stations ({fmt(sum((c) => c.stations))} with future)</span></div>
        <div><b>{fmtM(sum((c) => c.within800Open))}</b><span>people within 800 m of an open station</span></div>
        <div><b>{fmtM(sum((c) => c.pop2026))}</b><span>people in metro districts, 2026</span></div>
        <div><b>{fmt(open / (sum((c) => c.pop2026) / 1e6), 1)}</b><span>open km per million of them</span></div>
      </div>

      <div className="grid">
        <h2 className="section">Network</h2>
        <LengthBars cities={cities} />
        <Timeline cities={cities} />
        <People cities={cities} />
        <Spacing cities={cities} />
        <RidershipSection kmOpen={Object.fromEntries(cities.map((c) => [c.id, c.km.open]))} stations={Object.fromEntries(cities.map((c) => [c.id, c.openStations]))} names={Object.fromEntries(cities.map((c) => [c.id, c.name]))} />
        <h2 className="section">Fares</h2>
        <FareChart cities={cities} color={colorOf} />
        <FareTrips cities={cities} />
        {chn && (
          <Card title="Chennai up close" sub="GHSL 2025 at 100 m (the Chennai population density project) — finer than the all-India 1 km figures.">
            <div className="kpis small">
              <div><b>{fmtM(pop.chennaiGhsl.metroAreaBox)}</b><span>residents in the metro area box</span></div>
              <div><b>{fmtM(pop.chennaiGhsl.within800Open)}</b><span>within 800 m of an open station ({fmt((pop.chennaiGhsl.within800Open / pop.chennaiGhsl.metroAreaBox) * 100, 1)}%)</span></div>
              <div><b>{fmtM(pop.chennaiGhsl.within800All)}</b><span>once Phase 2 opens ({fmt((pop.chennaiGhsl.within800All / pop.chennaiGhsl.metroAreaBox) * 100, 1)}%)</span></div>
            </div>
            <h3>Most residents within 800 m (all stations, WorldPop 2026)</h3>
            <ol className="top5">{chn.topCatchments.map((t) => <li key={t.id}>{t.name} <span className="muted">{fmtM(t.people)}</span></li>)}</ol>
          </Card>
        )}
        <FinanceSection />
        <h2 className="section">Compare and look up</h2>
        <Scatter cities={cities} color={colorOf} />
        <Systems cities={cities} />
        <Lines cities={cities} />
        <Card title="How these numbers are made" wide>
          <ul className="method">
            <li><b>Ridership:</b> project-report forecasts against actual daily riders from Table 2A.5 as supplied (source noted on the chart); Chennai monthly figures from CMRL; latest daily figures for every system from operators, PIB, parliamentary answers and news (linked per system).</li>
            <li><b>Network:</b> the app's own data for each system (operators, Wikipedia, OpenStreetMap; see each city in the app). Route-km counts each stretch of track once. Distances come from published inter-station figures where we have them, otherwise 1.12 × the straight line between stations.</li>
            <li><b>Money:</b> each operator's audited standalone statement of profit and loss, read page by page from its annual reports (scanned reports by OCR, checked against the page image); each figure links to its page. Operating cost is total expenses less depreciation and interest; fare-box recovery is fare revenue divided by it. A year missing from the reports is left empty.</li>
            <li><b>Status and dates:</b> open, under construction or planned per section, with the operator's target year; a section without a date is counted in 2035.</li>
            <li><b>Fares:</b> the published token fare tables (by kilometre or by stops travelled), without smart-card discounts. Stop-based fares are converted to distance using every pair of stations on each line.</li>
            <li><b>Population:</b> {pop.source.projection}. Each system uses its Census-2011 districts ({cities.map((c) => `${c.name}: ${c.districts.join(', ')}`).join('; ')}). Districts include rural land, so densities understate the cities' cores.</li>
            <li><b>Walking distance:</b> {pop.source.catchment}. Chennai also: {pop.source.chennai_ghsl}.</li>
            <li>Made by <a href="https://x.com/reclaimchennai">@reclaimchennai</a> · <a href="/builder/">Metro Builder</a> · <a href="/posters/">posters</a></li>
          </ul>
        </Card>
      </div>
      <TipLayer />
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
