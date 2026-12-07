/**
 * Metrics for the dashboard, computed in the browser from public/db/network.json
 * (scripts/db_export.ts) and public/db/population.json (scripts/db_population.py).
 */

export type Status = 'open' | 'construction' | 'planned';
export interface Edge { a: string; b: string; km: number; min: number | null; status: Status; opens: string | null }
export interface Line { id: string; short: string; color: string; name: string; loop: boolean; headway: { peak: number; offPeak: number }; stations: string[]; edges: Edge[] }
export interface Station { n: string; geo: [number, number] | null; lines: string[]; approx: boolean; parking: string | null; stepFree: boolean | null; connects: string[] }
export interface Fares { mode: 'stations' | 'distance'; slabs: { upTo: number; fare: number }[]; cardDiscount: number; operators?: { name: string; lines: string[]; fares: Fares }[]; pairs?: { source: string; asOf: string; ids: string[]; zone: string; zones: { name: string; token: number; card: number }[] } }
export interface NetCity { id: string; name: string; agency: string; asOf: string | null; sources: string[]; fares: Fares; lines: Line[]; stations: Record<string, Station> }
export interface PopCity { districts: string[]; districtAreaKm2: number; pop: Record<string, number>; growth2020to2026: number; within800: { open: number; all: number }; stationCatchment: Record<string, number> }
export interface PopData { source: Record<string, string>; cities: Record<string, PopCity>; chennaiGhsl: { metroAreaBox: number; within800Open: number; within800All: number } }

/** Official fare between two stations, when the operator publishes a station-to-station table. */
export const pairFare = (f: Fares, from: string, to: string) => {
  const p = f.pairs; if (!p) return null;
  const i = p.ids.indexOf(from), j = p.ids.indexOf(to);
  if (i < 0 || j < 0 || i === j) return null;
  const [a, b] = i < j ? [i, j] : [j, i];
  const z = p.zone[a * p.ids.length - (a * (a + 1)) / 2 + (b - a - 1)];
  return z && z !== '0' ? p.zones[parseInt(z, 36) - 1]?.token ?? null : null;
};
export const fareFor = (f: Fares, value: number) => (f.slabs.find((s) => value <= s.upTo + 1e-9) ?? f.slabs[f.slabs.length - 1]).fare;

export interface LineStats {
  city: string; id: string; name: string; short: string; color: string;
  km: Record<Status, number>; stations: number; openStations: number;
  spacing: number[]; endToEndMin: number | null; headway: number;
}

export interface CityStats {
  id: string; name: string; agency: string; asOf: string | null; color: string;
  km: Record<Status, number>; kmTotal: number;
  stations: number; openStations: number; interchanges: number; lines: number; openLines: number;
  spacing: number[]; spacingOpen: number[]; meanSpacing: number; medianSpacing: number;
  kmByYear: { year: number; km: number; status: Status }[];
  /** median fare by whole-km distance along a line (all station pairs) */
  fareCurve: { km: number; fare: number }[];
  fareMode: 'stations' | 'distance'; maxFare: number; minFare: number; cardDiscount: number;
  fareAt: (km: number) => number;
  avgSpeed: number | null; peakHeadway: number;
  pop2026: number; pop2031: number; pop2021: number; density2026: number; districtArea: number; districts: string[];
  within800Open: number; within800All: number;
  kmPerMillion: number; stationsPerMillion: number; shareWithin800: number;
  stepFreeShare: number | null; parkingShare: number | null;
  linesStats: LineStats[];
  topCatchments: { id: string; name: string; people: number }[];
}

const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const yearOf = (o: string | null) => { const m = o?.match(/\d{4}/); return m ? Number(m[0]) : null; };

