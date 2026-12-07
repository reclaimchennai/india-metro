import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { suratWater } from './surat.water';

/**
 * Surat Metro (GMRC, Gujarat Metro Rail Corporation), as of Oct 2026.
 * NOTHING IS OPEN YET. Phase 1 is under construction:
 *  - Red Line (Line 1) Sarthana–Dream City, 20 stations, 6 underground
 *    (Kapodra–Gandhi Baug). The elevated Dream City–Althan Tenament stretch
 *    (8.5 km, 7 stations) has been on trial runs since Apr 2026 and is
 *    expected to open around Diwali / by end-Nov 2026 (DeshGujarat, 30 Aug
 *    2026; no fixed date). Rest of the line: Dec 2027.
 *  - Green Line (Line 2) Bhesan–Saroli, 18 stations, all elevated. Trial runs
 *    on Bhesan–Adajan since May 2026; whole line Dec 2027.
 * Station order: GMRC / Wikipedia "List of Surat Metro stations" + OSM route
 * relations. Coordinates: © OpenStreetMap contributors (ODbL); construction
 * nodes for Sarthana, Gandhi Baug (OSM "Chowk Bazar"), Aquarium, Udhna
 * Darwaja, Kamela Darwaja and Model Town. Times estimated from geometry.
 */

const S = (
  id: string, en: string, gu: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, gu, hi }, geo: [lat, lon], lines, ...extra });

const RED = [
  'sarthana', 'nature_park', 'varachha_chopati_garden', 'swaminarayan_mandir_kalakunj',
  'kapodra', 'labheshwar_chowk', 'central_warehouse', 'surat_railway_station',
  'maskati_hospital', 'gandhi_baug', 'kadarsha_ni_nal', 'majura_gate', 'rupali_canal',
  'althan_tenament', 'althan_gam', 'vip_road', 'women_iti', 'bhimrad', 'convention_center',
  'dream_city',
];
const GREEN = [
  'bhesan', 'botanical_garden', 'ugat_varigruh', 'palanpur_road', 'lp_savani_school',
  'performing_art_centre', 'adajan_gam', 'aquarium', 'badri_narayan_temple', 'athwa_chopati',
  'majura_gate', 'udhna_darwaja', 'kamela_darwaja', 'anjana_farm', 'model_town', 'magob',
  'bharat_cancer_hospital', 'saroli',
];

const UG = { depth: 'underground' as const };

