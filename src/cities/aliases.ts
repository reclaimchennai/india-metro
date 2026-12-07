import type { City } from '../core/types';

/**
 * What people call a station besides its name: nicknames ("CP" for Rajiv Chowk), former names ("HUDA City
 * Centre"), short forms ("T3"), the landmark or terminus they mean, and spellings a plain search would miss.
 * One file per city (src/cities/aliases/<city>.json, built by scripts/aliases_build.ts from sourced research),
 * merged into the city's stations when it loads, so search, notices and the bus app's matching all see them.
 */
export interface AliasEntry {
  alias: string;
  kind: 'nickname' | 'former' | 'official' | 'abbrev' | 'landmark' | 'spelling';
  /** Where the alias is attested: a URL or an OpenStreetMap object (osm:node/123). */
  source: string;
}
export type AliasTable = Record<string, AliasEntry[]>;

// JSON imports widen `kind` to a string: read as the table they are (written by scripts/aliases_build.ts)
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  chennai: () => import('./aliases/chennai.json'), delhi: () => import('./aliases/delhi.json'),
  bengaluru: () => import('./aliases/bengaluru.json'), mumbai: () => import('./aliases/mumbai.json'),
  pune: () => import('./aliases/pune.json'), kolkata: () => import('./aliases/kolkata.json'),
  hyderabad: () => import('./aliases/hyderabad.json'), ahmedabad: () => import('./aliases/ahmedabad.json'),
  lucknow: () => import('./aliases/lucknow.json'), kochi: () => import('./aliases/kochi.json'),
  jaipur: () => import('./aliases/jaipur.json'), nagpur: () => import('./aliases/nagpur.json'),
  kanpur: () => import('./aliases/kanpur.json'), agra: () => import('./aliases/agra.json'),
  meerut: () => import('./aliases/meerut.json'), patna: () => import('./aliases/patna.json'),
  bhopal: () => import('./aliases/bhopal.json'), indore: () => import('./aliases/indore.json'),
  surat: () => import('./aliases/surat.json'),
};

export const loadAliases = (cityId: string): Promise<AliasTable> =>
  (LOADERS[cityId]?.() ?? Promise.resolve({ default: {} })).then((m) => (m.default ?? {}) as AliasTable).catch(() => ({}));

/** The city with each station's researched aliases added (the station's own aliases first; no repeats of its name). */
export const withAliases = (city: City, table: AliasTable): City => {
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  for (const [id, list] of Object.entries(table)) {
    const st = city.stations[id];
    if (!st) continue;
    const seen = new Set([st.name.en, ...(st.alias ?? [])].map(key));
    const add = list.map((e) => e.alias).filter((a) => { const k = key(a); if (!k || seen.has(k)) return false; seen.add(k); return true; });
    if (add.length) st.alias = [...(st.alias ?? []), ...add];
  }
  return city;
};