export const build = (net: NetCity[], pop: PopData): CityStats[] => net.map((c) => {
  const km: Record<Status, number> = { open: 0, construction: 0, planned: 0 };
  const seen = new Map<string, Edge>();
  const stStatus: Record<string, Status> = {};
  const rank = { open: 0, construction: 1, planned: 2 } as const;
  for (const l of c.lines) for (const e of l.edges) {
    const k = [e.a, e.b].sort().join('|');
    const prev = seen.get(k);
    if (!prev || rank[e.status] < rank[prev.status]) seen.set(k, e);
    for (const s of [e.a, e.b]) if (!stStatus[s] || rank[e.status] < rank[stStatus[s]]) stStatus[s] = e.status;
  }
  const byYear = new Map<string, number>();
  for (const e of seen.values()) {
    km[e.status] += e.km;
    if (e.status !== 'open') {
      const y = yearOf(e.opens) ?? 2035;
      const key = `${y}|${e.status}`;
      byYear.set(key, (byYear.get(key) ?? 0) + e.km);
    }
  }
  const spacing = [...seen.values()].map((e) => e.km).filter((x) => x > 0);
  const spacingOpen = [...seen.values()].filter((e) => e.status === 'open').map((e) => e.km).filter((x) => x > 0);

  // fares for every pair of stations on the same line, by distance travelled
  const bins = new Map<number, number[]>();
  let maxKm = 0;
  for (const l of c.lines) {
    const ft = c.fares.operators?.find((o) => o.lines.includes(l.id))?.fares ?? c.fares;
    const cum = [0];
    for (const e of l.edges) cum.push(cum[cum.length - 1] + e.km);
    const n = l.stations.length - (l.loop ? 1 : 0);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let d = cum[j] - cum[i], hops = j - i;
      if (l.loop) { const total = cum[cum.length - 1]; if (total - d < d) { d = total - d; hops = n - hops; } }
      const f = pairFare(ft, l.stations[i], l.stations[j]) ?? fareFor(ft, ft.mode === 'stations' ? hops : d);
      const b = Math.max(1, Math.ceil(d));
      (bins.get(b) ?? bins.set(b, []).get(b)!).push(f);
      maxKm = Math.max(maxKm, d);
    }
  }
  const allFares = [c.fares, ...(c.fares.operators?.map((o) => o.fares) ?? [])].flatMap((f) => f.pairs?.zones.map((z) => z.token) ?? f.slabs.map((s) => s.fare));
  const fareCurve = [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([k, fs]) => ({ km: k, fare: median(fs) }));
  const fareAt = (d: number) => {
    if (c.fares.mode === 'distance' && !c.fares.pairs) return fareFor(c.fares, d);
    const pt = fareCurve.find((p) => p.km >= d) ?? fareCurve[fareCurve.length - 1];
    return pt?.fare ?? NaN;
  };

  const timed = [...seen.values()].filter((e) => e.min && e.km);
  const avgSpeed = timed.length ? (timed.reduce((s, e) => s + e.km, 0) / timed.reduce((s, e) => s + (e.min ?? 0), 0)) * 60 : null;
  const p = pop.cities[c.id];
  const pop2026 = p?.pop['2026'] ?? 0;
  const ids = Object.keys(c.stations);
  const openIds = ids.filter((id) => stStatus[id] === 'open');
  const known = (k: 'stepFree' | 'parking') => openIds.filter((id) => c.stations[id][k] !== null && c.stations[id][k] !== undefined);
  const linesStats: LineStats[] = c.lines.map((l) => {
    const lk: Record<Status, number> = { open: 0, construction: 0, planned: 0 };
    for (const e of l.edges) lk[e.status] += e.km;
    const mins = l.edges.map((e) => e.min ?? 0);
    return {
      city: c.id, id: l.id, name: l.name, short: l.short, color: l.color, km: lk,
      stations: new Set(l.stations).size,
      openStations: new Set(l.edges.filter((e) => e.status === 'open').flatMap((e) => [e.a, e.b])).size,
      spacing: l.edges.map((e) => e.km), endToEndMin: mins.every((m) => m > 0) ? mins.reduce((a, b) => a + b, 0) : null,
      headway: l.headway.peak,
    };
  });
  const openLines = linesStats.filter((l) => l.km.open > 0).length;
  const sf = known('stepFree'), pk = known('parking');
  const colorCounts = new Map<string, number>();
  for (const l of c.lines) colorCounts.set(l.color, (colorCounts.get(l.color) ?? 0) + l.edges.length);
  return {
    id: c.id, name: c.name, agency: c.agency, asOf: c.asOf, color: [...colorCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '#888',
    km, kmTotal: km.open + km.construction + km.planned,
    stations: ids.length, openStations: openIds.length,
    interchanges: ids.filter((id) => c.stations[id].lines.length > 1).length,
    lines: c.lines.length, openLines,
    spacing, spacingOpen, meanSpacing: spacing.reduce((a, b) => a + b, 0) / Math.max(1, spacing.length), medianSpacing: median(spacing),
    kmByYear: [...byYear.entries()].map(([k, v]) => ({ year: Number(k.split('|')[0]), status: k.split('|')[1] as Status, km: v })),
    fareCurve, fareMode: c.fares.mode, maxFare: Math.max(...allFares), minFare: Math.min(...allFares),
    cardDiscount: c.fares.cardDiscount, fareAt,
    avgSpeed, peakHeadway: median(c.lines.map((l) => l.headway.peak)),
    pop2026, pop2031: p?.pop['2031'] ?? 0, pop2021: p?.pop['2021'] ?? 0,
    density2026: p ? pop2026 / p.districtAreaKm2 : 0, districtArea: p?.districtAreaKm2 ?? 0, districts: p?.districts ?? [],
    within800Open: p?.within800.open ?? 0, within800All: p?.within800.all ?? 0,
    kmPerMillion: pop2026 ? km.open / (pop2026 / 1e6) : 0,
    stationsPerMillion: pop2026 ? openIds.length / (pop2026 / 1e6) : 0,
    shareWithin800: pop2026 ? (p?.within800.open ?? 0) / pop2026 : 0,
    stepFreeShare: sf.length ? sf.filter((id) => c.stations[id].stepFree).length / sf.length : null,
    parkingShare: pk.length ? pk.filter((id) => c.stations[id].parking && c.stations[id].parking !== 'none').length / pk.length : null,
    linesStats,
    topCatchments: Object.entries(p?.stationCatchment ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, people]) => ({ id, name: c.stations[id]?.n ?? id, people })),
  };
});

export const fmt = (n: number, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
export const fmtM = (n: number) => (n >= 1e7 ? `${(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} lakh` : fmt(n));
