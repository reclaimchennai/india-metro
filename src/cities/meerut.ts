import type { City, LineDef, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { meerutWater } from './meerut.water';
import { meerutNames } from './meerut.names';
import { meerutTracks } from './meerut.tracks';
import { RRTS_RUN } from './delhi.rrts';
import { RRTS_STYLE } from './namobharat';
import { NCRTC_PAIRS } from './ncrtc.fares';

/**
 * Meerut Metro (NCRTC), as of Oct 2026.
 * Runs on the Delhi–Meerut RRTS (Namo Bharat) corridor: 3-car metro trains share the
 * tracks with Namo Bharat inside Meerut, stopping at all 12 stations; the Namo Bharat runs
 * alongside on the same track and stops only at Meerut South, Shatabdi Nagar, Begumpul and
 * Modipuram (drawn as its own line, on to Delhi from Meerut South). Opened with the full
 * Namo Bharat corridor on 22 Feb 2026.
 * Modipuram Depot (13th, at-grade) is still under construction (target was Q3 2026).
 * Coordinates: © OpenStreetMap contributors (ODbL); Modipuram Depot estimated
 * (geoApprox). Inter-station times are estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

export const LINE1 = [
  'meerut_south', 'partapur', 'rithani', 'shatabdi_nagar', 'brahmapuri', 'meerut_central',
  'bhaisali', 'begumpul', 'mes_colony', 'daurli', 'meerut_north', 'modipuram', 'modipuram_depot',
];

// the Namo Bharat's stops in Meerut, north to south of its run from Delhi
export const NB_STOPS = ['meerut_south', 'shatabdi_nagar', 'begumpul', 'modipuram'];
const U = { depth: 'underground' } as const;

export const MEERUT_STATIONS: StationDef[] = [
  S('meerut_south', 'Meerut South', 'मेरठ दक्षिण', 28.90473, 77.63284, ['line1', 'rrts'], { connects: ['train', 'bus'], alias: ['Namo Bharat'] }),
  S('partapur', 'Partapur', 'परतापुर', 28.92202, 77.65058, ['line1']),
  S('rithani', 'Rithani', 'रिठानी', 28.93204, 77.66055, ['line1']),
  S('shatabdi_nagar', 'Shatabdi Nagar', 'शताब्दी नगर', 28.94775, 77.67388, ['line1', 'rrts']),
  S('brahmapuri', 'Brahmapuri', 'ब्रह्मपुरी', 28.9603, 77.68481, ['line1'], { alias: ['Brahmpuri'] }),
  S('meerut_central', 'Meerut Central', 'मेरठ सेंट्रल', 28.97287, 77.6906, ['line1'], U),
  S('bhaisali', 'Bhaisali', 'भैंसाली', 28.98809, 77.70032, ['line1'], { ...U, connects: ['bus'], alias: ['Bhainsali'] }),
  S('begumpul', 'Begumpul', 'बेगमपुल', 28.99674, 77.7056, ['line1', 'rrts'], U),
  S('mes_colony', 'MES Colony', 'एमईएस कॉलोनी', 29.01596, 77.70462, ['line1']),
  S('daurli', 'Daurli', 'डौरली', 29.04071, 77.70686, ['line1']),
  S('meerut_north', 'Meerut North', 'मेरठ उत्तर', 29.05335, 77.70802, ['line1']),
  S('modipuram', 'Modipuram', 'मोदीपुरम', 29.07233, 77.70888, ['line1', 'rrts']),
  S('modipuram_depot', 'Modipuram Depot', 'मोदीपुरम डिपो', 29.083, 77.7105, ['line1'], { geoApprox: true, depth: 'at-grade' }),
];

const stationMap = Object.fromEntries(MEERUT_STATIONS.map((s) => [s.id, s]));

// the Namo Bharat's track between its stops: the metro's, through the stations it runs past
const metroTrack = (a: string, b: string): number[] => {
  const i = LINE1.indexOf(a), j = LINE1.indexOf(b), step = j > i ? 1 : -1;
  const out: number[] = [];
  for (let k = i; k !== j; k += step) {
    const x = LINE1[k], y = LINE1[k + step];
    const key = [x, y].sort().join('|');
    let t = meerutTracks[key] ?? [];
    if (x > y) { const r: number[] = []; for (let n = t.length - 2; n >= 0; n -= 2) r.push(t[n], t[n + 1]); t = r; }
    out.push(...t);
    if (k + step !== j) out.push(...stationMap[y].geo!);
  }
  return out;
};
const nbTracks: Record<string, number[]> = {};
for (let k = 0; k + 1 < NB_STOPS.length; k++) {
  const [a, b] = [NB_STOPS[k], NB_STOPS[k + 1]].sort();
  nbTracks[`${a}|${b}`] = metroTrack(a, b);
}
for (const [id, n] of Object.entries(meerutNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

/** The Meerut Metro line (on Delhi's map too, as line 'meerut'). */
export const MEERUT_METRO: LineDef = {
  // NCRTC station timings, every day: Modipuram 06:06–22:06, Meerut South about
  // 06:11–22:03. Intervals are estimates (launch reports, live feed every 10 min).
  id: 'line1', short: 'M', color: '#419edd', colorDark: '#6fb8ea',
  name: { en: 'Meerut Metro', hi: 'मेरठ मेट्रो', ur: 'میرٹھ میٹرو' },
  stations: LINE1, headway: { peak: 8, offPeak: 12 }, service: { first: '06:06', last: '22:06' },
  timetable: {
    source: 'NCRTC station timings (namobharat.ncrtc.in); interval observed / launch news', asOf: '2026-10',
    estimated: true,
    weekday: {'first': {'up': '06:11', 'down': '06:06'}, 'last': {'up': '22:03', 'down': '22:06'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 12}, {'from': '08:00', 'to': '11:00', 'every': 8}, {'from': '11:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '20:00', 'every': 8}, {'from': '20:00', 'to': '22:10', 'every': 10}]},
  },
  sections: [
    { from: 'modipuram', to: 'modipuram_depot', status: 'construction', opens: '2026-Q4' },
  ],
};

export const meerut: City = {
  id: 'meerut',
  name: { en: 'Meerut', hi: 'मेरठ', ur: 'میرٹھ' },
  agency: 'NCRTC',
  languages: ['hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'NCRTC / Wikipedia (Meerut Metro) — station order, 22 Feb 2026 opening',
    'News reports Feb 2026 (Republic World, Outlook Traveller) and NCRTC fare list — fares, hours',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 800,
  mapH: 1000,
  lines: [
    MEERUT_METRO,
    {
      // NCRTC's Namo Bharat from Delhi: in Meerut it shares the metro's track and stops at four of its
      // stations; 06:00–22:00 (Sundays from 08:00), about every 10 minutes at peak and 15 otherwise
      id: 'rrts', ...RRTS_STYLE, style: 'rail',
      stations: NB_STOPS, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:00' },
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: { ...meerutTracks, ...nbTracks },
  segments: geoSegments({ stations: stationMap }, [LINE1, NB_STOPS]).map((sg) => {
    // the Namo Bharat's running times from NCRTC's GTFS
    const k = [sg.from, sg.to].sort().join('|');
    return RRTS_RUN[k] && NB_STOPS.includes(sg.from) && NB_STOPS.includes(sg.to) ? { ...sg, ...RRTS_RUN[k] } : sg;
  }),
  // the metro and the Namo Bharat stop at the same stations, on their own platforms; one NCRTC ticket covers both
  transfers: NB_STOPS.flatMap((st) => [
    { station: st, from: 'line1', to: 'rrts', time: 3, mark: 'same' as const, note: { en: 'Namo Bharat platforms in the same station; same ticket', hi: 'उसी स्टेशन में नमो भारत प्लेटफ़ॉर्म; वही टिकट' } },
    { station: st, from: 'rrts', to: 'line1', time: 3, mark: 'same' as const, note: { en: 'Metro platforms in the same station; same ticket', hi: 'उसी स्टेशन में मेट्रो प्लेटफ़ॉर्म; वही टिकट' } },
  ]),
  // NCRTC publishes an origin–destination fare matrix (₹20–₹60, distance based). These
  // km slabs reproduce it from the estimated distances (e.g. Meerut South→Rithani ₹20,
  // →Meerut Central ₹30, →Begumpul ₹40, →Meerut North ₹50, →Modipuram ₹60).
  // NCMC / app QR tickets: 10% off (Namo Bharat policy; unverified for metro-only trips).
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 6.5, fare: 20 }, { upTo: 11.5, fare: 30 }, { upTo: 15, fare: 40 },
      { upTo: 22, fare: 50 }, { upTo: 999, fare: 60 },
    ],
    // No flat card discount found (NCRTC gives 20% on return tickets and app one-tap booking).
    cardDiscount: 0,
    // Official fare for every station pair, from NCRTC's journey-fare API (Standard class): one NCRTC ticket for the
    // metro and the Namo Bharat, changing at the interchange (scripts/ncrtc_fares.py)
    pairs: NCRTC_PAIRS,
  },
  geoFeatures: meerutWater,
  landmarks: [
    { icon: 'augharnath', name: { en: 'Augharnath Temple', hi: 'औघड़नाथ मंदिर', ur: 'اوگھڑ ناتھ مندر' }, geo: [28.9968, 77.6911] },
  ],
  // One line: diagonal SW→NE from Meerut South into the city, then due north.
  // The Namo Bharat beside it on the east, a little apart, through its own points at its four stops.
  layout: {
    grid: 24,
    nodes: { meerut_south: [2, 26], meerut_central: [10, 16], modipuram: [10, 16 - (6 * 16) / 7], modipuram_depot: [10, 0] },
    runs: { 'meerut_south>meerut_central': 'diag', 'rrts:meerut_south>modipuram': [[10.45, 18.19]] },
    lineNodes: {
      'rrts:meerut_south': [2.32, 26.32], 'rrts:shatabdi_nagar': [7.97, 20.67],
      'rrts:begumpul': [10.45, 16 - (2 * 16) / 7], 'rrts:modipuram': [10.45, 16 - (6 * 16) / 7],
    },
  },
};

export default meerut;
