import type { LineDef, StationDef, TransferDef } from '../core/types';
import { geoSegments } from '../core/network';
import { MRTS_RUN, MRTS_SCHEDULE, MRTS_TRIPS } from '../cities/chennai.mrts';
import { chennaiWater } from '../cities/chennai.water';
import { BOTH, JOIN, RAIL_FILL, railCity, type LineStyle } from './common';
import * as data from './chennai.data';

const W = { color: '#b0651c', colorDark: '#e08f45' }, N = { color: '#17808c', colorDark: '#3fb4c0' };
const styles: Record<string, LineStyle> = {
  south: { short: 'S', color: '#1e5b3b', colorDark: '#4fae7b', headway: { peak: 8, offPeak: 15 },
    name: { en: 'South Line (Beach–Chengalpattu)', ta: 'தெற்கு வழித்தடம் (கடற்கரை–செங்கல்பட்டு)', hi: 'साउथ लाइन (बीच–चेंगलपट्टु)' } },
  west: { short: 'W', ...W, headway: { peak: 10, offPeak: 20 },
    name: { en: 'West Line (Central–Arakkonam–Tiruttani)', ta: 'மேற்கு வழித்தடம் (சென்ட்ரல்–அரக்கோணம்–திருத்தணி)', hi: 'वेस्ट लाइन (सेंट्रल–अरक्कोणम–तिरुत्तणि)' } },
  north: { short: 'N', ...N, headway: { peak: 15, offPeak: 30 },
    name: { en: 'North Line (Central–Gummidipoondi–Sullurpeta)', ta: 'வடக்கு வழித்தடம் (சென்ட்ரல்–கும்மிடிப்பூண்டி–சூளூர்பேட்டை)', hi: 'नॉर्थ लाइन (सेंट्रल–गुम्मिडिपूंडी–सूल्लूरपेटा)' } },
  sw: { short: 'SW', color: '#8b4c7e', colorDark: '#c27fb3', headway: { peak: 60, offPeak: 120 },
    name: { en: 'South West Line (Chengalpattu–Kanchipuram–Arakkonam)', ta: 'தென்மேற்கு வழித்தடம் (செங்கல்பட்டு–காஞ்சிபுரம்–அரக்கோணம்)', hi: 'साउथ वेस्ट लाइन (चेंगलपट्टु–कांचीपुरम–अरक्कोणम)' } },
  beach_west: { short: 'W', ...W, headway: { peak: 20, offPeak: 40 }, extendsLine: 'west',
    name: { en: 'West Line (from Chennai Beach)', ta: 'மேற்கு வழித்தடம் (கடற்கரையிலிருந்து)', hi: 'वेस्ट लाइन (चेन्नई बीच से)' } },
  beach_north: { short: 'N', ...N, headway: { peak: 30, offPeak: 60 }, extendsLine: 'north',
    name: { en: 'North Line (from Chennai Beach)', ta: 'வடக்கு வழித்தடம் (கடற்கரையிலிருந்து)', hi: 'नॉर्थ लाइन (चेन्नई बीच से)' } },
  vjm_kok: { short: 'N', ...N, headway: { peak: 240, offPeak: 240 }, extendsLine: 'north',
    name: { en: 'West–North link (Vyasarpadi Jeeva–Korukkupet)', ta: 'மேற்கு–வடக்கு இணைப்பு (வியாசர்பாடி ஜீவா–கொருக்குப்பேட்டை)', hi: 'वेस्ट–नॉर्थ लिंक (व्यासरपाडी जीवा–कोरुक्कुपेट)' } },
};

