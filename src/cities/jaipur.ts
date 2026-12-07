import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { jaipurWater } from './jaipur.water';
import { jaipurTracks } from './jaipur.tracks';

/**
 * Jaipur Metro (JMRC, Rajasthan Metro Rail Corporation), as of Oct 2026.
 * Open: Pink Line Mansarovar – Badi Chaupar, 11 stations (Phase 1A Mansarovar–Chandpole
 * 3 Jun 2015; Phase 1B Chandpole–Badi Chaupar 23 Sep 2020).
 * Under construction: Phase 1C Badi Chaupar – Ramganj Chaupar (underground) – Transport
 * Nagar (elevated), 2.85 km, and Phase 1D Mansarovar – Ajmer Road Chauraha (elevated,
 * 1.3 km); civil works by SAM India (first pier cap May 2025), land cleared Feb 2026;
 * completion reported for ~Apr 2027.
 * Not modelled: Phase 2 / Orange Line Prahladpura – Todi Mod (41–42.8 km, 36 stations).
 * Union Cabinet approval 8 Apr 2026, foundation stone 4 Jul 2026, first civil package
 * (Prahladpura – Pinjrapol Gaushala, ~12 km) awarded; completion target Sep 2031. The
 * final station list is not yet published consistently (Wikipedia lists 35, the Cabinet
 * note says 36) and no stations are mapped, so it is left out until it firms up.
 * Coordinates: © OpenStreetMap contributors (ODbL); Phase 1C/1D stations estimated from
 * the OSM construction alignment and landmarks (geoApprox, ±500 m).
 * Inter-station times are estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const PINK = [
  'ajmer_road_chauraha', 'mansarovar', 'new_aatish_market', 'vivek_vihar', 'shyam_nagar',
  'ram_nagar', 'civil_lines', 'railway_station', 'sindhi_camp', 'chandpole', 'chhoti_chaupar',
  'badi_chaupar', 'ramganj_chaupar', 'transport_nagar',
];

const U = { depth: 'underground' } as const;
const A = { geoApprox: true } as const;

const stations: StationDef[] = [
  S('ajmer_road_chauraha', 'Ajmer Road Chauraha', 'अजमेर रोड चौराहा', 26.8895, 75.7455, ['pink'], {
    ...A, alias: ['Bhankrota', '200 Feet Bypass'],
  }),
  S('mansarovar', 'Mansarovar', 'मानसरोवर', 26.87944, 75.75024, ['pink'], { alias: ['Manasarovar'] }),
  S('new_aatish_market', 'New Aatish Market', 'न्यू आतिश मार्केट', 26.88015, 75.76447, ['pink']),
  S('vivek_vihar', 'Vivek Vihar', 'विवेक विहार', 26.88845, 75.76841, ['pink']),
  S('shyam_nagar', 'Shyam Nagar', 'श्याम नगर', 26.89648, 75.77063, ['pink']),
  S('ram_nagar', 'Ram Nagar', 'राम नगर', 26.90177, 75.77462, ['pink']),
  S('civil_lines', 'Civil Lines', 'सिविल लाइन्स', 26.90968, 75.78125, ['pink']),
  S('railway_station', 'Railway Station', 'रेलवे स्टेशन', 26.91811, 75.79013, ['pink'], {
    connects: ['train'], alias: ['Jaipur Junction'],
  }),
  S('sindhi_camp', 'Sindhi Camp', 'सिंधी कैंप', 26.92247, 75.79963, ['pink'], { connects: ['bus'] }),
  S('chandpole', 'Chandpole', 'चांदपोल', 26.9266, 75.80789, ['pink'], U),
  S('chhoti_chaupar', 'Chhoti Chaupar', 'छोटी चौपड़', 26.92473, 75.81846, ['pink'], { ...U, alias: ['Choti Chaupar'] }),
  S('badi_chaupar', 'Badi Chaupar', 'बड़ी चौपड़', 26.92296, 75.82682, ['pink'], { ...U, alias: ['Hawa Mahal'] }),
  // Phase 1C re-surveyed: Galta Gate in place of Ramganj Chaupar (3.80 km; tunnelling from Galta Gate since Oct 2026)
  S('ramganj_chaupar', 'Galta Gate', 'गलता गेट', 26.9215, 75.834, ['pink'], { ...U, ...A, alias: ['Ramganj Chaupar'] }),
  S('transport_nagar', 'Transport Nagar', 'ट्रांसपोर्ट नगर', 26.9058, 75.844, ['pink'], { ...A, connects: ['bus'] }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const jaipur: City = {
  id: 'jaipur',
  name: { en: 'Jaipur', hi: 'जयपुर' },
  agency: 'JMRC',
  languages: ['hi'],
  asOf: '2026-10-10',
  sources: [
    'JMRC / Wikipedia (Pink Line, Jaipur Metro) — station order',
    'Construction World Feb 2026, Indian Infrastructure May 2025 — Phase 1C/1D status',
    'PMIndia / Cabinet note 8 Apr 2026, news Jul 2026 — Phase 2 approval and foundation',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1000,
  mapH: 700,
  lines: [
    {
      // JMRC timetable (w.e.f. 24 Aug 2023, still current): 05:20–22:21 from both ends,
      // every 10 min 06:00–21:50, same all week.
      id: 'pink', short: 'P', color: '#e5457a', colorDark: '#f27aa3',
      name: { en: 'Pink Line', hi: 'पिंक लाइन' },
      stations: PINK, headway: { peak: 10, offPeak: 10 }, service: { first: '05:20', last: '22:21' },
      timetable: {
        source: 'JMRC metro timetable (transport.rajasthan.gov.in)', asOf: '2023-08-24',
        weekday: { first: { up: '05:20', down: '05:20' }, last: { up: '22:21', down: '22:21' }, bands: [{'from': '05:20', 'to': '06:00', 'every': 18}, {'from': '06:00', 'to': '21:51', 'every': 10}, {'from': '21:51', 'to': '23:00', 'every': 15}] },
      },
      sections: [
        { from: 'ajmer_road_chauraha', to: 'mansarovar', status: 'construction', opens: '2027-06' },
        { from: 'badi_chaupar', to: 'transport_nagar', status: 'construction', opens: '2028-04' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: jaipurTracks,
  segments: geoSegments({ stations: stationMap }, [PINK]),
  transfers: [],
  // JMRC station-count fares: 0–2 stations ₹10, 3–5 ₹15, 6–8 ₹25, 9+ ₹30; smart card 10% off.
  fares: {
    mode: 'stations',
    slabs: [{ upTo: 2, fare: 10 }, { upTo: 5, fare: 15 }, { upTo: 8, fare: 25 }, { upTo: 999, fare: 30 }],
    cardDiscount: 0.1,
    pairs: OFFICIAL_FARES.jaipur.find((t) => t.operator === 'jaipur'),
  },
  geoFeatures: jaipurWater,
  landmarks: [
    { icon: 'hawa-mahal', name: { en: 'Hawa Mahal', hi: 'हवा महल' }, geo: [26.9239, 75.8269] },
  ],
  // Pink runs from the south-west (Mansarovar) NE to Sindhi Camp, then east through the
  // walled city; Phase 1C dips south-east to Transport Nagar.
  layout: {
    grid: 24,
    nodes: {
      ajmer_road_chauraha: [1, 3], mansarovar: [2, 6], railway_station: [12, 6],
      sindhi_camp: [14, 4], badi_chaupar: [24, 4], transport_nagar: [28, 8],
      // Phase 2 (planned, src/cities/planned.ts): straight north–south down Sikar Road and Tonk Road,
      // crossing Pink between Railway Station and Sindhi Camp, then south-east to Sitapura
      todi_mod: [13, -16], ambabari: [13, -4], narayan_singh_circle: [13, 14], jaipur_airport: [13, 24],
      sitapura: [19, 30], prahladpura: [19, 40],
    },
    runs: {
      'mansarovar>railway_station': 'ortho',
      'badi_chaupar>transport_nagar': 'ortho',
    },
  },
};

export default jaipur;
