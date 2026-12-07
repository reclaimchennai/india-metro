import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { lucknowWater } from './lucknow.water';
import { lucknowNames } from './lucknow.names';
import { lucknowTracks } from './lucknow.tracks';
import { LUCKNOW_PAIRS } from './lucknow.fares';

/**
 * Lucknow Metro (UPMRC, formerly LMRC), as of Oct 2026.
 * Open: Red Line (North–South corridor) CCS Airport – Munshipulia, 21 stations
 * (Transport Nagar–Charbagh Sep 2017, full line Mar 2019).
 * Under construction: Blue Line (Phase 1B, East–West corridor) Charbagh – Vasant Kunj,
 * 12 stations (7 underground Charbagh–Nawazganj, 5 elevated Thakurganj–Vasant Kunj).
 * Union Cabinet approval Aug 2025; civil contracts awarded Jun 2026 (elevated
 * section, depot); underground package tendered; formal ground-breaking was
 * expected around Navratri (Oct) 2026. Completion target 2029–30.
 * Coordinates: Red Line © OpenStreetMap contributors (ODbL). Blue Line stations are
 * not yet mapped — positions estimated from the published alignment (Charbagh →
 * GB Marg → Aminabad → City station → Medical College chauraha → Chowk, then
 * elevated along Hardoi Road) and flagged geoApprox (±500 m).
 * Inter-station times are estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const RED = [
  'ccs_airport', 'amausi', 'transport_nagar', 'krishna_nagar', 'singar_nagar', 'alambagh',
  'alambagh_bus_station', 'mawaiya', 'durgapuri', 'charbagh', 'hussainganj', 'sachivalaya',
  'hazratganj', 'kd_singh_babu_stadium', 'vishwavidyalaya', 'it_college', 'badshah_nagar',
  'lekhraj_market', 'bhootnath_market', 'indira_nagar', 'munshipulia',
];
const BLUE = [
  'charbagh', 'gautam_buddha_marg', 'aminabad', 'pandeyganj', 'city_railway_station',
  'medical_chauraha', 'nawazganj', 'thakurganj', 'balaganj', 'sarfarazganj', 'musabagh',
  'vasant_kunj',
];

const A = { geoApprox: true } as const;

const stations: StationDef[] = [
  // ── Red ──
  S('ccs_airport', 'CCS Airport', 'सीसीएस एयरपोर्ट', 26.76628, 80.88364, ['red'], {
    connects: ['flight'], alias: ['Chaudhary Charan Singh International Airport', 'Lucknow Airport', 'चौधरी चरण सिंह अंतरराष्ट्रीय हवाई अड्डा'],
    depth: 'underground',
  }),
  S('amausi', 'Amausi', 'अमौसी', 26.77136, 80.8787, ['red'], { connects: ['train'] }),
  S('transport_nagar', 'Transport Nagar', 'ट्रांसपोर्ट नगर', 26.77788, 80.88265, ['red']),
  S('krishna_nagar', 'Krishna Nagar', 'कृष्णा नगर', 26.79439, 80.89176, ['red']),
  S('singar_nagar', 'Singar Nagar', 'सिंगार नगर', 26.8031, 80.89643, ['red']),
  S('alambagh', 'Alambagh', 'आलमबाग़', 26.81401, 80.90251, ['red']),
  S('alambagh_bus_station', 'Alambagh Bus Station', 'आलमबाग बस स्टेशन', 26.81847, 80.90729, ['red'], {
    connects: ['bus'], alias: ['Alambagh ISBT'],
  }),
  S('mawaiya', 'Mawaiya', 'मवईया', 26.82531, 80.90986, ['red']),
  S('durgapuri', 'Durgapuri', 'दुर्गापुरी', 26.832, 80.91541, ['red']),
  S('charbagh', 'Charbagh', 'चारबाग़', 26.8324, 80.92311, ['red', 'blue'], {
    connects: ['train', 'bus'], alias: ['Charbagh Railway Station', 'Lucknow Junction'],
  }),
  S('hussainganj', 'Hussainganj', 'हुसैनगंज', 26.83843, 80.93433, ['red'], { depth: 'underground' }),
  S('sachivalaya', 'Sachivalaya', 'सचिवालय', 26.8416, 80.93991, ['red'], { depth: 'underground' }),
  S('hazratganj', 'Hazratganj', 'हज़रतगंज', 26.85003, 80.94159, ['red'], { depth: 'underground' }),
  S('kd_singh_babu_stadium', 'KD Singh Babu Stadium', 'केडी सिंह बाबू स्टेडियम', 26.85394, 80.93681, ['red']),
  S('vishwavidyalaya', 'Vishwavidyalaya', 'विश्वविद्यालय', 26.86553, 80.93955, ['red'], { alias: ['Lucknow University'] }),
  S('it_college', 'IT College', 'आईटी कॉलेज', 26.87103, 80.94565, ['red']),
  S('badshah_nagar', 'Badshah Nagar', 'बादशाह नगर', 26.8707, 80.96101, ['red'], { connects: ['train'] }),
  S('lekhraj_market', 'Lekhraj Market', 'लेखराज मार्केट', 26.87097, 80.9739, ['red']),
  S('bhootnath_market', 'Bhootnath Market', 'भूतनाथ मार्केट', 26.87224, 80.98235, ['red']),
  S('indira_nagar', 'Indira Nagar', 'इंदिरा नगर', 26.87277, 80.99097, ['red']),
  S('munshipulia', 'Munshipulia', 'मुंशी पुलिया', 26.88797, 80.99599, ['red']),

  // ── Blue (Phase 1B, under construction; positions approximate) ──
  S('gautam_buddha_marg', 'Gautam Buddha Marg', 'गौतम बुद्ध मार्ग', 26.8405, 80.9245, ['blue'], { ...A, depth: 'underground' }),
  S('aminabad', 'Aminabad', 'अमीनाबाद', 26.8487, 80.927, ['blue'], { ...A, depth: 'underground' }),
  S('pandeyganj', 'Pandeyganj', 'पांडेयगंज', 26.8543, 80.9228, ['blue'], { ...A, depth: 'underground' }),
  S('city_railway_station', 'City Railway Station', 'सिटी रेलवे स्टेशन', 26.8593, 80.9181, ['blue'], {
    ...A, depth: 'underground', connects: ['train'], alias: ['Lucknow City'],
  }),
  S('medical_chauraha', 'Medical Chauraha', 'मेडिकल चौराहा', 26.8646, 80.9145, ['blue'], {
    ...A, depth: 'underground', alias: ['Medical College Chauraha', 'KGMU'],
  }),
  S('nawazganj', 'Chowk', 'चौक', 26.8712, 80.9015, ['blue'], {
    ...A, depth: 'underground', alias: ['Nawazganj', 'Niwazganj', 'Chowk Chauraha'],
  }),
  S('thakurganj', 'Thakurganj', 'ठाकुरगंज', 26.8728, 80.8908, ['blue'], A),
  S('balaganj', 'Balaganj', 'बालागंज', 26.8718, 80.8812, ['blue'], A),
  S('sarfarazganj', 'Sarfarazganj', 'सरफ़राज़गंज', 26.8731, 80.8715, ['blue'], A),
  S('musabagh', 'Musabagh', 'मूसाबाग', 26.8745, 80.8625, ['blue'], A),
  S('vasant_kunj', 'Vasant Kunj', 'वसंत कुंज', 26.8772, 80.8530, ['blue'], A),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
for (const [id, n] of Object.entries(lucknowNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

export const lucknow: City = {
  id: 'lucknow',
  name: { en: 'Lucknow', hi: 'लखनऊ', ur: 'لکھنؤ' },
  agency: 'UPMRC',
  languages: ['hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'UPMRC / Wikipedia (Lucknow Metro, Blue Line) — station order',
    'News reports Jun–Sep 2026 (Swarajya, Indian Infrastructure) — Phase 1B contracts and status',
    '© OpenStreetMap contributors (ODbL) — Red Line station coordinates',
  ],
  mapW: 1000,
  mapH: 800,
  lines: [
    {
      // Headway ~5–7 min at peak (UPMRC); off-peak estimate.
      id: 'red', short: 'R', color: '#d7262e', colorDark: '#f0605f',
      name: { en: 'Red Line', hi: 'रेड लाइन', ur: 'ریڈ لائن' },
      stations: RED, headway: { peak: 6, offPeak: 10 }, service: { first: '06:00', last: '22:30' },
    },
    {
      id: 'blue', short: 'B', color: '#1e6fd9', colorDark: '#5b9cf0',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन', ur: 'بلو لائن' },
      stations: BLUE, headway: { peak: 6, offPeak: 10 }, service: { first: '06:00', last: '22:30' },
      // UPMRC's underground package ends at Chowk (formerly listed as Nawazganj); piling began 18 Jul 2026
      status: 'construction', opens: '2030',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: lucknowTracks,
  segments: geoSegments({ stations: stationMap }, [RED, BLUE]),
  transfers: [
    // Blue Line Charbagh will be a separate underground box beside the elevated Red Line station.
    { station: 'charbagh', from: 'red', to: 'blue', time: 6, note: { en: 'Underground station — via concourse', hi: 'भूमिगत स्टेशन — कॉनकोर्स से' } },
    { station: 'charbagh', from: 'blue', to: 'red', time: 6, note: { en: 'Elevated station — via concourse', hi: 'एलिवेटेड स्टेशन — कॉनकोर्स से' } },
  ],
  // UPMRC station-count fares (Lucknow/Kanpur/Agra): 1 stn ₹10, 2 ₹15, 3–6 ₹20, 7–9 ₹30,
  // 10–13 ₹40, 14–17 ₹50, 18+ ₹60; GoSmart / NCMC card 10% off.
  fares: {
    mode: 'stations',
    slabs: [
      { upTo: 1, fare: 10 }, { upTo: 2, fare: 15 }, { upTo: 6, fare: 20 }, { upTo: 9, fare: 30 },
      { upTo: 13, fare: 40 }, { upTo: 17, fare: 50 }, { upTo: 999, fare: 60 },
    ],
    cardDiscount: 0.1,
    // UPMRC's own fare for every pair of stations (its fare API; scripts/upmrc_fares.py)
    pairs: LUCKNOW_PAIRS,
  },
  geoFeatures: lucknowWater,
  landmarks: [
    { icon: 'rumi-darwaza', name: { en: 'Rumi Darwaza', hi: 'रूमी दरवाज़ा', ur: 'رومی دروازہ' }, geo: [26.8712, 80.9122] },
  ],
  // Red runs SW→NE through Charbagh, bends east at IT College; Blue heads NW from
  // Charbagh into the old city, then west along Hardoi Road.
  layout: {
    grid: 24,
    nodes: {
      ccs_airport: [6, 27], charbagh: [14, 16], it_college: [18, 8], indira_nagar: [28, 8],
      munshipulia: [30, 6], nawazganj: [9.5, 9], vasant_kunj: [1, 9],
    },
    runs: {
      'ccs_airport>charbagh': 'diag',
      'charbagh>it_college': 'ortho',
      'charbagh>nawazganj': 'diag',
    },
  },
};

export default lucknow;
