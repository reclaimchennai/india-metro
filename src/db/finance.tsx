import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from './card';
import { fmt } from './model';

/**
 * Money: each metro operator's audited accounts, year by year (public/db/finance.json, built by
 * scripts/finance_build.py from the figures read out of the annual reports, each with its report
 * and page). Every number shown is from a statement of profit and loss or arithmetic on one.
 */

type Field = 'revenue_from_operations' | 'fare_revenue' | 'non_fare_revenue' | 'other_income' | 'total_income' | 'employee_cost'
  | 'finance_cost' | 'depreciation' | 'other_expenses' | 'total_expenses' | 'profit_before_tax' | 'tax' | 'profit_after_tax'
  | 'annual_ridership_lakh' | 'avg_daily_ridership' | 'route_km' | 'operating_cost' | 'operating_ratio' | 'farebox_recovery';
interface Src { file: string | null; page: number | null; quote: string | null; url: string | null }
interface Year { fy: string; from: string; values: Partial<Record<Field, number | null>>; sources: Partial<Record<Field, Src>>; restated: Partial<Record<Field, Src & { value: number }>>; notes: string }
interface Op { id: string; name: string; runs: string; cities: string[]; years: Year[] }
interface FinanceData { generated: string; unit: string; operators: Op[] }

const COLORS = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42a5c4', '#f032e6', '#9a9a1a', '#e3a21a', '#469990', '#9a6324', '#800000', '#2d8a6b', '#808000', '#000075', '#e8708a', '#6b6bd6'];
const LABEL: Record<Field, string> = {
  revenue_from_operations: 'Revenue from operations', fare_revenue: 'Fare revenue', non_fare_revenue: 'Non-fare revenue', other_income: 'Other income',
  total_income: 'Total income', employee_cost: 'Employee cost', finance_cost: 'Interest (finance cost)', depreciation: 'Depreciation',
  other_expenses: 'Other expenses', total_expenses: 'Total expenses', profit_before_tax: 'Profit or loss before tax', tax: 'Tax',
  profit_after_tax: 'Profit or loss after tax', annual_ridership_lakh: 'Riders in the year (lakh)', avg_daily_ridership: 'Riders a day',
  route_km: 'Route km', operating_cost: 'Operating cost', operating_ratio: 'Operating ratio', farebox_recovery: 'Fare-box recovery',
};
const PCT: Field[] = ['operating_ratio', 'farebox_recovery'];
const SOURCE = 'Audited statements of profit and loss in each operator\'s annual report (standalone), read page by page; figures in ₹ crore. metro.reclaimchennai.city/db';
const cr = (n: number | null | undefined, d = 0) => (n == null ? '—' : `${n < 0 ? '−' : ''}₹${fmt(Math.abs(n), Math.abs(n) < 10 ? 1 : d)} cr`);
const pct = (n: number | null | undefined) => (n == null ? '—' : `${fmt(n, 0)}%`);
const show = (f: Field, n: number | null | undefined) => (PCT.includes(f) ? pct(n) : f === 'annual_ridership_lakh' ? (n == null ? '—' : `${fmt(n, 1)} lakh`) : f === 'avg_daily_ridership' || f === 'route_km' ? (n == null ? '—' : fmt(n, f === 'route_km' ? 1 : 0)) : cr(n));
const fyEnd = (fy: string) => Number(fy.slice(0, 4)) + 1;
const val = (y: Year | undefined, f: Field) => (y ? y.values[f] ?? null : null);
/** A year counts when its accounts are there (total income stated). */
const hasAccounts = (y: Year) => y.values.total_income != null && y.values.total_expenses != null;
/** Riders in the year: the stated annual figure, or the stated daily average × 365. */
const ridersLakh = (y: Year): { v: number; est: boolean } | null => {
  const a = y.values.annual_ridership_lakh;
  if (a) return { v: a, est: false };
  const d = y.values.avg_daily_ridership;
  return d ? { v: (d * 365) / 1e5, est: true } : null;
};

