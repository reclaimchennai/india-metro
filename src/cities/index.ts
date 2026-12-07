import type { CityMeta } from '../core/types';
import { completeCityNames } from '../core/allnames';
import { withPlanned } from './withPlanned';
import { loadAliases, withAliases } from './aliases';

/**
 * City registry. Data modules are lazy-loaded (code-split) so startup stays
 * instant no matter how many networks we add. To add a city: author
 * `src/cities/<city>.ts` following the `City` schema and register it here.
 */
export const CITIES: CityMeta[] = [
  {
    id: 'chennai',
    name: { en: 'Chennai', ta: 'சென்னை', hi: 'चेन्नई' },
    agency: 'CMRL',
    linesCount: 5,
    stationsCount: 145,
    load: () => Promise.all([import('./chennai'), import('./planned'), loadAliases('chennai')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['chennai']), a))),
  },
  {
    id: 'delhi',
    name: { en: 'Delhi NCR', ta: 'டெல்லி', hi: 'दिल्ली एनसीआर' },
    agency: 'DMRC',
    linesCount: 12,
    stationsCount: 277,
    load: () => Promise.all([import('./delhi'), import('./planned'), loadAliases('delhi')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['delhi']), a))),
  },
  {
    id: 'bengaluru',
    name: { en: 'Bengaluru', kn: 'ಬೆಂಗಳೂರು', ta: 'பெங்களூரு', hi: 'बेंगलुरु' },
    agency: 'BMRCL',
    linesCount: 7,
    stationsCount: 148,
    load: () => Promise.all([import('./bengaluru'), import('./planned'), loadAliases('bengaluru')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['bengaluru']), a))),
  },
  {
    id: 'mumbai',
    name: { en: 'Mumbai', mr: 'मुंबई', hi: 'मुंबई' },
    agency: 'MMR',
    linesCount: 10,
    stationsCount: 168,
    load: () => Promise.all([import('./mumbai'), import('./planned'), loadAliases('mumbai')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['mumbai']), a))),
  },
  {
    id: 'pune',
    name: { en: 'Pune', mr: 'पुणे', hi: 'पुणे' },
    agency: 'Maha Metro',
    linesCount: 3,
    stationsCount: 61,
    load: () => Promise.all([import('./pune'), import('./planned'), loadAliases('pune')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['pune']), a))),
  },
  {
    id: 'kolkata',
    name: { en: 'Kolkata', bn: 'কলকাতা', hi: 'कोलकाता' },
    agency: 'Metro Railway',
    linesCount: 5,
    stationsCount: 73,
    load: () => Promise.all([import('./kolkata'), import('./planned'), loadAliases('kolkata')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['kolkata']), a))),
  },
  {
    id: 'hyderabad',
    name: { en: 'Hyderabad', te: 'హైదరాబాద్', hi: 'हैदराबाद', ur: 'حیدرآباد' },
    agency: 'HMR',
    linesCount: 3,
    stationsCount: 63,
    load: () => Promise.all([import('./hyderabad'), import('./planned'), loadAliases('hyderabad')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['hyderabad']), a))),
  },
  {
    id: 'ahmedabad',
    name: { en: 'Ahmedabad', gu: 'અમદાવાદ', hi: 'अहमदाबाद' },
    agency: 'GMRC',
    linesCount: 4,
    stationsCount: 54,
    load: () => Promise.all([import('./ahmedabad'), import('./planned'), loadAliases('ahmedabad')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['ahmedabad']), a))),
  },
  {
    id: 'lucknow',
    name: { en: 'Lucknow', hi: 'लखनऊ', ur: 'لکھنؤ' },
    agency: 'UPMRC',
    linesCount: 2,
    stationsCount: 32,
    load: () => Promise.all([import('./lucknow'), import('./planned'), loadAliases('lucknow')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['lucknow']), a))),
  },
  {
    id: 'kochi',
    name: { en: 'Kochi', ml: 'കൊച്ചി', hi: 'कोच्चि' },
    agency: 'KMRL',
    linesCount: 2,
    stationsCount: 36,
    load: () => Promise.all([import('./kochi'), import('./planned'), loadAliases('kochi')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['kochi']), a))),
  },
  {
    id: 'jaipur',
    name: { en: 'Jaipur', hi: 'जयपुर' },
    agency: 'JMRC',
    linesCount: 1,
    stationsCount: 14,
    load: () => Promise.all([import('./jaipur'), import('./planned'), loadAliases('jaipur')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['jaipur']), a))),
  },
  {
    id: 'nagpur',
    name: { en: 'Nagpur', mr: 'नागपूर', hi: 'नागपुर' },
    agency: 'Maha Metro',
    linesCount: 2,
    stationsCount: 69,
    load: () => Promise.all([import('./nagpur'), import('./planned'), loadAliases('nagpur')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['nagpur']), a))),
  },
  {
    id: 'kanpur',
    name: { en: 'Kanpur', hi: 'कानपुर', ur: 'کانپور' },
    agency: 'UPMRC',
    linesCount: 2,
    stationsCount: 28,
    load: () => Promise.all([import('./kanpur'), import('./planned'), loadAliases('kanpur')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['kanpur']), a))),
  },
  {
    id: 'agra',
    name: { en: 'Agra', hi: 'आगरा', ur: 'آگرہ' },
    agency: 'UPMRC',
    linesCount: 2,
    stationsCount: 26,
    load: () => Promise.all([import('./agra'), import('./planned'), loadAliases('agra')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['agra']), a))),
  },
  {
    id: 'meerut',
    name: { en: 'Meerut', hi: 'मेरठ', ur: 'میرٹھ' },
    agency: 'NCRTC',
    linesCount: 1,
    stationsCount: 13,
    load: () => Promise.all([import('./meerut'), import('./planned'), loadAliases('meerut')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['meerut']), a))),
  },
  {
    id: 'patna',
    name: { en: 'Patna', hi: 'पटना', ur: 'پٹنہ' },
    agency: 'PMRCL',
    linesCount: 2,
    stationsCount: 24,
    load: () => Promise.all([import('./patna'), import('./planned'), loadAliases('patna')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['patna']), a))),
  },
  {
    id: 'bhopal',
    name: { en: 'Bhopal', hi: 'भोपाल' },
    agency: 'MPMRCL',
    linesCount: 2,
    stationsCount: 28,
    load: () => Promise.all([import('./bhopal'), import('./planned'), loadAliases('bhopal')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['bhopal']), a))),
  },
  {
    id: 'indore',
    name: { en: 'Indore', hi: 'इंदौर' },
    agency: 'MPMRCL',
    linesCount: 1,
    stationsCount: 29,
    load: () => Promise.all([import('./indore'), import('./planned'), loadAliases('indore')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['indore']), a))),
  },
  {
    id: 'surat',
    name: { en: 'Surat', gu: 'સુરત', hi: 'सूरत' },
    agency: 'GMRC',
    linesCount: 2,
    stationsCount: 37,
    load: () => Promise.all([import('./surat'), import('./planned'), loadAliases('surat')]).then(([m, p, a]) => completeCityNames(withAliases(withPlanned(m.default, p.PLANNED['surat']), a))),
  },
];

// Parks and city forests (src/cities/parks, from OpenStreetMap) join each city's geography on load.
import { PARKS } from './parks';
import type { City, GeoFeature } from '../core/types';
const withParks = new WeakSet<City>();
for (const meta of CITIES) {
  const base = meta.load;
  meta.load = () => Promise.all([base(), PARKS[meta.id]?.().catch(() => [] as GeoFeature[]) ?? Promise.resolve([] as GeoFeature[])])
    .then(([city, parks]) => {
      if (!withParks.has(city)) {
        withParks.add(city);
        const named = new Set((city.geoFeatures ?? []).filter((f) => f.kind === 'green').map((f) => f.name));
        city.geoFeatures = [...(city.geoFeatures ?? []), ...parks.filter((p) => !named.has(p.name))];
      }
      return city;
    });
}
