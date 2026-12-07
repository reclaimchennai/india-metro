/**
 * GTFS Schedule feeds of the metro map's networks, from the same data the app routes on.
 *
 *   npx tsx scripts/gtfs_export.ts OUT_DIR [--zip] [--release] [city ...]
 *       writes OUT_DIR/<city>/*.txt (every city when none named); --zip also writes OUT_DIR/<city>-india-metro.zip and
 *       a README beside it; --release refuses to build from a working tree with uncommitted changes
 *
 * Ids are the app's own (route_id = line id, stop_id = station id), so the live feeds (scripts/gtfs_rt.py) and the
 * app's notices name the same routes and stops.
 * - Only what runs today: open stretches of each line, stations that have opened. One exception, behind one switch
 *   (MONORAIL below): a suspended line is written with its route, stops and track but no service on any day.
 * - Lines with a stop-by-stop timetable (LineDef.trips, Chennai's MRTS) give one trip per train. Chennai's Blue and
 *   Green Lines take their real trains from Chennai One's feed (scripts/chennai_one_import.ts), Monday to Saturday.
 * - Lines whose operator publishes exact departures (or official headway bands) give one trip per train, timed at each
 *   station by the map's running times (City.segments): only the first stop's time is the operator's (timepoint=1).
 * - Lines with only a peak/off-peak headway give frequencies.txt with exact_times=0: trains about every N minutes,
 *   not a promise of a given train.
 * Service: Monday to Friday, Saturday and Sunday from today for a year (public holidays are not modelled).
 * Shapes follow the real track between stations (City.tracks, from OpenStreetMap). A stopping pattern with a hop the
 * map has no track for gets no shape at all (never a straight line); those hops are listed in the run's output.
 * Stations: where lines meet, the station (stop_id = station id, location_type 1) has one platform stop per line
 * ("station:line") and transfers.txt gives the walk between them; a line whose platforms stand in a separate building
 * (StationDef.lineGeo) is a stop of its own. Station entrances where a source has them (Chennai).
 * Names in other languages: translations.txt, from the city data's own spellings (not the app's run-time transliteration).
 * Fares (GTFS Fares v1): each operator's fares are its own (fare_attributes.agency_id), for pairs of stations on its
 * own lines, priced as the app prices them on a weekday (official pair tables where the operator publishes one, its
 * slabs otherwise). A trip over two operators pays each one; there is no through fare. At a station two operators
 * share, each has its own fare zone. Card fares and Sunday fares are not expressible in v1 and are left out.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { CITIES } from '../src/cities/index';
import { edgeStatus, servesLine, todayISO } from '../src/core/network';
import { terminalDepartures, type DayType } from '../src/core/timetable';
import type { City, CityMeta, L10n, LineDef } from '../src/core/types';
import { pairFares } from '../src/core/routing';
import { textOn } from '../src/core/contrast';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Mumbai Monorail (suspended since 20 Sep 2025). 'suspended': its route, stops and track are in the Mumbai feed with
 * no service on any day, so notices about it resolve. 'running': trips from the app's data (headway and hours of the
 * line), fares on MMMOCL's table. Override for one run with MONORAIL=running in the environment.
 */
export type Suspension = 'running' | 'suspended';
export const MONORAIL: Suspension = process.env.MONORAIL === 'running' ? 'running' : 'suspended';
/** Lines that exist but do not run today: city → line → what the feed's README says. */
const SUSPENDED: Record<string, Record<string, string>> = {
  mumbai: { mono: 'Mumbai Monorail (route `mono`): services suspended since 20 Sep 2025. The route, its 17 stops and its track are in the feed; its trips run on no day (service_id NONE).' },
};

