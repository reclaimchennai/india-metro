import type { City, StationDef, L10n } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { kochiWater } from './kochi.water';
import { kochiTracks } from './kochi.tracks';

/**
 * Kochi Metro (KMRL), as of Oct 2026.
 * Open: Blue Line (Phase I + IA) Aluva–Tripunithura Terminal, 25 stations.
 * Under construction: Pink Line (Phase II) JLN Stadium–Infopark Phase 2,
 * 11.2 km / 11 new stations; commissioning target pushed to Aug 2027
 * (TOI 11 Jun 2026; earlier June/Dec 2026 targets missed).
 * Not included: Phase III Aluva–Airport–Angamaly (DPR stage, Sep 2026) and
 * Kochi Water Metro (separate ferry network; interchange at Vyttila).
 * Coordinates: © OpenStreetMap contributors (ODbL). Most Pink Line stations
 * are not yet mapped — placed on the OSM Phase II alignment at the named
 * junction/bus stop (`geoApprox`). Inter-station times are estimated from
 * geometry.
 */

const N = (en: string, ml?: string, hi?: string): L10n => ({
  en, ...(ml ? { ml } : {}), ...(hi ? { hi } : {}),
});
const S = (
  id: string, name: L10n, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name, geo: [lat, lon], lines, ...extra });

const BLUE = [
  'aluva', 'pulinchodu', 'companypady', 'ambattukavu', 'muttom', 'kalamassery',
  'cochin_university', 'pathadipalam', 'edappally', 'changampuzha_park', 'palarivattom',
  'jln_stadium', 'kaloor', 'town_hall', 'mg_road', 'maharajas_college', 'ernakulam_south',
  'kadavanthra', 'elamkulam', 'vyttila', 'thaikoodam', 'pettah', 'vadakkekotta',
  'sn_junction', 'tripunithura',
];
const PINK = [
  'jln_stadium', 'palarivattom_junction', 'palarivattom_bypass', 'chembumukku', 'vazhakkala',
  'padamugal', 'kakkanad_junction', 'cochin_sez', 'chittethukara', 'kinfra_park',
  'infopark_1', 'infopark_2',
];

