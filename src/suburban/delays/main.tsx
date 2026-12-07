import { useEffect, useMemo, useState, type PointerEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './delays.css';

/**
 * How late the suburban trains run, from the daily summaries of scripts/suburban_live.py
 * (live-<city>-history.json). Only trains' own position reports count; timetable projections do not.
 */

type Cell = [n: number, sum: number, late: number];
interface LineDay { runs: number; late: number; sum: number; absent: number }
interface Day {
  date: string; timetable: string | null; coverage: number; open?: boolean;
  expected: number; ran: number; projected: number; absent: number | null; unlisted: number;
  runs: number; late: number; median: number | null; p90: number | null; passes: number;
  hours: Cell[]; lines: Record<string, LineDay>; ntes: [number, number] | null;
}
interface History {
  city: string; updatedAt: string; timetable: string | null; timetableFrom: string; onTimeMinutes: number;
  lines: Record<string, { name: string; color: string }>; days: Day[]; recentDays: number;
  stations: [string, string, ...Cell][]; trains: [string, string, ...Cell][]; absent: [string, string, number][];
}

const CITIES = [['chennai', 'Chennai'], ['mumbai', 'Mumbai'], ['kolkata', 'Kolkata'], ['delhi', 'Delhi NCR']] as const;
const RANGES = [['30', '30 days', 30], ['90', '90 days', 90], ['365', '1 year', 365], ['all', 'All', Infinity]] as const;
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FIRST_HOUR = 4, LAST_HOUR = 23;
const BINS = [10, 20, 30, 45, 60, 80];        // share of trains late, the edges of the heatmap's steps
const MIN_CELL = 5;                           // fewer passes than this leave a cell blank
const MONTHLY_AFTER = 120;                    // days shown before the bars become months

const feed = (city: string) => `${import.meta.env.DEV ? '' : 'https://metro.reclaimchennai.city'}/service/live-${city}-history.json`;
const pct = (late: number, n: number) => (n ? Math.round((late / n) * 100) : 0);
const fullDate = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const shortDate = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const monthName = (m: string) => new Date(`${m}-15T12:00:00+05:30`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const weekdayOf = (d: string) => (new Date(`${d}T12:00:00+05:30`).getUTCDay() + 6) % 7;
const num = (n: number) => n.toLocaleString('en-IN');
const mins = (n: number | null) => (n === null ? '–' : `${n} min`);
const hourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

interface Tip { x: number; y: number; title: string; lines: string[] }
const useTip = () => {
  const [tip, setTip] = useState<Tip | null>(null);
  const on = (title: string, lines: string[]) => ({
    onPointerEnter: (e: PointerEvent) => setTip({ x: e.clientX, y: e.clientY, title, lines }),
    onPointerMove: (e: PointerEvent) => setTip({ x: e.clientX, y: e.clientY, title, lines }),
    onPointerLeave: () => setTip(null),
    onClick: (e: { clientX: number; clientY: number }) => setTip({ x: e.clientX, y: e.clientY, title, lines }),
  });
  return { tip, on, clear: () => setTip(null) };
};

const Tooltip = ({ tip }: { tip: Tip | null }) => {
  if (!tip) return null;
  const left = Math.max(8, Math.min(window.innerWidth - 228, tip.x + 12));
  const top = tip.y > 150 ? tip.y - 12 : tip.y + 16;
  return (
    <div className="tip" style={{ left, top, transform: tip.y > 150 ? 'translateY(-100%)' : undefined }}>
      <b>{tip.title}</b>
      {tip.lines.map((l) => <div key={l}>{l}</div>)}
    </div>
  );
};

const Tile = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="tile">
    <div className="tile-label">{label}</div>
    <div className="tile-value">{value}</div>
    {note && <div className="tile-note">{note}</div>}
  </div>
);

const Card = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="card">
    <h2>{title}</h2>
    {note && <p className="note">{note}</p>}
    {children}
  </section>
);

interface Bar { key: string; label: string; runs: number; late: number; absent: number; faint: boolean; changed: string | null; lines: string[]; title: string }