// MRTS: Beach–Velachery–St. Thomas Mount (timetable: scripts/mrts_gtfs.py). Adambakkam opens in 2027.
const MRTS = ['chennai_beach', 'chennai_fort', 'central', 'chintadripet', 'chepauk', 'thiruvallikeni', 'lighthouse', 'mundakakanni_amman_koil', 'thirumayilai', 'mandaveli', 'greenways_road_mrts', 'kotturpuram', 'kasturba_nagar', 'indira_nagar', 'thiruvanmiyur', 'taramani_mrts', 'perungudi_mrts', 'velachery', 'puzhuthivakkam', 'adambakkam', 'st_thomas_mount'];
const mrts: LineDef = {
  id: 'mrts', short: 'M', color: '#8b9097', colorDark: '#9aa1a9', style: 'rail', railFill: RAIL_FILL,
  name: { en: 'MRTS (Beach–St. Thomas Mount)', ta: 'பறக்கும் ரயில் (கடற்கரை–பரங்கிமலை)', hi: 'एमआरटीएस (बीच–सेंट थॉमस माउंट)' },
  stations: MRTS, headway: { peak: 20, offPeak: 30 }, service: { first: '05:00', last: '23:10' },
  timetable: { source: 'Southern Railway timetable from 1 Nov 2026', asOf: '2026-11-01', weekday: MRTS_SCHEDULE },
  trips: MRTS_TRIPS,
};
const adambakkam: StationDef = { id: 'adambakkam', name: { en: 'Adambakkam', ta: 'ஆதம்பாக்கம்', hi: 'आदमबक्कम' }, geo: [12.98238, 80.19689], lines: [], opens: '2027-09' };
const SAME = { en: 'Same railway station — change platforms', ta: 'அதே ரயில் நிலையம் — நடைமேடை மாறவும்', hi: 'वही रेलवे स्टेशन — प्लेटफ़ॉर्म बदलें' };
const PARK = { en: 'Chennai Central suburban to Chennai Park: separate station, subway under Poonamallee High Road', ta: 'சென்ட்ரல் புறநகர் முதல் பார்க் வரை: தனி நிலையம், சுரங்க நடைபாதை', hi: 'सेंट्रल उपनगरीय से चेन्नई पार्क: अलग स्टेशन, सबवे' };
const PTOWN = { en: 'Park Town MRTS: separate station, street-level walk', ta: 'பார்க் டவுன்: தனி நிலையம், தெரு வழி நடை', hi: 'पार्क टाउन: अलग स्टेशन, सड़क से पैदल' };
const transfers: TransferDef[] = [
  ...JOIN('vyasarpadi_jeeva', 'beach_west', 'west'), ...JOIN('korukkupet', 'beach_north', 'north'),
  ...JOIN('vyasarpadi_jeeva', 'vjm_kok', 'west'), ...JOIN('korukkupet', 'vjm_kok', 'north'),
  ...BOTH('chennai_beach', 'south', 'beach_west', 3, SAME), ...BOTH('chennai_beach', 'south', 'beach_north', 3, SAME), ...BOTH('chennai_beach', 'beach_west', 'beach_north', 3, SAME),
  ...BOTH('washermenpet', 'beach_west', 'beach_north', 2), ...BOTH('basin_bridge', 'west', 'north', 3, SAME), ...BOTH('central', 'west', 'north', 3, SAME),
  ...BOTH('central', 'west', 'south', 9, PARK, 'down-up'), ...BOTH('central', 'north', 'south', 9, PARK, 'down-up'),
  ...BOTH('chengalpattu_rly', 'south', 'sw', 4, SAME), ...BOTH('arakkonam', 'sw', 'west', 4, SAME),
  ...BOTH('chennai_beach', 'mrts', 'south', 4, SAME), ...BOTH('chennai_beach', 'mrts', 'beach_west', 4, SAME), ...BOTH('chennai_beach', 'mrts', 'beach_north', 4, SAME),
  ...BOTH('chennai_fort', 'mrts', 'south', 4, SAME), ...BOTH('central', 'mrts', 'south', 6, PTOWN, 'down-up'),
  ...BOTH('central', 'mrts', 'west', 8, PTOWN, 'down-up'), ...BOTH('central', 'mrts', 'north', 8, PTOWN, 'down-up'),
  ...BOTH('st_thomas_mount', 'mrts', 'south', 5, { en: 'MRTS one level above the suburban platforms', ta: 'பறக்கும் ரயில், புறநகர் நடைமேடைகளுக்கு ஒரு தளம் மேலே', hi: 'एमआरटीएस उपनगरीय प्लेटफ़ॉर्म से एक स्तर ऊपर' }),
];

