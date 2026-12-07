/**
 * Universal schema for Indian metro networks.
 * A City is pure data — the routing engine, map renderer and UI are generic.
 */

export type Lang = 'en' | 'ta' | 'hi' | 'kn' | 'pa' | 'ur' | 'mr' | 'bn' | 'te' | 'ml' | 'gu' | 'or' | 'as';

/** Localized string. Missing languages fall back to English. */
export type L10n = { en: string } & Partial<Record<Exclude<Lang, 'en'>, string>>;

export type CarPosition = 'front' | 'middle' | 'rear';
export type IntermodalLink = 'train' | 'bus' | 'flight' | 'ferry' | 'monorail';

/** Operational status of a line section. Only 'open' sections are routable. */
export type Status = 'open' | 'construction' | 'planned';

export interface SectionDef {
  /** Inclusive station range along the line (either order). */
  from: string;
  to: string;
  status: Status;
  /** Expected opening, free-form but sortable: "2026", "2027-Q2", "2028-12". */
  opens?: string;
  note?: L10n;
}

/**
 * One day's service on a line. 'up' trains start at the first station of
 * `LineDef.stations`, 'down' trains at the last.
 */
/** A date with its own timings: peak hours (HH:MM, `to` exclusive) and first/last departure from the terminals, shown as a notice that day. */
export interface SpecialDay {
  peak?: [string, string][];
  first?: string;
  last?: string;
  note: L10n;
  source: string;
}

export interface DaySchedule {
  /** No trains at all that day (e.g. a weekdays-only section). */
  closed?: boolean;
  first?: { up?: string; down?: string };
  last?: { up?: string; down?: string };
  /** Minutes between trains, by time of day (HH:MM, `to` exclusive). */
  bands?: { from: string; to: string; every: number }[];
  /** Exact departures from each terminal, where the operator publishes them. */
  departures?: { up?: string[]; down?: string[] };
  /** Exact departures of trains that start part-way along the line (short workings), by starting station. */
  startsAt?: Record<string, { up?: string[]; down?: string[] }>;
}

/**
 * Every train of a line, stop by stop (a railway timetable): trains that end short, start part-way,
 * or skip stations (fast trains). Direction follows the stop order: increasing index = 'up'.
 */
export interface TripTable {
  /** Stopping patterns: indexes into `LineDef.stations` in travel order, and minutes after the first stop's departure (departure from each stop; arrival at the last). */
  patterns: { stops: number[]; at: number[] }[];
  /** Trains: [pattern, minutes after midnight at the first stop, days it runs (bit 0 = Monday … bit 6 = Sunday), train number, and where it ends when it runs on to another line]. */
  trips: ([number, number, number, string] | [number, number, number, string, string])[];
}

export interface LineDef {
  id: string;
  /** Display color (light theme). */
  color: string;
  /** Optional color override for dark theme. */
  colorDark?: string;
  name: L10n;
  /** Short badge text, e.g. "1", "C3", "Y". */
  short?: string;
  /** Ordered station ids, terminal → terminal. "up" = increasing index. */
  stations: string[];
  /** Minutes between trains. */
  headway: { peak: number; offPeak: number };
  /** First/last departure (HH:MM, 24h) from either terminal — worst-case envelope. */
  service: { first: string; last: string };
  /** Official timetable; days without their own schedule use the weekday one. */
  timetable?: {
    weekday: DaySchedule; saturday?: DaySchedule; sunday?: DaySchedule;
    source: string; asOf: string;
    /** Intervals reported in the news rather than published by the operator: shown as approximate. */
    estimated?: boolean;
  };
  /** One-off timings on given dates (YYYY-MM-DD), e.g. festival service: that day's peak hours and first/last train replace the usual ones. */
  specialDays?: Record<string, SpecialDay>;
  /** Stop-by-stop timetable of every train; when present it is used instead of `timetable`. */
  trips?: TripTable;
  /** 'rail': a suburban railway (MRTS), drawn hollow, as two parallel rails. */
  style?: 'rail';
  /** Fill between the two rails of a 'rail' line (light theme), e.g. the EMU livery's cream. */
  railFill?: string;
  /** Ring line: `stations` ends with its first station again. */
  loop?: boolean;
  /** Trains run only in the order of `stations` (a one-way loop such as Rapid Metro's Cyber City loop). */
  oneWay?: boolean;
  /** Drawn only: the stretch belongs to other lines, whose trains run it (the Delhi Ring where it shares their track). */
  drawOnly?: boolean;
  /** A planned extension of this line: drawn as the same line where the two meet (no interchange). */
  extendsLine?: string;
  /** With extendsLine: the one station where the two run on as one line; any other station they share is an interchange. */
  extendsAt?: string;
  /** Default status for the whole line (default 'open'); `sections` override ranges. */
  status?: Status;
  opens?: string;
  sections?: SectionDef[];
}

