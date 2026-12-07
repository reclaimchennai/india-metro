import type { City, LineDef, StationDef, TransferDef } from '../core/types';
import { geoSegments } from '../core/network';
import suburban from '../suburban/chennai';

/**
 * Chennai's whole railway on one poster: the metro, the MRTS and Southern Railway's suburban lines
 * (from the suburban map, src/suburban/chennai.ts). Posters only; the app keeps them on two maps.
 *
 * The suburban map stands Chennai Park and Park Town in for Central (one place there for routing);
 * here they are stations of their own: the South Line calls at Chennai Park, the MRTS at Park Town,
 * a walk from each other and from Central. A suburban stop beside a metro station follows the poster
 * rules: one station (Beach, Fort, St. Thomas Mount) is one ring; a passage or skywalk (Central,
 * Guindy) is a dumbbell, each line running on through its own stop; a separate station
 * down the street is a stop of its own joined by walking dots, where the lines cross (Chetpet,
 * Kodambakkam, Saidapet, Perambur, Villivakkam) or run side by side (Egmore, Meenambakkam,
 * Washermanpet, Wimco Nagar). Tirusulam, under its own name, is a walk from the Airport station.
 */

const PARK: StationDef = {
  id: 'park', name: { en: 'Chennai Park', ta: 'சென்னை பூங்கா', hi: 'चेन्नई पार्क' }, geo: [13.0806, 80.2728], lines: ['south'],
};
const TIRUSULAM: StationDef = {
  id: 'tirusulam', name: { en: 'Tirusulam', ta: 'திரிசூலம்', hi: 'तिरुसूलम' }, geo: [12.9811, 80.1641], lines: ['south'],
};
const PARK_TOWN: StationDef = {
  id: 'park_town', name: { en: 'Park Town', ta: 'பூங்கா நகர்', hi: 'पार्क टाउन' }, geo: [13.07952, 80.275555], lines: ['mrts'],
};

/** A change both ways, drawn as `mark`. */
const X = (station: string, a: string[], b: string[], mark: TransferDef['mark'], time: number): TransferDef[] =>
  a.flatMap((x) => b.flatMap((y) => [{ station, from: x, to: y, time, mark }, { station, from: y, to: x, time, mark }]));

const CHANGES: TransferDef[] = [
  // one station
  ...X('st_thomas_mount', ['green', 'red'], ['south'], 'same', 7),
  // passages and skywalks
  ...X('central', ['blue', 'green'], ['west', 'north'], 'passage', 6),
  ...X('guindy', ['blue'], ['south'], 'passage', 5),
  // separate stations a walk apart
  ...X('egmore', ['green'], ['south'], 'walk', 5),
  ...X('chetpet', ['purple'], ['south'], 'walk', 5),
  ...X('kodambakkam', ['yellow'], ['south'], 'walk', 5),
  ...X('saidapet', ['blue'], ['south'], 'walk', 7),
  ...X('meenambakkam', ['blue'], ['south'], 'walk', 6),
  ...X('washermenpet', ['blue'], ['beach_west', 'beach_north'], 'walk', 6),
  ...X('wimco_nagar', ['blue'], ['north'], 'walk', 5),
  ...X('perambur', ['purple'], ['west'], 'walk', 6),
  ...X('villivakkam', ['red'], ['west'], 'walk', 5),
];

/**
 * The suburban lines on the metro poster's grid (src/cities/chennai.ts and the poster layout):
 * the West Line due west from Basin Bridge through Perambur and Villivakkam, then up to Arakkonam; the North
 * Line up beside the Blue Line from Korukkupet to Sullurpeta; the South Line from Beach and Fort
 * through Chennai Park, along the Green Line to Egmore and Chetpet, down to Kodambakkam west of the
 * Blue Line, across it at Saidapet to Guindy and St. Thomas Mount, beside it to Tirusulam and due south
 * to Chengalpattu; the South West Line closes the ring through Kanchipuram. The outer arms are drawn
 * shorter than they are, so the city keeps its size.
 */