const stations: StationDef[] = [
  // ── Blue ──
  S('aluva', N('Aluva', 'ആലുവാ', 'आलुवा'), 10.1101, 76.34952, ['blue'], { connects: ['train', 'bus'], alias: ['Alwaye'] }),
  S('pulinchodu', N('Pulinchodu', 'പുളിഞ്ചോട്'), 10.09505, 76.34678, ['blue']),
  S('companypady', N('Companypady', 'കമ്പനിപ്പടി'), 10.0873, 76.34257, ['blue']),
  S('ambattukavu', N('Ambattukavu', 'അമ്പാട്ട്കാവ്', 'अम्बाटुकाव्'), 10.07942, 76.3387, ['blue']),
  S('muttom', N('Muttom', 'മുട്ടം', 'मुट्टम'), 10.07273, 76.33372, ['blue']),
  S('kalamassery', N('Kalamassery', 'കളമശ്ശേരി', 'कलमशेरी'), 10.05854, 76.32217, ['blue'], { alias: ['Kalamassery Town'], connects: ['train'] }),
  S('cochin_university', N('Cochin University', 'കൊച്ചിൻ യൂണിവേഴ്സിറ്റി', 'कोच्चिन यूनिवर्सिटी'), 10.04668, 76.31831, ['blue'], { alias: ['CUSAT'] }),
  S('pathadipalam', N('Pathadipalam', 'പത്തടിപ്പാലം', 'पत्तडिप्पालम'), 10.03598, 76.31449, ['blue']),
  S('edappally', N('Edapally', 'ഇടപ്പള്ളി', 'इडप्पल्ली'), 10.02549, 76.30798, ['blue'], { alias: ['Edappally', 'Lulu Mall'], connects: ['train'] }),
  S('changampuzha_park', N('Changampuzha Park', 'ചങ്ങമ്പുഴ പാർക്ക്', 'चंगमपुष़ा पार्क'), 10.0151, 76.30245, ['blue']),
  S('palarivattom', N('Palarivattom', 'പാലാരിവട്ടം', 'पालारिवट्टम'), 10.00633, 76.30493, ['blue']),
  S('jln_stadium', N('JLN Stadium', 'ജെ. എൽ. എൻ സ്റ്റേഡിയം', 'जे०एल०एन० स्टेडियम'), 10.00027, 76.29908, ['blue', 'pink'], { alias: ['Jawaharlal Nehru Stadium', 'Kaloor Stadium'] }),
  S('kaloor', N('Kaloor', 'കലൂർ', 'कलूर'), 9.9943, 76.29167, ['blue']),
  S('town_hall', N('Town Hall', 'ടൗൺ ഹാൾ'), 9.99121, 76.28844, ['blue'], { alias: ['Lissie'] }),
  S('mg_road', N('MG Road', 'എം. ജി റോഡ്', 'एम०जी० रोड'), 9.98332, 76.28244, ['blue'], { alias: ['M. G. Road', 'Mahatma Gandhi Road'] }),
  S('maharajas_college', N("Maharaja's College", 'മഹാരാജാസ് കോളേജ്', 'महाराजास् कॉलज'), 9.97337, 76.28511, ['blue']),
  S('ernakulam_south', N('Ernakulam South', 'എറണാകുളം തെക്ക്', 'एर्नाकुलम साउथ'), 9.96862, 76.28946, ['blue'], { connects: ['train'], alias: ['Ernakulam Junction'] }),
  S('kadavanthra', N('Kadavanthra', 'കടവന്ത്ര', 'कडवान्त्र'), 9.96668, 76.2982, ['blue']),
  S('elamkulam', N('Elamkulam', 'എളംകുളം', 'एलमकुलम'), 9.96727, 76.30844, ['blue']),
  S('vyttila', N('Vyttila', 'വൈറ്റില', 'वैटिला'), 9.96761, 76.3205, ['blue'], { connects: ['bus', 'ferry'], alias: ['Vyttila Mobility Hub'] }),
  S('thaikoodam', N('Thaikoodam', 'തൈക്കൂടം', 'थाईकूडम'), 9.96011, 76.32373, ['blue'], { alias: ['Thykoodam'] }),
  S('pettah', N('Pettah', 'പേട്ട', 'पेट्टा'), 9.9525, 76.33019, ['blue'], { alias: ['Petta'] }),
  S('vadakkekotta', N('Vadakkekotta', 'വടക്കേക്കോട്ട'), 9.95281, 76.33949, ['blue']),
  S('sn_junction', N('SN Junction', 'എസ്എൻ ജംഗ്ഷൻ'), 9.95468, 76.34604, ['blue']),
  S('tripunithura', N('Tripunithura', 'തൃപ്പൂണിത്തുറ ടെർമിനൽ'), 9.95057, 76.35172, ['blue'], { connects: ['train'], alias: ['Thrippunithura Terminal', 'Tripunithura Terminal'] }),

  // ── Pink (Phase II, under construction) ──
  // Placed on the OSM alignment at the named junction (not mapped as stations).
  S('palarivattom_junction', N('Palarivattom Junction', 'പാലാരിവട്ടം ജംഗ്ഷൻ'), 10.00251, 76.30623, ['pink'], { geoApprox: true }),
  S('palarivattom_bypass', N('Palarivattom Bypass', 'പാലാരിവട്ടം ബൈപാസ്'), 10.00592, 76.31538, ['pink'], { geoApprox: true, alias: ['Alinchuvadu', 'Palarivattom Signal'] }),
  S('chembumukku', N('Chembumukku', 'ചെമ്പുമുക്ക്'), 10.01118, 76.32151, ['pink'], { geoApprox: true }),
  S('vazhakkala', N('Vazhakkala', 'വാഴക്കാല'), 10.01239, 76.326, ['pink'], { geoApprox: true }),
  S('padamugal', N('Padamugal', 'പടമുഗൾ'), 10.01393, 76.33253, ['pink'], { geoApprox: true, alias: ['Kunnumpuram'] }),
  S('kakkanad_junction', N('Kakkanad Junction', 'കാക്കനാട് ജംഗ്ഷൻ'), 10.01575, 76.34175, ['pink'], { geoApprox: true, alias: ['Kakkanad', 'Civil Station'] }),
  // OSM construction outline.
  S('cochin_sez', N('Cochin SEZ', 'കൊച്ചി എസ്.ഇ.സെഡ്'), 10.00586, 76.34568, ['pink'], { alias: ['Kochi Special Economic Zone', 'CSEZ'] }),
  S('chittethukara', N('Chittethukara', 'ചിറ്റേത്തുകര'), 10.0016, 76.34949, ['pink'], { geoApprox: true }),
  // Between Chittethukara and Infopark on the alignment (Rajagiri Valley side).
  S('kinfra_park', N('KINFRA Park', 'കിൻഫ്ര പാർക്ക്'), 9.99798, 76.35801, ['pink'], { geoApprox: true, alias: ['KINFRA', 'Rajagiri'] }),
  // OSM proposed station node.
  S('infopark_1', N('Infopark Phase 1', 'ഇൻഫോപാർക്ക് ഫേസ് - 1'), 10.00835, 76.36272, ['pink'], { alias: ['Infopark'] }),
  S('infopark_2', N('Infopark Phase 2', 'ഇൻഫോപാർക്ക് ഫേസ് - 2'), 10.00327, 76.37081, ['pink'], { geoApprox: true }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const kochi: City = {
  id: 'kochi',
  name: { en: 'Kochi', ml: 'കൊച്ചി', hi: 'कोच्चि' },
  agency: 'KMRL',
  languages: ['ml'],
  asOf: '2026-10-10',
  sources: [
    'KMRL / Wikipedia (Kochi Metro, Pink Line) — station order',
    'Times of India 11 Jun 2026, New Indian Express 7 Apr 2026 — Phase II target Aug 2027',
    '© OpenStreetMap contributors (ODbL) — station coordinates and Phase II alignment',
  ],
  mapW: 1000,
  mapH: 1000,
  lines: [
    {
      // 6 min 45 s weekday peak since 22 Jul 2026; ~8.5 min off-peak.
      id: 'blue', short: 'B', color: '#02a3d4', colorDark: '#3fc4ea',
      name: { en: 'Blue Line', ml: 'ബ്ലൂ ലൈൻ', hi: 'ब्लू लाइन' },
      stations: BLUE, headway: { peak: 7, offPeak: 9 }, service: { first: '06:00', last: '23:00' },
      timetable: {
        source: 'https://kochimetro.org/train-time-table/', asOf: 'KMRL page ',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 8.5}, {'from': '08:00', 'to': '10:00', 'every': 6.75}, {'from': '10:00', 'to': '16:00', 'every': 8.5}, {'from': '16:00', 'to': '19:00', 'every': 6.75}, {'from': '19:00', 'to': '23:00', 'every': 8.5}]},
        saturday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 8.5}, {'from': '08:00', 'to': '10:00', 'every': 6.75}, {'from': '10:00', 'to': '16:00', 'every': 8.5}, {'from': '16:00', 'to': '19:00', 'every': 6.75}, {'from': '19:00', 'to': '23:00', 'every': 8.5}]},
        sunday: {'first': {'up': '07:30', 'down': '07:30'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '07:30', 'to': '23:00', 'every': 9.08}]},
      },
    },
    {
      id: 'pink', short: 'Pk', color: '#e4317f', colorDark: '#f0679f',
      name: { en: 'Pink Line', ml: 'പിങ്ക് ലൈൻ', hi: 'पिंक लाइन' },
      stations: PINK, headway: { peak: 8, offPeak: 10 }, service: { first: '06:00', last: '23:00' },
      status: 'construction', opens: '2027-08',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: kochiTracks,
  segments: geoSegments({ stations: stationMap }, [BLUE, PINK]),
  transfers: [
    { station: 'jln_stadium', from: 'blue', to: 'pink', time: 4 },
    { station: 'jln_stadium', from: 'pink', to: 'blue', time: 4 },
  ],
  // KMRL's official fare chart goes by stations travelled: 1 station ₹10, 2–4 ₹20,
  // 5–7 ₹30, 8–11 ₹40, 12–16 ₹50, 17+ ₹60. Kochi1 card: 20% off each ride.
  fares: {
    mode: 'stations',
    slabs: [
      { upTo: 1, fare: 10 }, { upTo: 4, fare: 20 }, { upTo: 7, fare: 30 },
      { upTo: 11, fare: 40 }, { upTo: 16, fare: 50 }, { upTo: 999, fare: 60 },
    ],
    cardDiscount: 0.2,
    pairs: OFFICIAL_FARES.kochi.find((t) => t.operator === 'kochi'),
  },
  geoFeatures: kochiWater,
  landmarks: [
    { icon: 'fishing-nets', name: { en: 'Chinese fishing nets', ml: 'ചീനവലകൾ', hi: 'चीनी मछली जाल' }, geo: [9.9682, 76.2422] },
  ],
  // Blue runs N→S from Aluva to JLN Stadium, swings SW to MG Road and turns
  // east through Vyttila to Tripunithura; Pink heads east from JLN Stadium
  // to Kakkanad and down to Infopark.
  layout: {
    grid: 24,
    nodes: {
      aluva: [8, 0], jln_stadium: [8, 16], mg_road: [5, 19], vyttila: [13, 23], tripunithura: [22, 25],
      kakkanad_junction: [19, 16], infopark_2: [25, 21],
    },
    runs: {
      'mg_road>vyttila': [[5, 21], [7, 23]],
      'vyttila>tripunithura': 'ortho',
      'kakkanad_junction>infopark_2': 'diag',
    },
  },
};

export default kochi;