export type LabelDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface StationDef {
  id: string;
  name: L10n;
  /**
   * Schematic coordinates in the city's map space. Optional when the city
   * provides a `layout` spec — positions are then generated at load time.
   */
  x?: number;
  y?: number;
  /** Real-world position [lat, lon] (WGS84). Drives the geographic view. */
  geo?: [number, number];
  /**
   * One line's own platforms [lat, lon] where they stand apart from the station's point: a separate building a walk
   * away that the map draws as one interchange (the MRTS's Chennai Park Town at Central). Line id → position. The GTFS
   * export places that line's platform stop there and starts its track shape there; the map still uses `geo`.
   */
  lineGeo?: Record<string, [number, number]>;
  /** With `lineGeo`: what that line's own station is called there, when it has a name of its own ("Chennai Park Town"). */
  lineName?: Record<string, L10n>;
  /** Position estimated (station not yet mapped), accurate to roughly ±500 m. */
  geoApprox?: boolean;
  lines: string[];
  /** Label placement around the dot. Default 'e'. */
  label?: LabelDir;
  /** Label placement in geographic view, if different. */
  geoLabel?: LabelDir;
  /** Posters: the schematic name keeps its `label` side whatever is there (a side chosen by hand). */
  labelFixed?: boolean;
  connects?: IntermodalLink[];
  facilities?: StationFacilities;
  /** Alternate / former names, matched by search. */
  alias?: string[];
  /**
   * Station not yet served although its line runs through (trains pass
   * without stopping). A full date (YYYY-MM-DD) opens it automatically.
   */
  opens?: string;
  /** One line's platforms here not yet open although the station is (that line's trains pass without stopping): line id → opening, as `opens`. */
  lineOpens?: Record<string, string>;
  depth?: 'elevated' | 'underground' | 'at-grade';
}

/**
 * Schematic layout spec. Key stations (termini, junctions, bends) are placed
 * on an integer grid by hand; every other station is spaced evenly along
 * octilinear runs between consecutive key stations of each line.
 */
export interface LayoutSpec {
  /** Map units per grid cell. */
  grid: number;
  /** Key station → [gx, gy] grid coordinates. */
  nodes: Record<string, [number, number]>;
  /**
   * Route shape for a run between consecutive key stations, keyed "a>b".
   * 'diag'/'ortho' = which leg comes first for a one-bend run; or explicit
   * grid via-points for multi-bend runs.
   */
  runs?: Record<string, 'diag' | 'ortho' | [number, number][]>;
  /**
   * A line's own point at a station it shares with others, keyed "line:station" ('mrts:central'):
   * a separate station a walk away, drawn apart so the line runs on through its own stop. Used by
   * the posters; the station's name stays at its `nodes` point.
   */
  lineNodes?: Record<string, [number, number]>;
  /** Angle system (builder): 45° octilinear (default), 90°, 60°, smooth curves, or free. */
  angles?: 'oct' | 'rect' | 'hex' | 'curve' | 'free';
}

export interface GeoFeature {
  kind: 'coast' | 'river' | 'lake' | 'sea' | 'green' | 'beach';
  name?: string;
  /** [lat, lon] polyline (closed for lakes/sea). */
  pts: [number, number][];
}

