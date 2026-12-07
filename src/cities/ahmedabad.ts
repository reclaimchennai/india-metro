import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { ahmedabadWater } from './ahmedabad.water';
import { ahmedabadTracks } from './ahmedabad.tracks';

/**
 * Ahmedabad–Gandhinagar Metro (GMRC, Gujarat Metro Rail Corporation), as of Oct 2026.
 * Open: Blue (Thaltej Gam–Vastral Gam, Phase 1, complete Dec 2024),
 * Red (APMC–Koteshwar Road since Jan 2026), Phase 2 (Koteshwar Road–
 * Mahatma Mandir, Phase 2: Motera–Sector 1 Sep 2024, intermediate stations
 * Apr/Sep 2025, Sector 1–Mahatma Mandir 11 Jan 2026) and the GNLU–GIFT
 * City spur (Sep 2024). GMRC's route map draws all of it as the red North–South
 * Corridor (ids 'yellow' and 'violet' kept); trains change at Koteshwar Road and GNLU.
 * Not yet served: Sabarmati Railway Station (Red, still under construction,
 * trains pass through; no announced date).
 * Future lines (scripts/data/planned/planned_D.json): Phase 2A Koteshwar Road–SVPI
 * Airport, drawn as Yellow running on from its Koteshwar Road terminus (GMRC: direct
 * Gandhinagar/GIFT City–airport connectivity), under construction for 2030; Phase 2B
 * GIFT City–Shahpur (Violet on); Phase 3 (PIB-cleared, awaiting the Union Cabinet):
 * Blue on from Thaltej Gam to SWASA Godhavi, Shilaj Crossroads–Badrabad, and the
 * Vadaj ring through Amraiwadi, APMC and Gujarat University.
 * Coordinates: © OpenStreetMap contributors (ODbL). Inter-station times are
 * estimated from geometry. Gujarati names from station signage (OSM /
 * Wikipedia list of stations).
 */

const S = (
  id: string, en: string, gu: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, gu, hi }, geo: [lat, lon], lines, ...extra });

const BLUE = [
  'thaltej_gam', 'thaltej', 'doordarshan_kendra', 'gurukul_road', 'gujarat_university',
  'commerce_six_roads', 'stadium', 'old_high_court', 'shahpur', 'gheekanta', 'kalupur',
  'kankaria_east', 'apparel_park', 'amraiwadi', 'rabari_colony', 'vastral',
  'nirant_cross_road', 'vastral_gam',
];
// Since GMRC's Jan 2026 service change, Red runs APMC–Koteshwar Road and Yellow Koteshwar Road–Mahatma Mandir.
const RED = [
  'apmc', 'jivraj_park', 'rajiv_nagar', 'shreyas', 'paldi', 'gandhigram', 'old_high_court',
  'usmanpura', 'vijay_nagar', 'vadaj', 'ranip', 'sabarmati_railway_station', 'aec',
  'sabarmati', 'motera_stadium', 'koteshwar_road',
];
const YELLOW = [
  'koteshwar_road', 'vishwakarma_college', 'tapovan_circle', 'narmada_canal',
  'koba_circle', 'juna_koba', 'koba_gam', 'gnlu', 'raysan', 'randesan', 'dholakuva_circle',
  'infocity', 'sector_1', 'sector_10a', 'sachivalaya', 'akshardham', 'juna_sachivalaya',
  'sector_16', 'sector_24', 'mahatma_mandir',
];
const VIOLET = ['gnlu', 'pdeu', 'gift_city'];