const LAYOUT = {
  nodes: {
    chennai_beach: [44.6, 5], chennai_fort: [43.5, 7], park: [40, 8], park_town: [43.5, 9], tirusulam: [25, 26], basin_bridge: [38.2, 3], vyasarpadi_jeeva: [35.2, 0], korukkupet: [40.5, -1.1],
    chetpet: [33, 8], kodambakkam: [29.79, 14.79], saidapet: [30.75, 18.25], perambur: [32, -1.75], villivakkam: [22, -1.75],
    arakkonam: [-6, -15.75], tiruttani: [-8, -17.75], sullurpeta: [41, -21], chengalpattu_rly: [25, 45],
  } as Record<string, [number, number]>,
  lineNodes: {
    'west:central': [38.2, 6.2], 'north:central': [38.2, 6.2],
    'beach_west:washermenpet': [43, 3.4], 'beach_north:washermenpet': [43, 3.4], 'north:wimco_nagar': [41, -7.56],
    'south:egmore': [36.67, 8], 'south:guindy': [29.25, 21.75],
    'south:meenambakkam': [26, 25],
  } as Record<string, [number, number]>,
  runs: {
    'mrts:chennai_beach>chennai_fort': [[44.6, 5.9]], 'south:chennai_beach>chennai_fort': [[44.6, 5.9]],
    'mrts:chennai_fort>park_town': [], 'mrts:park_town>lighthouse': [[40, 12.5]],
    'south:chennai_fort>park': [[42.5, 8]], 'south:park>egmore': [], 'south:egmore>chetpet': [],
    'south:chetpet>kodambakkam': [[32, 8], [32, 12.58]], 'south:kodambakkam>saidapet': [[29.79, 17.29]],
    'south:saidapet>guindy': [[30.75, 20.25]], 'south:guindy>st_thomas_mount': [], 'south:st_thomas_mount>meenambakkam': [],
    'south:meenambakkam>tirusulam': [], 'south:tirusulam>chengalpattu_rly': [], 'sw:chengalpattu_rly>arakkonam': [[-6, 45]],
    'west:central>basin_bridge': [], 'north:central>basin_bridge': [],
    'west:basin_bridge>vyasarpadi_jeeva': [], 'west:vyasarpadi_jeeva>perambur': [[33.45, -1.75]],
    'west:perambur>villivakkam': [], 'west:villivakkam>arakkonam': [[8, -1.75]], 'west:arakkonam>tiruttani': [],
    'north:basin_bridge>korukkupet': [[40.5, 0.7]], 'north:korukkupet>wimco_nagar': [[40.5, -1.6], [41, -2.1]], 'north:wimco_nagar>sullurpeta': [],
    'beach_west:chennai_beach>washermenpet': [], 'beach_north:chennai_beach>washermenpet': [],
    'beach_north:washermenpet>korukkupet': [[43, 1.4]], 'beach_west:washermenpet>vyasarpadi_jeeva': [[39.6, 0]],
    'vjm_kok:vyasarpadi_jeeva>korukkupet': [[36.3, -1.1]],
  } as Record<string, [number, number][]>,
};

export const withChennaiRail = (metro: City): City => {
  const swap = (ids: string[], from: string, to: string) => ids.map((id) => (id === from ? to : id));
  const subLines: LineDef[] = suburban.lines.filter((l) => l.id !== 'mrts')
    .map((l) => (l.id === 'south' ? { ...l, stations: swap(swap(l.stations, 'central', 'park'), 'airport', 'tirusulam') } : l));
  const lines = [
    ...metro.lines.map((l) => (l.id === 'mrts' ? { ...l, stations: swap(l.stations, 'central', 'park_town') } : l)),
    ...subLines,
  ];
  const stations: Record<string, StationDef> = { ...metro.stations, park: PARK, park_town: PARK_TOWN, tirusulam: TIRUSULAM };
  // Central's name to the right of the station, away from Egmore's
  stations.central = { ...stations.central, lines: stations.central.lines.filter((l) => l !== 'mrts'), label: 'e', labelFixed: true };
  for (const l of subLines) for (const id of l.stations) {
    const st = stations[id] ?? { ...suburban.stations[id], lines: [] };
    stations[id] = st.lines.includes(l.id) ? st : { ...st, lines: [...st.lines, l.id] };
  }
  // the suburban map's own changes, without those it makes at Central for Park and Park Town
  const subChanges = suburban.transfers.filter((x) => !(x.station === 'central' && [x.from, x.to].some((l) => l === 'south' || l === 'mrts')))
    .map((x) => (['chennai_beach', 'chennai_fort', 'st_thomas_mount'].includes(x.station) ? { ...x, mark: 'same' as const } : x));
  const transfers = [
    ...metro.transfers.filter((x) => !(x.station === 'central' && (x.from === 'mrts' || x.to === 'mrts'))),
    ...subChanges, ...CHANGES,
  ];
  const segments = geoSegments({ stations }, [['chennai_fort', 'park', 'egmore'], ['chennai_fort', 'park_town', 'chintadripet'], ['meenambakkam', 'tirusulam', 'pallavaram_rly']],
    [...metro.segments, ...suburban.segments]);
  const spec = metro.layout!;
  return {
    ...metro, lines, stations, transfers, segments,
    walks: [{ a: 'park', b: 'central' }, { a: 'park', b: 'park_town' }, { a: 'tirusulam', b: 'airport' }],
    // the Central building just clear of Central's name
    landmarks: metro.landmarks?.map((lm) => (lm.icon === 'chennai-central' ? { ...lm, geo: [13.0786, 80.2801] as [number, number] } : lm)),
    layout: {
      ...spec,
      nodes: { ...spec.nodes, ...LAYOUT.nodes },
      lineNodes: { ...spec.lineNodes, ...LAYOUT.lineNodes },
      runs: { ...spec.runs, ...LAYOUT.runs },
    },
  };
};
