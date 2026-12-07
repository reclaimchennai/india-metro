import type { CityMeta } from '../core/types';
import { completeCityNames } from '../core/allnames';

/** The suburban rail map's cities: replaces src/cities/index.ts in that build (vite.suburban.config.ts). */
export const CITIES: CityMeta[] = [
  { id: 'chennai', name: { en: 'Chennai', ta: 'சென்னை', hi: 'चेन्नई' }, agency: 'Southern Railway', linesCount: 5, stationsCount: 133, load: () => import('./chennai').then((m) => completeCityNames(m.default)) },
  { id: 'mumbai', name: { en: 'Mumbai', mr: 'मुंबई', hi: 'मुंबई' }, agency: 'Western and Central Railway', linesCount: 5, stationsCount: 123, load: () => import('./mumbai').then((m) => completeCityNames(m.default)) },
  { id: 'kolkata', name: { en: 'Kolkata', bn: 'কলকাতা', hi: 'कोलकाता' }, agency: 'Eastern and South Eastern Railway', linesCount: 6, stationsCount: 399, load: () => import('./kolkata').then((m) => completeCityNames(m.default)) },
  { id: 'delhi', name: { en: 'Delhi NCR', hi: 'दिल्ली एनसीआर' }, agency: 'Northern Railway', linesCount: 10, stationsCount: 139, load: () => import('./delhi').then((m) => completeCityNames(m.default)) },
];