/** agency_name and agency_url by the operator's short name. Every operator a feed names must be here. */
const AGENCY: Record<string, [string, string]> = {
  CMRL: ['Chennai Metro Rail Limited', 'https://chennaimetrorail.org/'],
  DMRC: ['Delhi Metro Rail Corporation', 'https://www.delhimetrorail.com/'],
  'DMRC Airport Express': ['Delhi Metro Rail Corporation (Airport Express)', 'https://www.delhimetrorail.com/'],
  'Rapid Metro Gurugram': ['Rapid Metro Gurugram (operated by DMRC)', 'https://www.delhimetrorail.com/'],
  BMRCL: ['Bangalore Metro Rail Corporation Limited', 'https://english.bmrc.co.in/'],
  MMOPL: ['Mumbai Metro One Private Limited', 'https://www.reliancemumbaimetro.com/'],
  MMMOCL: ['Maha Mumbai Metro Operation Corporation Limited', 'https://mmmocl.co.in/'],
  MMRCL: ['Mumbai Metro Rail Corporation Limited', 'https://mmrcl.com/'],
  'Maha Metro': ['Maharashtra Metro Rail Corporation Limited', 'https://www.mahametro.org/'],
  PITCMRL: ['Pune IT City Metro Rail Limited', 'https://www.pmrda.gov.in/'],
  'Metro Railway': ['Metro Railway, Kolkata', 'https://mtp.indianrailways.gov.in/'],
  HMR: ['L&T Metro Rail (Hyderabad) Limited', 'https://www.ltmetro.com/'],
  GMRC: ['Gujarat Metro Rail Corporation', 'https://www.gujaratmetrorail.com/'],
  UPMRC: ['Uttar Pradesh Metro Rail Corporation', 'https://www.upmetrorail.com/'],
  KMRL: ['Kochi Metro Rail Limited', 'https://kochimetro.org/'],
  JMRC: ['Jaipur Metro Rail Corporation', 'https://transport.rajasthan.gov.in/jmrc'],
  NCRTC: ['National Capital Region Transport Corporation', 'https://ncrtc.in/'],
  PMRCL: ['Patna Metro Rail Corporation Limited', 'https://pmrc.bihar.gov.in/'],
  MPMRCL: ['Madhya Pradesh Metro Rail Corporation Limited', 'https://mpmetrorail.com/'],
  NMRC: ['Noida Metro Rail Corporation', 'https://www.nmrcnoida.com/'],
  SR: ['Southern Railway', 'https://sr.indianrailways.gov.in/'],
  CIDCO: ['CIDCO (Navi Mumbai Metro)', 'https://cidco.maharashtra.gov.in/'],
};
/** Lines not run by the city's main operator (City.agency). A fare table's name is not an operator: Kolkata's Purple and Yellow Lines have their own fares and are Metro Railway's all the same. */
const LINE_AGENCY: Record<string, Record<string, string>> = {
  chennai: { mrts: 'SR' },
  delhi: { aqua: 'NMRC', rrts: 'NCRTC', airport: 'DMRC Airport Express', rapid: 'Rapid Metro Gurugram', rapid_loop: 'Rapid Metro Gurugram', rapid_back: 'Rapid Metro Gurugram' },
  mumbai: { l1: 'MMOPL', '2a': 'MMMOCL', '2b': 'MMMOCL', red: 'MMMOCL', mono: 'MMMOCL', l3: 'MMRCL', nm1: 'CIDCO' },
  pune: { pink: 'PITCMRL' },
};
/** The operator of a line: its short name; agencyId() gives the GTFS agency_id. */
export const agencyOf = (city: City, line: string): string => LINE_AGENCY[city.id]?.[line] ?? city.agency;
export const agencyId = (a: string) => a.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

/** Lines a city's map shows that another city's feed carries: each line in one feed only (the Namo Bharat in Delhi's, the Meerut Metro in Meerut's). */
const ELSEWHERE: Record<string, string[]> = { delhi: ['meerut'], meerut: ['rrts'] };
const withoutLines = (city: City, drop: string[]): City => {
  if (!drop.length) return city;
  const stations: City['stations'] = {};
  for (const st of Object.values(city.stations)) {
    const lines = st.lines.filter((l) => !drop.includes(l));
    if (lines.length) stations[st.id] = lines.length === st.lines.length ? st : { ...st, lines };
  }
  const operators = city.fares.operators?.map((o) => ({ ...o, lines: o.lines.filter((l) => !drop.includes(l)) })).filter((o) => o.lines.length);
  return {
    ...city, stations, lines: city.lines.filter((l) => !drop.includes(l.id)),
    segments: city.segments.filter((sg) => stations[sg.from] && stations[sg.to]),
    transfers: city.transfers.filter((x) => stations[x.station] && !drop.includes(x.from) && !drop.includes(x.to)),
    fares: { ...city.fares, ...(operators ? { operators } : {}) },
  };
};

/** Minutes to change between two lines at a station the app gives no walking time for (src/core/routing.ts DEFAULT_TRANSFER_MIN). */
const DEFAULT_TRANSFER_MIN = 4;

const csv = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const write = (dir: string, name: string, head: string[], rows: unknown[][]) =>
  writeFileSync(join(dir, name), [head, ...rows].map((r) => r.map(csv).join(',')).join('\n') + '\n');