const barsFor = (days: Day[]): Bar[] => {
  if (days.length <= MONTHLY_AFTER) {
    return days.map((d, i) => ({
      key: d.date, label: shortDate(d.date), runs: d.runs, late: d.late, absent: d.absent ?? 0, faint: !!d.open || d.coverage < 0.9,
      changed: i && d.timetable !== days[i - 1].timetable ? d.timetable : null, title: fullDate(d.date),
      lines: [`${pct(d.late, d.runs)}% of ${num(d.runs)} runs late`, `Typical delay ${mins(d.median)}`,
        ...(d.absent === null ? [] : [`${num(d.absent)} of ${num(d.expected)} trains not seen`]),
        ...(d.open ? ['Day not finished'] : d.coverage < 0.9 ? [`Only ${Math.round(d.coverage * 100)}% of the day logged`] : [])],
    }));
  }
  const months = new Map<string, Day[]>();
  for (const d of days) months.set(d.date.slice(0, 7), [...(months.get(d.date.slice(0, 7)) ?? []), d]);
  let prev: string | null = null;
  return [...months].map(([m, ds]) => {
    const runs = ds.reduce((a, d) => a + d.runs, 0), late = ds.reduce((a, d) => a + d.late, 0), absent = ds.reduce((a, d) => a + (d.absent ?? 0), 0);
    const tt = ds[ds.length - 1].timetable;
    const changed = prev !== null && tt !== prev ? tt : null;
    prev = tt;
    return { key: m, label: monthName(m), runs, late, absent, faint: false, changed, title: monthName(m), lines: [`${pct(late, runs)}% of ${num(runs)} runs late`, `${ds.length} days`, `${num(absent)} trains not seen`] };
  });
};

const DailyBars = ({ days, on }: { days: Day[]; on: ReturnType<typeof useTip>['on'] }) => {
  const bars = useMemo(() => barsFor(days), [days]);
  const every = Math.max(1, Math.ceil(bars.length / 6));
  return (
    <>
      <div className="bars" role="img" aria-label="Share of runs late, by day">
        {[100, 50, 0].map((v) => <div key={v} className="grid" style={{ bottom: `${v}%` }}><span>{v}%</span></div>)}
        {bars.map((b, i) => (
          <div key={b.key} className={`bar-col${b.changed ? ' changed' : ''}`} {...on(b.title, b.changed ? [...b.lines, `New timetable: ${b.changed}`] : b.lines)}>
            <div className={`bar${b.faint ? ' faint' : ''}`} style={{ height: `${pct(b.late, b.runs)}%` }} />
            {i % every === 0 && <span className="bar-x">{b.label}</span>}
          </div>
        ))}
      </div>
      {bars.some((b) => b.faint) && <p className="note"><span className="key faint" /> Day unfinished, or only partly logged.</p>}
      {bars.some((b) => b.changed) && <p className="note"><span className="key rule" /> A new timetable began.</p>}
    </>
  );
};

const binOf = (v: number) => BINS.findIndex((b) => v < b) === -1 ? BINS.length : BINS.findIndex((b) => v < b);

const HourHeat = ({ days, on }: { days: Day[]; on: ReturnType<typeof useTip>['on'] }) => {
  const grid = useMemo(() => {
    const g: Cell[][] = WEEK.map(() => Array.from({ length: 24 }, (): Cell => [0, 0, 0]));
    for (const d of days) {
      const w = weekdayOf(d.date);
      d.hours.forEach(([n, sum, late], h) => { g[w][h] = [g[w][h][0] + n, g[w][h][1] + sum, g[w][h][2] + late]; });
    }
    return g;
  }, [days]);
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i);
  return (
    <>
      <div className="heat">
        <div />
        {WEEK.map((w) => <div key={w} className="heat-x">{w}</div>)}
        {hours.map((h) => [
          <div key={h} className="heat-y">{h % 2 === 0 ? hourLabel(h) : ''}</div>,
          ...WEEK.map((w, i) => {
            const [n, sum, late] = grid[i][h];
            const shown = n >= MIN_CELL;
            return (
              <div key={`${w}${h}`} className={shown ? `cell s${binOf(pct(late, n))}` : 'cell blank'}
                {...on(`${w} ${hourLabel(h)}`, shown ? [`${pct(late, n)}% of ${num(n)} station passes late`, `Average delay ${Math.round(sum / n)} min`] : ['Too few reports'])} />
            );
          }),
        ])}
      </div>
      <div className="legend" aria-label="Colour scale">
        <span>Few late</span>
        {[0, 1, 2, 3, 4, 5, 6].map((s) => <i key={s} className={`s${s}`} />)}
        <span>Most late</span>
      </div>
    </>
  );
};

