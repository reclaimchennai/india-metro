import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { indoreWater } from './indore.water';
import { indoreTracks } from './indore.tracks';

/**
 * Indore Metro (MPMRCL, Madhya Pradesh Metro Rail Corporation), as of Oct 2026.
 * Yellow Line, Phase 1 (Devi Ahilya Bai Holkar Terminal/Gandhi Nagar → Airport,
 * 29 stations):
 *  - Open: Gandhi Nagar–Veerangana Jhalkari Bai (priority corridor, 5 stations,
 *    31 May 2025); Veerangana Jhalkari Bai–Malviya Nagar Chauraha (Radisson
 *    Square), 11 stations, inaugurated 5 Sep 2026, service from 6 Sep 2026.
 *  - Under construction: Malviya Nagar Chauraha → Khajrana → Bengali Square →
 *    Palasia → Rajwada → Bada Ganpati → Airport (13 stations). Rail Journal
 *    (Sep 2026): completion by end-2030. The central part is being re-planned
 *    as an underground route (Khajrana–Palasia–MG Road–Rajwada–Airport; ADB
 *    loan for 8.62 km / 7 underground stations), so names/positions of those
 *    stations may still change.
 * Station order: Wikipedia "Yellow Line (Indore Metro)". Coordinates: © OpenStreetMap
 * contributors (ODbL) — route relation for the open part, construction nodes
 * for the rest. Times estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const YELLOW = [
  'gandhi_nagar', 'maharani_lakshmi_bai', 'rani_avanti_bai_lodhi', 'rani_durgavati',
  'veerangana_jhalkari_bai', 'super_corridor_2', 'super_corridor_1', 'bhawarshala_square',
  'mr_10_road', 'isbt', 'chandragupta_square', 'hira_nagar', 'bapat_square', 'meghdoot_garden',
  'vijay_nagar_square', 'malviya_nagar_square',
  // under construction
  'mumtaj_bag_colony', 'khajrana_square', 'bengali_square', 'patrakar_colony', 'palasia_square',
  'indore_railway_station', 'rajwada', 'chhota_ganpati', 'bada_ganpati',
  'ramchandra_nagar_square', 'bsf_kalani_nagar', 'airport',
];

const stations: StationDef[] = [
  // ── open ──
  S('gandhi_nagar', 'Devi Ahilya Bai Holkar Terminal (Gandhi Nagar)', 'देवी अहिल्या बाई होल्कर टर्मिनल (गांधी नगर)', 22.73898, 75.79751, ['yellow'], { alias: ['Gandhi Nagar'] }),
  S('maharani_lakshmi_bai', 'Maharani Lakshmi Bai', 'महारानी लक्ष्मी बाई', 22.74533, 75.80092, ['yellow'], { alias: ['Super Corridor 6'] }),
  S('rani_avanti_bai_lodhi', 'Rani Avanti Bai Lodhi', 'रानी अवंती बाई लोधी', 22.75408, 75.80425, ['yellow'], { alias: ['Super Corridor 5'] }),
  S('rani_durgavati', 'Rani Durgavati', 'रानी दुर्गावती', 22.7631, 75.81115, ['yellow'], { alias: ['Super Corridor 4'] }),
  S('veerangana_jhalkari_bai', 'Veerangana Jhalkari Bai', 'वीरांगना झलकारी बाई', 22.7718, 75.81894, ['yellow'], { alias: ['Super Corridor 3'] }),
  S('super_corridor_2', 'Super Corridor 2', 'सुपर कॉरिडोर 2', 22.77819, 75.82583, ['yellow']),
  S('super_corridor_1', 'Super Corridor 1', 'सुपर कॉरिडोर 1', 22.7866, 75.83711, ['yellow']),
  S('bhawarshala_square', 'Bhawarshala Square', 'भावरशाला चौराहा', 22.78988, 75.84612, ['yellow'], { alias: ['Bhawarsala Chauraha'] }),
  S('mr_10_road', 'MR 10 Road', 'एमआर 10 रोड', 22.78281, 75.85434, ['yellow']),
  S('isbt', 'ISBT / MR 10 Flyover', 'आईएसबीटी / एमआर 10 फ्लाईओवर', 22.77295, 75.86209, ['yellow'], { connects: ['bus'], alias: ['ISBT'] }),
  S('chandragupta_square', 'Chandragupta Square', 'चंद्रगुप्त चौराहा', 22.76477, 75.86981, ['yellow'], { alias: ['Chandragupta Chauraha'] }),
  S('hira_nagar', 'Hira Nagar', 'हीरा नगर', 22.75963, 75.87567, ['yellow']),
  S('bapat_square', 'Bapat Square', 'बापट चौराहा', 22.75446, 75.88018, ['yellow'], { alias: ['Bapat Chauraha'] }),
  S('meghdoot_garden', 'Meghdoot Garden', 'मेघदूत गार्डन', 22.75261, 75.88848, ['yellow'], { alias: ['Meghdhoot Garden'] }),
  S('vijay_nagar_square', 'Vijay Nagar Square', 'विजय नगर चौराहा', 22.75133, 75.89427, ['yellow'], { alias: ['Vijay Nagar Chauraha'] }),
  S('malviya_nagar_square', 'Malviya Nagar Square (Radisson Square)', 'मालवीय नगर चौराहा (रेडिसन चौराहा)', 22.74738, 75.9032, ['yellow'], { alias: ['Radisson Square', 'Malviya Nagar Chauraha'] }),

  // ── under construction ──
  S('mumtaj_bag_colony', 'Mumtaj Bag Colony', 'मुमताज बाग कॉलोनी', 22.74018, 75.90229, ['yellow']),
  // OSM "Mumtaj Bag Colony Station - 2", at Khajrana Square.
  S('khajrana_square', 'Khajrana Square', 'खजराना चौराहा', 22.7295, 75.90336, ['yellow'], { alias: ['Khajrana Chauraha'] }),
  S('bengali_square', 'Bengali Square', 'बंगाली चौराहा', 22.72053, 75.90278, ['yellow'], { alias: ['Bengali Chauraha', 'Bengali Colony'] }),
  S('patrakar_colony', 'Patrakar Colony', 'पत्रकार कॉलोनी', 22.72354, 75.8913, ['yellow']),
  S('palasia_square', 'Palasia Square', 'पलासिया चौराहा', 22.72339, 75.88447, ['yellow'], { depth: 'underground' }),
  // High Court station removed from the alignment: Gazette of India (MoHUA, MRTS-II), 22 Aug 2024.
  S('indore_railway_station', 'Indore Railway Station', 'इंदौर रेलवे स्टेशन', 22.71987, 75.86768, ['yellow'], { connects: ['train', 'bus'] }),
  S('rajwada', 'Rajwada', 'राजवाड़ा', 22.71921, 75.85697, ['yellow'], { alias: ['Rajwada Palace'] }),
  // OSM "Maulana Azad Marg" construction node.
  S('chhota_ganpati', 'Chhota Ganpati', 'छोटा गणपति', 22.71966, 75.84702, ['yellow'], { alias: ['Chota Ganpati', 'Maulana Azad Marg'] }),
  S('bada_ganpati', 'Bada Ganpati', 'बड़ा गणपति', 22.72089, 75.83976, ['yellow']),
  S('ramchandra_nagar_square', 'Ramchandra Nagar Square', 'रामचन्द्र नगर चौराहा', 22.72261, 75.83277, ['yellow'], { alias: ['Ramchandra Square'] }),
  // OSM maps "BSF" and "Kalani Nagar" as two nodes; the official list has one
  // station "BSF / Kalani Nagar" — placed at the BSF node.
  S('bsf_kalani_nagar', 'BSF / Kalani Nagar', 'बी एस एफ / कलानी नगर', 22.72679, 75.8157, ['yellow'], { alias: ['BSF', 'Kalani Nagar'] }),
  S('airport', 'Airport', 'एयरपोर्ट', 22.72901, 75.80483, ['yellow'], { connects: ['flight'], alias: ['Devi Ahilya Bai Holkar Airport'] }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const indore: City = {
  id: 'indore',
  name: { en: 'Indore', hi: 'इंदौर' },
  agency: 'MPMRCL',
  languages: ['hi'],
  asOf: '2026-10-10',
  sources: [
    'MPMRCL / Wikipedia "Yellow Line (Indore Metro)" — station order',
    'Swarajya & Rail Journal, 5–6 Sep 2026 — Priority Corridor-2 opening; airport section end-2030',
    'Free Press Journal, Sep 2026 — fares; Swarajya — 09:00–19:00, ~15 min',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 680,
  mapH: 540,
  lines: [
    {
      id: 'yellow', short: 'Y', color: '#e3b200', colorDark: '#f5cf3a',
      name: { en: 'Yellow Line', hi: 'येलो लाइन' },
      // ~15 min, 80+ trips a day (Swarajya, 6 Sep 2026).
      stations: YELLOW, headway: { peak: 15, offPeak: 15 }, service: { first: '07:30', last: '21:30' },
      // MPMRCL (@IndoreMPMRCL), from 25 Sep 2026: Mon–Sat 07:30–21:30, Sundays and
      // holidays from 12:50 (Gandhi Nagar) and 13:00 (Malviya Nagar); every 15 min.
      timetable: {
        source: 'MPMRCL Indore notice, 25 Sep 2026', asOf: '2026-09-25',
        weekday: { first: { up: '07:30', down: '07:30' }, last: { up: '21:30', down: '21:30' }, bands: [{ from: '07:30', to: '21:31', every: 15 }] },
        sunday: { first: { up: '12:50', down: '13:00' }, last: { up: '20:10', down: '21:00' }, bands: [{ from: '12:50', to: '21:01', every: 15 }] },
      },
      sections: [
        { from: 'malviya_nagar_square', to: 'airport', status: 'construction', opens: '2030' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: indoreTracks,
  segments: geoSegments({ stations: stationMap }, [YELLOW]),
  transfers: [],
  // MPMRCL slabs by stations travelled (third-party fare tables: 1–2 ₹20, 3–5 ₹30,
  // 6–8 ₹40, 9–11 ₹50, 12–14 ₹60); end-to-end Gandhi Nagar–Malviya Nagar ₹65
  // (Free Press Journal, 30 Sep 2026). No smart-card discount published.
  fares: {
    mode: 'stations',
    slabs: [
      { upTo: 2, fare: 20 }, { upTo: 5, fare: 30 }, { upTo: 8, fare: 40 },
      { upTo: 11, fare: 50 }, { upTo: 14, fare: 60 }, { upTo: 999, fare: 65 },
    ],
    cardDiscount: 0,
  },
  geoFeatures: indoreWater,
  landmarks: [
    { icon: 'rajwada', name: { en: 'Rajwada', hi: 'राजवाड़ा' }, geo: [22.718, 75.8548] },
  ],
  // One line drawn as an open loop: from Gandhi Nagar north along the Super
  // Corridor, east along MR-10 / AB Road to Malviya Nagar (Radisson Square),
  // then (under construction) south to Bengali Square and west through
  // Palasia, Rajwada and Bada Ganpati to the Airport, next to Gandhi Nagar.
  layout: {
    grid: 24,
    nodes: {
      gandhi_nagar: [2, 14], veerangana_jhalkari_bai: [6, 6], bhawarshala_square: [12, 2],
      malviya_nagar_square: [24, 14], bengali_square: [24, 20], airport: [4, 20],
    },
  },
};

export default indore;
