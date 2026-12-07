import { kolkataFill } from './kolkata.fill';
import type { City, StationDef, L10n } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { kolkataWater } from './kolkata.water';
import { kolkataTracks } from './kolkata.tracks';

/**
 * Kolkata Metro (Metro Railway, Kolkata; KMRC built Line 2), as of Oct 2026.
 * Open: Blue/Line 1 Dakshineswar–Shahid Khudiram (Kavi Subhash platforms
 * closed since 28 Jul 2025 after pier cracks; being rebuilt), Green/Line 2
 * Howrah Maidan–Salt Lake Sector V (Sealdah–Esplanade gap closed 22 Aug 2025),
 * Purple/Line 3 Joka–Majerhat, Orange/Line 6 Kavi Subhash–Beleghata (extended
 * 22 Aug 2025), Yellow/Line 4 Noapara–Jai Hind (Airport) (22 Aug 2025).
 * Under construction: Orange Beleghata–IT Centre (Sector V) — trial runs from
 * 10 Oct 2026, passenger target end-Dec 2026; IT Centre–Jai Hind (estimate
 * 2027); Purple Majerhat–Esplanade (2029); Yellow Jai Hind–Michael Nagar (2029).
 * Not included: Pink/Line 5 (Baranagar–Barrackpore, not under construction),
 * Purple Eden Gardens / Diamond Park extensions, Green Teghoria extension.
 * Coordinates: © OpenStreetMap contributors (ODbL); stations not yet mapped as
 * station nodes are placed on the OSM alignment (`geoApprox`). Inter-station
 * times are estimated from geometry.
 */

const N = (en: string, bn?: string, hi?: string): L10n => ({
  en, ...(bn ? { bn } : {}), ...(hi ? { hi } : {}),
});
const S = (
  id: string, name: L10n, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name, geo: [lat, lon], lines, ...extra });

const BLUE = [
  'dakshineswar', 'baranagar', 'noapara', 'dum_dum', 'belgachia', 'shyambazar',
  'shobhabazar_sutanuti', 'girish_park', 'mahatma_gandhi_road', 'central', 'chandni_chowk',
  'esplanade', 'park_street', 'maidan', 'rabindra_sadan', 'netaji_bhavan', 'jatin_das_park',
  'kalighat', 'rabindra_sarobar', 'mahanayak_uttam_kumar', 'netaji', 'masterda_surya_sen',
  'gitanjali', 'kavi_nazrul', 'shahid_khudiram', 'kavi_subhash',
];
const GREEN = [
  'howrah_maidan', 'howrah', 'mahakaran', 'esplanade', 'sealdah', 'phoolbagan',
  'salt_lake_stadium', 'bengal_chemical', 'city_centre', 'central_park', 'karunamoyee',
  'salt_lake_sector_v',
];
const PURPLE = [
  'joka', 'thakurpukur', 'sakher_bazar', 'behala_chowrasta', 'behala_bazar', 'taratala',
  'majerhat', 'mominpur', 'khidirpur', 'victoria', 'park_street', 'esplanade',
];
const ORANGE = [
  'kavi_subhash', 'satyajit_ray', 'jyotirindra_nandi', 'kavi_sukanta', 'hemanta_mukhopadhyay',
  'vip_bazar', 'ritwik_ghatak', 'barun_sengupta', 'beleghata', 'gour_kishore_ghosh', 'nalban',
  'salt_lake_sector_v', 'nabadiganta', 'nazrul_tirtha', 'swapnabhor', 'biswa_bangla',
  'shiksha_tirtha', 'mothers_wax_museum', 'eco_park', 'mangaldeep', 'city_centre_2',
  'chinar_park', 'vip_road', 'jai_hind',
];
const YELLOW = [
  'noapara', 'dum_dum_cantonment', 'jessore_road', 'jai_hind', 'birati', 'michael_nagar',
];