const stations: StationDef[] = [
  // ── Red (Line 1) ──
  S('sarthana', 'Sarthana', 'સરથાણા', 'सरथाणा', 21.23159, 72.90312, ['red'], { alias: ['Sarthana Nature Park'] }),
  S('nature_park', 'Nature Park', 'નેચર પાર્ક', 'नेचर पार्क', 21.22689, 72.89423, ['red']),
  S('varachha_chopati_garden', 'Varachha Chopati Garden', 'વરાછા ચોપાટી ગાર્ડન', 'वराछा चौपाटी गार्डन', 21.22345, 72.88672, ['red']),
  S('swaminarayan_mandir_kalakunj', 'Shri Swaminarayan Mandir Kalakunj', 'શ્રી સ્વામિનારાયણ મંદિર કલાકુંજ', 'श्री स्वामिनारायण मंदिर कलाकुंज', 21.21957, 72.87688, ['red'], { alias: ['Kalakunj'] }),
  S('kapodra', 'Kapodra', 'કાપોદ્રા', 'कापोद्रा', 21.21646, 72.86755, ['red'], UG),
  S('labheshwar_chowk', 'Labheshwar Chowk', 'લાભેશ્વર ચોક', 'लाभेश्वर चौक', 21.20948, 72.85494, ['red'], UG),
  S('central_warehouse', 'Central Warehouse', 'સેન્ટ્રલ વેરહાઉસ', 'सेंट्रल वेयरहाउस', 21.20597, 72.84822, ['red'], UG),
  S('surat_railway_station', 'Surat Railway Station', 'સુરત રેલ્વે સ્ટેશન', 'सूरत रेलवे स्टेशन', 21.20388, 72.84168, ['red'], { ...UG, connects: ['train', 'bus'] }),
  S('maskati_hospital', 'Maskati Hospital', 'મસ્કતી હોસ્પિટલ', 'मस्कती अस्पताल', 21.19807, 72.8335, ['red'], UG),
  S('gandhi_baug', 'Gandhi Baug', 'ગાંધીબાગ', 'गांधी बाग', 21.19572, 72.8192, ['red'], { ...UG, alias: ['Chowk Bazar', 'Chowk Bazaar'] }),
  S('kadarsha_ni_nal', 'Kadarsha Ni Nal', 'કાદરશા ની નાળ', 'कादरशा नी नाल', 21.18704, 72.81934, ['red']),
  S('majura_gate', 'Majura Gate', 'મજુરા ગેટ', 'मजुरा गेट', 21.18096, 72.81839, ['red', 'green']),
  S('rupali_canal', 'Rupali Canal', 'રૂપાલી કેનાલ', 'रूपाली कैनाल', 21.17087, 72.81585, ['red']),
  S('althan_tenament', 'Althan Tenament', 'અલથાણ ટેનામેન્ટ', 'अलथाण टेनामेंट', 21.16195, 72.81169, ['red'], { alias: ['Althan Tenement'] }),
  S('althan_gam', 'Althan Gam', 'અલથાણ ગામ', 'अलथाण गाम', 21.1526, 72.80794, ['red']),
  S('vip_road', 'VIP Road', 'વી.આઈ.પી રોડ', 'वीआईपी रोड', 21.1452, 72.80505, ['red']),
  S('women_iti', 'Women ITI', 'વુમન આઈ.ટી.આઈ', 'वुमन आईटीआई', 21.13598, 72.80088, ['red'], { alias: ['Surat Women ITI'] }),
  S('bhimrad', 'Bhimrad', 'ભીમરાડ', 'भीमराड', 21.12874, 72.79818, ['red']),
  S('convention_center', 'Convention Center', 'કન્વેન્શન સેન્ટર', 'कन्वेंशन सेंटर', 21.12206, 72.79936, ['red']),
  S('dream_city', 'DREAM City', 'ડ્રીમ સિટી', 'ड्रीम सिटी', 21.11117, 72.79793, ['red'], { alias: ['Diamond Research and Mercantile City'] }),

  // ── Green (Line 2) ──
  S('bhesan', 'Bhesan', 'ભેસાણ', 'भेसाण', 21.21972, 72.76901, ['green'], { alias: ['Bheshan', 'Bhesan Depot'] }),
  S('botanical_garden', 'Botanical Garden', 'બોટનિકલ ગાર્ડન', 'बोटैनिकल गार्डन', 21.22144, 72.77694, ['green']),
  S('ugat_varigruh', 'Ugat Varigruh', 'ઉગત વરિગૃહ', 'उगत वारिगृह', 21.21851, 72.78118, ['green'], { alias: ['Ugat Vaarigruh'] }),
  S('palanpur_road', 'Palanpur Road', 'પાલનપુર રોડ', 'पालनपुर रोड', 21.20874, 72.78259, ['green']),
  S('lp_savani_school', 'LP Savani School', 'એલ.પી.સવાણી સ્કૂલ', 'एलपी सवाणी स्कूल', 21.19969, 72.78284, ['green']),
  S('performing_art_centre', 'Performing Art Centre', 'પર્ફોર્મિંગ આર્ટ સેન્ટર', 'परफॉर्मिंग आर्ट सेंटर', 21.19532, 72.7858, ['green']),
  S('adajan_gam', 'Adajan Gam', 'અડાજણ ગામ', 'अडाजण गाम', 21.19011, 72.78903, ['green']),
  S('aquarium', 'Jagdishchandra Bose Aquarium', 'જગદીશચંદ્ર બોસ એક્વેરિયમ', 'जगदीशचंद्र बोस एक्वेरियम', 21.18613, 72.79251, ['green'], { alias: ['Aquarium'] }),
  S('badri_narayan_temple', 'Badri Narayan Temple', 'બદ્રી નારાયણ ટેમ્પલ', 'बद्री नारायण मंदिर', 21.18758, 72.80061, ['green']),
  S('athwa_chopati', 'Athwa Chopati', 'અઠવા ચોપાટી', 'अठवा चौपाटी', 21.1847, 72.80797, ['green']),
  S('udhna_darwaja', 'Udhna Darwaja', 'ઉધના દરવાજા', 'उधना दरवाजा', 21.18381, 72.83225, ['green']),
  S('kamela_darwaja', 'Kamela Darwaja', 'કમેલા દરવાજા', 'कमेला दरवाजा', 21.18702, 72.83909, ['green']),
  S('anjana_farm', 'Anjana Farm', 'અંજના ફાર્મ', 'अंजना फार्म', 21.18523, 72.8493, ['green']),
  S('model_town', 'Model Town', 'મોડલ ટાઉન', 'मॉडल टाउन', 21.18793, 72.85896, ['green']),
  S('magob', 'Magob', 'મગોબ', 'मगोब', 21.1902, 72.86858, ['green']),
  S('bharat_cancer_hospital', 'Bharat Cancer Hospital', 'ભારત કેન્સર હોસ્પિટલ', 'भारत कैंसर अस्पताल', 21.1897, 72.87965, ['green']),
  S('saroli', 'Saroli', 'સારોલી', 'सारोली', 21.18902, 72.89298, ['green']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const surat: City = {
  id: 'surat',
  name: { en: 'Surat', gu: 'સુરત', hi: 'सूरत' },
  agency: 'GMRC',
  languages: ['gu', 'hi'],
  asOf: '2026-10-10',
  sources: [
    'GMRC / Wikipedia "List of Surat Metro stations" — station lists',
    'DeshGujarat 30 Aug 2026 — Dream City–Althan expected by end-Nov 2026; Wikipedia — rest Dec 2027',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 840,
  mapH: 780,
  lines: [
    {
      // Headway / hours not yet announced: estimates.
      id: 'red', short: '1', color: '#d7262e', colorDark: '#f0565d',
      name: { en: 'Red Line', gu: 'રેડ લાઇન', hi: 'रेड लाइन' },
      stations: RED, headway: { peak: 10, offPeak: 15 }, service: { first: '06:30', last: '22:00' },
      status: 'construction', opens: '2027-12',
      sections: [
        // Trial runs since Apr 2026; "around Diwali or by the end of November".
        { from: 'althan_tenament', to: 'dream_city', status: 'construction', opens: '2026-11' },
      ],
    },
    {
      id: 'green', short: '2', color: '#1f9a48', colorDark: '#40c06b',
      name: { en: 'Green Line', gu: 'ગ્રીન લાઇન', hi: 'ग्रीन लाइन' },
      stations: GREEN, headway: { peak: 10, offPeak: 15 }, service: { first: '06:30', last: '22:00' },
      status: 'construction', opens: '2027-12',
    },
  ],
  stations: stationMap,
  segments: geoSegments({ stations: stationMap }, [RED, GREEN]),
  transfers: [
    { station: 'majura_gate', from: 'red', to: 'green', time: 4 },
    { station: 'majura_gate', from: 'green', to: 'red', time: 4 },
  ],
  // Fares not yet announced — placeholder: GMRC's Ahmedabad distance slabs
  // (₹5 first 2.5 km … ₹25), smart card ≈ 10% off.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2.5, fare: 5 }, { upTo: 7.5, fare: 10 }, { upTo: 12.5, fare: 15 },
      { upTo: 17.5, fare: 20 }, { upTo: 999, fare: 25 },
    ],
    cardDiscount: 0.1,
  },
  geoFeatures: suratWater,
  landmarks: [
    { icon: 'surat-castle', name: { en: 'Surat Castle', gu: 'સુરતનો કિલ્લો', hi: 'सूरत क़िला' }, geo: [21.1963, 72.8177] },
  ],
  // Majura Gate at the centre: Red north-east to Sarthana via the underground
  // core (Surat Railway Station) and south to Dream City; Green down from
  // Bhesan to Adajan, then east through Majura Gate to Saroli.
  layout: {
    grid: 24,
    nodes: {
      majura_gate: [14, 16], sarthana: [31, 6], dream_city: [14, 30],
      bhesan: [4, 4], adajan_gam: [4, 16], saroli: [28, 16],
    },
    runs: { 'sarthana>majura_gate': 'ortho' },
  },
};

export default surat;
