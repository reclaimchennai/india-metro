import type { L10n, LineDef, StationDef, TransferDef } from '../core/types';
import { mumbaiWater } from '../cities/mumbai.water';
import metro from '../cities/mumbai';
import { mumbaiMonoTracks } from '../cities/mumbai.mono.tracks';
import { BOTH, JOIN, railCity, renameTracks, type LineStyle } from './common';
import * as data from './mumbai.data';

const CR = { short: 'CR', color: '#24589f', colorDark: '#6b9be0' }, HB = { short: 'HB', color: '#86509a', colorDark: '#c08bd4' };
const TH = { short: 'TH', color: '#c98a00', colorDark: '#e8b13a' }, UR = { short: 'UR', color: '#16857a', colorDark: '#45bcb0' };
const styles: Record<string, LineStyle> = {
  wr: { short: 'WR', color: '#b8432c', colorDark: '#e57a60', headway: { peak: 3, offPeak: 6 },
    name: { en: 'Western Line (Churchgate–Virar–Dahanu Road)', mr: 'पश्चिम रेल्वे (चर्चगेट–विरार–डहाणू रोड)', hi: 'पश्चिम रेलवे (चर्चगेट–विरार–डहाणू रोड)' } },
  cr: { ...CR, headway: { peak: 4, offPeak: 8 }, name: { en: 'Central Line (CSMT–Kalyan–Kasara)', mr: 'मध्य रेल्वे (सीएसएमटी–कल्याण–कसारा)', hi: 'मध्य रेलवे (सीएसएमटी–कल्याण–कसारा)' } },
  cr_khopoli: { ...CR, headway: { peak: 15, offPeak: 30 }, extendsLine: 'cr', name: { en: 'Central Line (Kalyan–Karjat–Khopoli)', mr: 'मध्य रेल्वे (कल्याण–कर्जत–खोपोली)', hi: 'मध्य रेलवे (कल्याण–कर्जत–खोपोली)' } },
  hb: { ...HB, headway: { peak: 6, offPeak: 12 }, name: { en: 'Harbour Line (CSMT–Vashi–Panvel)', mr: 'हार्बर मार्ग (सीएसएमटी–वाशी–पनवेल)', hi: 'हार्बर लाइन (सीएसएमटी–वाशी–पनवेल)' } },
  hb_goregaon: { ...HB, headway: { peak: 12, offPeak: 20 }, extendsLine: 'hb', name: { en: 'Harbour Line (Wadala Road–Andheri–Goregaon)', mr: 'हार्बर मार्ग (वडाळा रोड–अंधेरी–गोरेगाव)', hi: 'हार्बर लाइन (वडाला रोड–अंधेरी–गोरेगांव)' } },
  th: { ...TH, headway: { peak: 10, offPeak: 20 }, name: { en: 'Trans-Harbour Line (Thane–Nerul–Panvel)', mr: 'ट्रान्स-हार्बर मार्ग (ठाणे–नेरूळ–पनवेल)', hi: 'ट्रांस-हार्बर लाइन (ठाणे–नेरुल–पनवेल)' } },
  th_vashi: { ...TH, headway: { peak: 15, offPeak: 30 }, extendsLine: 'th', name: { en: 'Trans-Harbour Line (Turbhe–Vashi)', mr: 'ट्रान्स-हार्बर मार्ग (तुर्भे–वाशी)', hi: 'ट्रांस-हार्बर लाइन (तुर्भे–वाशी)' } },
  uran: { ...UR, headway: { peak: 40, offPeak: 60 }, name: { en: 'Uran Line (Nerul–Uran)', mr: 'उरण मार्ग (नेरूळ–उरण)', hi: 'उरण लाइन (नेरुल–उरण)' } },
  uran_belapur: { ...UR, headway: { peak: 40, offPeak: 60 }, extendsLine: 'uran', name: { en: 'Uran Line (Belapur CBD–Targhar)', mr: 'उरण मार्ग (बेलापूर–तरघर)', hi: 'उरण लाइन (बेलापुर–तरघर)' } },
};
// The monorail, from the metro map's data. It meets the railway at four stations: a walk at each.
const MONO_AT: Record<string, string> = { chembur_monorail: 'chembur', gtb_nagar: 'gtb_nagar', lower_parel: 'lower_parel', sant_gadge_maharaj_chowk: 'mahalaxmi' };
const mono = (id: string) => MONO_AT[id] ?? `mono_${id}`;
const monoLine = metro.lines.find((l) => l.id === 'mono')!;
const monoLineHere: LineDef = {
  ...monoLine, stations: monoLine.stations.map(mono),
  sections: monoLine.sections?.map((x) => ({ ...x, from: mono(x.from), to: mono(x.to) })),
};
const monoStations: StationDef[] = monoLine.stations.filter((id) => !MONO_AT[id]).map((id) => ({ ...metro.stations[id], id: mono(id), lines: [] }));
const monoSegments = monoLine.stations.slice(1).map((b, i) => {
  const a = monoLine.stations[i], sg = metro.segments.find((x) => (x.from === a && x.to === b) || (x.from === b && x.to === a))!;
  return { ...sg, from: mono(a), to: mono(b) };
});
const MONO_WALK: L10n = { en: 'Walk to the monorail station', mr: 'मोनोरेल स्थानकापर्यंत पायी', hi: 'मोनोरेल स्टेशन तक पैदल' };