/** A bus connection drawn as a dotted line (metro-app style). Ends are station ids or MapPlace ids. */
export interface BusLink {
  kind: 'airport' | 'metro';
  from: string;
  to: string;
  /** Places passed on the way (MapPlace ids). */
  via?: string[];
  routes: string[];
  /** Scheduled trips per day, both directions. */
  trips: number;
  /** The road path of the main route, [lat, lon] from its stops, simplified. */
  path?: [number, number][];
}

/** A non-metro place a poster marks (bus terminus, railway station). */
export interface MapPlace {
  id: string;
  name: L10n;
  geo: [number, number];
  kind: 'bus' | 'rail';
  /** Position known only roughly. */
  approx?: boolean;
}

/** What a station offers beyond trains (shown as pictograms on posters and in the station card). */
export interface StationFacilities {
  /** 'car' = cars and two-wheelers; 'two-wheeler' = two-wheelers only. */
  parking?: 'car' | 'two-wheeler' | 'none';
  /** Lifts or ramps from street to platform. */
  stepFree?: boolean;
}

/** A city landmark drawn as a pixel-art sprite on the map (see src/art). */
export interface Landmark {
  /** Sprite id in src/art/sprites.ts. */
  icon: string;
  name: L10n;
  geo: [number, number];
  /** Station it is drawn beside; defaults to the nearest one. */
  station?: string;
  /** A bridge: its two ends on either bank, so the map can draw the deck across the water. */
  span?: [[number, number], [number, number]];
}

export interface SegmentDef {
  from: string;
  to: string;
  /** Run time in minutes, station to station. */
  time: number;
  /** Distance in km. */
  distance: number;
}

export interface TransferDef {
  station: string;
  /** The change is possible only from this date (YYYY-MM-DD), e.g. a foot overbridge still being built. */
  opens?: string;
  from: string;
  to: string;
  /** Walk time between platforms, minutes. */
  time: number;
  /**
   * Best car to board on the incoming (`from`) line so you arrive next to
   * the interchange passage. Keyed by travel direction on the incoming line:
   * 'up' = toward higher station index.
   */
  bestCar?: { up?: CarPosition; down?: CarPosition };
  /** e.g. "Upper level, Platform 3" */
  note?: L10n;
  /** How you get between platforms: up or down a level, along the same level, or down to the street and up again. */
  move?: LevelMove;
  /** The change is a walk between separate buildings (drawn with a walking person on the map); implied by move 'walk' and 'down-up'. */
  walk?: boolean;
  /** How the map draws the change, when the move alone would mislead: one station, a passage, or a walk. */
  mark?: 'same' | 'passage' | 'walk';
}

export type LevelMove = 'up' | 'down' | 'walk' | 'down-up';

export interface FareTable {
  /** 'stations': slab by stations travelled. 'distance': slab by km. */
  mode: 'stations' | 'distance';
  /** Ascending slabs; `upTo` is inclusive. Use a large number for the top slab. */
  slabs: { upTo: number; fare: number }[];
  /** Fractional discount for smart-card fares (e.g. 0.2 = 20% off, rounded). */
  cardDiscount: number;
  /**
   * Official fare for every pair of stations, where the operator publishes one.
   * `zone` is the upper triangle of the ids×ids matrix, row by row, one base-36
   * character per pair: the 1-based index into `zones` ('0' = no fare known).
   */
  pairs?: { source: string; asOf: string; ids: string[]; zone: string; zones: { name: string; token: number; card: number; cardOffPeak?: number }[] };
  /**
   * Cities whose lines are run by different operators with their own fares
   * (Mumbai): a trip pays each operator for its part. Lines not listed use
   * this table.
   */
  operators?: { name: string; lines: string[]; fares: FareTable }[];
  /** Cheaper slabs on Sundays and these national holidays (MM-DD), e.g. Delhi. */
  sunday?: { slabs: { upTo: number; fare: number }[]; holidays?: string[]; pairs?: FareTable['pairs'] };
}

export interface PlatformInfo {
  up?: string;
  down?: string;
  note?: L10n;
}

