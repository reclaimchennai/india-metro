import type { City, L10n } from './types';
import { ALL_LANGS } from './i18n';
import { fromDevanagari, toDevanagari } from './translit';

/**
 * Every station, line, landmark and place name in every language the app
 * offers. Where a city's data has no spelling in a language, one is
 * transliterated from the name's Devanagari form (or from the local script
 * when there is no Devanagari). Real spellings are never replaced.
 */
const pivot = (n: Record<string, string | undefined>): string | undefined => {
  if (n.hi) return n.hi;
  if (n.mr) return n.mr;
  for (const l of ['bn', 'te', 'kn', 'ml', 'gu', 'or', 'ta'] as const) if (n[l]) return toDevanagari(n[l]!, l);
  return undefined;
};

export const completeName = (name: L10n | undefined) => {
  if (!name) return;
  const n = name as Record<string, string | undefined>;
  const deva = pivot(n);
  if (!deva) return;
  for (const l of ALL_LANGS) {
    if (l === 'en' || n[l]) continue;
    // Assamese from a Bengali spelling where one exists (same script, r → ৰ)
    if (l === 'as' && n.bn) { n.as = n.bn.replace(/র/g, 'ৰ'); continue; }
    const v = fromDevanagari(deva, l, n.en);
    if (v) n[l] = v;
  }
};

const done = new WeakSet<City>();
export const completeCityNames = (city: City): City => {
  if (done.has(city)) return city;
  done.add(city);
  completeName(city.name);
  for (const l of city.lines) completeName(l.name);
  for (const s of Object.values(city.stations)) completeName(s.name);
  for (const lm of city.landmarks ?? []) completeName(lm.name);
  return city;
};
