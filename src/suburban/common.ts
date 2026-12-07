import type { City, FareTable, GeoFeature, Landmark, Lang, LayoutSpec, LineDef, SegmentDef, StationDef, TransferDef, TripTable, L10n } from '../core/types';

/**
 * The suburban rail map (maps.reclaimchennai.city/suburban): the same app and engine as the metro
 * map, built with these cities instead of src/cities (vite.suburban.config.ts). Each city is its
 * generated <city>.data.ts plus its line colours, changes and schematic pins here.
 */

/** Live feeds: written on the metro site's server by scripts/suburban_live.py. */
export const liveFeed = (city: string) => `${import.meta.env?.DEV ? '' : 'https://metro.reclaimchennai.city'}/service/live-${city}.json`;

/** Indian Railways suburban tickets, second class ordinary, by distance. */
export const RAIL_FARES: FareTable = { mode: 'distance', slabs: [{ upTo: 20, fare: 5 }, { upTo: 45, fare: 10 }, { upTo: 70, fare: 15 }, { upTo: 100, fare: 20 }, { upTo: 999, fare: 25 }], cardDiscount: 0 };

/** The cream between the rails, from the EMUs' livery. */
export const RAIL_FILL = '#ece09c';

export interface RailData {
  SUBURBAN_LINES: Record<string, string[]>;
  SUBURBAN_STATIONS: Omit<StationDef, 'lines'>[];
  SUBURBAN_TRIPS: Record<string, TripTable>;
  SUBURBAN_SERVICE: Record<string, { first: string; last: string }>;
  SUBURBAN_RUN: Record<string, { time: number; distance: number }>;
  RAIL_TRACKS: Record<string, number[]>;
  RAIL_CODES: Record<string, string>;
}
export interface LineStyle { name: L10n; short: string; color: string; colorDark: string; headway: LineDef['headway']; extendsLine?: string; drawOnly?: boolean }

/** A change in the same station, both ways. */
export const BOTH = (station: string, a: string, b: string, time: number, note?: L10n, move?: TransferDef['move']): TransferDef[] =>
  [{ station, from: a, to: b, time, note, move }, { station, from: b, to: a, time, note, move }];
/** Where a branch leaves its line: the same train runs on, or a change on the spot. */
export const JOIN = (station: string, a: string, b: string): TransferDef[] => BOTH(station, a, b, 0);

/**
 * A line borrowed from the metro map, as this map names its stations: `id` gives the id of each stop here.
 * Track keys are the two ids sorted, the points running from the lower to the higher, so a key whose
 * order changes has its points turned round.
 */
export const renameTracks = (tracks: Record<string, number[]>, id: (s: string) => string): Record<string, number[]> =>
  Object.fromEntries(Object.entries(tracks).map(([k, v]) => {
    const [a, b] = k.split('|'), x = id(a), y = id(b);
    if (x < y) return [`${x}|${y}`, v];
    const back: number[] = [];
    for (let i = v.length - 2; i >= 0; i -= 2) back.push(v[i], v[i + 1]);
    return [`${y}|${x}`, back];
  }));

export const railCity = (o: {
  id: string; name: L10n; agency: string; languages: Lang[]; sources: string[]; data: RailData; styles: Record<string, LineStyle>;
  layout: LayoutSpec; geoFeatures: GeoFeature[]; landmarks: Landmark[]; transfers?: TransferDef[]; extraLines?: LineDef[]; extraStations?: StationDef[];
  extraSegments?: SegmentDef[]; extraTracks?: Record<string, number[]>; fares?: FareTable; mapW?: number; mapH?: number;
}): City => {
  const stations: Record<string, StationDef> = {};
  for (const st of o.data.SUBURBAN_STATIONS) stations[st.id] = { ...st, lines: [] };
  for (const st of o.extraStations ?? []) stations[st.id] = st;
  const lines: LineDef[] = Object.entries(o.styles).map(([id, d]) => ({
    id, ...d, style: 'rail', railFill: RAIL_FILL, stations: o.data.SUBURBAN_LINES[id], trips: o.data.SUBURBAN_TRIPS[id], service: o.data.SUBURBAN_SERVICE[id],
  }));
  for (const l of o.extraLines ?? []) lines.push(l);
  for (const l of lines) for (const id of l.stations) if (!stations[id].lines.includes(l.id)) stations[id].lines.push(l.id);
  return {
    id: o.id, name: o.name, agency: o.agency, languages: o.languages, asOf: '2026-10-30', sources: o.sources,
    mapW: o.mapW ?? 1400, mapH: o.mapH ?? 1800, lines, stations,
    segments: [...Object.entries(o.data.SUBURBAN_RUN).map(([k, v]) => ({ from: k.split('|')[0], to: k.split('|')[1], ...v })), ...(o.extraSegments ?? [])],
    tracks: { ...o.data.RAIL_TRACKS, ...o.extraTracks },
    live: { feed: liveFeed(o.id), codes: o.data.RAIL_CODES },
    transfers: o.transfers ?? [], fares: o.fares ?? RAIL_FARES, geoFeatures: o.geoFeatures, landmarks: o.landmarks, layout: o.layout,
  };
};