export interface City {
  id: string;
  name: L10n;
  /** Operator short name, e.g. "CMRL", "DMRC". */
  agency: string;
  /** Schematic canvas size. */
  mapW: number;
  mapH: number;
  lines: LineDef[];
  stations: Record<string, StationDef>;
  segments: SegmentDef[];
  transfers: TransferDef[];
  fares: FareTable;
  /** Separate stations under different names a short walk apart (Chennai Park and Chennai Central), joined by walking dots on posters. */
  walks?: { a: string; b: string }[];
  /** Platform numbers: stationId → lineId → direction. Optional; defaults apply. */
  platforms?: Record<string, Record<string, PlatformInfo>>;
  layout?: LayoutSpec;
  /** Live train positions: the feed (written by scripts/suburban_live.py) and the station codes it uses → station ids. */
  live?: { feed: string; codes: Record<string, string> };
  /** Real track between neighbouring stations for the geographic view: key "a|b" (ids sorted), lat,lon pairs flattened from a to b, ends excluded. */
  tracks?: Record<string, number[]>;
  /** Water/coast context drawn under the geographic view. */
  geoFeatures?: GeoFeature[];
  /** Landmarks drawn as pixel sprites, placed clear of the lines. */
  landmarks?: Landmark[];
  /** Languages offered in this city besides English (official/local ones). */
  languages?: Lang[];
  /** Data as-of date (YYYY-MM-DD) and provenance notes shown in the app. */
  asOf?: string;
  sources?: string[];
}

/** Registry entry — city data itself is lazy-loaded for startup speed. */
export interface CityMeta {
  id: string;
  name: L10n;
  agency: string;
  linesCount: number;
  stationsCount: number;
  load: () => Promise<City>;
}

// ---------- Service state (user-editable, persisted) ----------

export type ClosureMode = 'entry' | 'skip' | 'blocked';

export interface Closure {
  /**
   * 'entry': entry/exit closed — trains still stop, interchange still works.
   * 'skip': trains pass without stopping (no interchange).
   * 'blocked': line severed at the station.
   */
  mode: ClosureMode;
  note?: string;
  /** Set when the closure comes from an operator notice rather than the user. */
  official?: { source: string; url?: string; until?: string };
}

export interface ServiceAlert {
  id: string;
  lineId?: string;
  severity: 'info' | 'warning' | 'critical';
  text: string;
  ts: number;
}

export interface ServiceState {
  closures: Record<string, Closure>;
  /** Per-line headway override in minutes (e.g. 24 for a degraded line). */
  headways: Record<string, number>;
  alerts: ServiceAlert[];
}

// ---------- Route results ----------

export interface RideLeg {
  kind: 'ride';
  lineId: string;
  /** Station ids in travel order, inclusive of both ends. */
  stations: string[];
  /** Terminal station id the train is signed toward. */
  towards: string;
  time: number;
  distance: number;
  platform?: string;
  platformNote?: L10n;
  /** Direction of travel on the line: 'up' or 'down'. */
  dir: 'up' | 'down';
  /** Next trains from the boarding station (epoch ms), the first one being the train this plan catches. */
  departures?: number[];
  /** Departures come from an official timetable (not an average headway). */
  exact?: boolean;
  /** Minutes spent waiting on the platform for that train. */
  wait?: number;
  /** Train number of the train caught, where the line has a stop-by-stop timetable. */
  train?: string;
}

export interface TransferLeg {
  kind: 'transfer';
  station: string;
  fromLine: string;
  toLine: string;
  time: number;
  bestCar?: CarPosition;
  note?: L10n;
  move?: LevelMove;
  /** Minutes to spare after the walk before the connecting train leaves. */
  spare?: number;
  /** Not a change: the same train runs on onto the next piece of its line (a one-way loop). */
  through?: boolean;
}

export type Leg = RideLeg | TransferLeg;

export interface Route {
  legs: Leg[];
  rideTime: number;
  transferTime: number;
  /** Expected initial wait, from headway. */
  waitTime: number;
  totalTime: number;
  distance: number;
  stops: number;
  fare: number;
  cardFare: number;
  /** Station ids where a transfer occurs. */
  transfers: string[];
  /** Epoch ms the trip ends, following the timetable. */
  arrive?: number;
}
