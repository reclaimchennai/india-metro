import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { agraWater } from './agra.water';
import { agraNames } from './agra.names';
import { agraTracks } from './agra.tracks';
import { AGRA_PAIRS } from './agra.fares';

/**
 * Agra Metro (UPMRC), as of Oct 2026.
 * Open: Yellow Line (Corridor 1) priority section Taj East Gate – Mankameshwar, 6 stations,
 * since 6 Mar 2024.
 * Mankameshwar – ISBT (Medical College, Agra College, Raja Ki Mandi, RBS College, ISBT):
 * works, CMRS inspection and trials complete; launch dates of 20 Sep and 10 Oct 2026 both
 * slipped — now expected after Dussehra (late Oct 2026), PM inauguration awaited
 * (Amar Ujala, 9 Oct 2026). ISBT – Guru Ka Taal – Sikandra targeted for Dec 2026.
 * Under construction: Blue Line (Corridor 2) Agra Cantt – Kalindi Vihar, 14 elevated
 * stations (L&T civil contract list); priority section Agra Cantt – Agra College targeted
 * Dec 2026, full line Jun 2027 (Metro Rail News, Jun 2026) — targets, likely to slip.
 * Coordinates: © OpenStreetMap contributors (ODbL) — operating stations and OSM proposed
 * station nodes. Agra College (the interchange, where the Line 1 tunnel crosses MG Road),
 * Hariparvat Chauraha and ISBT are estimated from the OSM alignments (geoApprox).
 * OSM still carries DPR-era Line 2 names (Subhash Park, St John's, Nehru Nagar, Mandi
 * Samiti); the contract names are used here. Inter-station times estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const YELLOW = [
  'taj_east_gate', 'shaheed_captain_shubham_gupta', 'fatehabad_road', 'taj_mahal',
  'dr_ambedkar_chowk', 'mankameshwar', 'medical_college', 'agra_college', 'raja_ki_mandi',
  'rbs_college', 'isbt', 'guru_ka_taal', 'sikandra',
];
const BLUE = [
  'agra_cantt', 'sadar_bazar', 'pratap_pura', 'collectorate', 'agra_college',
  'hariparvat_chauraha', 'sanjay_place', 'mg_road', 'sultanganj_crossing', 'kamla_nagar',
  'ram_bagh', 'foundary_nagar', 'agra_mandi', 'kalindi_vihar',
];

const U = { depth: 'underground' } as const;
const A = { geoApprox: true } as const;

const stations: StationDef[] = [
  // ── Yellow ──
  S('taj_east_gate', 'Taj East Gate', 'ताज ईस्ट गेट', 27.15842, 78.05791, ['yellow']),
  S('shaheed_captain_shubham_gupta', 'Shaheed Captain Shubham Gupta', 'शहीद कैप्टन शुभम गुप्ता', 27.15784, 78.05074, ['yellow'], {
    alias: ['Basai'],
  }),
  S('fatehabad_road', 'Fatehabad Road', 'फतेहाबाद रोड', 27.16016, 78.04266, ['yellow']),
  S('taj_mahal', 'Taj Mahal', 'ताज महल', 27.16807, 78.03596, ['yellow'], U),
  S('dr_ambedkar_chowk', 'Dr. Ambedkar Chowk', 'डॉ. अंबेडकर चौक', 27.17497, 78.0222, ['yellow'], { ...U, alias: ['Agra Fort'] }),
  S('mankameshwar', 'Mankameshwar', 'मनकामेश्वर', 27.17829, 78.0171, ['yellow'], {
    ...U, connects: ['train'], alias: ['Mankameshwar Mandir', 'Jama Masjid'],
  }),
  S('medical_college', 'Medical College', 'मेडिकल कॉलेज', 27.18666, 78.00501, ['yellow'], { ...U, alias: ['SN Medical College'] }),
  S('agra_college', 'Agra College', 'आगरा कॉलेज', 27.1915, 78.0013, ['yellow', 'blue'], { ...U, ...A }),
  S('raja_ki_mandi', 'Raja Ki Mandi', 'राजा की मंडी', 27.19727, 77.99582, ['yellow'], { ...U, connects: ['train'] }),
  S('rbs_college', 'RBS College', 'आरबीएस कॉलेज', 27.20255, 77.99521, ['yellow'], { ...U, alias: ['Raja Balwant Singh College'] }),
  S('isbt', 'ISBT', 'आईएसबीटी', 27.207, 77.98, ['yellow'], { ...A, connects: ['bus'], alias: ['Inter State Bus Terminal'] }),
  S('guru_ka_taal', 'Guru Ka Taal', 'गुरु का ताल', 27.20999, 77.96545, ['yellow']),
  S('sikandra', 'Sikandra', 'सिकंदरा', 27.21387, 77.95622, ['yellow']),

  // ── Blue (Corridor 2, under construction) ──
  S('agra_cantt', 'Agra Cantt', 'आगरा कैंट', 27.15696, 77.99118, ['blue'], { connects: ['train'], alias: ['Agra Cantonment'] }),
  S('sadar_bazar', 'Sadar Bazar', 'सदर बाज़ार', 27.15939, 78.00823, ['blue']),
  S('pratap_pura', 'Pratap Pura', 'प्रताप पुरा', 27.16894, 78.00913, ['blue']),
  S('collectorate', 'Collectorate', 'कलेक्ट्रेट', 27.17546, 78.00868, ['blue']),
  S('hariparvat_chauraha', 'Hariparvat Chauraha', 'हरीपर्वत चौराहा', 27.1975, 78.0025, ['blue'], A),
  S('sanjay_place', 'Sanjay Place', 'संजय प्लेस', 27.20132, 78.00412, ['blue']),
  S('mg_road', 'MG Road', 'एमजी रोड', 27.20793, 78.00379, ['blue']),
  S('sultanganj_crossing', 'Sultanganj Crossing', 'सुल्तानगंज क्रॉसिंग', 27.20863, 78.01729, ['blue'], { alias: ['Sultanganj ki Puliya'] }),
  S('kamla_nagar', 'Kamla Nagar', 'कमला नगर', 27.20702, 78.0292, ['blue']),
  S('ram_bagh', 'Ram Bagh', 'राम बाग़', 27.20282, 78.04145, ['blue'], { alias: ['Rambagh'] }),
  S('foundary_nagar', 'Foundary Nagar', 'फाउंड्री नगर', 27.20731, 78.05271, ['blue'], { alias: ['Foundry Nagar'] }),
  S('agra_mandi', 'Agra Mandi', 'आगरा मंडी', 27.21159, 78.06747, ['blue'], { alias: ['Mandi Samiti'] }),
  S('kalindi_vihar', 'Kalindi Vihar', 'कालिंदी विहार', 27.21626, 78.0762, ['blue']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
for (const [id, n] of Object.entries(agraNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

export const agra: City = {
  id: 'agra',
  name: { en: 'Agra', hi: 'आगरा', ur: 'آگرہ' },
  agency: 'UPMRC',
  languages: ['hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'UPMRC / Wikipedia (Agra Metro, Yellow Line) — Line 1 order; L&T civil contract list (The Metro Rail Guy) — Line 2',
    'Amar Ujala 29 Aug, 21 Sep, 9 Oct 2026; News24 4 Sep 2026; Metro Rail News Jun 2026 — opening status and targets',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1000,
  mapH: 800,
  lines: [
    {
      // Headway ~8 min (5 trains on the priority stretch); hours 06:00–22:00.
      id: 'yellow', short: '1', color: '#e6b800', colorDark: '#f5d33f',
      name: { en: 'Yellow Line', hi: 'येलो लाइन', ur: 'یلو لائن' },
      stations: YELLOW, headway: { peak: 8, offPeak: 10 }, service: { first: '06:00', last: '22:00' },
      sections: [
        {
          from: 'mankameshwar', to: 'isbt', status: 'construction', opens: '2026-11',
          note: { en: 'Trials done; awaiting inauguration (after Dussehra)', hi: 'ट्रायल पूर्ण; उद्घाटन की प्रतीक्षा (दशहरे के बाद)' },
        },
        { from: 'isbt', to: 'sikandra', status: 'construction', opens: '2026-12' },
      ],
    },
    {
      id: 'blue', short: '2', color: '#1e6fd9', colorDark: '#5b9cf0',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन', ur: 'بلو لائن' },
      stations: BLUE, headway: { peak: 8, offPeak: 10 }, service: { first: '06:00', last: '22:00' },
      status: 'construction', opens: '2027-06',
      sections: [
        { from: 'agra_cantt', to: 'agra_college', status: 'construction', opens: '2026-12' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: agraTracks,
  segments: geoSegments({ stations: stationMap }, [YELLOW, BLUE]),
  transfers: [
    // Underground Line 1 box below the elevated Line 2 station on MG Road (estimate).
    { station: 'agra_college', from: 'yellow', to: 'blue', time: 6, note: { en: 'Elevated platforms — via street level', hi: 'एलिवेटेड प्लेटफ़ॉर्म — सड़क स्तर से' } },
    { station: 'agra_college', from: 'blue', to: 'yellow', time: 6, note: { en: 'Underground platforms', hi: 'भूमिगत प्लेटफ़ॉर्म' } },
  ],
  // UPMRC station-count fares: 1 stn ₹10, 2 ₹15, 3–6 ₹20, 7–9 ₹30, 10–13 ₹40, 14–17 ₹50,
  // 18+ ₹60; GoSmart / NCMC card 10% off.
  fares: {
    mode: 'stations',
    slabs: [
      { upTo: 1, fare: 10 }, { upTo: 2, fare: 15 }, { upTo: 6, fare: 20 }, { upTo: 9, fare: 30 },
      { upTo: 13, fare: 40 }, { upTo: 17, fare: 50 }, { upTo: 999, fare: 60 },
    ],
    cardDiscount: 0.1,
    // UPMRC's own fare for every pair of stations (its fare API; scripts/upmrc_fares.py)
    pairs: AGRA_PAIRS,
  },
  geoFeatures: agraWater,
  landmarks: [
    { icon: 'taj-mahal', name: { en: 'Taj Mahal', hi: 'ताज महल', ur: 'تاج محل' }, geo: [27.175, 78.0421] },
  ],
  // Yellow runs from the Taj (SE) west and north-west to Sikandra; Blue runs north from
  // Agra Cantt along MG Road, crossing Yellow at Agra College, then east across the
  // Yamuna to Kalindi Vihar.
  layout: {
    grid: 24,
    nodes: {
      taj_east_gate: [28, 22], mankameshwar: [17, 15], agra_college: [12, 11], rbs_college: [10, 7],
      sikandra: [1, 5], agra_cantt: [12, 24], mg_road: [12, 4], kalindi_vihar: [30, 4],
    },
    runs: {
      'taj_east_gate>mankameshwar': 'ortho',
      'mankameshwar>agra_college': 'diag',
      'agra_college>rbs_college': 'diag',
      'rbs_college>sikandra': 'diag',
      'mg_road>kalindi_vihar': 'ortho',
    },
  },
};

export default agra;