const useW = (ref: React.RefObject<HTMLDivElement | null>) => {
  const [w, setW] = useState(800);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, [ref]);
  return w;
};
const niceMax = (v: number) => { const p = 10 ** Math.floor(Math.log10(v || 1)); const m = v / p; return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => m <= k) ?? 10) * p; };
const ticks = (max: number, n = 4) => Array.from({ length: n + 1 }, (_, i) => (max / n) * i);

/** The year to compare: one financial year for everyone, or each operator's latest. */
const pick = (o: Op, fy: string) => (fy === 'latest' ? [...o.years].reverse().find(hasAccounts) : o.years.find((y) => y.fy === fy && hasAccounts(y)));
const YearSelect: React.FC<{ fy: string; set: (v: string) => void; years: string[] }> = ({ fy, set, years }) => (
  <label>Year <select value={fy} onChange={(e) => set(e.target.value)}>
    <option value="latest">latest for each</option>
    {years.map((y) => <option key={y} value={y}>{y}</option>)}
  </select></label>
);

// ---------- fares against running costs ----------
const FaresVsCosts: React.FC<{ ops: Op[]; years: string[] }> = ({ ops, years }) => {
  const [fy, setFy] = useState('2024-25');
  const [rel, setRel] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const rows = ops.map((o) => ({ o, y: pick(o, fy) })).filter((r): r is { o: Op; y: Year } => !!r.y && (r.y.values.operating_cost ?? 0) > 0 && (r.y.values.revenue_from_operations ?? 0) > 0)
    .sort((a, b) => (rel ? (b.y.values.farebox_recovery ?? -1) - (a.y.values.farebox_recovery ?? -1) : (b.y.values.operating_cost ?? 0) - (a.y.values.operating_cost ?? 0)));
  // in shares, each operator's running cost is 100
  const k = (y: Year) => (rel ? 100 / (y.values.operating_cost || 1) : 1);
  const max = niceMax(Math.max(...rows.flatMap((r) => [(r.y.values.operating_cost ?? 0) * k(r.y), (r.y.values.revenue_from_operations ?? 0) * k(r.y)])));
  const narrow = W < 520;
  const L = narrow ? 76 : Math.min(190, W * 0.34), R = narrow ? 104 : 92, rowH = 34, H = rows.length * rowH + 26;
  const x = (v: number) => L + ((W - L - R) * v) / max;
  return (
    <Card wide title="Fares against what it costs to run" sub="Each operator's running costs for the year (everything except depreciation and interest) against its fare revenue and all its operating revenue. The percentage is how much of the running cost fares paid for (fare-box recovery)."
      tools={<><YearSelect fy={fy} set={setFy} years={years} /><div className="seg"><button className={rel ? 'on' : ''} onClick={() => setRel(true)}>% of running cost</button><button className={rel ? '' : 'on'} onClick={() => setRel(false)}>₹ crore</button></div></>}
      cap={{ source: SOURCE, legend: [{ label: 'Operating cost', color: '#b9b6ad' }, { label: 'Revenue from operations', color: '#7fb2e5' }, { label: 'Fare revenue', color: '#2f6fd6' }] }}>
      <div className="legend"><span><i style={{ background: '#b9b6ad' }} />Operating cost</span><span><i style={{ background: '#7fb2e5' }} />Revenue from operations</span><span><i style={{ background: 'var(--accent)' }} />Fare revenue</span></div>
      <div ref={ref}>
        <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {ticks(max, narrow ? 2 : rel ? Math.max(2, Math.min(8, Math.round(max / 50))) : 4).map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={0} y2={H - 20} className="grid" /><text x={x(t)} y={H - 6} className="axis" textAnchor="middle">{rel ? `${fmt(t)}%` : fmt(t)}</text></g>)}
          {rel && <line x1={x(100)} x2={x(100)} y1={0} y2={H - 20} stroke="var(--muted)" strokeDasharray="4 3" />}
          {rows.map(({ o, y }, i) => {
            const m = k(y), top = i * rowH;
            const v = { ...y.values, operating_cost: (y.values.operating_cost ?? 0) * m, revenue_from_operations: (y.values.revenue_from_operations ?? 0) * m, fare_revenue: y.values.fare_revenue == null ? null : y.values.fare_revenue * m };
            return (
              <g key={o.id} transform={`translate(0 ${top})`}>
                <title>{`${o.name} ${y.fy}: operating cost ${cr(y.values.operating_cost)}, revenue from operations ${cr(y.values.revenue_from_operations)}, fares ${cr(y.values.fare_revenue)}`}</title>
                <text x={L - 8} y={narrow ? 19 : 14} className="label" textAnchor="end">{narrow ? o.id : o.runs.replace(/ \(PPP\)/, '')}</text>
                {!narrow && <text x={L - 8} y={27} className="axis" textAnchor="end">{o.id}{fy === 'latest' ? ` · ${y.fy}` : ''}</text>}
                <rect x={L} y={3} width={Math.max(0, x(v.operating_cost ?? 0) - L)} height={11} fill="#b9b6ad" rx={2} />
                <rect x={L} y={16} width={Math.max(0, x(v.revenue_from_operations ?? 0) - L)} height={11} fill="#7fb2e5" rx={2} />
                {v.fare_revenue != null && <rect x={L} y={16} width={Math.max(0, x(v.fare_revenue) - L)} height={11} fill="var(--accent)" rx={2} />}
                <text x={Math.max(x(v.operating_cost ?? 0), x(v.revenue_from_operations ?? 0)) + 6} y={21} className="val">{v.farebox_recovery != null ? `${fmt(v.farebox_recovery, 0)}%${narrow ? '' : ' from fares'}` : 'no fare split'}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="note">Delhi's revenue and costs include work it does for other agencies (deposit works and consultancy); Hyderabad's include real-estate income. Their percentages are not like for like with the others.</p>
    </Card>
  );
};

// ---------- where the money comes from / goes ----------
const Stacked: React.FC<{ ops: Op[]; years: string[]; mode: 'in' | 'out' }> = ({ ops, years, mode }) => {
  const [fy, setFy] = useState('2024-25');
  const [share, setShare] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const parts = mode === 'in'
    ? [{ k: 'Fares', c: '#2f6fd6', f: (y: Year) => y.values.fare_revenue ?? null },
      { k: 'Other operating revenue', c: '#7fb2e5', f: (y: Year) => (y.values.revenue_from_operations != null && y.values.fare_revenue != null ? y.values.revenue_from_operations - y.values.fare_revenue : y.values.revenue_from_operations ?? null) },
      { k: 'Other income (grants, interest)', c: '#e3a21a', f: (y: Year) => y.values.other_income ?? null }]
    : [{ k: 'Running the railway', c: '#8a8780', f: (y: Year) => y.values.operating_cost ?? null },
      { k: 'Depreciation', c: '#c08a5a', f: (y: Year) => y.values.depreciation ?? null },
      { k: 'Interest', c: '#c62f2f', f: (y: Year) => y.values.finance_cost ?? null }];
  const rows = ops.map((o) => ({ o, y: pick(o, fy) })).filter((r): r is { o: Op; y: Year } => !!r.y)
    .map((r) => ({ ...r, v: parts.map((p) => Math.max(0, p.f(r.y) ?? 0)) })).filter((r) => r.v.some((x) => x > 0))
    .sort((a, b) => b.v.reduce((s, x) => s + x, 0) - a.v.reduce((s, x) => s + x, 0));
  const max = share ? 100 : niceMax(Math.max(...rows.map((r) => r.v.reduce((s, x) => s + x, 0))));
  const L = Math.min(170, W * 0.32), R = 70, rowH = 24, H = rows.length * rowH + 26, nT = W < 520 ? 2 : 4;
  const x = (v: number) => L + ((W - L - R) * v) / max;
  return (
    <Card title={mode === 'in' ? 'Where the money comes from' : 'Where the money goes'}
      sub={mode === 'in' ? 'Income in the year: fares, other operating revenue (rent, advertising, parking, consultancy) and other income — mostly government grants released to the accounts, and interest.' : 'Spending in the year: running the railway and the company, depreciation of what was built, and interest on loans.'}
      tools={<><YearSelect fy={fy} set={setFy} years={years} /><div className="seg"><button className={share ? 'on' : ''} onClick={() => setShare(true)}>Shares</button><button className={share ? '' : 'on'} onClick={() => setShare(false)}>₹ crore</button></div></>}
      cap={{ source: SOURCE, legend: parts.map((p) => ({ label: p.k, color: p.c })) }}>
      <div className="legend">{parts.map((p) => <span key={p.k}><i style={{ background: p.c }} />{p.k}</span>)}</div>
      <div ref={ref}>
        <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {ticks(max, nT).map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={0} y2={H - 20} className="grid" /><text x={x(t)} y={H - 6} className="axis" textAnchor="middle">{share ? `${t}%` : fmt(t)}</text></g>)}
          {rows.map(({ o, y, v }, i) => {
            const tot = v.reduce((s, z) => s + z, 0);
            let acc = 0;
            return (
              <g key={o.id} transform={`translate(0 ${i * rowH})`}>
                <title>{`${o.name} ${y.fy}: ${parts.map((p, k) => `${p.k.toLowerCase()} ${cr(v[k])}`).join(', ')}`}</title>
                <text x={L - 8} y={15} className="label" textAnchor="end">{o.id}{fy === 'latest' ? ` ${y.fy.slice(2)}` : ''}</text>
                {v.map((z, k) => { const a = share ? (acc / tot) * 100 : acc, b = share ? ((acc + z) / tot) * 100 : acc + z; acc += z; return <rect key={k} x={x(a)} y={4} width={Math.max(0, x(b) - x(a))} height={15} fill={parts[k].c} />; })}
                <text x={x(share ? 100 : tot) + 6} y={15} className="axis">{cr(tot)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
};

// ---------- year by year ----------
const TREND_FIELDS: Field[] = ['fare_revenue', 'revenue_from_operations', 'total_income', 'operating_cost', 'farebox_recovery', 'operating_ratio', 'depreciation', 'finance_cost', 'profit_after_tax', 'annual_ridership_lakh', 'route_km'];
const Trends: React.FC<{ ops: Op[]; color: (id: string) => string }> = ({ ops, color }) => {
  const [f, setF] = useState<Field>('profit_after_tax');
  const [on, setOn] = useState<string[]>(['DMRC', 'BMRCL', 'CMRL', 'LTMRHL', 'MAHAMETRO', 'GMRC']);
  const [allYears, setAllYears] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const W = useW(ref);
  const series = ops.filter((o) => on.includes(o.id)).map((o) => ({ o, pts: o.years.map((y) => ({ fy: y.fy, v: val(y, f) }))
    .filter((p): p is { fy: string; v: number } => p.v != null && (allYears || fyEnd(p.fy) >= 2010)) })).filter((s) => s.pts.length);
  const all = series.flatMap((s) => s.pts);
  const x0 = Math.min(...all.map((p) => fyEnd(p.fy)), 2015), x1 = Math.max(...all.map((p) => fyEnd(p.fy)), 2026);
  const lo = Math.min(0, ...all.map((p) => p.v)), hi = Math.max(0, ...all.map((p) => p.v));
  // one even step across the whole range, through zero
  const raw = (hi - lo) / 6 || 1, p10 = 10 ** Math.floor(Math.log10(raw)), step = ([1, 2, 2.5, 5, 10].find((m) => m * p10 >= raw) ?? 10) * p10;
  const top = Math.ceil(hi / step) * step || step, bot = Math.floor(lo / step) * step;
  const L = 64, R = 16, T = 10, B = 24, H = 330;
  const X = (yr: number) => L + ((W - L - R) * (yr - x0)) / Math.max(1, x1 - x0), Y = (v: number) => T + ((H - T - B) * (top - v)) / (top - bot || 1);
  const yt = Array.from({ length: Math.round((top - bot) / step) + 1 }, (_, i) => bot + i * step);
  // end labels, nudged apart where lines finish close together
  const ends = series.map((s) => { const p = s.pts[s.pts.length - 1]; return { id: s.o.id, x: X(fyEnd(p.fy)) + 5, y: Y(p.v) + 4 }; }).sort((p, q) => p.y - q.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 12 && Math.abs(ends[i].x - ends[i - 1].x) < 60) ends[i].y = ends[i - 1].y + 12;
  const endOf = new Map(ends.map((e) => [e.id, e]));
  return (
    <Card wide title="Year by year" sub="Pick a measure and the operators to compare. Each point is one financial year (April to March) from that year's audited accounts, or the next year's report where its own is missing."
      tools={<><select value={f} onChange={(e) => setF(e.target.value as Field)}>{TREND_FIELDS.map((k) => <option key={k} value={k}>{LABEL[k]}</option>)}</select><div className="seg"><button className={allYears ? '' : 'on'} onClick={() => setAllYears(false)}>Since 2010</button><button className={allYears ? 'on' : ''} onClick={() => setAllYears(true)}>All years</button></div></>}
      cap={{ source: SOURCE, subtitle: LABEL[f], legend: series.map((s) => ({ label: s.o.id, color: color(s.o.id) })) }}>
      <div ref={ref}>
        <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          {yt.map((t) => <g key={t}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} className="grid" style={t === 0 ? { stroke: 'var(--muted)' } : undefined} /><text x={L - 6} y={Y(t) + 4} className="axis" textAnchor="end">{PCT.includes(f) ? `${fmt(t)}%` : fmt(t)}</text></g>)}
          {Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).filter((yr) => (yr - x0) % Math.max(1, Math.ceil((x1 - x0) / 10)) === 0).map((yr) => <text key={yr} x={X(yr)} y={H - 6} className="axis" textAnchor="middle">{yr}</text>)}
          {series.map((s) => (
            <g key={s.o.id}>
              <path d={s.pts.map((p, k) => `${k ? 'L' : 'M'}${X(fyEnd(p.fy))} ${Y(p.v)}`).join('')} fill="none" stroke={color(s.o.id)} strokeWidth={2.2} />
              {s.pts.map((p) => <circle key={p.fy} cx={X(fyEnd(p.fy))} cy={Y(p.v)} r={3} fill={color(s.o.id)}><title>{`${s.o.id} ${p.fy}: ${show(f, p.v)}`}</title></circle>)}
              <text x={endOf.get(s.o.id)!.x} y={endOf.get(s.o.id)!.y} className="blabel" style={{ fill: color(s.o.id) }}>{s.o.id}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="chips">
        {ops.map((o) => <button key={o.id} className={`chip${on.includes(o.id) ? ' on' : ''}`} onClick={() => setOn(on.includes(o.id) ? on.filter((x) => x !== o.id) : [...on, o.id])}><i style={{ background: color(o.id) }} />{o.id}</button>)}
      </div>
    </Card>
  );
};

// ---------- per passenger ----------
const PerRider: React.FC<{ ops: Op[] }> = ({ ops }) => {
  const rows = ops.flatMap((o) => {
    const y = [...o.years].reverse().find((z) => hasAccounts(z) && ridersLakh(z) && (z.values.fare_revenue ?? 0) > 0);
    if (!y) return [];
    const r = ridersLakh(y)!, n = r.v * 1e5;
    const per = (v: number | null | undefined) => (v == null ? null : (v * 1e7) / n);
    return [{ o, y, est: r.est, riders: r.v, fare: per(y.values.fare_revenue), cost: per(y.values.operating_cost), all: per((y.values.operating_cost ?? 0) + (y.values.depreciation ?? 0) + (y.values.finance_cost ?? 0)) }];
  }).sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));
  const rs = (n: number | null) => (n == null ? '—' : `₹${fmt(n, 0)}`);
  return (
    <Card title="Per passenger" sub="Each operator's latest year with both accounts and a stated ridership: fares collected, running cost, and all costs (with depreciation and interest) per passenger trip.">
      <div className="tablewrap"><table>
        <thead><tr><th>Operator</th><th>Year</th><th className="num">Riders</th><th className="num">Fare per trip</th><th className="num">Running cost per trip</th><th className="num">All costs per trip</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.o.id}><td>{r.o.runs}</td><td>{r.y.fy}</td><td className="num">{fmt(r.riders, 1)} lakh{r.est ? '*' : ''}</td><td className="num">{rs(r.fare)}</td><td className="num">{rs(r.cost)}</td><td className="num">{rs(r.all)}</td></tr>
        ))}</tbody>
      </table></div>
      <p className="note">* daily average stated in the report × 365. Delhi counts passenger journeys (each line boarded), the others count trips.</p>
    </Card>
  );
};

// ---------- compare two ----------
const COMPARE: Field[] = ['fare_revenue', 'non_fare_revenue', 'revenue_from_operations', 'other_income', 'total_income', 'employee_cost', 'operating_cost', 'depreciation', 'finance_cost', 'total_expenses', 'profit_before_tax', 'profit_after_tax', 'farebox_recovery', 'operating_ratio', 'annual_ridership_lakh', 'avg_daily_ridership', 'route_km'];
const Compare: React.FC<{ ops: Op[]; years: string[] }> = ({ ops, years }) => {
  const [a, setA] = useState('BMRCL');
  const [b, setB] = useState('CMRL');
  const [fy, setFy] = useState('2024-25');
  const oa = ops.find((o) => o.id === a)!, ob = ops.find((o) => o.id === b)!;
  const ya = oa && pick(oa, fy), yb = ob && pick(ob, fy);
  const cell = (y: Year | undefined, f: Field) => {
    const v = val(y, f), s = y?.sources[f];
    if (v == null) return '—';
    return s?.url ? <a href={`${s.url}#page=${s.page ?? 1}`} target="_blank" rel="noreferrer" title={`${s.file}, page ${s.page}: ${s.quote ?? ''}`}>{show(f, v)}</a> : show(f, v);
  };
  const sel = (v: string, set: (x: string) => void) => <select value={v} onChange={(e) => set(e.target.value)}>{ops.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.runs}</option>)}</select>;
  return (
    <Card title="Compare two operators" sub="Side by side for one year. Each figure links to the page of the report it is from."
      tools={<>{sel(a, setA)} {sel(b, setB)} <YearSelect fy={fy} set={setFy} years={years} /></>}>
      <div className="tablewrap"><table>
        <thead><tr><th></th><th className="num">{a} {ya ? ya.fy : ''}</th><th className="num">{b} {yb ? yb.fy : ''}</th></tr></thead>
        <tbody>{COMPARE.map((f) => <tr key={f}><td>{LABEL[f]}</td><td className="num">{cell(ya, f)}</td><td className="num">{cell(yb, f)}</td></tr>)}</tbody>
      </table></div>
      {(!ya || !yb) && <p className="note">{!ya ? a : b} has no accounts for {fy}.</p>}
    </Card>
  );
};

// ---------- every figure ----------
const TABLE: Field[] = ['fare_revenue', 'revenue_from_operations', 'other_income', 'total_income', 'employee_cost', 'operating_cost', 'depreciation', 'finance_cost', 'total_expenses', 'profit_before_tax', 'tax', 'profit_after_tax', 'farebox_recovery', 'operating_ratio', 'annual_ridership_lakh', 'avg_daily_ridership', 'route_km'];
const AllFigures: React.FC<{ ops: Op[] }> = ({ ops }) => {
  const [op, setOp] = useState('ALL');
  const rows = ops.filter((o) => op === 'ALL' || o.id === op).flatMap((o) => [...o.years].reverse().map((y) => ({ o, y })));
  const csv = () => {
    const head = ['operator', 'financial_year', 'from', ...TABLE, 'notes'];
    const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const lines = rows.map(({ o, y }) => [o.id, y.fy, y.from, ...TABLE.map((f) => (y.values[f] == null ? '' : String(y.values[f]))), esc(y.notes)].join(','));
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const u = URL.createObjectURL(blob), el = document.createElement('a');
    el.href = u; el.download = 'india-metro-finances.csv'; el.click(); URL.revokeObjectURL(u);
  };
  return (
    <Card wide title="Every figure" sub="All operator-years, ₹ crore. Each figure links to its page in the operator's report (hover for the line as printed). A dagger marks a figure a later report restated."
      tools={<><select value={op} onChange={(e) => setOp(e.target.value)}><option value="ALL">All operators</option>{ops.map((o) => <option key={o.id} value={o.id}>{o.id} · {o.runs}</option>)}</select><button className="btn" onClick={csv}>Download CSV</button></>}>
      <div className="tablewrap tall"><table>
        <thead><tr><th>Operator</th><th>Year</th>{TABLE.map((f) => <th key={f} className="num">{LABEL[f]}</th>)}</tr></thead>
        <tbody>{rows.map(({ o, y }) => (
          <tr key={o.id + y.fy}><td title={o.name}>{o.id}</td><td title={y.from}>{y.fy}</td>
            {TABLE.map((f) => {
              const v = y.values[f], s = y.sources[f], rs = y.restated[f];
              if (v == null) return <td key={f} className="num muted">—</td>;
              const t = `${s?.file ?? ''}${s?.page ? `, page ${s.page}` : ''}${s?.quote ? `: ${s.quote}` : ''}${rs ? `\nRestated in ${rs.file}: ${show(f, rs.value)}` : ''}`;
              return <td key={f} className="num" title={t}>{s?.url ? <a href={`${s.url}#page=${s.page ?? 1}`} target="_blank" rel="noreferrer">{show(f, v)}</a> : show(f, v)}{rs ? '†' : ''}</td>;
            })}
          </tr>
        ))}</tbody>
      </table></div>
    </Card>
  );
};

export const FinanceSection: React.FC = () => {
  const [d, setD] = useState<FinanceData | null>(null);
  useEffect(() => { fetch('/db/finance.json').then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); }, []);
  const ops = useMemo(() => (d ? d.operators.filter((o) => o.years.some(hasAccounts)) : []), [d]);
  const color = useMemo(() => { const m = new Map(ops.map((o, i) => [o.id, COLORS[i % COLORS.length]])); return (id: string) => m.get(id) ?? '#888'; }, [ops]);
  const years = useMemo(() => [...new Set(ops.flatMap((o) => o.years.filter(hasAccounts).map((y) => y.fy)))].sort().reverse().filter((y) => y >= '2012'), [ops]);
  if (!d) return null;
  // the year nearly every operator has published
  const FY = '2024-25';
  const inFY = ops.map((o) => o.years.find((y) => y.fy === FY && hasAccounts(y))).filter((y): y is Year => !!y);
  const sum = (f: Field) => inFY.reduce((s, y) => s + (y.values[f] ?? 0), 0);
  const covered = inFY.filter((y) => (y.values.farebox_recovery ?? 0) >= 100).length;
  const withFares = inFY.filter((y) => y.values.farebox_recovery != null).length;
  return (
    <>
      <h2 className="section">Money</h2>
      <div className="kpis" style={{ gridColumn: '1 / -1', margin: '0' }}>
        <div><b>{cr(sum('fare_revenue'))}</b><span>fares collected, {FY}, {inFY.length} operators</span></div>
        <div><b>{cr(sum('revenue_from_operations'))}</b><span>revenue from operations, {FY}</span></div>
        <div><b>{cr(sum('operating_cost'))}</b><span>running costs (before depreciation and interest), {FY}</span></div>
        <div><b>{cr(sum('profit_after_tax'))}</b><span>profit or loss after tax, all operators together, {FY}</span></div>
        <div><b>{cr(sum('depreciation'))}</b><span>depreciation, {FY}</span></div>
        <div><b>{cr(sum('finance_cost'))}</b><span>interest on loans, {FY}</span></div>
        <div><b>{covered} of {withFares}</b><span>operators whose fares covered their running costs, {FY}</span></div>
        <div><b>{inFY.filter((y) => (y.values.profit_after_tax ?? 0) > 0).length} of {inFY.length}</b><span>made a profit after tax, {FY}</span></div>
      </div>
      <FaresVsCosts ops={ops} years={years} />
      <Stacked ops={ops} years={years} mode="in" />
      <Stacked ops={ops} years={years} mode="out" />
      <Trends ops={ops} color={color} />
      <PerRider ops={ops} />
      <Compare ops={ops} years={years} />
      <AllFigures ops={ops} />
    </>
  );
};