const LineBars = ({ doc, days, on }: { doc: History; days: Day[]; on: ReturnType<typeof useTip>['on'] }) => {
  const rows = useMemo(() => {
    const m = new Map<string, LineDay>();
    for (const d of days) {
      for (const [id, l] of Object.entries(d.lines)) {
        const a = m.get(id) ?? { runs: 0, late: 0, sum: 0, absent: 0 };
        m.set(id, { runs: a.runs + l.runs, late: a.late + l.late, sum: a.sum + l.sum, absent: a.absent + l.absent });
      }
    }
    return [...m].filter(([, l]) => l.runs >= 5).sort((a, b) => pct(b[1].late, b[1].runs) - pct(a[1].late, a[1].runs));
  }, [days]);
  return (
    <div className="hbars">
      {rows.map(([id, l]) => {
        const name = doc.lines[id]?.name ?? 'Trains not in the timetable';
        return (
          <div key={id} className="hbar" {...on(name, [`${pct(l.late, l.runs)}% of ${num(l.runs)} runs late`, `Average delay ${Math.round(l.sum / l.runs)} min`, ...(l.absent ? [`${num(l.absent)} trains not seen`] : [])])}>
            <div className="hbar-name">{name}</div>
            <div className="hbar-track"><div style={{ width: `${pct(l.late, l.runs)}%` }} /></div>
            <div className="hbar-value">{pct(l.late, l.runs)}%</div>
          </div>
        );
      })}
    </div>
  );
};

