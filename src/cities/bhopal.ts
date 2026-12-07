import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { bhopalWater } from './bhopal.water';
import { bhopalTracks } from './bhopal.tracks';

/**
 * Bhopal Metro ("Bhoj Metro", MPMRCL — Madhya Pradesh Metro Rail Corporation),
 * as of Oct 2026.
 *  - Orange Line: AIIMS–Subhash Nagar priority corridor (8 stations, 6.22 km)
 *    open since 21 Dec 2025 (two-way signalling since Jul 2026, ~20 trips/day).
 *    Subhash Nagar–Karond Chauraha (8 stations incl. underground Bhopal
 *    Junction and Nadra Bus Stand) under construction, target end-2028
 *    (Free Press Journal, 7 Oct 2026).
 *  - Blue Line: Bhadbhada Chauraha–Ratnagiri Tiraha (13 stations, elevated)
 *    under construction (Afcons, BH-05), target Jun 2028. MPMRCL's BH-05
 *    tender renamed Minto Hall → Kushabhau Thakre Hall and Lily Talkies →
 *    Parade Ground and added a "Govindpura Industrial Area" station whose
 *    position is not yet known (not drawn).
 * Station order: Wikipedia / The Metro Rail Guy. Coordinates: © OpenStreetMap
 * contributors (ODbL); Govindpura estimated (geoApprox). Times estimated from
 * geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const ORANGE = [
  'aiims', 'alkapuri', 'drm_office', 'rani_kamalapati', 'mp_nagar', 'board_office_chauraha',
  'kendriya_vidyalaya', 'subhash_nagar',
  // under construction
  'pul_bogda', 'aishbagh', 'bhopal_junction', 'nadra_bus_stand', 'sindhi_colony',
  'dig_bungalow', 'krishi_upaj_mandi', 'karond_chauraha',
];
const BLUE = [
  'bhadbhada_chauraha', 'depot_chauraha', 'jawahar_chowk', 'roshanpura_chauraha', 'minto_hall',
  'lily_talkies', 'pul_bogda', 'prabhat_chauraha', 'govindpura', 'jk_road', 'indrapuri',
  'piplani', 'ratnagiri_tiraha',
];

const stations: StationDef[] = [
  // ── Orange (open part) ──
  S('aiims', 'AIIMS', 'एम्स', 23.20984, 77.45605, ['orange'], { alias: ['AIIMS Bhopal', 'Saket Nagar'] }),
  S('alkapuri', 'Alkapuri', 'अलकापुरी', 23.21648, 77.45104, ['orange']),
  S('drm_office', 'DRM Office', 'डी आर एम ऑफिस', 23.21616, 77.44327, ['orange']),
  S('rani_kamalapati', 'Rani Kamalapati Railway Station', 'रानी कमलापति रेलवे स्टेशन', 23.22127, 77.43835, ['orange'], { connects: ['train'], alias: ['Habibganj'] }),
  S('mp_nagar', 'MP Nagar', 'एम पी नगर', 23.22765, 77.43521, ['orange'], { alias: ['Maharana Pratap Nagar'] }),
  S('board_office_chauraha', 'Board Office Chauraha', 'बोर्ड ऑफिस चौराहा', 23.23246, 77.43167, ['orange'], { alias: ['Board Office Square'] }),
  S('kendriya_vidyalaya', 'Kendriya Vidyalaya', 'केन्द्रीय विद्यालय', 23.24024, 77.43158, ['orange']),
  S('subhash_nagar', 'Subhash Nagar', 'सुभाष नगर', 23.2478, 77.43, ['orange']),

  // ── Orange (under construction) ──
  S('pul_bogda', 'Pul Bogda', 'पुल बोगदा', 23.25131, 77.42446, ['orange', 'blue'], { alias: ['Bogda Pul'] }),
  S('aishbagh', 'Aishbagh Crossing', 'ऐशबाग क्रॉसिंग', 23.25717, 77.41631, ['orange'], { alias: ['Aish Bagh'] }),
  S('bhopal_junction', 'Bhopal Junction', 'भोपाल जंक्शन', 23.26514, 77.41086, ['orange'], { connects: ['train'], depth: 'underground', alias: ['Bhopal Railway Station'] }),
  S('nadra_bus_stand', 'Nadra Bus Stand', 'नादरा बस स्टैंड', 23.26529, 77.40387, ['orange'], { connects: ['bus'], depth: 'underground', alias: ['Nandra Bus Stand'] }),
  S('sindhi_colony', 'Sindhi Colony', 'सिंधी कॉलोनी', 23.27164, 77.40163, ['orange']),
  S('dig_bungalow', 'DIG Bungalow', 'डीआईजी बंगला', 23.2806, 77.40373, ['orange']),
  S('krishi_upaj_mandi', 'Krishi Upaj Mandi', 'कृषि उपज मंडी', 23.29018, 77.40339, ['orange']),
  S('karond_chauraha', 'Karond Chauraha', 'करोंद चौराहा', 23.30185, 77.40429, ['orange'], { alias: ['Karond Circle', 'Karond Square'] }),

  // ── Blue (under construction) ──
  S('bhadbhada_chauraha', 'Bhadbhada Chauraha', 'भदभदा चौराहा', 23.21735, 77.38037, ['blue'], { alias: ['Bhadbhada Square'] }),
  S('depot_chauraha', 'Depot Chauraha', 'डिपो चौराहा', 23.22518, 77.38591, ['blue'], { alias: ['Depot Square'] }),
  S('jawahar_chowk', 'Jawahar Chowk', 'जवाहर चौक', 23.22973, 77.39151, ['blue']),
  S('roshanpura_chauraha', 'Roshanpura Chauraha', 'रोशनपुरा चौराहा', 23.23683, 77.40011, ['blue'], { alias: ['Roshanpura Square'] }),
  S('minto_hall', 'Kushabhau Thakre Hall', 'कुशाभाऊ ठाकरे हॉल', 23.24311, 77.40916, ['blue'], { alias: ['Minto Hall'] }),
  S('lily_talkies', 'Parade Ground', 'परेड ग्राउंड', 23.24995, 77.41357, ['blue'], { alias: ['Lily Talkies', 'Lilly Talkies'] }),
  S('prabhat_chauraha', 'Prabhat Chauraha', 'प्रभात चौराहा', 23.25242, 77.42999, ['blue'], { alias: ['Prabhat Square'] }),
  S('govindpura', 'Govindpura', 'गोविंदपुरा', 23.2527, 77.436, ['blue'], { geoApprox: true }),
  S('jk_road', 'JK Road', 'जेके रोड', 23.25303, 77.44194, ['blue']),
  S('indrapuri', 'Indrapuri', 'इंद्रपुरी', 23.25204, 77.45324, ['blue']),
  S('piplani', 'Piplani', 'पिपलानी', 23.24975, 77.46723, ['blue'], { alias: ['BHEL Township'] }),
  S('ratnagiri_tiraha', 'Ratnagiri Tiraha', 'रत्नागिरी तिराहा', 23.25141, 77.48122, ['blue'], { alias: ['Ratnagiri Chouraha'] }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const bhopal: City = {
  id: 'bhopal',
  name: { en: 'Bhopal', hi: 'भोपाल' },
  agency: 'MPMRCL',
  languages: ['hi'],
  asOf: '2026-10-10',
  sources: [
    'MPMRCL / Wikipedia (Bhoj Metro, Blue Line) / The Metro Rail Guy — station order',
    'Free Press Journal 7 Oct 2026 — Orange Phase-2 target end-2028; Swarajya Jul 2026 — two-way service',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 720,
  mapH: 780,
  lines: [
    {
      id: 'orange', short: 'O', color: '#f26b1d', colorDark: '#ff9351',
      name: { en: 'Orange Line', hi: 'ऑरेंज लाइन' },
      stations: ORANGE, headway: { peak: 20, offPeak: 40 }, service: { first: '11:30', last: '20:30' },
      // MPMRCL's revised timetable (Dec 2026): Monday to Saturday, the departures on its two timetable sheets
      // (AIIMS 12:40–19:30, Subhash Nagar 12:00–19:00); Sundays and public holidays every 30 min from 11:30 to 13:00,
      // then every 15 min until 20:30 (from both ends: the notice gives the times without naming a terminal).
      timetable: {
        source: "MPMRCL revised timetable (MP Metro's timetable sheets, Dec 2026)", asOf: '2026-12-04',
        weekday: { departures: { up: ['12:40', '13:20', '14:00', '14:40', '15:20', '16:00', '16:40', '17:20', '17:40', '18:00', '18:30', '18:50', '19:10', '19:30'], down: ['12:00', '12:20', '12:40', '13:20', '14:00', '14:40', '15:20', '16:00', '16:40', '17:20', '18:00', '18:20', '18:40', '19:00'] } },
        sunday: { departures: { up: ['11:30', '12:00', '12:30', '13:00', '13:15', '13:30', '13:45', '14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '15:45', '16:00', '16:15', '16:30', '16:45', '17:00', '17:15', '17:30', '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00', '20:15', '20:30'], down: ['11:30', '12:00', '12:30', '13:00', '13:15', '13:30', '13:45', '14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '15:45', '16:00', '16:15', '16:30', '16:45', '17:00', '17:15', '17:30', '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00', '20:15', '20:30'] } },
      },
      sections: [
        { from: 'subhash_nagar', to: 'karond_chauraha', status: 'construction', opens: '2028-12' },
      ],
    },
    {
      id: 'blue', short: 'B', color: '#1f63c6', colorDark: '#5b93e6',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन' },
      stations: BLUE, headway: { peak: 15, offPeak: 20 }, service: { first: '09:00', last: '19:00' },
      status: 'construction', opens: '2028-06',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: bhopalTracks,
  // Running times from the MPMRCL timetable (AIIMS → Subhash Nagar 22 min).
  segments: geoSegments({ stations: stationMap }, [ORANGE, BLUE]).map((s) => {
    const k = [s.from, s.to].sort().join('|');
    const t = ({
      'aiims|alkapuri': 4, 'alkapuri|drm_office': 3, 'drm_office|rani_kamalapati': 3, 'mp_nagar|rani_kamalapati': 3,
      'board_office_chauraha|mp_nagar': 3, 'board_office_chauraha|kendriya_vidyalaya': 3, 'kendriya_vidyalaya|subhash_nagar': 3,
    } as Record<string, number>)[k];
    return t ? { ...s, time: t } : s;
  }),
  transfers: [
    { station: 'pul_bogda', from: 'orange', to: 'blue', time: 4 },
    { station: 'pul_bogda', from: 'blue', to: 'orange', time: 4 },
  ],
  // Bhopal Metro base fare chart posted at stations: up to 2 stations ₹20,
  // 3–5 ₹30, 6 or more ₹40 (e.g. Subhash Nagar–DRM Office ₹30, –Alkapuri ₹40).
  // No smart-card discount published.
  fares: {
    mode: 'stations',
    slabs: [{ upTo: 2, fare: 20 }, { upTo: 5, fare: 30 }, { upTo: 999, fare: 40 }],
    pairs: OFFICIAL_FARES.bhopal.find((t) => t.operator === 'bhopal'),
    cardDiscount: 0,
  },
  geoFeatures: bhopalWater,
  landmarks: [
    { icon: 'taj-ul-masajid', name: { en: 'Taj-ul-Masajid', hi: 'ताज-उल-मसाजिद' }, geo: [23.263, 77.3928] },
  ],
  // Pul Bogda (future interchange) at the centre: Orange from AIIMS up through
  // MP Nagar to Subhash Nagar, then on to Bhopal Junction and Karond; Blue from
  // Bhadbhada (south-west, past the Upper Lake) east to Ratnagiri Tiraha.
  layout: {
    grid: 24,
    nodes: {
      pul_bogda: [12, 15.5], subhash_nagar: [12, 18], aiims: [18, 30], karond_chauraha: [6, 2],
      bhadbhada_chauraha: [0, 22], ratnagiri_tiraha: [26, 15.5],
    },
  },
};

export default bhopal;