const stations: StationDef[] = [
  // ── Blue (Line 1) ──
  S('dakshineswar', N('Dakshineswar', 'দক্ষিণেশ্বর', 'दक्षिणेश्वर'), 22.65403, 88.36375, ['blue'], { connects: ['train', 'ferry'], alias: ['Dakshineshwar'] }),
  S('baranagar', N('Baranagar', 'বরাহনগর'), 22.65308, 88.3806, ['blue'], { connects: ['train'] }),
  S('noapara', N('Noapara', 'নোয়াপাড়া'), 22.63984, 88.39413, ['blue', 'yellow']),
  S('dum_dum', N('Dum Dum', 'দমদম'), 22.62111, 88.3929, ['blue'], { connects: ['train'] }),
  S('belgachia', N('Belgachia', 'বেলগাছিয়া'), 22.60592, 88.38639, ['blue']),
  S('shyambazar', N('Shyambazar', 'শ্যামবাজার', 'श्याम बाज़ार'), 22.60133, 88.3725, ['blue']),
  S('shobhabazar_sutanuti', N('Shobhabazar Sutanuti', 'শোভাবাজার সুতানুটি'), 22.59588, 88.3652, ['blue']),
  S('girish_park', N('Girish Park', 'গিরিশ পার্ক', 'गिरीश पार्क'), 22.58714, 88.36294, ['blue']),
  S('mahatma_gandhi_road', N('Mahatma Gandhi Road', 'মহাত্মা গান্ধী রোড', 'महात्मा गांधी रोड'), 22.58092, 88.36133, ['blue'], { alias: ['MG Road'] }),
  S('central', N('Central', 'সেন্ট্রাল', 'सेंट्रल'), 22.57249, 88.35874, ['blue']),
  S('chandni_chowk', N('Chandni Chowk', 'চাঁদনি চক'), 22.56701, 88.35416, ['blue']),
  S('esplanade', N('Esplanade', 'এসপ্ল্যানেড'), 22.56361, 88.35121, ['blue', 'green', 'purple'], { connects: ['bus'], alias: ['Dharmatala'] }),
  S('park_street', N('Park Street', 'পার্ক স্ট্রীট', 'पार्क स्ट्रीट'), 22.55516, 88.35012, ['blue', 'purple']),
  S('maidan', N('Maidan', 'ময়দান', 'मैदान'), 22.54947, 88.34879, ['blue']),
  S('rabindra_sadan', N('Rabindra Sadan', 'রবীন্দ্র সদন', 'रविंद्र सदन'), 22.54149, 88.34735, ['blue']),
  S('netaji_bhavan', N('Netaji Bhavan', 'নেতাজি ভবন', 'नेताजी भवन'), 22.53318, 88.34593, ['blue'], { alias: ['Bhowanipur'] }),
  S('jatin_das_park', N('Jatin Das Park', 'যতীন দাস পার্ক', 'जतिन दास पार्क'), 22.52415, 88.34647, ['blue']),
  S('kalighat', N('Kalighat', 'কালীঘাট'), 22.51688, 88.34584, ['blue']),
  S('rabindra_sarobar', N('Rabindra Sarobar', 'রবীন্দ্র সরোবর', 'रविन्द्र सरोवर'), 22.50722, 88.34549, ['blue'], { connects: ['train'] }),
  S('mahanayak_uttam_kumar', N('Mahanayak Uttam Kumar', 'মহানায়ক উত্তমকুমার', 'महानायक उत्तम कुमार'), 22.49477, 88.34509, ['blue'], { alias: ['Tollygunge'], connects: ['train'] }),
  S('netaji', N('Netaji', 'নেতাজি', 'नेताजी'), 22.48099, 88.346, ['blue'], { alias: ['Kudghat'] }),
  S('masterda_surya_sen', N('Masterda Surya Sen', 'মাস্টারদা সূর্য সেন', 'मास्टरदा सूर्य सेन'), 22.47341, 88.36083, ['blue'], { alias: ['Bansdroni'] }),
  S('gitanjali', N('Gitanjali', 'গীতাঞ্জলি', 'गीतांजलि'), 22.46936, 88.37001, ['blue'], { alias: ['Naktala'] }),
  S('kavi_nazrul', N('Kavi Nazrul', 'কবি নজরুল'), 22.46425, 88.38046, ['blue'], { alias: ['Garia Bazar'] }),
  S('shahid_khudiram', N('Shahid Khudiram', 'শহিদ ক্ষুদিরাম', 'शहीद खुदीराम'), 22.46598, 88.39154, ['blue'], { alias: ['Garia'] }),
  S('kavi_subhash', N('Kavi Subhash', 'কবি সুভাষ'), 22.47217, 88.39796, ['blue', 'orange'], { connects: ['train'], alias: ['New Garia'] }),

  // ── Green (Line 2) ──
  S('howrah_maidan', N('Howrah Maidan', 'হাওড়া ময়দান', 'हावड़ा मैदान'), 22.58386, 88.334, ['green'], { connects: ['bus'] }),
  S('howrah', N('Howrah', 'হাওড়া'), 22.58336, 88.34035, ['green'], { connects: ['train', 'ferry', 'bus'], alias: ['Howrah Station'] }),
  S('mahakaran', N('Mahakaran', 'মহাকরণ'), 22.57208, 88.35053, ['green'], { alias: ['BBD Bagh', 'Writers\' Building'] }),
  S('sealdah', N('Sealdah', 'শিয়ালদহ', 'सियालदाह'), 22.56661, 88.36978, ['green'], { connects: ['train'] }),
  S('phoolbagan', N('Phoolbagan', 'ফুলবাগান', 'फूलबगान'), 22.57213, 88.39024, ['green']),
  S('salt_lake_stadium', N('Salt Lake Stadium', 'সল্ট লেক স্টেডিয়াম'), 22.57311, 88.40309, ['green'], { alias: ['Yuva Bharati Krirangan'] }),
  S('bengal_chemical', N('Bengal Chemical', 'বেঙ্গল কেমিক্যালস'), 22.58007, 88.4013, ['green']),
  S('city_centre', N('City Centre', 'সিটি সেন্টার', 'सिटी सेंटर'), 22.5871, 88.40789, ['green']),
  S('central_park', N('Central Park', 'সেন্ট্রাল পার্ক', 'सेंट्रल पार्क'), 22.59047, 88.41562, ['green']),
  S('karunamoyee', N('Karunamoyee', 'করুণাময়ী'), 22.58638, 88.42153, ['green'], { connects: ['bus'] }),
  // Green terminus; the Orange Line's IT Centre station is a separate
  // structure next door, linked by a footbridge — modelled as one interchange.
  S('salt_lake_sector_v', N('Salt Lake Sector V', 'সল্টলেক সেক্টর V', 'सॉल्ट लेक सेक्टर ५'), 22.58094, 88.42909, ['green', 'orange'], { alias: ['Sector V', 'IT Centre'] }),

  // ── Purple (Line 3) ──
  S('joka', N('Joka', 'জোকা'), 22.45235, 88.30182, ['purple']),
  S('thakurpukur', N('Thakurpukur', 'ঠাকুরপুকুর'), 22.46437, 88.30753, ['purple']),
  S('sakher_bazar', N('Sakher Bazar', 'সখের বাজার'), 22.47485, 88.30996, ['purple']),
  S('behala_chowrasta', N('Behala Chowrasta', 'বেহালা চৌরাস্তা'), 22.48735, 88.31338, ['purple']),
  S('behala_bazar', N('Behala Bazar', 'বেহালা বাজার'), 22.49876, 88.31739, ['purple']),
  S('taratala', N('Taratala', 'তারাতলা'), 22.50769, 88.32038, ['purple']),
  S('majerhat', N('Majerhat', 'মাঝেরহাট'), 22.51915, 88.32366, ['purple'], { connects: ['train'] }),
  // Not yet mapped as stations: placed on the OSM Line-3 alignment at the
  // published chainages (Majerhat +1.0 km / +2.1 km).
  S('mominpur', N('Mominpur'), 22.52846, 88.32621, ['purple'], { geoApprox: true }),
  S('khidirpur', N('Khidirpur'), 22.53844, 88.32744, ['purple'], { geoApprox: true, alias: ['Kidderpore'] }),
  // OSM construction site "Victoria".
  S('victoria', N('Victoria'), 22.54978, 88.33911, ['purple'], { geoApprox: true, alias: ['Victoria Memorial'] }),

  // ── Orange (Line 6) ──
  S('satyajit_ray', N('Satyajit Ray', 'সত্যজিৎ রায়'), 22.48468, 88.39264, ['orange'], { alias: ['Panchasayar'] }),
  S('jyotirindra_nandi', N('Jyotirindra Nandi', 'জ্যোতিরিন্দ্র নন্দী'), 22.49563, 88.39845, ['orange'], { alias: ['Mukundapur'] }),
  S('kavi_sukanta', N('Kavi Sukanta', 'কবি সুকান্ত'), 22.5053, 88.401, ['orange'], { alias: ['Kalikapur'] }),
  S('hemanta_mukhopadhyay', N('Hemanta Mukhopadhyay', 'হেমন্ত মুখোপাধ্যায়', 'हेमन्त मुखोपाध्याय'), 22.51485, 88.40143, ['orange'], { alias: ['Ruby', 'Ruby Crossing'] }),
  S('vip_bazar', N('VIP Bazar', 'ভি আই পি বাজার', 'वी.आई.पी. बाज़ार'), 22.52468, 88.39623, ['orange']),
  S('ritwik_ghatak', N('Ritwik Ghatak', 'ঋত্বিক ঘটক', 'ऋत्विक घटक'), 22.533, 88.39642, ['orange'], { alias: ['Uttar Panchanna Gram', 'Topsia', 'Bantala Road'] }),
  S('barun_sengupta', N('Barun Sengupta', 'বরুণ সেনগুপ্ত', 'वरुण सेन गुप्ता'), 22.54381, 88.39928, ['orange'], { alias: ['Science City'] }),
  S('beleghata', N('Beleghata', 'বেলেঘাটা'), 22.55071, 88.40399, ['orange'], { alias: ['Beliaghata'] }),
  // Beleghata–IT Centre: OSM station outlines (construction).
  S('gour_kishore_ghosh', N('Gour Kishore Ghosh'), 22.56112, 88.41467, ['orange'], { alias: ['Chingrighata'] }),
  S('nalban', N('Nalban'), 22.57133, 88.42009, ['orange'], { alias: ['Nicco Park'] }),
  S('nabadiganta', N('Nabadiganta'), 22.58093, 88.43703, ['orange'], { alias: ['Technopolis'] }),
  S('nazrul_tirtha', N('Nazrul Tirtha'), 22.58162, 88.45239, ['orange'], { alias: ['New Town Action Area 1A'] }),
  S('swapnabhor', N('Swapnabhor'), 22.58005, 88.46291, ['orange'], { alias: ['Swapno Bhor', 'New Town Action Area 1B'] }),
  S('biswa_bangla', N('Biswa Bangla Convention Centre'), 22.58247, 88.47312, ['orange'], { alias: ['Biswa Bangla'] }),
  S('shiksha_tirtha', N('Shiksha Tirtha'), 22.59056, 88.47472, ['orange'], { alias: ['Jatragachhi', 'Siksha Tirtha'] }),
  S('mothers_wax_museum', N("Mother's Wax Museum", 'মাদার্স ওয়াক্স মিউজিয়াম'), 22.60223, 88.4706, ['orange'], { alias: ['New Town Action Area 2'] }),
  S('eco_park', N('Eco Park'), 22.61116, 88.46716, ['orange'], { alias: ['Prakriti Tirtha'] }),
  S('mangaldeep', N('Mangaldeep'), 22.61996, 88.46047, ['orange']),
  S('city_centre_2', N('City Centre 2'), 22.62103, 88.45338, ['orange'], { alias: ['City Centre II'] }),
  S('chinar_park', N('Chinar Park'), 22.62265, 88.44419, ['orange']),
  S('vip_road', N('VIP Road'), 22.63098, 88.43441, ['orange'], { alias: ['Teghoria', 'Haldiram'] }),
  S('jai_hind', N('Jai Hind', 'জয় হিন্দ', 'जय हिंद'), 22.64731, 88.4373, ['yellow', 'orange'], { connects: ['flight'], alias: ['Biman Bandar', 'Airport', 'Netaji Subhash Chandra Bose International Airport'] }),

  // ── Yellow (Line 4) ──
  S('dum_dum_cantonment', N('Dum Dum Cantonment', 'দমদম ক্যান্টনমেন্ট'), 22.63759, 88.41216, ['yellow'], { connects: ['train'] }),
  S('jessore_road', N('Jessore Road', 'যশোহর রোড'), 22.63926, 88.42977, ['yellow']),
  // OSM building outline "Birati" on Jessore Road (construction).
  S('birati', N('Birati'), 22.65897, 88.44138, ['yellow'], { geoApprox: true }),
  // Not in OSM: on Jessore Road between Birati and New Barrackpore.
  S('michael_nagar', N('Michael Nagar'), 22.67, 88.4458, ['yellow'], { geoApprox: true }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

// Bengali for stations OSM has not named yet (hand-written).
const BN_EXTRA: Record<string, string> = {"Mominpur": "মোমিনপুর", "Khidirpur": "খিদিরপুর", "Victoria": "ভিক্টোরিয়া", "Gour Kishore Ghosh": "গৌরকিশোর ঘোষ", "Nalban": "নলবন", "Nabadiganta": "নবদিগন্ত", "Nazrul Tirtha": "নজরুল তীর্থ", "Swapnabhor": "স্বপ্নভোর", "Biswa Bangla Convention Centre": "বিশ্ব বাংলা কনভেনশন সেন্টার", "Shiksha Tirtha": "শিক্ষাতীর্থ", "Eco Park": "ইকো পার্ক", "Mangaldeep": "মঙ্গলদীপ", "City Centre 2": "সিটি সেন্টার ২", "Chinar Park": "চিনার পার্ক", "VIP Road": "ভিআইপি রোড", "Birati": "বিরাটি", "Michael Nagar": "মাইকেল নগর"};
for (const st of stations) if (!st.name.bn && BN_EXTRA[st.name.en]) st.name.bn = BN_EXTRA[st.name.en];
// Official-language names with no source spelling: transliterated (see kolkata.fill.ts); real names win.
for (const [id, n] of Object.entries(kolkataFill)) if (stationMap[id]) for (const [l, v] of Object.entries(n)) (stationMap[id].name as Record<string, string>)[l] ??= v as string;

const XFER = (station: string, a: string, b: string, time: number, en?: string, bn?: string, hi?: string) => {
  const note = en ? { note: { en, ...(bn ? { bn } : {}), ...(hi ? { hi } : {}) } } : {};
  return [{ station, from: a, to: b, time, ...note }, { station, from: b, to: a, time, ...note }];
};

export const kolkata: City = {
  id: 'kolkata',
  name: { en: 'Kolkata', bn: 'কলকাতা', hi: 'कोलकाता' },
  agency: 'Metro Railway',
  languages: ['bn', 'hi'],
  asOf: '2026-10-10',
  sources: [
    'Metro Railway Kolkata / Wikipedia line articles — station order and opening dates',
    'Swarajya 29 Sep 2026, Metro Rail News Sep 2026 — Orange Beleghata–IT Centre trials 10 Oct, target Dec 2026',
    'News Sep 2026 — Kavi Subhash (Blue) still closed for reconstruction',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1200,
  mapH: 1100,
  lines: [
    {
      // ~6 min peak / 10 min off-peak (Metro Railway timetable, approx.).
      id: 'blue', short: '1', color: '#1e5bc6', colorDark: '#5b8ef0',
      name: { en: 'Blue Line', bn: 'ব্লু লাইন', hi: 'ब्लू लाइन' },
      stations: BLUE, headway: { peak: 6, offPeak: 10 }, service: { first: '06:00', last: '22:30' },
      timetable: {
        source: 'https://mtp.indianrailways.gov.in/view_section.jsp?lang=0&id=0,2,630,652', asOf: 'Mon-Fri w.',
        weekday: {'first': {'down': '06:00', 'up': '06:00'}, 'last': {'down': '22:30', 'up': '22:18'}, 'bands': [{'from': '06:15', 'to': '07:00', 'every': 12}, {'from': '07:00', 'to': '08:00', 'every': 11}, {'from': '08:00', 'to': '09:00', 'every': 10}, {'from': '09:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '17:00', 'every': 7}, {'from': '17:00', 'to': '19:00', 'every': 6}, {'from': '19:00', 'to': '21:00', 'every': 7}, {'from': '21:00', 'to': '22:00', 'every': 8}, {'from': '22:00', 'to': '22:43', 'every': 15}], 'startsAt': {'noapara': {'up': ['06:00', '06:15', '06:35', '06:50', '07:14', '07:54', '08:30', '09:00', '09:12', '09:36', '09:54', '16:50', '17:32', '21:14']}, 'mahanayak_uttam_kumar': {'down': ['06:10', '06:25', '06:35', '06:45', '06:55', '08:19', '09:09', '17:24']}, 'dum_dum': {'up': ['08:48']}}, 'departures': {'down': ['06:00', '06:20', '06:35', '06:50', '07:00', '07:14', '07:25', '07:36', '07:46', '07:58', '08:11', '08:21', '08:31', '08:40', '08:50', '09:00', '09:07', '09:14', '09:20', '09:26', '09:32', '09:38', '09:45', '09:51', '09:57', '10:03', '10:09', '10:15', '10:21', '10:27', '10:33', '10:39', '10:45', '10:51', '10:57', '11:03', '11:09', '11:16', '11:23', '11:30', '11:38', '11:45', '11:52', '11:58', '12:05', '12:12', '12:19', '12:26', '12:33', '12:40', '12:47', '12:54', '13:01', '13:08', '13:15', '13:22', '13:28', '13:36', '13:43', '13:50', '13:57', '14:04', '14:11', '14:18', '14:25', '14:32', '14:39', '14:46', '14:53', '15:00', '15:07', '15:14', '15:21', '15:28', '15:35', '15:42', '15:48', '15:56', '16:03', '16:10', '16:17', '16:24', '16:31', '16:38', '16:45', '16:52', '16:59', '17:05', '17:15', '17:22', '17:29', '17:35', '17:41', '17:47', '17:53', '17:59', '18:05', '18:10', '18:17', '18:23', '18:29', '18:35', '18:41', '18:47', '18:53', '18:59', '19:05', '19:12', '19:19', '19:26', '19:33', '19:40', '19:47', '19:54', '20:01', '20:08', '20:15', '20:22', '20:27', '20:36', '20:43', '20:50', '20:57', '21:04', '21:11', '21:19', '21:27', '21:35', '21:45', '22:00', '22:15', '22:30'], 'up': ['06:00', '06:15', '06:30', '06:55', '07:18', '07:28', '07:38', '07:53', '08:02', '08:09', '08:16', '08:30', '08:42', '08:48', '09:00', '09:10', '09:18', '09:24', '09:36', '09:42', '09:54', '10:00', '10:06', '10:12', '10:18', '10:24', '10:30', '10:36', '10:42', '10:48', '10:55', '11:01', '11:08', '11:14', '11:23', '11:30', '11:36', '11:42', '11:48', '11:54', '12:05', '12:12', '12:19', '12:26', '12:33', '12:40', '12:47', '12:54', '13:01', '13:08', '13:15', '13:22', '13:29', '13:36', '13:43', '13:50', '13:57', '14:04', '14:11', '14:18', '14:25', '14:32', '14:39', '14:46', '14:53', '15:00', '15:07', '15:14', '15:21', '15:28', '15:35', '15:42', '15:49', '15:56', '16:03', '16:10', '16:17', '16:24', '16:31', '16:38', '16:47', '16:54', '17:01', '17:08', '17:14', '17:20', '17:30', '17:38', '17:44', '17:50', '17:56', '18:02', '18:08', '18:14', '18:20', '18:26', '18:32', '18:38', '18:44', '18:50', '18:56', '19:03', '19:10', '19:16', '19:22', '19:32', '19:38', '19:44', '19:51', '19:58', '20:05', '20:11', '20:21', '20:28', '20:35', '20:42', '20:50', '20:57', '21:18', '21:28', '21:38', '21:48', '22:03', '22:18']}},
        saturday: {'first': {'down': '06:00', 'up': '06:00'}, 'last': {'down': '22:30', 'up': '22:18'}, 'bands': [{'from': '06:15', 'to': '07:00', 'every': 12}, {'from': '07:00', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '12:00', 'every': 7}, {'from': '12:00', 'to': '15:00', 'every': 8}, {'from': '15:00', 'to': '21:00', 'every': 7}, {'from': '21:00', 'to': '22:00', 'every': 10}, {'from': '22:00', 'to': '22:43', 'every': 15}], 'startsAt': {'noapara': {'up': ['06:00', '06:15', '06:35', '06:50', '07:14', '07:52', '08:13', '08:48', '09:09', '15:28', '21:14']}, 'mahanayak_uttam_kumar': {'down': ['06:10', '06:25', '06:35', '06:45', '06:55', '08:28', '08:47', '15:34']}}, 'departures': {'down': ['06:00', '06:20', '06:35', '06:50', '07:00', '07:15', '07:25', '07:35', '07:46', '07:56', '08:07', '08:17', '08:27', '08:37', '08:47', '08:55', '09:02', '09:09', '09:16', '09:23', '09:30', '09:37', '09:44', '09:51', '09:58', '10:05', '10:12', '10:19', '10:26', '10:33', '10:40', '10:47', '10:54', '11:01', '11:08', '11:15', '11:22', '11:29', '11:36', '11:43', '11:50', '11:57', '12:04', '12:12', '12:20', '12:28', '12:36', '12:44', '12:52', '13:00', '13:08', '13:16', '13:24', '13:32', '13:40', '13:48', '13:56', '14:04', '14:12', '14:20', '14:28', '14:36', '14:44', '14:52', '15:00', '15:07', '15:14', '15:28', '15:35', '15:42', '15:49', '15:56', '16:03', '16:10', '16:17', '16:24', '16:31', '16:38', '16:45', '16:52', '16:59', '17:06', '17:13', '17:20', '17:27', '17:34', '17:41', '17:48', '17:55', '18:02', '18:09', '18:16', '18:23', '18:30', '18:37', '18:44', '18:51', '18:58', '19:05', '19:12', '19:19', '19:26', '19:33', '19:40', '19:47', '19:54', '20:01', '20:08', '20:15', '20:22', '20:30', '20:40', '20:50', '21:00', '21:10', '21:20', '21:30', '21:40', '21:50', '22:00', '22:15', '22:30'], 'up': ['06:00', '06:15', '06:30', '06:55', '07:18', '07:28', '07:38', '07:53', '08:00', '08:12', '08:21', '08:28', '08:35', '08:49', '08:56', '09:10', '09:17', '09:24', '09:31', '09:38', '09:45', '09:52', '09:59', '10:06', '10:13', '10:20', '10:27', '10:34', '10:41', '10:48', '10:55', '11:02', '11:09', '11:16', '11:23', '11:30', '11:37', '11:44', '11:51', '11:58', '12:05', '12:13', '12:19', '12:29', '12:37', '12:45', '12:53', '13:01', '13:09', '13:17', '13:25', '13:33', '13:41', '13:49', '13:57', '14:05', '14:13', '14:21', '14:29', '14:37', '14:45', '14:53', '15:00', '15:07', '15:14', '15:26', '15:34', '15:42', '15:49', '15:56', '16:03', '16:10', '16:17', '16:24', '16:31', '16:38', '16:45', '16:52', '16:59', '17:06', '17:13', '17:20', '17:27', '17:34', '17:41', '17:48', '17:55', '18:02', '18:09', '18:16', '18:23', '18:30', '18:37', '18:44', '18:51', '18:58', '19:05', '19:12', '19:19', '19:26', '19:33', '19:40', '19:47', '19:54', '20:01', '20:08', '20:16', '20:24', '20:31', '20:38', '20:48', '20:58', '21:18', '21:28', '21:38', '21:48', '22:03', '22:18']}},
        sunday: {'first': {'down': '09:00', 'up': '09:00'}, 'last': {'down': '22:30', 'up': '22:18'}, 'bands': [{'from': '09:00', 'to': '10:00', 'every': 14}, {'from': '10:00', 'to': '13:00', 'every': 12}, {'from': '13:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '18:00', 'every': 8}, {'from': '18:00', 'to': '20:00', 'every': 10}, {'from': '20:00', 'to': '21:00', 'every': 12}, {'from': '21:00', 'to': '22:43', 'every': 15}], 'startsAt': {'noapara': {'up': ['09:00', '09:00', '09:10', '09:22', '09:34', '12:55', '16:30', '17:24', '21:46']}, 'mahanayak_uttam_kumar': {'down': ['09:00', '09:00', '09:15', '09:30', '13:18', '14:08', '17:30']}}, 'departures': {'down': ['09:00', '09:14', '09:28', '09:42', '09:56', '10:08', '10:20', '10:32', '10:44', '10:56', '11:08', '11:20', '11:32', '11:44', '11:56', '12:08', '12:20', '12:32', '12:44', '12:55', '13:12', '13:25', '13:35', '13:45', '14:02', '14:15', '14:25', '14:35', '14:45', '14:55', '15:05', '15:15', '15:25', '15:35', '15:45', '15:55', '16:05', '16:15', '16:25', '16:37', '16:45', '16:53', '17:01', '17:09', '17:24', '17:33', '17:41', '17:49', '17:57', '18:05', '18:15', '18:25', '18:35', '18:45', '18:55', '19:05', '19:15', '19:25', '19:35', '19:45', '19:56', '20:07', '20:20', '20:32', '20:45', '21:00', '21:15', '21:30', '21:45', '22:00', '22:15', '22:30'], 'up': ['09:00', '09:13', '09:25', '09:37', '09:49', '10:00', '10:12', '10:24', '10:36', '10:48', '11:00', '11:12', '11:24', '11:36', '11:48', '12:00', '12:12', '12:24', '12:36', '12:48', '13:00', '13:08', '13:18', '13:30', '13:40', '13:50', '14:00', '14:10', '14:20', '14:30', '14:40', '14:50', '15:00', '15:10', '15:20', '15:30', '15:40', '15:50', '16:00', '16:10', '16:20', '16:30', '16:40', '16:46', '16:54', '17:04', '17:12', '17:21', '17:28', '17:37', '17:44', '17:51', '17:59', '18:07', '18:16', '18:28', '18:38', '18:47', '18:56', '19:08', '19:18', '19:28', '19:42', '19:53', '20:07', '20:22', '20:35', '20:50', '21:04', '21:18', '21:28', '21:48', '22:03', '22:18']}},
      },
      sections: [
        {
          // Platforms closed 28 Jul 2025 (pier cracks); rebuild ongoing, no date announced.
          from: 'shahid_khudiram', to: 'kavi_subhash', status: 'construction', opens: '2027',
          note: { en: 'Kavi Subhash closed for reconstruction — trains terminate at Shahid Khudiram', bn: 'কবি সুভাষ পুনর্নির্মাণের জন্য বন্ধ — ট্রেন শহিদ ক্ষুদিরাম পর্যন্ত', hi: 'कवि सुभाष पुनर्निर्माण के लिए बंद — ट्रेनें शहीद खुदीराम तक' },
        },
      ],
    },
    {
      // 8 min Mon–Sat, 15 min Sundays (2025 timetable).
      id: 'green', short: '2', color: '#1f9a48', colorDark: '#40c06b',
      name: { en: 'Green Line', bn: 'গ্রিন লাইন', hi: 'ग्रीन लाइन' },
      stations: GREEN, headway: { peak: 8, offPeak: 15 }, service: { first: '06:00', last: '22:30' },
      timetable: {
        source: 'https://mtp.indianrailways.gov.in/view_section.jsp?lang=0&id=0,2,630,658', asOf: 'Mon-Fri w.',
        weekday: {'first': {'up': '06:00', 'down': '06:09'}, 'last': {'up': '22:30', 'down': '22:30'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 15}, {'from': '08:00', 'to': '09:00', 'every': 10}, {'from': '09:00', 'to': '12:00', 'every': 6}, {'from': '12:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '21:00', 'every': 6}, {'from': '21:00', 'to': '22:30', 'every': 15}], 'departures': {'up': ['06:00', '06:15', '06:30', '06:45', '07:00', '07:15', '07:30', '07:45', '08:00', '08:10', '08:20', '08:30', '08:40', '08:50', '09:00', '09:06', '09:12', '09:18', '09:24', '09:30', '09:36', '09:42', '09:48', '09:54', '10:00', '10:06', '10:12', '10:18', '10:24', '10:30', '10:36', '10:42', '10:48', '10:54', '11:00', '11:06', '11:12', '11:18', '11:24', '11:30', '11:36', '11:42', '11:48', '11:54', '12:00', '12:10', '12:20', '12:30', '12:40', '12:50', '13:00', '13:10', '13:20', '13:30', '13:40', '13:50', '14:00', '14:10', '14:20', '14:30', '14:40', '14:50', '15:00', '15:10', '15:20', '15:30', '15:40', '15:50', '16:00', '16:10', '16:20', '16:30', '16:40', '16:50', '17:00', '17:06', '17:12', '17:18', '17:24', '17:30', '17:36', '17:42', '17:48', '17:54', '18:00', '18:06', '18:12', '18:18', '18:24', '18:30', '18:36', '18:42', '18:48', '18:54', '19:00', '19:06', '19:12', '19:18', '19:24', '19:30', '19:36', '19:42', '19:48', '19:54', '20:00', '20:06', '20:12', '20:18', '20:24', '20:30', '20:45', '21:00', '21:15', '21:30', '21:45', '22:00', '22:15', '22:30'], 'down': ['06:09', '06:24', '06:39', '06:54', '07:09', '07:24', '07:34', '07:44', '07:54', '08:04', '08:14', '08:24', '08:37', '08:49', '09:01', '09:07', '09:19', '09:31', '09:37', '09:43', '09:49', '09:55', '10:01', '10:07', '10:13', '10:19', '10:25', '10:31', '10:37', '10:43', '10:49', '10:55', '11:01', '11:07', '11:13', '11:19', '11:25', '11:35', '11:45', '11:55', '12:05', '12:15', '12:25', '12:35', '12:45', '12:55', '13:05', '13:15', '13:25', '13:35', '13:45', '13:55', '14:05', '14:15', '14:25', '14:35', '14:45', '14:55', '15:05', '15:15', '15:25', '15:35', '15:45', '15:55', '16:05', '16:15', '16:25', '16:31', '16:37', '16:43', '16:49', '16:55', '17:01', '17:07', '17:13', '17:19', '17:25', '17:31', '17:37', '17:43', '17:49', '17:55', '18:01', '18:07', '18:13', '18:19', '18:25', '18:31', '18:37', '18:43', '18:49', '18:55', '19:01', '19:07', '19:13', '19:19', '19:25', '19:31', '19:37', '19:43', '19:49', '19:55', '20:01', '20:16', '20:31', '20:46', '21:01', '21:16', '21:31', '21:46', '22:01', '22:16', '22:30']}, 'startsAt': {'city_centre': {'down': ['08:37', '08:49', '09:01', '09:19', '09:31']}}},
        saturday: {'first': {'up': '06:00', 'down': '06:09'}, 'last': {'up': '22:30', 'down': '22:30'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 15}, {'from': '08:00', 'to': '09:00', 'every': 10}, {'from': '09:00', 'to': '10:00', 'every': 8}, {'from': '10:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '12:00', 'every': 8}, {'from': '12:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '18:00', 'every': 8}, {'from': '18:00', 'to': '19:00', 'every': 6}, {'from': '19:00', 'to': '20:00', 'every': 8}, {'from': '20:00', 'to': '21:00', 'every': 10}, {'from': '21:00', 'to': '22:30', 'every': 15}], 'departures': {'up': ['06:00', '06:15', '06:30', '06:45', '07:00', '07:15', '07:30', '07:45', '08:00', '08:10', '08:20', '08:30', '08:40', '08:50', '09:00', '09:08', '09:16', '09:24', '09:32', '09:40', '09:46', '09:52', '09:58', '10:04', '10:10', '10:16', '10:22', '10:28', '10:34', '10:40', '10:48', '10:56', '11:04', '11:12', '11:20', '11:28', '11:36', '11:44', '11:52', '12:00', '12:10', '12:20', '12:30', '12:40', '12:50', '13:00', '13:10', '13:20', '13:30', '13:40', '13:50', '14:00', '14:10', '14:20', '14:30', '14:40', '14:50', '15:00', '15:10', '15:20', '15:30', '15:40', '15:50', '16:00', '16:10', '16:20', '16:30', '16:40', '16:50', '17:00', '17:08', '17:16', '17:24', '17:32', '17:40', '17:46', '17:52', '17:58', '18:04', '18:10', '18:16', '18:22', '18:28', '18:34', '18:40', '18:48', '18:56', '19:04', '19:12', '19:20', '19:28', '19:36', '19:44', '19:52', '20:00', '20:10', '20:20', '20:30', '20:45', '21:00', '21:15', '21:30', '21:45', '22:00', '22:15', '22:30'], 'down': ['06:09', '06:24', '06:39', '06:54', '07:09', '07:23', '07:33', '07:43', '07:53', '08:03', '08:13', '08:23', '08:31', '08:39', '08:47', '08:55', '09:03', '09:11', '09:17', '09:29', '09:35', '09:41', '09:47', '09:53', '10:05', '10:13', '10:21', '10:29', '10:37', '10:45', '10:53', '11:01', '11:09', '11:17', '11:25', '11:35', '11:45', '11:55', '12:05', '12:15', '12:25', '12:35', '12:45', '12:55', '13:05', '13:15', '13:25', '13:35', '13:45', '13:55', '14:05', '14:15', '14:25', '14:35', '14:45', '14:55', '15:05', '15:15', '15:25', '15:35', '15:45', '15:55', '16:05', '16:15', '16:25', '16:33', '16:41', '16:49', '16:57', '17:05', '17:11', '17:17', '17:23', '17:29', '17:35', '17:41', '17:47', '17:53', '17:59', '18:05', '18:13', '18:21', '18:29', '18:37', '18:45', '18:53', '19:01', '19:09', '19:17', '19:25', '19:35', '19:45', '19:55', '20:05', '20:16', '20:31', '20:46', '21:01', '21:16', '21:31', '21:46', '22:01', '22:16', '22:30']}, 'startsAt': {'city_centre': {'down': ['09:29', '10:05']}}},
        sunday: {'first': {'up': '09:00', 'down': '09:02'}, 'last': {'up': '22:30', 'down': '22:30'}, 'bands': [{'from': '09:00', 'to': '22:30', 'every': 15}], 'departures': {'up': ['09:00', '09:15', '09:30', '09:45', '10:00', '10:15', '10:30', '10:45', '11:00', '11:15', '11:30', '11:45', '12:00', '12:15', '12:30', '12:45', '13:00', '13:15', '13:30', '13:45', '14:00', '14:15', '14:30', '14:45', '15:00', '15:15', '15:30', '15:45', '16:00', '16:15', '16:30', '16:45', '17:00', '17:15', '17:30', '17:45', '18:00', '18:15', '18:30', '18:45', '19:00', '19:15', '19:30', '19:45', '20:00', '20:15', '20:30', '20:45', '21:00', '21:15', '21:30', '21:45', '22:00', '22:15', '22:30'], 'down': ['09:02', '09:17', '09:32', '09:47', '10:02', '10:17', '10:32', '10:47', '11:02', '11:17', '11:32', '11:47', '12:02', '12:17', '12:32', '12:47', '13:02', '13:17', '13:32', '13:47', '14:02', '14:17', '14:32', '14:47', '15:02', '15:17', '15:32', '15:47', '16:02', '16:17', '16:32', '16:47', '17:02', '17:17', '17:32', '17:47', '18:02', '18:17', '18:32', '18:47', '19:02', '19:17', '19:32', '19:47', '20:02', '20:17', '20:32', '20:47', '21:02', '21:17', '21:32', '21:47', '22:02', '22:17', '22:30']}, 'startsAt': {'city_centre': {'down': ['09:00']}}},
      },
    },
    {
      // ~21 min, weekdays + Saturday afternoons only (no Sunday service).
      id: 'purple', short: '3', color: '#8e2fbf', colorDark: '#b56be0',
      name: { en: 'Purple Line', bn: 'পার্পল লাইন', hi: 'पर्पल लाइन' },
      stations: PURPLE, headway: { peak: 21, offPeak: 21 }, service: { first: '06:40', last: '21:26' },
      timetable: {
        source: 'https://mtp.indianrailways.gov.in/view_section.jsp?lang=0&id=0,2,630,659', asOf: 'Mon-Fri ti',
        weekday: {'first': {'up': '06:40', 'down': '07:03'}, 'last': {'up': '21:05', 'down': '21:26'}, 'bands': [{'from': '06:40', 'to': '07:00', 'every': 23}, {'from': '07:00', 'to': '21:05', 'every': 21}], 'departures': {'up': ['06:40', '07:03', '07:26', '07:47', '08:08', '08:29', '08:50', '09:11', '09:32', '09:53', '10:14', '10:35', '10:56', '11:17', '11:38', '11:59', '12:20', '12:41', '13:02', '13:23', '13:44', '14:05', '14:26', '14:47', '15:08', '15:29', '15:50', '16:11', '16:32', '16:53', '17:14', '17:35', '17:56', '18:17', '18:38', '18:59', '19:20', '19:41', '20:02', '20:23', '20:44', '21:05'], 'down': ['07:03', '07:25', '07:47', '08:08', '08:29', '08:50', '09:11', '09:32', '09:53', '10:14', '10:35', '10:56', '11:17', '11:38', '11:59', '12:20', '12:41', '13:02', '13:23', '13:44', '14:05', '14:26', '14:47', '15:08', '15:29', '15:50', '16:11', '16:32', '16:53', '17:14', '17:35', '17:56', '18:17', '18:38', '18:59', '19:20', '19:41', '20:02', '20:23', '20:44', '21:05', '21:26']}},
        saturday: {'first': {'up': '13:25', 'down': '13:49'}, 'last': {'up': '20:11', 'down': '20:32'}, 'bands': [{'from': '13:25', 'to': '14:00', 'every': 24}, {'from': '14:00', 'to': '20:11', 'every': 21}], 'departures': {'up': ['13:25', '13:53', '14:14', '14:35', '14:56', '15:17', '15:38', '15:59', '16:20', '16:41', '17:02', '17:23', '17:44', '18:05', '18:26', '18:47', '19:08', '19:29', '19:50', '20:11'], 'down': ['13:49', '14:14', '14:35', '14:56', '15:17', '15:38', '15:59', '16:20', '16:41', '17:02', '17:23', '17:44', '18:05', '18:26', '18:47', '19:08', '19:29', '19:50', '20:11', '20:32']}},
        sunday: {'closed': true},
      },
      sections: [
        { from: 'majerhat', to: 'esplanade', status: 'construction', opens: '2029' },
      ],
    },
    {
      // Sparse service on the open stub (≈20–25 min, weekdays).
      id: 'orange', short: '6', color: '#f47421', colorDark: '#ff9a52',
      name: { en: 'Orange Line', bn: 'অরেঞ্জ লাইন', hi: 'ऑरेंज लाइन' },
      stations: ORANGE, headway: { peak: 20, offPeak: 25 }, service: { first: '08:10', last: '20:45' },
      timetable: {
        source: 'https://mtp.indianrailways.gov.in/view_section.jsp?lang=0&id=0,2,630,663', asOf: 'Mon-Fri on',
        weekday: {'first': {'up': '08:10'}, 'last': {'up': '20:45'}, 'bands': [{'from': '07:40', 'to': '08:00', 'every': 30}, {'from': '08:00', 'to': '09:00', 'every': 28}, {'from': '09:00', 'to': '20:20', 'every': 25}], 'departures': {'up': ['08:10', '08:40', '09:05', '09:30', '09:55', '10:20', '10:45', '11:10', '11:35', '12:00', '12:25', '12:50', '13:15', '13:40', '14:05', '14:30', '14:55', '15:20', '15:45', '16:10', '16:35', '17:00', '17:25', '17:50', '18:15', '18:40', '19:05', '19:30', '19:55', '20:20', '20:45']}},
        saturday: {'closed': true},
        sunday: {'closed': true},
      },
      sections: [
        // Trial runs from 10 Oct 2026; passenger target "by Christmas"/31 Dec 2026.
        { from: 'beleghata', to: 'salt_lake_sector_v', status: 'construction', opens: '2026-12' },
        // Earlier "airport by end-2026" target; no current date — estimate.
        { from: 'salt_lake_sector_v', to: 'jai_hind', status: 'construction', opens: '2027' },
      ],
    },
    {
      // 120 weekday trips 07:18–21:30 ≈ 14 min; 18 min at weekends.
      id: 'yellow', short: '4', color: '#e2b100', colorDark: '#f5cf3a',
      name: { en: 'Yellow Line', bn: 'ইয়েলো লাইন', hi: 'येलो लाइन' },
      stations: YELLOW, headway: { peak: 14, offPeak: 18 }, service: { first: '07:18', last: '21:20' },
      timetable: {
        source: 'https://mtp.indianrailways.gov.in/view_section.jsp?lang=0&id=0,2,630,671', asOf: 'Mon-Fri w.',
        weekday: {'first': {'up': '07:18', 'down': '07:40'}, 'last': {'up': '21:00', 'down': '21:20'}, 'bands': [{'from': '07:40', 'to': '08:00', 'every': 20}, {'from': '08:00', 'to': '13:00', 'every': 12}, {'from': '13:00', 'to': '14:00', 'every': 15}, {'from': '14:00', 'to': '16:00', 'every': 18}, {'from': '16:00', 'to': '20:00', 'every': 12}, {'from': '20:00', 'to': '21:00', 'every': 18}, {'from': '21:00', 'to': '21:20', 'every': 20}], 'departures': {'up': ['07:18', '07:38', '07:58', '08:16', '08:28', '08:40', '08:52', '09:04', '09:16', '09:28', '09:40', '09:52', '10:04', '10:16', '10:28', '10:40', '10:52', '11:04', '11:16', '11:28', '11:40', '11:52', '12:04', '12:16', '12:28', '12:40', '12:52', '13:04', '13:22', '13:40', '13:58', '14:16', '14:34', '14:52', '15:10', '15:28', '15:46', '16:04', '16:16', '16:28', '16:40', '16:52', '17:04', '17:16', '17:28', '17:40', '17:52', '18:04', '18:16', '18:28', '18:40', '18:52', '19:04', '19:16', '19:28', '19:46', '20:04', '20:22', '20:40', '21:00'], 'down': ['07:40', '08:00', '08:17', '08:36', '08:47', '08:59', '09:11', '09:23', '09:36', '09:48', '10:00', '10:12', '10:24', '10:36', '10:48', '11:00', '11:12', '11:24', '11:36', '11:48', '12:00', '12:12', '12:24', '12:36', '12:48', '13:00', '13:12', '13:24', '13:42', '14:00', '14:18', '14:36', '14:54', '15:12', '15:30', '15:48', '16:06', '16:24', '16:36', '16:48', '17:00', '17:12', '17:24', '17:36', '17:48', '18:00', '18:12', '18:24', '18:36', '18:48', '19:00', '19:12', '19:24', '19:36', '19:48', '20:06', '20:24', '20:42', '21:00', '21:20']}},
        saturday: {'first': {'up': '07:18', 'down': '07:40'}, 'last': {'up': '21:00', 'down': '21:20'}, 'bands': [{'from': '07:40', 'to': '08:00', 'every': 20}, {'from': '08:00', 'to': '20:00', 'every': 18}, {'from': '20:00', 'to': '21:20', 'every': 20}], 'departures': {'up': ['07:18', '07:38', '07:58', '08:16', '08:34', '08:52', '09:10', '09:28', '09:46', '10:04', '10:22', '10:40', '10:58', '11:16', '11:34', '11:52', '12:10', '12:28', '12:46', '13:04', '13:22', '13:40', '13:58', '14:16', '14:34', '14:52', '15:10', '15:28', '15:46', '16:04', '16:22', '16:40', '16:58', '17:16', '17:34', '17:52', '18:10', '18:28', '18:46', '19:04', '19:22', '19:40', '20:00', '20:20', '20:40', '21:00'], 'down': ['07:40', '08:00', '08:18', '08:35', '08:55', '09:12', '09:30', '09:48', '10:06', '10:24', '10:42', '11:00', '11:18', '11:36', '11:54', '12:12', '12:30', '12:48', '13:06', '13:24', '13:42', '14:00', '14:18', '14:36', '14:54', '15:12', '15:30', '15:48', '16:06', '16:24', '16:42', '17:00', '17:18', '17:36', '17:54', '18:12', '18:30', '18:48', '19:06', '19:24', '19:42', '20:00', '20:20', '20:40', '21:00', '21:20']}},
        sunday: {'first': {'up': '09:18', 'down': '09:40'}, 'last': {'up': '21:00', 'down': '21:20'}, 'bands': [{'from': '09:40', 'to': '10:00', 'every': 20}, {'from': '10:00', 'to': '20:00', 'every': 18}, {'from': '20:00', 'to': '21:20', 'every': 21}], 'departures': {'up': ['09:18', '09:38', '09:58', '10:16', '10:34', '10:52', '11:10', '11:28', '11:46', '12:04', '12:22', '12:40', '12:58', '13:16', '13:34', '13:52', '14:10', '14:28', '14:46', '15:04', '15:22', '15:40', '15:58', '16:16', '16:34', '16:52', '17:10', '17:28', '17:46', '18:04', '18:22', '18:40', '18:58', '19:16', '19:34', '19:54', '20:15', '20:36', '21:00'], 'down': ['09:40', '10:00', '10:18', '10:36', '10:54', '11:12', '11:30', '11:48', '12:06', '12:24', '12:42', '13:00', '13:18', '13:36', '13:54', '14:12', '14:30', '14:48', '15:06', '15:24', '15:42', '16:00', '16:17', '16:36', '16:54', '17:11', '17:30', '17:48', '18:06', '18:24', '18:42', '19:00', '19:18', '19:36', '19:54', '20:14', '20:35', '20:56', '21:20']}},
      },
      sections: [
        { from: 'jai_hind', to: 'michael_nagar', status: 'construction', opens: '2029' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: kolkataTracks,
  segments: geoSegments({ stations: stationMap }, [BLUE, GREEN, PURPLE, ORANGE, YELLOW]),
  transfers: [
    ...XFER('esplanade', 'blue', 'green', 5, 'Long underground passage', 'দীর্ঘ ভূগর্ভস্থ পথ', 'लंबा भूमिगत रास्ता'),
    ...XFER('esplanade', 'blue', 'purple', 5),
    ...XFER('esplanade', 'green', 'purple', 5),
    ...XFER('park_street', 'blue', 'purple', 4),
    ...XFER('noapara', 'blue', 'yellow', 3),
    ...XFER('kavi_subhash', 'blue', 'orange', 5, 'Separate elevated Orange Line station', 'আলাদা উড়াল অরেঞ্জ লাইন স্টেশন', 'अलग एलिवेटेड ऑरेंज लाइन स्टेशन'),
    ...XFER('salt_lake_sector_v', 'green', 'orange', 6, 'Footbridge to IT Centre station', 'আইটি সেন্টার স্টেশনে ফুটব্রিজ', 'आईटी सेंटर स्टेशन तक फुटब्रिज'),
    ...XFER('jai_hind', 'yellow', 'orange', 4),
  ],
  // Metro Railway Kolkata's station-to-station fare tables (mtp.indianrailways.gov.in):
  // one ticket across Blue, Green and Orange (cross-line trips up to ₹50); Purple and
  // Yellow have their own tables. The smart card's 5% bonus comes when recharging.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2, fare: 5 }, { upTo: 5, fare: 10 }, { upTo: 10, fare: 15 },
      { upTo: 20, fare: 20 }, { upTo: 999, fare: 25 },
    ],
    cardDiscount: 0,
    pairs: OFFICIAL_FARES.kolkata.find((t) => t.operator === 'kolkata'),
    operators: [
      { name: 'Purple Line', lines: ['purple'], fares: { mode: 'distance', slabs: [{ upTo: 2, fare: 5 }, { upTo: 5, fare: 10 }, { upTo: 10, fare: 15 }, { upTo: 999, fare: 20 }], cardDiscount: 0, pairs: OFFICIAL_FARES.kolkata.find((t) => t.operator === 'purple') } },
      { name: 'Yellow Line', lines: ['yellow'], fares: { mode: 'distance', slabs: [{ upTo: 2, fare: 5 }, { upTo: 5, fare: 10 }, { upTo: 10, fare: 15 }, { upTo: 999, fare: 20 }], cardDiscount: 0, pairs: OFFICIAL_FARES.kolkata.find((t) => t.operator === 'yellow') } },
    ],
  },
  geoFeatures: kolkataWater,
  landmarks: [
    { icon: 'howrah-bridge', name: { en: 'Howrah Bridge', bn: 'হাওড়া ব্রিজ', hi: 'हावड़ा ब्रिज' }, geo: [22.5851, 88.347], span: [[22.5862, 88.3432], [22.5843, 88.3498]] },
    { icon: 'victoria-memorial', name: { en: 'Victoria Memorial', bn: 'ভিক্টোরিয়া মেমোরিয়াল', hi: 'विक्टोरिया मेमोरियल' }, geo: [22.545, 88.3426] },
  ],
  // Blue is the N–S spine (Esplanade at the centre) bending east to Kavi
  // Subhash; Green runs W→E across it; Purple climbs from Joka to Park Street;
  // Orange rises from Kavi Subhash to Sector V, loops through New Town and
  // turns north to the airport where it meets Yellow.
  layout: {
    grid: 24,
    nodes: {
      dakshineswar: [9, 4], noapara: [14, 4], shyambazar: [10, 11], esplanade: [10, 20],
      park_street: [10, 23], mahanayak_uttam_kumar: [10, 32], kavi_subhash: [24, 36],
      howrah_maidan: [4, 17], salt_lake_sector_v: [24, 16],
      joka: [5, 35], majerhat: [5, 27],
      beleghata: [24, 22], shiksha_tirtha: [35, 16], eco_park: [35, 11], vip_road: [20, 8],
      jai_hind: [20, 4], michael_nagar: [20, 0],
    },
    runs: {
      'noapara>shyambazar': 'ortho',
      'howrah_maidan>esplanade': 'ortho',
      'esplanade>salt_lake_sector_v': 'ortho',
      'majerhat>park_street': 'diag',
      'mahanayak_uttam_kumar>kavi_subhash': 'diag',
      'eco_park>vip_road': 'diag',
    },
  },
};

export default kolkata;
