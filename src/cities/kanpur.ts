import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { kanpurWater } from './kanpur.water';
import { kanpurNames } from './kanpur.names';
import { kanpurTracks } from './kanpur.tracks';
import { KANPUR_PAIRS } from './kanpur.fares';

/**
 * Kanpur Metro (UPMRC), as of Oct 2026.
 * Open: Orange Line (Corridor 1) IIT Kanpur – Kanpur Central, 14 stations
 * (IIT–Moti Jheel 28 Dec 2021; Chunniganj–Kanpur Central 30 May 2025).
 * Kanpur Central – Naubasta (7 stations): CMRS inspection 27–29 Jun 2026 and approval
 * received; awaiting PM inauguration — reports (27 Sep 2026) target the early days of
 * Navratri (Oct 2026). Not yet open on 10 Oct 2026.
 * Under construction: Blue Line (Corridor 2) Agriculture University (CSA) – Barra-8,
 * 8 stations (4 underground), tunnelling done 2025; no official opening date (2027 est.).
 * Approved (DPR Jun 2026, not modelled): Barra-8 – Naubasta link.
 * Coordinates: © OpenStreetMap contributors (ODbL), including OSM construction nodes
 * for the Naubasta extension and Corridor 2 (Double Pulia estimated, geoApprox).
 * OSM labels some under-construction nodes with DPR-era names (Rania, Kendranchal,
 * Pashupati Nagar, Govind Nagar); official names are used here.
 * Inter-station times are estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const ORANGE = [
  'iit_kanpur', 'kalyanpur', 'spm_hospital', 'vishwavidyalaya', 'gurudev_chauraha',
  'geeta_nagar', 'rawatpur', 'llr_hospital', 'moti_jheel', 'chunniganj', 'naveen_market',
  'bada_chauraha', 'nayaganj', 'kanpur_central', 'jhakarkati', 'transport_nagar', 'bara_devi',
  'kidwai_nagar', 'vasant_vihar', 'baudh_nagar', 'naubasta',
];
const BLUE = [
  'agriculture_university', 'rawatpur', 'kakadeo', 'double_pulia', 'vijay_nagar',
  'shastri_chowk', 'barra_7', 'barra_8',
];

const U = { depth: 'underground' } as const;

const stations: StationDef[] = [
  // ── Orange ──
  S('iit_kanpur', 'IIT Kanpur', 'आईआईटी कानपुर', 26.50921, 80.24831, ['orange']),
  S('kalyanpur', 'Kalyanpur', 'कल्याणपुर', 26.50372, 80.25257, ['orange'], { connects: ['train'] }),
  S('spm_hospital', 'SPM Hospital', 'एसपीएम हॉस्पिटल', 26.4989, 80.2589, ['orange']),
  S('vishwavidyalaya', 'Vishwavidyalaya', 'विश्वविद्यालय', 26.49649, 80.26727, ['orange'], { alias: ['CSJM University'] }),
  S('gurudev_chauraha', 'Gurudev Chauraha', 'गुरुदेव चौराहा', 26.49157, 80.28437, ['orange']),
  S('geeta_nagar', 'Geeta Nagar', 'गीता नगर', 26.48702, 80.29211, ['orange']),
  S('rawatpur', 'Rawatpur', 'रावतपुर', 26.48287, 80.30007, ['orange', 'blue'], { connects: ['train'] }),
  S('llr_hospital', 'LLR Hospital', 'एलएलआर हॉस्पिटल', 26.47927, 80.3116, ['orange'], { alias: ['Hallet Hospital'] }),
  S('moti_jheel', 'Moti Jheel', 'मोती झील', 26.47913, 80.31789, ['orange'], { alias: ['Motijheel'] }),
  S('chunniganj', 'Chunniganj', 'चुन्नीगंज', 26.47704, 80.33707, ['orange'], U),
  S('naveen_market', 'Naveen Market', 'नवीन मार्केट', 26.47407, 80.34545, ['orange'], U),
  S('bada_chauraha', 'Bada Chauraha', 'बड़ा चौराहा', 26.47269, 80.3524, ['orange'], U),
  S('nayaganj', 'Nayaganj', 'नयागंज', 26.46416, 80.3595, ['orange'], U),
  S('kanpur_central', 'Kanpur Central', 'कानपुर सेंट्रल', 26.45388, 80.35179, ['orange'], { ...U, connects: ['train'] }),
  S('jhakarkati', 'Jhakarkati Bus Terminal', 'झकरकटी बस टर्मिनल', 26.45044, 80.34046, ['orange'], {
    ...U, connects: ['bus'], alias: ['Jhakarkati', 'Kanpur ISBT'],
  }),
  S('transport_nagar', 'Transport Nagar', 'ट्रांसपोर्ट नगर', 26.44522, 80.32868, ['orange'], U),
  S('bara_devi', 'Bara Devi', 'बारादेवी', 26.43522, 80.32276, ['orange'], { alias: ['Baradevi'] }),
  S('kidwai_nagar', 'Kidwai Nagar', 'किदवई नगर', 26.42331, 80.3195, ['orange']),
  S('vasant_vihar', 'Vasant Vihar', 'वसंत विहार', 26.41555, 80.31795, ['orange'], { alias: ['Basant Vihar'] }),
  S('baudh_nagar', 'Baudh Nagar', 'बौद्ध नगर', 26.40902, 80.31709, ['orange'], { alias: ['Buddh Nagar'] }),
  S('naubasta', 'Naubasta', 'नौबस्ता', 26.40188, 80.31435, ['orange'], { connects: ['bus'] }),

  // ── Blue (Corridor 2, under construction) ──
  S('agriculture_university', 'Agriculture University', 'कृषि विश्वविद्यालय', 26.48659, 80.30579, ['blue'], {
    ...U, alias: ['CSA', 'Chandra Shekhar Azad University'],
  }),
  S('kakadeo', 'Kakadeo', 'काकादेव', 26.47355, 80.29298, ['blue'], U),
  S('double_pulia', 'Double Pulia', 'डबल पुलिया', 26.4679, 80.2935, ['blue'], { ...U, geoApprox: true }),
  S('vijay_nagar', 'Vijay Nagar Chauraha', 'विजय नगर चौराहा', 26.46231, 80.29397, ['blue'], { alias: ['Vijay Nagar'] }),
  S('shastri_chowk', 'Shastri Chowk', 'शास्त्री चौक', 26.45144, 80.29487, ['blue']),
  S('barra_7', 'Barra-7', 'बर्रा-7', 26.43685, 80.29194, ['blue']),
  S('barra_8', 'Barra-8', 'बर्रा-8', 26.42946, 80.2904, ['blue']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
for (const [id, n] of Object.entries(kanpurNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

export const kanpur: City = {
  id: 'kanpur',
  name: { en: 'Kanpur', hi: 'कानपुर', ur: 'کانپور' },
  agency: 'UPMRC',
  languages: ['hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'UPMRC / Wikipedia (Kanpur Metro, List of Kanpur Metro stations, Blue Line) — station order',
    'News reports Jun–Sep 2026 (Amar Ujala, ETV Bharat, TNP News) — Naubasta extension status',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1000,
  mapH: 800,
  lines: [
    {
      // UPMRC runs ~7–8 min peak headways on Corridor 1 (sources vary 5–10); estimate.
      id: 'orange', short: '1', color: '#f47b20', colorDark: '#ff9d4d',
      name: { en: 'Orange Line', hi: 'ऑरेंज लाइन', ur: 'اورنج لائن' },
      stations: ORANGE, headway: { peak: 7, offPeak: 10 }, service: { first: '06:00', last: '22:00' },
      sections: [
        {
          from: 'kanpur_central', to: 'naubasta', status: 'construction', opens: '2026-11',
          note: { en: 'CMRS-cleared; awaiting inauguration', hi: 'सीएमआरएस स्वीकृत; उद्घाटन की प्रतीक्षा' },
        },
      ],
    },
    {
      id: 'blue', short: '2', color: '#1e6fd9', colorDark: '#5b9cf0',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन', ur: 'بلو لائن' },
      stations: BLUE, headway: { peak: 7, offPeak: 10 }, service: { first: '06:00', last: '22:00' },
      status: 'construction', opens: '2027',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: kanpurTracks,
  segments: geoSegments({ stations: stationMap }, [ORANGE, BLUE]),
  transfers: [
    // Corridor 2 Rawatpur is an underground box below the elevated Corridor 1 station.
    { station: 'rawatpur', from: 'orange', to: 'blue', time: 5, note: { en: 'Underground platforms', hi: 'भूमिगत प्लेटफ़ॉर्म' } },
    { station: 'rawatpur', from: 'blue', to: 'orange', time: 5, note: { en: 'Elevated platforms', hi: 'एलिवेटेड प्लेटफ़ॉर्म' } },
  ],
  // UPMRC station-count fares: 1 stn ₹10, 2 ₹15, 3–6 ₹20, 7–9 ₹30, 10–13 ₹40, 14–17 ₹50,
  // 18+ ₹60 (IIT–Naubasta max ₹60); GoSmart / NCMC card 10% off.
  fares: {
    mode: 'stations',
    slabs: [
      { upTo: 1, fare: 10 }, { upTo: 2, fare: 15 }, { upTo: 6, fare: 20 }, { upTo: 9, fare: 30 },
      { upTo: 13, fare: 40 }, { upTo: 17, fare: 50 }, { upTo: 999, fare: 60 },
    ],
    // UPMRC: flat 5% off with an NCMC card in Kanpur (portal.upmetrorail.com, Save while you travel)
    cardDiscount: 0.05,
    // UPMRC's own fare for every pair of stations (its fare API; scripts/upmrc_fares.py)
    pairs: KANPUR_PAIRS,
  },
  geoFeatures: kanpurWater,
  landmarks: [
    { icon: 'jk-temple', name: { en: 'JK Temple', hi: 'जेके मंदिर', ur: 'جے کے مندر' }, geo: [26.4735, 80.3058] },
  ],
  // Orange runs west→east from IIT to the old city, hooks back at Kanpur Central and
  // heads south to Naubasta; Blue is a N–S spine through Rawatpur to Barra.
  layout: {
    grid: 24,
    nodes: {
      iit_kanpur: [1, 4], rawatpur: [13, 9], kanpur_central: [26, 12], transport_nagar: [21, 14],
      naubasta: [21, 24], agriculture_university: [13, 5.5], barra_8: [11, 21],
    },
    runs: {
      'iit_kanpur>rawatpur': 'ortho',
      'rawatpur>kanpur_central': 'ortho',
      'rawatpur>barra_8': 'ortho',
    },
  },
};

export default kanpur;
