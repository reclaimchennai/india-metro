/**
 * The 3D view's data (public/3d/<city>.json, written by scripts/build_3d.ts).
 * Generic across cities: track as polylines with a level per vertex
 * (-1 underground, 0 at grade, 1 elevated), stations at platform level with
 * their entrances on the street.
 */
export type LngLat = [number, number];

export interface Track3D {
  a: string;
  b: string;
  status: 'open' | 'construction' | 'planned';
  /** Track follows OSM; false = straight fallback between the stations. */
  osm: boolean;
  pts: LngLat[];
  lvl: number[];
}

export interface Entrance3D {
  ref?: string;
  p: LngLat;
  /** Where it leads (operator's list), when known. */
  to?: string[];
  stepFree?: boolean;
}

export interface Station3D {
  id: string;
  p: LngLat;
  lvl: number;
  /** Track direction through the station, degrees counter-clockwise from east. */
  bearing: number;
  lines: string[];
  entrances: Entrance3D[];
  hall?: LngLat[];
  /** Entrances the operator lists (some may not be mapped yet). */
  opEntrances?: number;
}

export interface City3D {
  v: 1;
  city: string;
  built: string;
  source: string;
  lines: { id: string; color: string; colorDark?: string; segs: Track3D[] }[];
  stations: Station3D[];
}

/** Cities with a built 3D data file. */
export const CITIES_3D = ['chennai'];

export const load3D = (city: string): Promise<City3D> =>
  fetch(`/3d/${city}.json`).then((r) => { if (!r.ok) throw new Error(`3D data ${r.status}`); return r.json(); });