const hms = (sec: number) => {
  const s = Math.round(sec);
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

export const routeType = (l: LineDef) => (/mono/i.test(l.id) || /monorail/i.test(l.name.en) ? 12 : l.style === 'rail' ? 2 : 1);

// service ids: the app's three day types; Monday–Saturday for a weekday timetable that also runs on Saturdays;
// NONE for a suspended line; a stop-by-stop timetable's own day masks (bit 0 = Monday)
const DAYS: Record<DayType, [string, number]> = { weekday: ['MF', 0b0011111], saturday: ['SA', 0b0100000], sunday: ['SU', 0b1000000] };
const MON_SAT: [string, number] = ['MS', 0b0111111];
const NO_DAY: [string, number] = ['NONE', 0];

/** The build a feed comes from: date, commit and whether the working tree had uncommitted changes. */
export const buildVersion = (today = todayISO()): string => {
  try {
    const sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8', cwd: HERE }).trim();
    const dirty = execSync('git status --porcelain --untracked-files=no', { encoding: 'utf8', cwd: HERE }).trim() ? '-dirty' : '';
    return `${today}-${sha}${dirty}`;
  } catch { return `${today}-nogit`; }
};

/** Names as the city's own data spells them, before the app fills every language by transliteration (src/core/allnames.ts). */
export interface RealNames { stations: Record<string, Partial<L10n>>; lines: Record<string, Partial<L10n>> }
/** A city and its real names. The names must be copied before CityMeta.load() completes them in place. */
export const loadCity = async (meta: CityMeta): Promise<{ city: City; names: RealNames }> => {
  const raw = (await import(`../src/cities/${meta.id}.ts`)).default as City;
  const copy = (n: L10n) => JSON.parse(JSON.stringify(n)) as Partial<L10n>;
  const names: RealNames = {
    stations: Object.fromEntries(Object.values(raw.stations).map((s) => [s.id, copy(s.name)])),
    lines: Object.fromEntries(raw.lines.map((l) => [l.id, copy(l.name)])),
  };
  return { city: await meta.load(), names };
};

/** Chennai Metro's real trains and entrances (scripts/chennai_one_import.ts). */
interface RealTrips {
  feedVersion: string; imported: string;
  trips: [id: string, line: string, dir: 0 | 1, stops: string[], arr: number[], dep: number[], ext: 0 | 1][];
  entrances: { id: string; station: string; name: string; desc: string; geo: [number, number] }[];
}
const realTrips = (city: City): RealTrips | undefined => {
  if (city.id !== 'chennai') return undefined;
  const f = join(HERE, 'data', 'chennai_one', 'cmrl.json');
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as RealTrips) : undefined;
};

export interface ExportOpts {
  /** Real names for translations.txt (loadCity); none written without them. */
  names?: RealNames;
  monorail?: Suspension;
  /** feed_version; defaults to buildVersion(). */
  version?: string;
}

interface Call { station: string; arr: number; dep: number; exact: boolean }
interface Trip { id: string; line: string; service: string; headsign: string; short: string; dir: 0 | 1; calls: Call[]; shape: string }

