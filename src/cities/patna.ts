import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { patnaWater } from './patna.water';
import { patnaNames } from './patna.names';
import { patnaTracks } from './patna.tracks';

/**
 * Patna Metro (PMRCL; built by DMRC), as of Oct 2026.
 * Open: Blue Line (Corridor 2) priority section Patliputra Bus Terminal (New ISBT) –
 * Bhootnath, inaugurated 6 Oct 2025 (public 7 Oct 2025); extended to Malahi Pakri on
 * 2 Jul 2026. Khemnichak (between Bhootnath and Malahi Pakri) was inaugurated but
 * trains pass without stopping — station works incomplete, target Dec 2026 (News4Nation,
 * 6 Oct 2026).
 * Under construction: Blue Line underground Malahi Pakri – Patna Junction (target 2028);
 * Red Line (Corridor 1) Danapur Cantonment – Khemnichak: elevated Khemnichak – Mithapur
 * target Jun 2027, remainder (underground Patna Jn – Rukanpura, elevated to Danapur)
 * later (2028 estimate; Wikipedia's 2026–27 station targets have slipped).
 * Coordinates: © OpenStreetMap contributors (ODbL) — operating stations and OSM
 * proposed/construction station nodes. Danapur Cantonment, Saguna Mor, RPS Mor,
 * Patliputra and Patna Zoo are not mapped: estimated along Bailey Road / Danapur Road
 * from landmarks (geoApprox, ±500 m). Inter-station times are estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const BLUE = [
  'patna_junction', 'akashvani', 'gandhi_maidan', 'pmch', 'patna_science_college',
  'moin_ul_haq_stadium', 'rajendra_nagar', 'malahi_pakri', 'khemnichak', 'bhootnath',
  'zero_mile', 'patliputra_bus_terminal',
];
const RED = [
  'danapur_cantonment', 'saguna_mor', 'rps_mor', 'patliputra', 'rukanpura', 'raja_bazar',
  'patna_zoo', 'vikas_bhawan', 'vidyut_bhawan', 'patna_junction', 'mithapur',
  'ramkrishna_nagar', 'jaganpura', 'khemnichak',
];

const U = { depth: 'underground' } as const;
const A = { geoApprox: true } as const;

const stations: StationDef[] = [
  // ── Blue ──
  S('patna_junction', 'Patna Junction', 'पटना जंक्शन', 25.60538, 85.13714, ['blue', 'red'], { ...U, connects: ['train'] }),
  S('akashvani', 'Akashvani', 'आकाशवाणी', 25.61238, 85.1387, ['blue'], U),
  S('gandhi_maidan', 'Gandhi Maidan', 'गांधी मैदान', 25.6191, 85.14639, ['blue'], { ...U, connects: ['bus'] }),
  S('pmch', 'PMCH', 'पीएमसीएच', 25.6197, 85.15792, ['blue'], { ...U, alias: ['Patna Medical College and Hospital'] }),
  S('patna_science_college', 'Patna Science College', 'पटना साइंस कॉलेज', 25.61714, 85.1705, ['blue'], {
    ...U, alias: ['Patna University', 'University'],
  }),
  S('moin_ul_haq_stadium', 'Moin-ul-Haq Stadium', 'मोइन-उल-हक़ स्टेडियम', 25.60814, 85.16639, ['blue'], { ...U, alias: ['Moinul Haque Stadium'] }),
  S('rajendra_nagar', 'Rajendra Nagar', 'राजेंद्र नगर', 25.60232, 85.16263, ['blue'], { ...U, connects: ['train'], alias: ['Rajendra Nagar Terminal'] }),
  S('malahi_pakri', 'Malahi Pakri', 'मलाही पकड़ी', 25.59351, 85.15712, ['blue']),
  S('khemnichak', 'Khemnichak', 'खेमनीचक', 25.58475, 85.16359, ['blue', 'red'], { opens: '2026-11' }),
  S('bhootnath', 'Bhootnath', 'भूतनाथ', 25.58547, 85.17358, ['blue']),
  S('zero_mile', 'Zero Mile', 'ज़ीरो माइल', 25.58567, 85.18675, ['blue']),
  S('patliputra_bus_terminal', 'Patliputra Bus Terminal', 'पाटलिपुत्र बस टर्मिनल', 25.57632, 85.18975, ['blue'], {
    connects: ['bus'], alias: ['New ISBT', 'ISBT'],
  }),

  // ── Red (under construction) ──
  S('danapur_cantonment', 'Danapur Cantonment', 'दानापुर कैंटोनमेंट', 25.6300, 85.0335, ['red'], A),
  S('saguna_mor', 'Saguna Mor', 'सगुना मोड़', 25.6232, 85.0420, ['red'], { ...A, alias: ['Saguna More'] }),
  S('rps_mor', 'RPS Mor', 'आरपीएस मोड़', 25.6185, 85.0500, ['red'], { ...A, alias: ['RPS More'] }),
  S('patliputra', 'Patliputra', 'पाटलिपुत्र', 25.6125, 85.0585, ['red'], A),
  S('rukanpura', 'Rukanpura', 'रुकनपुरा', 25.60611, 85.07213, ['red'], U),
  S('raja_bazar', 'Raja Bazar', 'राजा बाज़ार', 25.60442, 85.08771, ['red'], U),
  S('patna_zoo', 'Patna Zoo', 'पटना ज़ू', 25.6050, 85.1010, ['red'], { ...U, ...A, alias: ['Sanjay Gandhi Biological Park'] }),
  S('vikas_bhawan', 'Vikas Bhawan', 'विकास भवन', 25.60599, 85.11536, ['red'], U),
  S('vidyut_bhawan', 'Vidyut Bhawan', 'विद्युत भवन', 25.61047, 85.12559, ['red'], U),
  S('mithapur', 'Mithapur', 'मीठापुर', 25.58695, 85.13434, ['red'], { connects: ['bus'] }),
  S('ramkrishna_nagar', 'Ramkrishna Nagar', 'रामकृष्ण नगर', 25.5841, 85.14245, ['red']),
  S('jaganpura', 'Jaganpura', 'जगनपुरा', 25.58392, 85.15201, ['red']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
for (const [id, n] of Object.entries(patnaNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

export const patna: City = {
  id: 'patna',
  name: { en: 'Patna', hi: 'पटना', ur: 'پٹنہ' },
  agency: 'PMRCL',
  languages: ['hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'Wikipedia (Patna Metro, Blue Line, Red Line, Malahi Pakri) — station order',
    'News reports Sep 2025 – Oct 2026 (Patna Press, NewKerala/IANS 2 Jul 2026, News4Nation 6 Oct 2026) — openings, fares, targets',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1000,
  mapH: 800,
  lines: [
    {
      // Jul 2026: 22 trips/day, a train about every 35 min (single-train shuttle pattern).
      // Hours 08:00–22:00 as announced at launch (Sep 2025).
      id: 'blue', short: '2', color: '#4169e1', colorDark: '#7493f0',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन', ur: 'بلو لائن' },
      stations: BLUE, headway: { peak: 35, offPeak: 35 }, service: { first: '08:00', last: '22:00' },
      sections: [
        { from: 'patna_junction', to: 'malahi_pakri', status: 'construction', opens: '2028' },
      ],
    },
    {
      id: 'red', short: '1', color: '#e03a3e', colorDark: '#f26d70',
      name: { en: 'Red Line', hi: 'रेड लाइन', ur: 'ریڈ لائن' },
      stations: RED, headway: { peak: 20, offPeak: 20 }, service: { first: '08:00', last: '22:00' },
      status: 'construction', opens: '2028',
      sections: [
        { from: 'mithapur', to: 'khemnichak', status: 'construction', opens: '2027-06' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: patnaTracks,
  segments: geoSegments({ stations: stationMap }, [BLUE, RED]),
  transfers: [
    { station: 'patna_junction', from: 'blue', to: 'red', time: 5 },
    { station: 'patna_junction', from: 'red', to: 'blue', time: 5 },
    { station: 'khemnichak', from: 'blue', to: 'red', time: 4 },
    { station: 'khemnichak', from: 'red', to: 'blue', time: 4 },
  ],
  // Fares fixed at launch (Sep 2025): ₹15 up to ~3 km (ISBT–Zero Mile), ₹30 beyond
  // (ISBT–Bhootnath; ISBT–Malahi Pakri 6.2 km still ₹30, Jul 2026). Slabs for longer
  // trips not yet published. No smart-card discount announced.
  fares: {
    // ₹15 to the next station, ₹30 beyond (reported fares: oneindia Oct 2025, Patrika; PMRCL publishes no chart)
    mode: 'stations',
    slabs: [{ upTo: 1, fare: 15 }, { upTo: 999, fare: 30 }],
    cardDiscount: 0,
  },
  geoFeatures: patnaWater,
  landmarks: [
    { icon: 'golghar', name: { en: 'Golghar', hi: 'गोलघर', ur: 'گول گھر' }, geo: [25.6203, 85.1395] },
  ],
  // Red runs along Bailey Road to Patna Junction, then south and east to Khemnichak;
  // Blue loops north via Gandhi Maidan and back south through Rajendra Nagar to
  // Khemnichak, then south-east to the New ISBT.
  layout: {
    grid: 24,
    nodes: {
      danapur_cantonment: [0, 5], patna_junction: [14, 8], mithapur: [14, 13], khemnichak: [22, 13],
      patna_science_college: [24, 3], patliputra_bus_terminal: [29, 17],
    },
    runs: {
      'danapur_cantonment>patna_junction': 'ortho',
      'patna_junction>patna_science_college': 'diag',
      'patna_science_college>khemnichak': 'diag',
      'khemnichak>patliputra_bus_terminal': 'diag',
    },
  },
};

export default patna;
