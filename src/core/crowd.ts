/**
 * How full trains usually are: a level per stretch of line, direction and hour, where the operator's
 * ridership lets us estimate it (Delhi: scripts/delhi_crowding.ts). Loaded on demand, per city.
 */
import type { City, Route } from './types';

/** 0 seats likely, 1 standing room, 2 crowded, 3 packed. */
export type CrowdLevel = 0 | 1 | 2 | 3;

export interface CrowdTable {
  source: string;
  /** Hour of the first character of each string. */
  firstHour: number;
  /** `${line}:${from}>${to}` → one digit (the level) per hour from `firstHour`. */
  weekday: Record<string, string>;
  weekend: Record<string, string>;
}

const LOADERS: Record<string, () => Promise<CrowdTable>> = {
  delhi: () => import('../cities/delhi.crowd').then((m) => m.DELHI_CROWD),
};
const cache = new Map<string, Promise<CrowdTable | null>>();
export const loadCrowd = (cityId: string): Promise<CrowdTable | null> => {
  if (!LOADERS[cityId]) return Promise.resolve(null);
  if (!cache.has(cityId)) cache.set(cityId, LOADERS[cityId]().catch(() => null));
  return cache.get(cityId)!;
};

/** The level on the stretch from `a` to `b` of `line` when the train passes at `at` (epoch ms). */
export const crowdAt = (t: CrowdTable, line: string, a: string, b: string, at: number): CrowdLevel | undefined => {
  const d = new Date(at);
  const s = (d.getDay() === 0 || d.getDay() === 6 ? t.weekend : t.weekday)[`${line}:${a}>${b}`];
  if (!s) return undefined;
  const c = s[d.getHours() - t.firstHour];
  return c === undefined ? undefined : (Number(c) as CrowdLevel);
};

/** For each ride leg of a route (by index), the level of every hop when the train passes, and the worst. */
export const routeCrowd = (_city: City, route: Route, t: CrowdTable, hopTimes: (leg: number, k: number) => number | undefined) => {
  const out = new Map<number, { hops: (CrowdLevel | undefined)[]; worst?: CrowdLevel }>();
  route.legs.forEach((leg, i) => {
    if (leg.kind !== 'ride') return;
    const hops = leg.stations.slice(1).map((b, k) => {
      const at = hopTimes(i, k);
      return at === undefined ? undefined : crowdAt(t, leg.lineId, leg.stations[k], b, at);
    });
    const known = hops.filter((x): x is CrowdLevel => x !== undefined);
    out.set(i, { hops, worst: known.length ? (Math.max(...known) as CrowdLevel) : undefined });
  });
  return out;
};