const stations: StationDef[] = [
  // ── Blue (East–West) ──
  S('thaltej_gam', 'Thaltej Gam', 'થલતેજ ગામ', 'थलतेज गाम', 23.05021, 72.50701, ['blue']),
  S('thaltej', 'Thaltej', 'થલતેજ', 'थलतेज', 23.04975, 72.51602, ['blue']),
  S('doordarshan_kendra', 'Doordarshan Kendra', 'દૂરદર્શન કેન્દ્ર', 'दूरदर्शन केंद्र', 23.04818, 72.52451, ['blue']),
  S('gurukul_road', 'Gurukul Road', 'ગુરુકુળ રોડ', 'गुरुकुल रोड', 23.04593, 72.53488, ['blue']),
  S('gujarat_university', 'Gujarat University', 'ગુજરાત યુનિવર્સિટી', 'गुजरात यूनिवर्सिटी', 23.04489, 72.54353, ['blue']),
  S('commerce_six_roads', 'Commerce Six Roads', 'કોમર્સ છ રસ્તા', 'कॉमर्स सिक्स रोड', 23.04072, 72.55309, ['blue']),
  S('stadium', 'Stadium', 'સ્ટેડિયમ', 'स्टेडियम', 23.03989, 72.56164, ['blue'], { alias: ['SP Stadium', 'Sardar Patel Stadium', 'Navrangpura'] }),
  S('old_high_court', 'Old High Court', 'જૂની હાઇ કોર્ટ', 'पुराना हाई कोर्ट', 23.0376, 72.56706, ['blue', 'red'], { connects: ['bus'] }),
  S('shahpur', 'Shahpur', 'શાહપુર', 'शाहपुर', 23.03921, 72.58103, ['blue'], { depth: 'underground' }),
  S('gheekanta', 'Gheekanta', 'ઘીકાંટા', 'घीकांटा', 23.02879, 72.58678, ['blue'], { depth: 'underground' }),
  S('kalupur', 'Kalupur Railway Station', 'કાલુપુર રેલ્વે સ્ટેશન', 'कालूपुर रेलवे स्टेशन', 23.02469, 72.60314, ['blue'], { connects: ['train', 'bus'], alias: ['Ahmedabad Junction', 'Kalupur'], depth: 'underground' }),
  S('kankaria_east', 'Kankaria East', 'કાંકરિયા પૂર્વ', 'कांकरिया पूर्व', 23.01546, 72.607, ['blue'], { depth: 'underground' }),
  S('apparel_park', 'Apparel Park', 'એપેરલ પાર્ક', 'अपैरल पार्क', 23.0107, 72.61824, ['blue']),
  S('amraiwadi', 'Amraiwadi', 'અમરાઈવાડી', 'अमराईवाड़ी', 23.00789, 72.6284, ['blue']),
  S('rabari_colony', 'Rabari Colony', 'રબારી કોલોની', 'रबारी कॉलोनी', 23.00545, 72.63563, ['blue']),
  S('vastral', 'Vastral', 'વસ્ત્રાલ', 'वस्त्राल', 23.00354, 72.64772, ['blue']),
  S('nirant_cross_road', 'Nirant Cross Road', 'નિરાંત ક્રોસ રોડ', 'निरांत क्रॉस रोड', 22.99998, 72.65855, ['blue']),
  S('vastral_gam', 'Vastral Gam', 'વસ્ત્રાલ ગામ', 'वस्त्राल गाम', 22.99721, 72.66749, ['blue']),

  // ── Red (North–South) ──
  S('apmc', 'APMC', 'એ પી એમ સી', 'एपीएमसी', 22.9978, 72.5371, ['red'], { alias: ['Vasna'] }),
  S('jivraj_park', 'Jivraj Park', 'જીવરાજ પાર્ક', 'जीवराज पार्क', 23.00553, 72.53347, ['red']),
  S('rajiv_nagar', 'Rajiv Nagar', 'રાજીવ નગર', 'राजीव नगर', 23.00977, 72.53676, ['red']),
  S('shreyas', 'Shreyas', 'શ્રેયસ', 'श्रेयस', 23.01365, 72.54924, ['red']),
  S('paldi', 'Paldi', 'પાલડી', 'पालड़ी', 23.01855, 72.56233, ['red']),
  S('gandhigram', 'Gandhigram', 'ગાંધીગ્રામ', 'गांधीग्राम', 23.02718, 72.56882, ['red'], { connects: ['train'] }),
  S('usmanpura', 'Usmanpura', 'ઉસ્માનપુરા', 'उस्मानपुरा', 23.04591, 72.56493, ['red']),
  S('vijay_nagar', 'Vijay Nagar', 'વિજય નગર', 'विजय नगर', 23.05643, 72.56225, ['red']),
  S('vadaj', 'Vadaj', 'વાડજ', 'वाडज', 23.0677, 72.56589, ['red']),
  S('ranip', 'Ranip', 'રાણીપ', 'राणीप', 23.06772, 72.57415, ['red'], { connects: ['bus'] }),
  // Under construction between Ranip and AEC; not in OSM yet — placed at the
  // Sabarmati Junction multimodal hub.
  S('sabarmati_railway_station', 'Sabarmati Railway Station', 'સાબરમતી રેલવે સ્ટેશન', 'साबरमती रेलवे स्टेशन', 23.0745, 72.5862, ['red'], { connects: ['train'], geoApprox: true, opens: '2027', name: { en: 'Sabarmati Railway Station', gu: 'સાબરમતી રેલવે સ્ટેશન', hi: 'साबरमती रेलवे स्टेशन', ta: 'சபர்மதி ரயில் நிலையம்' } }),
  S('aec', 'AEC', 'એ ઇ સી', 'एईसी', 23.07511, 72.59329, ['red'], { alias: ['Ahmedabad Electricity Company'] }),
  // Tamil: சபர்மதி (ta.wikipedia), not the Hindi-length சாபர்மதி
  S('sabarmati', 'Sabarmati', 'સાબરમતી', 'साबरमती', 23.08563, 72.59221, ['red'], { name: { en: 'Sabarmati', gu: 'સાબરમતી', hi: 'साबरमती', ta: 'சபர்மதி' } }),
  S('motera_stadium', 'Motera Stadium', 'મોટેરા સ્ટેડિયમ', 'मोटेरा स्टेडियम', 23.09677, 72.59669, ['red'], { alias: ['Narendra Modi Stadium'] }),

  // ── Yellow (Phase 2, Motera–Gandhinagar) ──
  S('koteshwar_road', 'Koteshwar Road', 'કોટેશ્વર રોડ', 'कोटेश्वर रोड', 23.10311, 72.60213, ['red', 'yellow']),
  S('vishwakarma_college', 'Vishwakarma College', 'વિશ્વકર્મા કોલેજ', 'विश्वकर्मा कॉलेज', 23.1142, 72.60839, ['yellow']),
  S('tapovan_circle', 'Tapovan Circle', 'તપોવન સર્કલ', 'तपोवन सर्कल', 23.12013, 72.6158, ['yellow']),
  S('narmada_canal', 'Narmada Canal', 'નર્મદા કેનાલ', 'नर्मदा कैनाल', 23.12515, 72.6221, ['yellow']),
  S('koba_circle', 'Koba Circle', 'કોબા સર્કલ', 'कोबा सर्कल', 23.13225, 72.63104, ['yellow']),
  S('juna_koba', 'Juna Koba', 'જૂના કોબા', 'जूना कोबा', 23.14197, 72.63861, ['yellow']),
  S('koba_gam', 'Koba Gam', 'કોબા ગામ', 'कोबा गाम', 23.14759, 72.64392, ['yellow'], { alias: ['Koba Gaam'] }),
  S('gnlu', 'GNLU', 'જી એન એલ યુ', 'जीएनएलयू', 23.15447, 72.64747, ['yellow', 'violet'], { alias: ['Gujarat National Law University'] }),
  S('raysan', 'Raysan', 'રાયસણ', 'रायसण', 23.1664, 72.64833, ['yellow']),
  S('randesan', 'Randesan', 'રાંદેસણ', 'रांदेसण', 23.17908, 72.64729, ['yellow']),
  S('dholakuva_circle', 'Dholakuva Circle', 'ધોળાકુવા સર્કલ', 'ढोलाकुवा सर्कल', 23.18594, 72.64332, ['yellow']),
  S('infocity', 'Infocity', 'ઇન્ફોસિટી', 'इन्फोसिटी', 23.19226, 72.63971, ['yellow']),
  S('sector_1', 'Sector-1', 'સેક્ટર-1', 'सेक्टर-1', 23.20491, 72.64315, ['yellow']),
  S('sector_10a', 'Sector-10A', 'સેક્ટર-10એ', 'सेक्टर-10ए', 23.21148, 72.65019, ['yellow']),
  S('sachivalaya', 'Sachivalaya', 'સચિવાલય', 'सचिवालय', 23.21507, 72.65875, ['yellow']),
  S('akshardham', 'Akshardham', 'અક્ષરધામ', 'अक्षरधाम', 23.22368, 72.66418, ['yellow']),
  S('juna_sachivalaya', 'Juna Sachivalaya', 'જૂના સચિવાલય', 'जूना सचिवालय', 23.22893, 72.65942, ['yellow'], { alias: ['Old Sachivalaya'] }),
  S('sector_16', 'Sector-16', 'સેક્ટર-16', 'सेक्टर-16', 23.23388, 72.65017, ['yellow']),
  S('sector_24', 'Sector-24', 'સેક્ટર-24', 'सेक्टर-24', 23.23851, 72.64148, ['yellow']),
  S('mahatma_mandir', 'Mahatma Mandir', 'મહાત્મા મંદિર', 'महात्मा मंदिर', 23.23394, 72.63387, ['yellow'], { connects: ['train'], alias: ['Gandhinagar Capital'] }),

  // ── Violet (GIFT City spur) ──
  S('pdeu', 'PDEU', 'પી ડી ઈ યુ', 'पीडीईयू', 23.15486, 72.66121, ['violet'], { alias: ['PDPU', 'Pandit Deendayal Energy University'] }),
  S('gift_city', 'GIFT City', 'ગિફ્ટ સિટી', 'गिफ्ट सिटी', 23.15336, 72.68555, ['violet']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

const XFER = (station: string, a: string, b: string, time: number, en?: string, gu?: string, hi?: string) => {
  const note = en ? { en, gu, hi } : undefined;
  return [
    { station, from: a, to: b, time, note },
    { station, from: b, to: a, time, note },
  ];
};

export const ahmedabad: City = {
  id: 'ahmedabad',
  name: { en: 'Ahmedabad', gu: 'અમદાવાદ', hi: 'अहमदाबाद' },
  agency: 'GMRC',
  languages: ['gu', 'hi'],
  asOf: '2026-10-10',
  sources: [
    'GMRC / Wikipedia "List of Ahmedabad Metro stations" — station order, opening dates',
    'News reports Jan–May 2026 — Phase 2 completion (11 Jan 2026), service to 23:00 (18 May 2026)',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 880,
  mapH: 1320,
  lines: [
    {
      // Headways: GMRC Jul 2025 — Blue 7 min peak / 10 min off-peak.
      id: 'blue', short: 'B', color: '#0181c8', colorDark: '#3fa6e6',
      name: { en: 'Blue Line', gu: 'બ્લૂ લાઇન', hi: 'ब्लू लाइन' },
      stations: BLUE, headway: { peak: 7, offPeak: 10 }, service: { first: '06:20', last: '23:00' },
      timetable: {
        source: 'https://www.gujaratmetrorail.com/wp-content/uploads/2026/05/Revised-Time-Table-on-18.05.2026updated.jpg', asOf: '2026-05-18',
        weekday: {'first': {'down': '06:20', 'up': '06:20'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:20', 'to': '07:00', 'every': 20}, {'from': '07:00', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '11:00', 'every': 7}, {'from': '11:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '20:00', 'every': 7}, {'from': '20:00', 'to': '22:00', 'every': 10}, {'from': '22:00', 'to': '23:00', 'every': 20}]},
        saturday: {'first': {'down': '06:20', 'up': '06:20'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:20', 'to': '07:00', 'every': 20}, {'from': '07:00', 'to': '08:00', 'every': 12}, {'from': '08:00', 'to': '11:00', 'every': 10}, {'from': '11:00', 'to': '17:00', 'every': 12}, {'from': '17:00', 'to': '20:00', 'every': 10}, {'from': '20:00', 'to': '22:00', 'every': 12}, {'from': '22:00', 'to': '23:00', 'every': 20}]},
        sunday: {'first': {'down': '06:20', 'up': '06:20'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:20', 'to': '07:00', 'every': 20}, {'from': '07:00', 'to': '22:00', 'every': 12}, {'from': '22:00', 'to': '23:00', 'every': 20}]},
      },
    },
    {
      // Headway: GMRC Jul 2025 — 12 min.
      id: 'red', short: 'R', color: '#d7262e', colorDark: '#f0565d',
      name: { en: 'Red Line', gu: 'રેડ લાઇન', hi: 'रेड लाइन' },
      stations: RED, headway: { peak: 12, offPeak: 12 }, service: { first: '06:20', last: '23:10' },
      timetable: {
        source: 'https://www.gujaratmetrorail.com/wp-content/uploads/2026/05/Revised-Time-Table-on-18.05.2026updated.jpg', asOf: '2026-05-18',
        weekday: {'first': {'up': '06:20'}, 'last': {'up': '23:10'}, 'bands': [{'from': '06:16', 'to': '22:00', 'every': 12}, {'from': '22:00', 'to': '23:10', 'every': 20}]},
        saturday: {'first': {'up': '06:20'}, 'last': {'up': '23:10'}, 'bands': [{'from': '06:16', 'to': '22:00', 'every': 12}, {'from': '22:00', 'to': '23:10', 'every': 20}]},
        sunday: {'first': {'up': '06:20'}, 'last': {'up': '23:10'}, 'bands': [{'from': '06:16', 'to': '22:00', 'every': 12}, {'from': '22:00', 'to': '23:10', 'every': 20}]},
      },
    },
    {
      // Headway not published; estimate.
      // GMRC's route map draws Phase 2 in the Red Line's colour (North–South Corridor, APMC–Mahatma Mandir);
      // trains still start at Koteshwar Road, so the change there stays.
      id: 'yellow', short: 'R', color: '#d7262e', colorDark: '#f0565d', extendsLine: 'red', extendsAt: 'koteshwar_road',
      name: { en: 'Red Line (Koteshwar Road–Mahatma Mandir)', gu: 'રેડ લાઇન (કોટેશ્વર રોડ–મહાત્મા મંદિર)', hi: 'रेड लाइन (कोटेश्वर रोड–महात्मा मंदिर)' },
      stations: YELLOW, headway: { peak: 15, offPeak: 20 }, service: { first: '06:40', last: '21:20' },
      timetable: {
        source: 'https://www.gujaratmetrorail.com/wp-content/uploads/2026/05/Revised-Time-Table-on-18.05.2026updated.jpg', asOf: '2026-05-18',
        weekday: {'first': {'up': '06:55', 'down': '06:40'}, 'last': {'up': '21:20', 'down': '21:00'}, 'bands': [{'from': '06:40', 'to': '08:00', 'every': 40}, {'from': '08:00', 'to': '21:20', 'every': 24}], 'departures': {'up': ['06:55', '07:33', '07:58', '08:22', '08:52', '09:08', '09:34', '09:54', '10:23', '10:47', '11:11', '11:35', '12:00', '12:24', '12:48', '13:12', '13:37', '14:02', '14:25', '14:50', '15:15', '15:39', '16:03', '16:28', '16:52', '17:16', '17:41', '18:05', '18:29', '18:53', '19:18', '19:43', '20:17', '21:20'], 'down': ['06:40', '07:33', '08:00', '08:25', '08:49', '09:13', '09:37', '10:01', '10:26', '10:50', '11:14', '11:38', '12:03', '12:26', '12:51', '13:15', '13:40', '14:04', '14:28', '14:52', '15:16', '15:41', '16:06', '16:30', '16:54', '17:19', '17:44', '18:08', '18:32', '18:56', '19:20', '19:44', '20:09', '21:00']}},
        saturday: {'first': {'up': '06:55', 'down': '06:40'}, 'last': {'up': '21:20', 'down': '21:00'}, 'bands': [{'from': '06:40', 'to': '08:00', 'every': 40}, {'from': '08:00', 'to': '21:20', 'every': 24}], 'departures': {'up': ['06:55', '07:33', '07:58', '08:22', '08:52', '09:08', '09:34', '09:54', '10:23', '10:47', '11:11', '11:35', '12:00', '12:24', '12:48', '13:12', '13:37', '14:02', '14:25', '14:50', '15:15', '15:39', '16:03', '16:28', '16:52', '17:16', '17:41', '18:05', '18:29', '18:53', '19:18', '19:43', '20:17', '21:20'], 'down': ['06:40', '07:33', '08:00', '08:25', '08:49', '09:13', '09:37', '10:01', '10:26', '10:50', '11:14', '11:38', '12:03', '12:26', '12:51', '13:15', '13:40', '14:04', '14:28', '14:52', '15:16', '15:41', '16:06', '16:30', '16:54', '17:19', '17:44', '18:08', '18:32', '18:56', '19:20', '19:44', '20:09', '21:00']}},
        sunday: {'first': {'up': '06:55', 'down': '06:40'}, 'last': {'up': '21:20', 'down': '21:00'}, 'bands': [{'from': '06:40', 'to': '08:00', 'every': 40}, {'from': '08:00', 'to': '21:20', 'every': 24}], 'departures': {'up': ['06:55', '07:33', '07:58', '08:22', '08:52', '09:08', '09:34', '09:54', '10:23', '10:47', '11:11', '11:35', '12:00', '12:24', '12:48', '13:12', '13:37', '14:02', '14:25', '14:50', '15:15', '15:39', '16:03', '16:28', '16:52', '17:16', '17:41', '18:05', '18:29', '18:53', '19:18', '19:43', '20:17', '21:20'], 'down': ['06:40', '07:33', '08:00', '08:25', '08:49', '09:13', '09:37', '10:01', '10:26', '10:50', '11:14', '11:38', '12:03', '12:26', '12:51', '13:15', '13:40', '14:04', '14:28', '14:52', '15:16', '15:41', '16:06', '16:30', '16:54', '17:19', '17:44', '18:08', '18:32', '18:56', '19:20', '19:44', '20:09', '21:00']}},
      },
    },
    {
      // Headway not published; estimate.
      // GMRC's route map: the GIFT City branch is red too (North–South Corridor, GNLU–GIFT City).
      id: 'violet', short: 'R', color: '#d7262e', colorDark: '#f0565d', extendsLine: 'yellow', extendsAt: 'gnlu',
      name: { en: 'Red Line (GNLU–GIFT City)', gu: 'રેડ લાઇન (જીએનએલયુ–ગિફ્ટ સિટી)', hi: 'रेड लाइन (जीएनएलयू–गिफ्ट सिटी)' },
      stations: VIOLET, headway: { peak: 20, offPeak: 30 }, service: { first: '07:36', last: '19:13' },
      timetable: {
        source: 'https://www.gujaratmetrorail.com/wp-content/uploads/2026/05/Revised-Time-Table-on-18.05.2026updated.jpg', asOf: '2026-05-18',
        weekday: {'first': {'up': '07:36', 'down': '07:48'}, 'last': {'up': '18:57', 'down': '19:13'}, 'bands': [{'from': '07:36', 'to': '10:18', 'every': 49}, {'from': '16:06', 'to': '19:13', 'every': 57}], 'departures': {'up': ['07:36', '08:24', '08:54', '10:01', '16:06', '16:53', '18:06', '18:57'], 'down': ['07:48', '08:37', '09:01', '10:18', '16:17', '17:08', '18:21', '19:13']}},
        saturday: {'first': {'up': '07:36', 'down': '07:48'}, 'last': {'up': '18:57', 'down': '19:13'}, 'bands': [{'from': '07:36', 'to': '10:18', 'every': 49}, {'from': '16:06', 'to': '19:13', 'every': 57}], 'departures': {'up': ['07:36', '08:24', '08:54', '10:01', '16:06', '16:53', '18:06', '18:57'], 'down': ['07:48', '08:37', '09:01', '10:18', '16:17', '17:08', '18:21', '19:13']}},
        sunday: {'first': {'up': '07:36', 'down': '07:48'}, 'last': {'up': '18:57', 'down': '19:13'}, 'bands': [{'from': '07:36', 'to': '10:18', 'every': 49}, {'from': '16:06', 'to': '19:13', 'every': 57}], 'departures': {'up': ['07:36', '08:24', '08:54', '10:01', '16:06', '16:53', '18:06', '18:57'], 'down': ['07:48', '08:37', '09:01', '10:18', '16:17', '17:08', '18:21', '19:13']}},
      },
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: ahmedabadTracks,
  segments: geoSegments({ stations: stationMap }, [BLUE, RED, YELLOW, VIOLET]),
  transfers: [
    ...XFER('old_high_court', 'blue', 'red', 4, 'Change level — lines cross at right angles', 'સ્તર બદલો', 'स्तर बदलें'),
    ...XFER('koteshwar_road', 'red', 'yellow', 3),
    ...XFER('gnlu', 'yellow', 'violet', 3),
  ],
  // GMRC distance fares, ₹5 (first 2.5 km) to ₹40 (beyond 37.5 km); every station
  // pair from GMRC's own fare lookup. NCMC cards 10% off.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2.5, fare: 5 }, { upTo: 7.5, fare: 10 }, { upTo: 12.5, fare: 15 }, { upTo: 17.5, fare: 20 },
      { upTo: 22.5, fare: 25 }, { upTo: 30, fare: 30 }, { upTo: 37.5, fare: 35 }, { upTo: 999, fare: 40 },
    ],
    cardDiscount: 0.1,
    pairs: OFFICIAL_FARES.ahmedabad.find((t) => t.operator === 'ahmedabad'),
  },
  geoFeatures: ahmedabadWater,
  landmarks: [
    { icon: 'sidi-saiyyed', name: { en: 'Sidi Saiyyed Mosque', gu: 'સીદી સૈયદની જાળી', hi: 'सीदी सैयद की जाली' }, geo: [23.027, 72.581] },
  ],
  // Old High Court at the centre: Blue east–west (Kalupur bend to the
  // south-east), Red from APMC (south-west) north to Motera, Yellow on to
  // GNLU and the Gandhinagar hook (Sector-1 → Akshardham → Mahatma Mandir),
  // Violet east to GIFT City.
  layout: {
    grid: 24,
    nodes: {
      thaltej_gam: [2, 42], old_high_court: [14, 42], kalupur: [18, 46], vastral_gam: [30, 46],
      apmc: [8, 52], motera_stadium: [17, 30], gnlu: [26, 18], gift_city: [33, 18],
      sector_1: [26, 10], akshardham: [31, 6], mahatma_mandir: [23, 3],
      // Phase 2A (under construction): Yellow runs on from Koteshwar Road south-east, then straight
      // down to SVPI Airport
      koteshwar_road: [18.4, 28.6], airport: [21, 35.4],
      // Phase 3 (proposed): Blue on west from Thaltej Gam to SWASA Godhavi, a branch south from Shilaj
      // Crossroads to Badrabad, and the ring round the centre through Vadaj, Amraiwadi, APMC and
      // Gujarat University
      gujarat_university: [8, 42], vadaj: [17, 38.4],
      shilaj_crossroads: [-6, 42], swasa_godhavi: [-18, 42], badrabad: [-6, 58],
      memco: [27, 38.4], amraiwadi: [23.1, 46],
    },
    runs: {
      'p_koteshwar_airport:koteshwar_road>airport': [[21, 31.2]],
      'p_vadaj_shastrinagar:memco>amraiwadi': [[27, 42.1]],
      'p_vadaj_shastrinagar:amraiwadi>apmc': [[23.1, 52], [20.1, 55], [11, 55]],
      'p_vadaj_shastrinagar:gujarat_university>vadaj': [[8, 38.4]],
    },
  },
};

export default ahmedabad;