const Table = ({ head, rows, numeric = [] }: { head: string[]; rows: (string | number)[][]; numeric?: number[] }) => (
  <div className="table-wrap">
    <table>
      <thead><tr>{head.map((h, i) => <th key={h} className={numeric.includes(i) ? 'n' : ''}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={numeric.includes(j) ? 'n' : ''}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

const Dashboard = ({ doc, range }: { doc: History; range: number }) => {
  const { tip, on, clear } = useTip();
  const days = useMemo(() => doc.days.slice(-Math.min(range, doc.days.length)), [doc, range]);
  const today = doc.days[doc.days.length - 1];
  const lineName = (id: string) => doc.lines[id]?.name ?? 'Not in the timetable';
  if (!today) return <p className="note">No days logged yet.</p>;
  return (
    <div onPointerLeave={clear}>
      <div className="tiles">
        <Tile label={today.open ? 'Late so far today' : `Late, ${shortDate(today.date)}`} value={`${pct(today.late, today.runs)}%`} note={`more than ${doc.onTimeMinutes} min, of ${num(today.runs)} runs`} />
        <Tile label="Typical delay" value={mins(today.median)} note={`one in ten over ${mins(today.p90)}`} />
        <Tile label="Reporting position" value={num(today.ran)} note={`of ${num(today.expected)} trains due`} />
        <Tile label="Not seen" value={today.absent === null ? '–' : num(today.absent)} note={today.absent === null ? 'counted once a whole day is logged' : 'trains due, never on the feed'} />
      </div>

      <Card title="Share of runs late, day by day" note={`A run is late if it was more than ${doc.onTimeMinutes} minutes behind at its last report.`}>
        <DailyBars days={days} on={on} />
      </Card>

      <Card title="When delays build up" note="Share of station passes late, by hour and day of the week. Blank cells have too few reports.">
        <HourHeat days={days} on={on} />
      </Card>

      <Card title="By line">
        <LineBars doc={doc} days={days} on={on} />
      </Card>

      <Card title="Stations running latest" note={`Average delay of trains passing, last ${doc.recentDays} days.`}>
        <Table head={['Station', 'Passes', 'Average', 'Late']} numeric={[1, 2, 3]}
          rows={doc.stations.slice(0, 15).map(([, name, n, sum, late]) => [name, num(n), `${Math.round(sum / n)} min`, `${pct(late, n)}%`])} />
      </Card>

      <Card title="Trains running latest" note={`Average delay at the last report, last ${doc.recentDays} days; trains with at least two runs.`}>
        {doc.trains.length ? (
          <Table head={['Train', 'Line', 'Runs', 'Average', 'Late']} numeric={[2, 3, 4]}
            rows={doc.trains.slice(0, 15).map(([no, line, n, sum, late]) => [no, lineName(line), n, `${Math.round(sum / n)} min`, `${pct(late, n)}%`])} />
        ) : <p className="note">Appears after two days of running.</p>}
      </Card>

      {doc.absent.length > 0 && (
        <Card title="Trains most often not seen" note={`Due on the timetable but never on the feed, last ${doc.recentDays} days. Probably cancelled, but a train with no tracker looks the same.`}>
          <Table head={['Train', 'Line', 'Days']} numeric={[2]} rows={doc.absent.slice(0, 15).map(([no, line, n]) => [no, lineName(line), n])} />
        </Card>
      )}

      <Card title="Every day">
        <Table head={['Date', 'Runs', 'Late', 'Typical', 'One in ten', 'Due', 'Reporting', 'Projected', 'Not seen', 'NTES arrivals', 'Timetable']} numeric={[1, 2, 3, 4, 5, 6, 7, 8, 9]}
          rows={[...days].reverse().map((d) => [fullDate(d.date), num(d.runs), `${pct(d.late, d.runs)}%`, mins(d.median), mins(d.p90), num(d.expected), num(d.ran), num(d.projected), d.absent === null ? '–' : num(d.absent), d.ntes ? `${d.ntes[0]}, ${d.ntes[1]} min` : '–', d.timetable ?? '–'])} />
      </Card>

      <Tooltip tip={tip} />
    </div>
  );
};

const App = () => {
  const initial = new URLSearchParams(location.search).get('city');
  const [city, setCity] = useState<string>(CITIES.some(([id]) => id === initial) ? initial! : 'chennai');
  const [range, setRange] = useState<string>('30');
  const [doc, setDoc] = useState<History | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    setDoc(null);
    setFailed(false);
    fetch(feed(city), { cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((d: History) => { if (!gone) setDoc(d); })
      .catch(() => { if (!gone) setFailed(true); });
    history.replaceState(null, '', `?city=${city}`);
    return () => { gone = true; };
  }, [city]);
  const span = RANGES.find(([id]) => id === range)![2];
  return (
    <main>
      <header>
        <a className="back" href={`/suburban/${city}/`}>Back to the map</a>
        <h1>Suburban train delays</h1>
      </header>
      <div className="controls">
        <div className="seg" role="tablist" aria-label="City">
          {CITIES.map(([id, name]) => <button key={id} role="tab" aria-selected={city === id} className={city === id ? 'on' : ''} onClick={() => setCity(id)}>{name}</button>)}
        </div>
        <div className="seg" role="group" aria-label="Period">
          {RANGES.map(([id, name]) => <button key={id} aria-pressed={range === id} className={range === id ? 'on' : ''} onClick={() => setRange(id)}>{name}</button>)}
        </div>
      </div>
      {failed && <p className="note">Could not load the figures. Try again in a minute.</p>}
      {!doc && !failed && <p className="note">Loading.</p>}
      {doc && <Dashboard doc={doc} range={span} />}
      <footer>
        <h2>How this is measured</h2>
        <p>Every minute we read where each suburban train is from RailRadar's live map. Only a train's own position reports count here; where RailRadar only projects a train from its timetable, it is listed as projected and left out of the delays.</p>
        <p>Trains are compared with the timetable in force that day{doc?.timetable ? ` (now: ${doc.timetable})` : ''}. "Not seen" means a train due that day never appeared at all. That is usually a cancellation, but on holidays and special timetables the count runs high.</p>
        {doc && <p>Updated {new Date(doc.updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })} IST. Tracking began on 30 Oct 2026.</p>}
      </footer>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(<App />);
