import type { Lang } from './types';
import { BASE, SUBURBAN } from './build';

/**
 * Shareable addresses:
 *   /chennai                                   a city's map
 *   /delhi?from=rajiv-chowk&to=hauz-khas       a route (station ids, `_` written as `-`)
 *   …&lang=hi                                  in another language
 * Each /<city> path is a real page with its own social card (scripts/pages.ts).
 */

export const ORIGIN = SUBURBAN ? 'https://maps.reclaimchennai.city' : 'https://metro.reclaimchennai.city';

const slug = (id: string) => id.replace(/_/g, '-');
const unslug = (s: string) => s.trim().toLowerCase().replace(/-/g, '_');

/** Poster sheets made for specific operator notices (id → file). */
export const NOTICE_POSTERS: Record<number | string, string> = {
  545: '/posters/delhi-closures.png',
};

export interface Link { city?: string; from?: string; to?: string; lang?: string }

export const parseLink = (loc: Pick<Location, 'pathname' | 'search'> = window.location): Link => {
  const city = loc.pathname.slice(loc.pathname.startsWith(BASE) ? BASE.length : 0).split('/').filter(Boolean)[0]?.toLowerCase();
  const q = new URLSearchParams(loc.search);
  const get = (k: string) => q.get(k) ?? undefined;
  return { city, from: get('from') && unslug(get('from')!), to: get('to') && unslug(get('to')!), lang: get('lang') };
};

export const linkFor = (city: string, from?: string | null, to?: string | null, lang?: Lang): string => {
  const q = new URLSearchParams();
  if (from) q.set('from', slug(from));
  if (to) q.set('to', slug(to));
  if (lang && lang !== 'en') q.set('lang', lang);
  const s = q.toString();
  return `${BASE}/${city}${s ? `?${s}` : ''}`;
};