export const exportCity = (city0: City, dir: string, today = todayISO(), fares = true, opts: ExportOpts = {}) => {
  mkdirSync(dir, { recursive: true });
  const suspension = opts.monorail ?? MONORAIL;
  const suspended = suspension === 'suspended' ? SUSPENDED[city0.id] ?? {} : {};
  // a line the switch says runs is an open line from here on
  const city1: City = suspension === 'running' && SUSPENDED[city0.id]
    ? { ...city0, lines: city0.lines.map((l) => (SUSPENDED[city0.id][l.id] ? { ...l, status: 'open', opens: undefined, sections: undefined } : l)) }
    : city0;
  const city = withoutLines(city1, ELSEWHERE[city1.id] ?? []);
  const seg = new Map<string, number>();
  for (const s of city.segments) { seg.set(`${s.from}|${s.to}`, s.time); seg.set(`${s.to}|${s.from}`, s.time); }
  const real = realTrips(city);
  const realLines = new Set(real?.trips.map((t) => t[1]));

  const routes: unknown[][] = [];
  const trips: Trip[] = [];
  const freqs: unknown[][] = [];
  const shapes = new Map<string, [number, number][]>();
  const services = new Map<string, number>();
  const agencies = new Set<string>();
  const notes: string[] = [];
  const lineIds: string[] = [];

  /** Where a line's trains stop at a station: its own platforms when they stand apart, else the station's point. */
  const pointOf = (station: string, line: string) => city.stations[station]?.lineGeo?.[line] ?? city.stations[station]?.geo;

  /** Hops with no track in the map's data (City.tracks): a pattern crossing one gets no shape, never a straight line. */
  const noTrack = new Set<string>();
  const shapeFor = (stops: string[], line: string): string => {
    const apart = stops.some((s, i) => city.stations[s]?.lineGeo?.[line] || (i + 1 < stops.length && city.tracks?.[`${[s, stops[i + 1]].sort().join('|')}@${line}`]));
    const id = `${apart ? `${line}-` : ''}${stops[0]}-${stops[1]}-${stops[stops.length - 1]}-${stops.length}`;
    if (shapes.has(id)) return id;
    const pts: [number, number][] = [];
    let whole = true;
    for (let i = 0; i < stops.length; i++) {
      const g = pointOf(stops[i], line);
      if (!g) return '';
      pts.push(g);
      if (i + 1 < stops.length) {
        const a = stops[i], b = stops[i + 1];
        // a line with platforms of its own between two shared stations has its own track ("a|b@line")
        const fwd = a < b, key = fwd ? `${a}|${b}` : `${b}|${a}`, tr = city.tracks?.[`${key}@${line}`] ?? city.tracks?.[key];
        if (!tr) { noTrack.add(key); whole = false; continue; }
        const p: [number, number][] = [];
        for (let k = 0; k + 1 < tr.length; k += 2) p.push([tr[k], tr[k + 1]]);
        pts.push(...(fwd ? p : p.reverse()));
      }
    }
    if (!whole) return '';
    shapes.set(id, pts);
    return id;
  };

  /** A train calling at `stations` (travel order): seconds after it leaves the first, by the map's running times. */
  const timing = (stations: string[]) => {
    const at: number[] = [0];
    for (let i = 1; i < stations.length; i++) at.push(at[i - 1] + (seg.get(`${stations[i - 1]}|${stations[i]}`) ?? 2) * 60);
    return at;
  };
  const headsign = (stops: string[]) => city.stations[stops[stops.length - 1]]?.name.en ?? '';

  for (const line of city.lines) {
    if (line.drawOnly) continue;
    const st = line.stations;
    // open stretches: runs of consecutive open edges
    const runs: [number, number][] = [];
    for (let i = 0; i < st.length - 1; i++) {
      if (edgeStatus(line, i, today).status !== 'open') continue;
      const last = runs[runs.length - 1];
      if (last && last[1] === i) last[1] = i + 1; else runs.push([i, i + 1]);
    }
    const halted = !runs.length && suspended[line.id];
    if (!runs.length && !halted) continue;
    const op = agencyOf(city, line.id);
    if (!AGENCY[op]) throw new Error(`${city.id}/${line.id}: operator "${op}" has no entry in AGENCY`);
    const text = textOn(line.color);
    if (text.ratio < 4.5) throw new Error(`${city.id}/${line.id}: neither black nor white text reaches 4.5:1 on ${line.color} (${text.ratio.toFixed(2)})`);
    routes.push([line.id, agencyId(op), line.short ?? '', line.name.en, routeType(line), line.color.replace('#', '').toUpperCase(), text.color]);
    const before = trips.length;
    let approx = false;

    if (halted) {
      // the whole line, each way, on a service that runs on no day
      services.set(...NO_DAY);
      for (const d of [0, 1] as const) {
        const stops = d === 0 ? [...st] : [...st].reverse();
        const at = timing(stops), t0 = 6 * 3600;
        trips.push({ id: `${line.id}-${d === 0 ? 'up' : 'down'}-${NO_DAY[0]}`, line: line.id, service: NO_DAY[0], headsign: headsign(stops), short: '', dir: d,
          calls: stops.map((s, j) => ({ station: s, arr: t0 + at[j], dep: t0 + at[j], exact: false })), shape: shapeFor(stops, line.id) });
      }
      notes.push(halted);
    } else if (line.trips) {
      line.trips.trips.forEach(([p, t0, days, num, endsOn]) => {
        const pat = line.trips!.patterns[p];
        const keep = pat.stops.map((k, j) => j).filter((j) => servesLine(city, st[pat.stops[j]], line.id, today));
        const stops = keep.map((j) => st[pat.stops[j]]);
        if (stops.length < 2) return;
        const svc = `D${days.toString(2).padStart(7, '0')}`;
        services.set(svc, days);
        const d = pat.stops[pat.stops.length - 1] > pat.stops[0] ? 0 : 1;
        trips.push({ id: `${line.id}-${num}-${svc}`, line: line.id, service: svc, headsign: endsOn ? city.stations[endsOn]?.name.en ?? headsign(stops) : headsign(stops), short: num, dir: d,
          calls: keep.map((j) => ({ station: st[pat.stops[j]], arr: (t0 + pat.at[j]) * 60, dep: (t0 + pat.at[j]) * 60, exact: true })), shape: shapeFor(stops, line.id) });
      });
    } else {
      // real trains from another feed, Monday to Saturday; the headway model below then covers Sunday only
      const hasReal = realLines.has(line.id);
      if (hasReal) {
        services.set(...MON_SAT);
        for (const [id, l, d, stops, arr, dep, ext] of real!.trips) {
          if (l !== line.id) continue;
          trips.push({ id: `${line.id}-${id}`, line: line.id, service: MON_SAT[0], headsign: headsign(stops), short: '', dir: d,
            calls: stops.map((s, j) => ({ station: s, arr: arr[j], dep: dep[j], exact: !(ext && j === stops.length - 1) })), shape: shapeFor(stops, line.id) });
        }
      }
      for (const [a, b] of runs) {
        for (const dirn of ['up', 'down'] as const) {
          if (dirn === 'down' && line.oneWay) continue;
          const seq = dirn === 'up' ? st.slice(a, b + 1) : st.slice(a, b + 1).reverse();
          // running times between served stations follow every edge, served or not (a ring calls at its first station twice)
          const full = timing(seq);
          const keep = seq.map((s, j) => j).filter((j) => servesLine(city, seq[j], line.id, today));
          const stops = keep.map((j) => seq[j]), at = keep.map((j) => full[j]);
          if (stops.length < 2) continue;
          const shape = shapeFor(stops, line.id);
          for (const day of Object.keys(DAYS) as DayType[]) {
            if (hasReal && day !== 'sunday') continue;
            const [svc, mask] = DAYS[day];
            const { times, exact } = terminalDepartures(line, dirn, day);
            if (!times.length) continue;
            services.set(svc, mask);
            const base = `${line.id}-${dirn}-${a}-${svc}`;
            const addTrip = (tid: string, t0: number, sure: boolean) => {
              trips.push({ id: tid, line: line.id, service: svc, headsign: headsign(stops), short: '', dir: dirn === 'up' ? 0 : 1,
                calls: stops.map((s, j) => ({ station: s, arr: t0 * 60 + at[j], dep: t0 * 60 + at[j], exact: sure && j === 0 })), shape });
            };
            if (exact) {
              for (const t of times) addTrip(`${base}-${hms(t * 60).slice(0, 5).replace(':', '')}`, t, true);
            } else {
              // an average headway: one template trip per run of equal gaps, as frequencies (exact_times=0)
              approx = true;
              let i = 0, n = 0;
              while (i < times.length) {
                const gap = i + 1 < times.length ? times[i + 1] - times[i] : 0;
                let j = i;
                while (j + 1 < times.length && Math.abs(times[j + 1] - times[j] - gap) < 0.01) j++;
                const tid = `${base}-f${++n}`;
                addTrip(tid, times[i], false);
                if (gap > 0 && j > i) freqs.push([tid, hms(times[i] * 60), hms((times[j] + 1) * 60), Math.round(gap * 60), 0]);
                i = j + 1;
              }
            }
          }
        }
      }
      if (hasReal) notes.push(`${line.id}: real trains from Chennai One's feed (${real!.feedVersion}, read ${real!.imported}) Monday to Saturday; Sundays by headway (frequencies.txt, exact_times=0)`);
    }
    if (approx && !realLines.has(line.id)) notes.push(`${line.id}: headways only (frequencies.txt, exact_times=0)`);
    if (trips.length === before) { routes.pop(); continue; }
    agencies.add(op);
    lineIds.push(line.id);
  }

  // ── stations, platforms, transfers ──
  const lineSet = new Set(lineIds);
  const callsAt = new Map<string, Set<string>>();
  for (const t of trips) for (const c of t.calls) { if (!callsAt.has(c.station)) callsAt.set(c.station, new Set()); callsAt.get(c.station)!.add(t.line); }
  // fare groups: the lines one fare table covers (an operator's own table, else the city's)
  const fareKey = (line: string) => city.fares.operators?.findIndex((o) => o.lines.includes(line)) ?? -1;
  const fareGroups = new Map<number, string[]>();
  for (const l of lineIds) { const k = fareKey(l); if (!fareGroups.has(k)) fareGroups.set(k, []); fareGroups.get(k)!.push(l); }
  const fareName = new Map<number, string>();
  for (const [k, ls] of fareGroups) {
    const ags = [...new Set(ls.map((l) => agencyId(agencyOf(city, l))))];
    if (ags.length !== 1) throw new Error(`${city.id}: one fare table (${ls.join(', ')}) is charged by more than one operator: ${ags.join(', ')}`);
    // two tables of one operator (Kolkata's unconnected lines) need telling apart
    fareName.set(k, [...fareGroups].filter(([, o]) => agencyId(agencyOf(city, o[0])) === ags[0]).length > 1 && k >= 0 ? `${ags[0]}-${ls[0]}` : ags[0]);
  }

  interface Platform { id: string; station: string; lines: string[]; apart: boolean }
  interface StopRow { id: string; name: string; desc: string; geo: [number, number]; zone: string; type: 0 | 1 | 2; parent: string; station: string; line?: string }
  const stopRows: StopRow[] = [];
  const platformOf = new Map<string, string>();          // "station|line" → stop_id
  const platforms = new Map<string, Platform[]>();
  const entrances = new Map<string, RealTrips['entrances']>();
  for (const e of real?.entrances ?? []) { if (!entrances.has(e.station)) entrances.set(e.station, []); entrances.get(e.station)!.push(e); }
  const defaultTransfers: string[] = [], transfers: unknown[][] = [], pathways: unknown[][] = [];

  for (const id of [...callsAt.keys()].sort()) {
    const s = city.stations[id];
    if (!s?.geo) throw new Error(`${city.id}/${id}: a station trains call at has no position`);
    const own = s.lines.filter((l) => lineSet.has(l) && callsAt.get(id)!.has(l));
    const here = own.length ? own : [...callsAt.get(id)!];
    // lines whose trains use the same platforms (a change in no time: one line run in two pieces) are one group
    const group = new Map(here.map((l) => [l, l]));
    const find = (l: string): string => (group.get(l) === l ? l : find(group.get(l)!));
    for (const tr of city.transfers) if (tr.station === id && tr.time === 0 && group.has(tr.from) && group.has(tr.to)) group.set(find(tr.from), find(tr.to));
    const groups = [...new Set(here.map(find))].map((root) => here.filter((l) => find(l) === root));
    const fareKeys = new Set(groups.map((g) => fareKey(g[0])));
    const zoneOf = (g: string[]) => (!fares ? '' : fareKeys.size > 1 ? `${id}@${fareName.get(fareKey(g[0]))}` : id);
    const apart = groups.filter((g) => g.some((l) => s.lineGeo?.[l]));
    const together = groups.filter((g) => !apart.includes(g));
    const ents = entrances.get(id) ?? [];
    const made: Platform[] = [];
    const lineNames = (g: string[]) => g.map((l) => city.lines.find((x) => x.id === l)!.name.en).join(' / ');
    if (together.length > 1 || (ents.length && together.length)) {
      stopRows.push({ id, name: s.name.en, desc: '', geo: s.geo, zone: '', type: 1, parent: '', station: id });
      for (const g of together) {
        const pid = `${id}:${g[0]}`;
        stopRows.push({ id: pid, name: s.name.en, desc: `${lineNames(g)} platforms`, geo: s.geo, zone: zoneOf(g), type: 0, parent: id, station: id });
        made.push({ id: pid, station: id, lines: g, apart: false });
      }
      for (const e of ents) {
        stopRows.push({ id: e.id, name: e.name, desc: e.desc, geo: e.geo, zone: '', type: 2, parent: id, station: '' });
        // as in the source feed, each entrance leads to the platforms: here one walkway to each line's platforms
        for (const g of together) pathways.push([`${e.id}-${g[0]}`, e.id, `${id}:${g[0]}`, 1, 1]);
      }
    } else if (together.length === 1) {
      stopRows.push({ id, name: s.name.en, desc: '', geo: s.geo, zone: zoneOf(together[0]), type: 0, parent: '', station: id });
      made.push({ id, station: id, lines: together[0], apart: false });
    }
    for (const g of apart) {
      const l = g.find((x) => s.lineGeo?.[x])!;
      // with no platforms of the station's own in this feed, the separate stop carries the station id
      const pid = together.length ? `${id}:${l}` : id;
      stopRows.push({ id: pid, name: s.lineName?.[l]?.en ?? s.name.en, desc: together.length ? `${lineNames(g)}: separate station` : '', geo: s.lineGeo![l], zone: zoneOf(g), type: 0, parent: '', station: id, line: l });
      made.push({ id: pid, station: id, lines: g, apart: true });
    }
    platforms.set(id, made);
    for (const p of made) for (const l of p.lines) platformOf.set(`${id}|${l}`, p.id);
    // trains of another line that call here on this line's track (Chennai's Green Line trains to the Airport)
    for (const l of callsAt.get(id)!) if (!platformOf.has(`${id}|${l}`)) platformOf.set(`${id}|${l}`, (made.find((p) => !p.apart) ?? made[0]).id);
    // the walk between each pair of platform groups
    for (let i = 0; i < made.length; i++) for (let j = i + 1; j < made.length; j++) {
      const a = made[i], b = made[j];
      const def = city.transfers.find((t) => t.station === id && ((a.lines.includes(t.from) && b.lines.includes(t.to)) || (b.lines.includes(t.from) && a.lines.includes(t.to))));
      const closed = def?.opens && /^\d{4}-\d{2}-\d{2}$/.test(def.opens) && today < def.opens;
      if (!def) defaultTransfers.push(`${id} (${a.lines[0]}–${b.lines[0]})`);
      const row = closed ? [3, ''] : [2, (def?.time ?? DEFAULT_TRANSFER_MIN) * 60];
      transfers.push([a.id, b.id, ...row], [b.id, a.id, ...row]);
    }
  }
  if (defaultTransfers.length) notes.push(`transfers.txt: no walking time in the app's data, default ${DEFAULT_TRANSFER_MIN} min used at ${defaultTransfers.length}: ${defaultTransfers.join(', ')}`);

  // ── fares: one table per operator, each for pairs of stations on its own lines ──
  const fareAttrs = new Map<string, unknown[]>(), fareRules: unknown[][] = [];
  if (fares && callsAt.size > 1) {
    // a weekday noon: weekday slabs, and every line that is open today
    const when = new Date(`${today}T12:00:00+05:30`);
    while (when.getDay() === 0 || when.getDay() === 6) when.setDate(when.getDate() + 1);
    for (const [k, ls] of fareGroups) {
      const ag = agencyId(agencyOf(city, ls[0]));
      const sub: City = { ...city, lines: city.lines.filter((l) => ls.includes(l.id)) };
      const zone = new Map<string, string>();
      for (const [id, made] of platforms) { const p = made.find((x) => ls.includes(x.lines[0])); if (p) zone.set(id, stopRows.find((r) => r.id === p.id)!.zone); }
      const ids = [...zone.keys()].sort();
      for (const [pair, f] of pairFares(sub, when, ids)) {
        const [a, b] = pair.split('|');
        if (!zone.has(b) || !(f.fare > 0)) continue;
        const fid = `${fareName.get(k)}_INR${f.fare}`;
        if (!fareAttrs.has(fid)) fareAttrs.set(fid, [fid, f.fare.toFixed(2), 'INR', 1, '', ag]);
        fareRules.push([fid, zone.get(a), zone.get(b)]);
      }
    }
  }

  // ── write ──
  const start = new Date(`${today}T00:00:00Z`), end = new Date(start.getTime() + 365 * 864e5);
  write(dir, 'agency.txt', ['agency_id', 'agency_name', 'agency_url', 'agency_timezone', 'agency_lang'],
    [...agencies].map((a) => [agencyId(a), AGENCY[a][0], AGENCY[a][1], 'Asia/Kolkata', 'en']));
  write(dir, 'stops.txt', ['stop_id', 'stop_name', 'stop_desc', 'stop_lat', 'stop_lon', 'zone_id', 'location_type', 'parent_station'],
    stopRows.map((r) => [r.id, r.name, r.desc, r.geo[0].toFixed(6), r.geo[1].toFixed(6), r.zone, r.type, r.parent]));
  write(dir, 'routes.txt', ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type', 'route_color', 'route_text_color'], routes);
  write(dir, 'trips.txt', ['route_id', 'service_id', 'trip_id', 'trip_headsign', 'trip_short_name', 'direction_id', 'shape_id'],
    trips.map((t) => [t.line, t.service, t.id, t.headsign, t.short, t.dir, t.shape]));
  write(dir, 'stop_times.txt', ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence', 'timepoint'],
    trips.flatMap((t) => t.calls.map((c, j) => [t.id, hms(c.arr), hms(c.dep), platformOf.get(`${c.station}|${t.line}`), j + 1, c.exact ? 1 : 0])));
  const optional = (name: string, head: string[], rows: unknown[][]) => { if (rows.length) write(dir, name, head, rows); else rmSync(join(dir, name), { force: true }); };
  optional('frequencies.txt', ['trip_id', 'start_time', 'end_time', 'headway_secs', 'exact_times'], freqs);
  write(dir, 'calendar.txt', ['service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date'],
    [...services].map(([id, m]) => [id, ...[0, 1, 2, 3, 4, 5, 6].map((b) => (m >> b) & 1), ymd(start), ymd(end)]));
  optional('shapes.txt', ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'],
    [...shapes].flatMap(([id, pts]) => pts.map((p, i) => [id, p[0].toFixed(6), p[1].toFixed(6), i + 1])));
  optional('transfers.txt', ['from_stop_id', 'to_stop_id', 'transfer_type', 'min_transfer_time'], transfers);
  optional('pathways.txt', ['pathway_id', 'from_stop_id', 'to_stop_id', 'pathway_mode', 'is_bidirectional'], pathways);
  optional('fare_attributes.txt', ['fare_id', 'price', 'currency_type', 'payment_method', 'transfers', 'agency_id'],
    [...fareAttrs.values()].sort((x, y) => String(x[5]).localeCompare(String(y[5])) || Number(x[1]) - Number(y[1])));
  optional('fare_rules.txt', ['fare_id', 'origin_id', 'destination_id'], fareRules);
  // names in other languages, as the city's data spells them
  const tr: unknown[][] = [];
  const langs = new Map<string, number>();
  if (opts.names) {
    const add = (table: string, field: string, id: string, n: Partial<L10n> | undefined) => {
      for (const [lang, v] of Object.entries(n ?? {})) {
        if (lang === 'en' || !v) continue;
        tr.push([table, field, lang, v, id]); langs.set(lang, (langs.get(lang) ?? 0) + 1);
      }
    };
    for (const r of stopRows) if (r.station) add('stops', 'stop_name', r.id, r.line ? city.stations[r.station].lineName?.[r.line] ?? opts.names.stations[r.station] : opts.names.stations[r.station]);
    for (const l of lineIds) add('routes', 'route_long_name', l, opts.names.lines[l]);
  }
  optional('translations.txt', ['table_name', 'field_name', 'language', 'translation', 'record_id'], tr);
  const version = opts.version ?? buildVersion(today);
  write(dir, 'feed_info.txt', ['feed_publisher_name', 'feed_publisher_url', 'feed_lang', 'feed_start_date', 'feed_end_date', 'feed_version', 'feed_contact_url'],
    [['India Metro (reclaim.city)', 'https://metro.reclaim.city/', 'en', ymd(start), ymd(end), version, 'https://github.com/reclaimchennai/India_GTFS/issues']]);

  const nShaped = trips.filter((t) => t.shape).length;
  const perLine = Object.fromEntries(lineIds.map((l) => [l, { trips: trips.filter((t) => t.line === l).length, stations: [...callsAt].filter(([, ls]) => ls.has(l)).length }]));
  return {
    routes: routes.length, stops: callsAt.size, trips: trips.length, fares: fareRules.length, notes, noTrack: [...noTrack].sort(),
    stations: stopRows.filter((r) => r.type === 1).length, platforms: stopRows.filter((r) => r.type === 0).length, entrances: stopRows.filter((r) => r.type === 2).length,
    transfers: transfers.length, defaultTransfers, translations: Object.fromEntries(langs), shapes: shapes.size, tripsWithoutShape: trips.length - nShaped,
    agencies: [...agencies].map(agencyId), version, perLine,
  };
};

if (process.argv[1]?.endsWith('gtfs_export.ts')) {
  const args = process.argv.slice(2);
  const flags = new Set(args.filter((a) => a.startsWith('--')));
  const [out, ...only] = args.filter((a) => !a.startsWith('--'));
  if (!out) { console.error('usage: gtfs_export.ts OUT_DIR [--zip] [--release] [city ...]'); process.exit(1); }
  const version = buildVersion();
  if (flags.has('--release') && version.endsWith('-dirty')) { console.error('gtfs_export: --release needs a clean working tree (commit first), so that feed_version names the code that built the feed'); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const index: string[] = [];
  for (const meta of CITIES) {
    if (only.length && !only.includes(meta.id)) continue;
    const { city, names } = await loadCity(meta);
    const d = join(out, meta.id);
    rmSync(d, { recursive: true, force: true });
    const r = exportCity(city, d, undefined, true, { names, version });
    if (!r.routes) { rmSync(d, { recursive: true, force: true }); console.log(`${meta.id}: nothing in service yet, no feed`); continue; }
    console.log(`${meta.id}: ${r.routes} routes, ${r.stops} stations (${r.stations} with platforms of their own, ${r.entrances} entrances), ${r.trips} trips, ${r.fares} fares, ${r.transfers} transfers, ${Object.values(r.translations).reduce((a, b) => a + b, 0)} translations${r.notes.length ? ` — ${r.notes.join('; ')}` : ''}`);
    if (r.noTrack.length) console.log(`  no track for ${r.noTrack.length} hops, so ${r.tripsWithoutShape} of ${r.trips} trips have no shape: ${r.noTrack.slice(0, 6).join(' ')}${r.noTrack.length > 6 ? ' … (all in the README)' : ''}`);
    const readme = [`# ${meta.id}-india-metro`, '', `GTFS Schedule feed of ${city.name.en}'s metro, built by India Metro (metro.reclaim.city) from the app's own data.`,
      `feed_version ${r.version}.`, '',
      `- Routes: ${Object.entries(r.perLine).map(([l, v]) => `${l} (${v.stations} stations, ${v.trips} trips)`).join(', ')}`,
      `- Operators: ${r.agencies.join(', ')}`,
      `- Stops: ${r.stops} stations; ${r.stations} of them have a platform stop per line and transfers.txt between them (${r.transfers} rows); ${r.entrances} entrances`,
      `- Shapes: ${r.shapes} (real track from OpenStreetMap, © OpenStreetMap contributors, ODbL)${r.tripsWithoutShape ? `; ${r.tripsWithoutShape} trips have no shape because OpenStreetMap has no track for ${r.noTrack.length} hops: ${r.noTrack.join(', ')}` : ''}`,
      `- Names in other languages (translations.txt): ${Object.entries(r.translations).map(([l, n]) => `${l} ${n}`).join(', ') || 'none'}`,
      `- Fares: ${r.fares} station pairs, each under the operator that charges it; no through fares between operators`,
      ...r.notes.map((n) => `- ${n}`), ''].join('\n');
    if (flags.has('--zip')) {
      const zip = join(out, `${meta.id}-india-metro.zip`);
      rmSync(zip, { force: true });
      execSync(`zip -q -X -j ${JSON.stringify(zip)} ${JSON.stringify(d)}/*.txt`);
      writeFileSync(join(out, `${meta.id}-india-metro.README.md`), readme);
      index.push(readme);
    }
  }
  if (flags.has('--zip') && !only.length) writeFileSync(join(out, 'README.md'), `# India Metro GTFS feeds\n\nBuilt ${version} by scripts/gtfs_export.ts. One zip per city: <city>-india-metro.zip.\n\n${index.join('\n')}`);
}
