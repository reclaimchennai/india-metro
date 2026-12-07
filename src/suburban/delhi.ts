import { delhiWater } from '../cities/delhi.water';
import { RRTS, RRTS_RUN, RRTS_STATIONS } from '../cities/delhi.rrts';
import { delhiRrtsTracks } from '../cities/delhi.rrts.tracks';
import { RRTS_FARES, RRTS_STYLE } from '../cities/namobharat';
import { BOTH, JOIN, RAIL_FARES, railCity, renameTracks, type LineStyle } from './common';
import * as data from './delhi.data';
import type { L10n, LineDef, StationDef } from '../core/types';

const STYLE: Record<string, [string, string, string, L10n]> = {
  ghaziabad: ['GZ', '#b8432c', '#e57a60', { en: 'Ghaziabad Line (Old Delhi–Shahdara–Ghaziabad)', hi: 'गाज़ियाबाद लाइन (पुरानी दिल्ली–शाहदरा–गाज़ियाबाद)' }],
  ghaziabad_anvr: ['GZ', '#b8432c', '#e57a60', { en: 'Ghaziabad Line (New Delhi–Anand Vihar–Sahibabad)', hi: 'गाज़ियाबाद लाइन (नई दिल्ली–आनंद विहार–साहिबाबाद)' }],
  ghaziabad_dli: ['GZ', '#b8432c', '#e57a60', { en: 'New Delhi–Old Delhi link', hi: 'नई दिल्ली–पुरानी दिल्ली लिंक' }],
  palwal: ['PL', '#24589f', '#6b9be0', { en: 'Palwal Line (Nizamuddin–Faridabad–Palwal–Mathura)', hi: 'पलवल लाइन (निज़ामुद्दीन–फ़रीदाबाद–पलवल–मथुरा)' }],
  panipat: ['PN', '#86509a', '#c08bd4', { en: 'Panipat Line (Old Delhi–Sonipat–Panipat)', hi: 'पानीपत लाइन (पुरानी दिल्ली–सोनीपत–पानीपत)' }],
  panipat_nd: ['PN', '#86509a', '#c08bd4', { en: 'Panipat Line (from New Delhi)', hi: 'पानीपत लाइन (नई दिल्ली से)' }],
  rohtak: ['RK', '#c98a00', '#e8b13a', { en: 'Rohtak Line (Old Delhi–Bahadurgarh–Rohtak)', hi: 'रोहतक लाइन (पुरानी दिल्ली–बहादुरगढ़–रोहतक)' }],
  rohtak_nd: ['RK', '#c98a00', '#e8b13a', { en: 'Rohtak Line (from New Delhi)', hi: 'रोहतक लाइन (नई दिल्ली से)' }],
  rewari: ['RW', '#16857a', '#45bcb0', { en: 'Rewari Line (Old Delhi–Gurugram–Rewari)', hi: 'रेवाड़ी लाइन (पुरानी दिल्ली–गुरुग्राम–रेवाड़ी)' }],
  shamli: ['SM', '#5c7a1f', '#9dbd52', { en: 'Shamli Line (Shahdara–Baraut–Shamli)', hi: 'शामली लाइन (शाहदरा–बड़ौत–शामली)' }],
  khurja: ['KJ', '#8b4c7e', '#c27fb3', { en: 'Khurja Line (Ghaziabad–Dadri–Khurja)', hi: 'खुर्जा लाइन (गाज़ियाबाद–दादरी–खुर्जा)' }],
  meerut: ['MT', '#a0522d', '#d9916a', { en: 'Meerut Line (Ghaziabad–Modinagar–Meerut City)', hi: 'मेरठ लाइन (गाज़ियाबाद–मोदीनगर–मेरठ सिटी)' }],
  hapur: ['HP', '#4a6fa5', '#86a8d6', { en: 'Hapur Line (Ghaziabad–Pilkhua–Hapur)', hi: 'हापुड़ लाइन (गाज़ियाबाद–पिलखुवा–हापुड़)' }],
  ring: ['R', '#6b7078', '#9aa1a9', { en: 'Ring Railway', hi: 'रिंग रेलवे' }],
  ring_north: ['R', '#6b7078', '#9aa1a9', { en: 'Ring Railway', hi: 'रिंग रेलवे' }],
  ring_east: ['R', '#6b7078', '#9aa1a9', { en: 'Ring Railway', hi: 'रिंग रेलवे' }],
};
const styles: Record<string, LineStyle> = Object.fromEntries(Object.entries(STYLE).map(([id, [short, color, colorDark, name]]) => [id, {
  short, color, colorDark, name, headway: { peak: 30, offPeak: 60 }, ...(data.LINE_META[id]?.parent ? { extendsLine: data.LINE_META[id].parent! } : {}),
  ...(id === 'ring_north' || id === 'ring_east' ? { drawOnly: true } : {}),
}]));