const transfers: TransferDef[] = [
  ...BOTH('chembur', 'hb', 'mono', 8, MONO_WALK, 'walk'), ...BOTH('gtb_nagar', 'hb', 'mono', 8, MONO_WALK, 'walk'),
  ...BOTH('lower_parel', 'wr', 'mono', 8, MONO_WALK, 'walk'), ...BOTH('mahalaxmi', 'wr', 'mono', 8, MONO_WALK, 'walk'),
  ...BOTH('dadar', 'wr', 'cr', 6, { en: 'Western and Central Railway platforms — across the footbridge', mr: 'पश्चिम व मध्य रेल्वे फलाट — पादचारी पुलावरून', hi: 'पश्चिम और मध्य रेलवे प्लेटफ़ॉर्म — फुटओवर ब्रिज से' }),
  ...BOTH('csmt', 'cr', 'hb', 4), ...BOTH('kurla', 'cr', 'hb', 5), ...BOTH('thane', 'cr', 'th', 4),
  ...['mahim', 'bandra', 'andheri', 'goregaon'].flatMap((id) => BOTH(id, 'wr', 'hb_goregaon', 3)),
  ...JOIN('wadala_road', 'hb', 'hb_goregaon'), ...JOIN('kalyan', 'cr', 'cr_khopoli'), ...JOIN('turbhe', 'th', 'th_vashi'), ...JOIN('targhar', 'uran', 'uran_belapur'),
];

export default railCity({
  id: 'mumbai', name: { en: 'Mumbai', mr: 'मुंबई', hi: 'मुंबई' }, agency: 'Western and Central Railway', languages: ['mr', 'hi'], data, styles, transfers,
  extraLines: [monoLineHere], extraStations: monoStations, extraSegments: monoSegments, extraTracks: renameTracks(mumbaiMonoTracks, mono),
  sources: ['Western and Central Railway public time tables, via TracksideTransport (github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS, ODbL): WR Sep 2026, Harbour May 2026, CR main line Oct 2024, Trans-Harbour Jan 2024, Port line Dec 2025', '© OpenStreetMap contributors (ODbL) — names and track'],
  geoFeatures: mumbaiWater,
  landmarks: [
    { icon: 'csmt', name: { en: 'Chhatrapati Shivaji Maharaj Terminus', mr: 'छत्रपती शिवाजी महाराज टर्मिनस', hi: 'छत्रपति शिवाजी महाराज टर्मिनस' }, geo: [18.9398, 72.8355] },
    { icon: 'gateway-of-india', name: { en: 'Gateway of India', mr: 'गेटवे ऑफ इंडिया', hi: 'गेटवे ऑफ़ इंडिया' }, geo: [18.922, 72.8347] },
    { icon: 'sea-link', name: { en: 'Bandra–Worli Sea Link', mr: 'वांद्रे–वरळी सागरी सेतू', hi: 'बांद्रा–वर्ली सी लिंक' }, geo: [19.038, 72.8172], span: [[19.0466, 72.8203], [19.0145, 72.8164]] },
  ],
  layout: {
    grid: 24,
    // North at top. The Western Railway up the coast, the Central from CSMT through Dadar and Kurla to
    // Thane, east to Kalyan and its fork to Kasara and Khopoli; the Harbour Line to Wadala Road, Kurla
    // and over the creek to Navi Mumbai, where the Trans-Harbour and Uran lines join it.
    nodes: {
      churchgate: [5, 78], marine_lines: [5, 72], mahalaxmi: [5, 64], csmt: [8, 75], masjid: [8, 72], sandhurst_road: [8, 69], dadar: [5, 52],
      wadala_road: [11.5, 53], chembur: [19, 47], kurla: [15, 45], mahim: [3.5, 47.5], kings_circle: [7, 47.5], bandra: [3.5, 44], mankhurd: [23, 47],
      andheri: [3.5, 34], jogeshwari: [3.5, 30], goregaon: [3.5, 25], virar: [3.5, 4], dahanu_road: [3.5, -12], ghatkopar: [19, 41], vikhroli: [21, 35], thane: [21, 22],
      kalyan: [31, 22], kasara: [38, 6], khopoli: [45, 62], turbhe: [28, 37], vashi: [26.5, 47], sanpada: [28.5, 47], juinagar: [30.5, 47],
      // the monorail: south from Chembur, west to GTB Nagar, round Wadala Road and south-west to Lower Parel
      gtb_nagar: [13.7, 50.8], lower_parel: [5, 60],
      nerul: [32.5, 49], seawoods_darave: [32.5, 52], cbd_belapur: [34, 54.5], panvel: [38.5, 61], targhar: [32.5, 57.5], uran: [26, 72],
    },
    runs: {
      'mono:chembur>gtb_nagar': [[19, 50.8]],
      'mono:gtb_nagar>lower_parel': [[13.7, 53], [6.7, 60]],
      'mahalaxmi>lower_parel': 'ortho',
      'lower_parel>dadar': 'ortho',
      'csmt>sandhurst_road': 'ortho',
      'hb:sandhurst_road>wadala_road': 'diag',
      'cr:sandhurst_road>dadar': [[8, 55]],
      'hb_goregaon:wadala_road>kings_circle': [[11.5, 51.5], [7.5, 47.5]],
      'thane>turbhe': 'diag',
      'kalyan>khopoli': 'diag',
      'kalyan>kasara': 'diag',
    },
  },
});