const stationsForSegments = Object.fromEntries([...data.SUBURBAN_STATIONS, adambakkam].map((s) => [s.id, s as StationDef]));
const extraSegments = geoSegments({ stations: stationsForSegments }, [MRTS]).map((sg) => {
  const t = { ...MRTS_RUN, 'adambakkam|puzhuthivakkam': 5, 'adambakkam|st_thomas_mount': 4 }[[sg.from, sg.to].sort().join('|')];
  return t ? { ...sg, time: t } : sg;
});

export default railCity({
  id: 'chennai', name: { en: 'Chennai', ta: 'சென்னை', hi: 'चेन்னई' }, agency: 'Southern Railway', languages: ['ta'], data, styles,
  sources: ['Every line and the MRTS: Southern Railway revised timetable from 1 Nov 2026 (press release PUB/MAS/2026/10/29), stops from the national Indian Railways GTFS', 'Tracks: CUMTA Chennai One suburban GTFS (Reclaim Chennai extract), Feb 2026', 'Tiruttani and Sullurpeta ends: RailRadar running times', '© OpenStreetMap contributors (ODbL)'],
  extraLines: [mrts], extraStations: [adambakkam], extraSegments, transfers, geoFeatures: chennaiWater,
  landmarks: [
    { icon: 'chennai-central', name: { en: 'Chennai Central', ta: 'சென்னை சென்ட்ரல்' }, geo: [13.0827, 80.2757] },
    { icon: 'chennai-lighthouse', name: { en: 'Lighthouse', ta: 'கலங்கரை விளக்கம்' }, geo: [13.0397, 80.2793] },
    { icon: 'kapaleeshwarar', name: { en: 'Kapaleeshwarar Temple', ta: 'கபாலீசுவரர் கோயில்' }, geo: [13.0339, 80.2696] },
    { icon: 'valluvar-kottam', name: { en: 'Valluvar Kottam', ta: 'வள்ளுவர் கோட்டம்' }, geo: [13.05, 80.241] },
  ],
  layout: {
    grid: 24,
    // The West Line due west from Basin Bridge to Arakkonam, up to Tiruttani; the North Line up the
    // coast to Ennore, one diagonal to Gummidipoondi, north to Sullurpeta; the South Line down to
    // Chengalpattu; the South West Line closes the ring through Kanchipuram; the MRTS down the coast.
    nodes: {
      chennai_beach: [43, 5], central: [39, 7], chetpet: [33, 8], kodambakkam: [29.8, 14.8], st_thomas_mount: [27, 24], airport: [24, 25],
      washermenpet: [42, 3.4], basin_bridge: [38, 3], vyasarpadi_jeeva: [36, 0], korukkupet: [40, 0],
      perambur: [32, -1.75], villivakkam: [22, -1.75], arakkonam: [-27, -1.75], tiruttani: [-29, -5],
      wimco_nagar: [42, -7.5], ennore: [43.5, -11], gummidipoondi: [34, -20.5], sullurpeta: [34, -28.5],
      tambaram_rly: [22, 32], chengalpattu_rly: [22, 45], kanchipuram: [-27, 33],
      lighthouse: [40, 15], thirumayilai: [37, 17], indira_nagar: [37, 22], thiruvanmiyur: [37, 23], adambakkam: [27, 26],
    },
    runs: {
      'chennai_beach>central': [[43, 7]],
      'south:kodambakkam>st_thomas_mount': 'ortho',
      'beach_west:washermenpet>vyasarpadi_jeeva': 'ortho',
      'west:basin_bridge>vyasarpadi_jeeva': 'ortho',
      'north:korukkupet>wimco_nagar': 'ortho',
      'mrts:central>lighthouse': [[40, 8]],
      'mrts:lighthouse>thirumayilai': [[40, 17]],
      'mrts:thirumayilai>indira_nagar': [[38, 18], [38, 21]],
      'mrts:thiruvanmiyur>adambakkam': [[33, 23], [30, 26]],
    },
  },
});