// The Namo Bharat, from the metro map's data: Sarai Kale Khan is at Hazrat Nizamuddin and Anand Vihar RRTS at
// Anand Vihar Terminal; its other stations are not the railway stations of the same names.
const NB_AT: Record<string, string> = { sarai_kale_khan: 'hazrat_nizamuddin', anand_vihar: 'anand_vihar' };
const nb = (id: string) => NB_AT[id] ?? `nb_${id}`;
const open = RRTS.slice(RRTS.indexOf('sarai_kale_khan'));
const nbName: Record<string, [string, string]> = { new_ashok_nagar: ['New Ashok Nagar', 'न्यू अशोक नगर'], shaheed_sthal: ['Ghaziabad (Namo Bharat)', 'ग़ाज़ियाबाद (नमो भारत)'] };
const railNames = new Set(data.SUBURBAN_STATIONS.map((x) => x.name.en));
const nbStations: StationDef[] = [
  ...Object.entries(nbName).map(([id, [en, hi]]) => ({ id: nb(id), name: { en, hi }, geo: id === 'shaheed_sthal' ? [28.6725, 77.4138] as [number, number] : [28.5887, 77.3004] as [number, number], lines: [] })),
  // named apart only where the railway has a station of the same name
  ...RRTS_STATIONS.map((r) => ({ id: nb(r.id), name: railNames.has(r.en) ? { en: `${r.en} (Namo Bharat)`, hi: `${r.hi} (नमो भारत)` } : { en: r.en, hi: r.hi }, geo: r.geo, lines: [] })),
];
const rrts: LineDef = {
  id: 'rrts', ...RRTS_STYLE, style: 'rail', stations: open.map(nb), headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:00' },
};
const nbSegments = open.slice(1).map((b, i) => {
  const a = open[i];
  return { from: nb(a), to: nb(b), ...RRTS_RUN[[a, b].sort().join('|')] };
});
const NB_WALK: L10n = { en: 'Walk to the Namo Bharat station; separate tickets', hi: 'नमो भारत स्टेशन तक पैदल; अलग टिकट' };

export default railCity({
  id: 'delhi', name: { en: 'Delhi NCR', hi: 'दिल्ली एनसीआर' }, agency: 'Northern Railway', languages: ['hi', 'pa', 'ur'], data, styles, mapW: 1400, mapH: 1400,
  sources: ['Indian Railways timetable: national GTFS by P. Radha Krishna (github.com/Neo2308/indianrailways-gtfs), Aug 2026', '© OpenStreetMap contributors (ODbL) — names and track'],
  transfers: [
    ...data.RAIL_JOINS.flatMap(([st, a, b]) => JOIN(st, a, b)),
    ...BOTH('hazrat_nizamuddin', 'palwal', 'rrts', 10, NB_WALK, 'walk'), ...BOTH('anand_vihar', 'ghaziabad_anvr', 'rrts', 8, NB_WALK, 'walk'),
  ],
  geoFeatures: delhiWater,
  extraLines: [rrts], extraStations: nbStations, extraSegments: nbSegments,
  extraTracks: renameTracks(delhiRrtsTracks, nb),
  fares: { ...RAIL_FARES, operators: [{ name: 'Namo Bharat (NCRTC)', lines: ['rrts'], fares: RRTS_FARES }] },
  landmarks: [
    { icon: 'red-fort', name: { en: 'Red Fort', hi: 'लाल क़िला' }, geo: [28.6562, 77.241] },
    { icon: 'india-gate', name: { en: 'India Gate', hi: 'इंडिया गेट' }, geo: [28.6129, 77.2295] },
    { icon: 'qutub-minar', name: { en: 'Qutub Minar', hi: 'क़ुतुब मीनार' }, geo: [28.5245, 77.1855] },
  ],
  layout: {
    grid: 24,
    nodes: {
      // Namo Bharat: from Nizamuddin to Anand Vihar, then north of the Ghaziabad lines and up beside the Meerut Line
      nb_new_ashok_nagar: [30.5, 33.5], anand_vihar: [29.8, 28.2], nb_sahibabad: [33, 24], nb_shaheed_sthal: [36, 24], nb_modipuram: [41.5, 10],
      kishanganj: [20.5, 27],
      daya_basti: [16, 27],
      delhi_shahdara: [31.5, 29],
      ghaziabad: [37, 29],
      hapur: [43.5, 25.5],
      hazrat_nizamuddin: [27.5, 36],
      khurja: [41, 44],
      mathura: [32.5, 56],
      meerut_city: [39.5, 16],
      new_delhi: [24, 29.5],
      old_delhi: [24.5, 25.5],
      panipat: [16, 6],
      patel_nagar: [14, 29],
      rewari: [5, 44],
      rohtak: [2, 20],
      sadar_bazar: [22.5, 27],
      sahibabad: [34.5, 26.5],
      shakur_basti: [14.5, 25.5],
      shamli: [25, 2],
      subzi_mandi: [20.5, 23.5],
      tilak_bridge: [26, 32],
    },
    // The Ring as an octagon round the city (Wikipedia's order); the Rohtak and Rewari lines run its
    // north side from Kishanganj to Daya Basti, the Palwal and Anand Vihar lines its east side
    runs: {
      'ring:hazrat_nizamuddin>patel_nagar': [[25.5, 38], [17, 38], [14, 35]],
      'old_delhi>kishanganj': [[22, 25.5]],
      'old_delhi>subzi_mandi': 'diag',
      'rrts:anand_vihar>nb_sahibabad': [[29.8, 24]],
      'rrts:nb_shaheed_sthal>nb_modipuram': [[41.5, 24]],
    },
  },
});
