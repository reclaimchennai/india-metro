import { hyderabadFill } from './hyderabad.fill';
import type { City, StationDef, L10n } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { hyderabadWater } from './hyderabad.water';
import { hyderabadTracks } from './hyderabad.tracks';

/**
 * Hyderabad Metro Rail (Phase I; run by the state's HMRL since 1 May 2026, after it bought out L&T), as of
 * Oct 2026. Open: Red (Corridor I, Miyapur–LB Nagar), Green (Corridor II,
 * JBS Parade Ground–MGBS), Blue (Corridor III, Raidurg–Nagole).
 * Phase II has no Union sanction yet and no corridor is under construction.
 * Included as *planned*: the Old City extension of the Green Line,
 * MGBS–Chandrayangutta (7.5 km, 6 stations; road widening and land
 * acquisition under way, CM ordered tenders Aug 2026). The station list is
 * still not firm in the press — Salar Jung Museum, Charminar, Shalibanda,
 * Shamsher Gunj, Falaknuma, Chandrayangutta used here (HMRL counts 6).
 * The airport corridor (Nagole/Raidurg–RGIA) and other Phase II lines are
 * omitted: alignments are being redrawn.
 * Coordinates: © OpenStreetMap contributors (ODbL). Inter-station times are
 * estimated from geometry.
 */

const N = (en: string, te?: string, ur?: string, extra: Partial<L10n> = {}): L10n => ({
  en, ...(te ? { te } : {}), ...(ur ? { ur } : {}), ...extra,
});
const S = (
  id: string, name: L10n, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name, geo: [lat, lon], lines, ...extra });

const RED = [
  'miyapur', 'jntu_college', 'kphb_colony', 'kukatpally', 'balanagar', 'moosapet',
  'bharat_nagar', 'erragadda', 'esi_hospital', 'sr_nagar', 'ameerpet', 'punjagutta',
  'irrum_manzil', 'khairatabad', 'lakdi_ka_pul', 'assembly', 'nampally', 'gandhi_bhavan',
  'osmania_medical_college', 'mgbs', 'malakpet', 'new_market', 'musarambagh',
  'dilsukhnagar', 'chaitanyapuri', 'victoria_memorial', 'lb_nagar',
];
const BLUE = [
  'raidurg', 'hitec_city', 'durgam_cheruvu', 'madhapur', 'peddamma_gudi',
  'jubilee_hills_check_post', 'road_no_5_jubilee_hills', 'yusufguda', 'madhura_nagar',
  'ameerpet', 'begumpet', 'prakash_nagar', 'rasoolpura', 'paradise', 'parade_ground',
  'secunderabad_east', 'mettuguda', 'tarnaka', 'habsiguda', 'ngri', 'stadium', 'uppal', 'nagole',
];
const GREEN = [
  'jbs_parade_ground', 'parade_ground', 'secunderabad_west', 'gandhi_hospital', 'musheerabad',
  'rtc_x_roads', 'chikkadpally', 'narayanaguda', 'sultan_bazar', 'mgbs',
  // Old City extension (planned)
  'salar_jung_museum', 'charminar', 'shalibanda', 'shamsher_gunj', 'falaknuma', 'chandrayangutta',
];

const stations: StationDef[] = [
  // ── Red (Corridor I) ──
  S('miyapur', N('Miyapur', 'మియాపూర్', undefined, { ml: 'മിയാപൂർ' }), 17.49654, 78.37303, ['red']),
  S('jntu_college', N('JNTU College', 'జె.ఎన్.టి.యూ కాలేజి', undefined, { ml: 'ജെ എൻ ടി യു കോളേജ്' }), 17.49866, 78.38887, ['red']),
  S('kphb_colony', N('KPHB Colony', 'కె.పి.హెచ్.బి కాలనీ', undefined, { ml: 'കെ പി എച്ച് ബി കോളനി' }), 17.4938, 78.40177, ['red']),
  S('kukatpally', N('Kukatpally', 'కూక్కట్‌పల్లి', undefined, { ml: 'കുക്കട്ട്പള്ളി' }), 17.48521, 78.41158, ['red']),
  S('balanagar', N('Balanagar', 'బాలానగర్', 'بالا نگر', { ml: 'ബാലാനഗർ' }), 17.47687, 78.42191, ['red']),
  S('moosapet', N('Moosapet', 'మూసాపేట్', 'موسیٰ پیٹ', { ml: 'മൂസാപ്പേട്ട്' }), 17.47197, 78.42604, ['red']),
  S('bharat_nagar', N('Bharat Nagar', 'భరత్ నగర్', undefined, { ml: 'ഭരത് നഗർ' }), 17.46416, 78.43001, ['red'], { connects: ['train'] }),
  S('erragadda', N('Erragadda', 'ఎర్రగడ్డ', 'ایرہ گڈہ', { ml: 'എറഗഢ' }), 17.45733, 78.43346, ['red']),
  S('esi_hospital', N('ESI Hospital', 'ఈ.ఎస్.ఐ ఆస్పత్రి', undefined, { ml: 'ഇ.എസ്.ഐ ആശുപത്രി' }), 17.4474, 78.43835, ['red']),
  S('sr_nagar', N('S. R. Nagar', 'ఎస్.ఆర్. నగర్', undefined, { ml: 'എസ് ആർ നഗർ' }), 17.44171, 78.44161, ['red'], { alias: ['SR Nagar', 'Sanjeeva Reddy Nagar'] }),
  S('ameerpet', N('Ameerpet', 'అమీర్‌పేట్', undefined, { ml: 'അമീർപേട്ട്' }), 17.43529, 78.44478, ['red', 'blue']),
  S('punjagutta', N('Punjagutta', 'పంజాగుట్ట', 'پنجہ گٹہ', { ml: 'പഞ്ചഗുട്ട' }), 17.42863, 78.45113, ['red'], { alias: ['Panjagutta'] }),
  S('irrum_manzil', N('Irrum Manzil', 'ఇఱం మంజిల్', 'ارم منزل', { ml: 'എറം മൻസിൽ' }), 17.42056, 78.4561, ['red'], { alias: ['Errum Manzil', 'Erramanzil'] }),
  S('khairatabad', N('Khairatabad', 'ఖైరతాబాద్', 'خیرت آباد', { ml: 'ഖൈരതാബാദ്' }), 17.41153, 78.46085, ['red'], { connects: ['train'] }),
  S('lakdi_ka_pul', N('Lakdi-ka-pul', 'లక్డి-కా-పుల్', 'لکڑی کا پل', { ml: 'ലക്ഡി-കാ-പുൽ' }), 17.40391, 78.46502, ['red'], { connects: ['train'], alias: ['Lakdikapul'] }),
  S('assembly', N('Assembly', 'అసెంబ్లీ', 'اسمبلی', { ml: 'അസംബ്ലി' }), 17.39811, 78.47082, ['red']),
  S('nampally', N('Nampally', 'నాంపల్లి', 'نامپلّی', { ml: 'നാമ്പള്ളി' }), 17.3924, 78.47015, ['red'], { connects: ['train'], alias: ['Hyderabad Deccan'] }),
  S('gandhi_bhavan', N('Gandhi Bhavan', 'గాంధీ భవన్', 'گاندھی بھون', { ml: 'ഗാന്ധി ഭവൻ' }), 17.38611, 78.4731, ['red']),
  S('osmania_medical_college', N('Osmania Medical College', 'ఉస్మానియా వైద్య కళాశాల', 'عثمانیہ میڈیکل کالج', { ml: 'ഉസ്മാനിയ മെഡിക്കൽ കോളേജ്' }), 17.38235, 78.48113, ['red']),
  S('mgbs', N('MG Bus Station', 'ఎం.జి. బస్. స్టేషన్', 'مہاتما گاندھی بس اسٹیشن', { ml: 'മഹാത്മാഗാന്ധി ബസ് സ്റ്റേഷൻ' }), 17.37986, 78.4862, ['red', 'green'], { connects: ['bus'], alias: ['MGBS', 'Mahatma Gandhi Bus Station', 'Imlibun'] }),
  S('malakpet', N('Malakpet', 'మలక్‌పేట్', 'مالک پیٹ', { ml: 'മലക്പേട്ട്' }), 17.37719, 78.49394, ['red'], { connects: ['train'] }),
  S('new_market', N('New Market', 'కొత్త మార్కెట్', 'نئی مارکیٹ', { ml: 'ന്യൂമാർക്കറ്റ്' }), 17.37343, 78.50318, ['red']),
  S('musarambagh', N('Musarambagh', 'మూసరంబాఘ్', 'موسیٰ رام باغ'), 17.37107, 78.51195, ['red']),
  S('dilsukhnagar', N('Dilsukhnagar', 'దిల్‌సుఖ్‌నగర్', 'دِل سُکھ نگر', { ml: 'ദിൽസുഖ്നഗർ' }), 17.36855, 78.52572, ['red'], { alias: ['Dilsukh Nagar'] }),
  S('chaitanyapuri', N('Chaitanyapuri', 'ఛైతన్యపురి', 'چیتنیہ پوری', { ml: 'ചൈതന്യപുരി' }), 17.36829, 78.53594, ['red']),
  S('victoria_memorial', N('Victoria Memorial', 'విక్టోరియా మెమోరియల్', 'وکٹوریہ میومریل', { ml: 'വിക്ടോറിയ മെമ്മോറിയൽ' }), 17.36185, 78.54393, ['red']),
  S('lb_nagar', N('LB Nagar', 'ఎల్.బి. నగర్', undefined, { ml: 'എൽ ബി നഗർ' }), 17.34983, 78.54791, ['red'], { connects: ['bus'], alias: ['L. B. Nagar', 'Lal Bahadur Nagar'] }),

  // ── Blue (Corridor III) ──
  S('raidurg', N('Raidurg', 'రాయదుర్గ్', undefined, { ml: 'റായ്ദുർഗ്' }), 17.44218, 78.37718, ['blue']),
  S('hitec_city', N('HITEC City', 'హైటెక్ సిటి', undefined, { ml: 'ഹൈടെക് സിറ്റി' }), 17.44901, 78.38314, ['blue'], { connects: ['train'] }),
  S('durgam_cheruvu', N('Durgam Cheruvu', 'దుర్గం చెరువు', undefined, { ml: 'ദുർഗ്ഗം ചെരുവ്' }), 17.44295, 78.38757, ['blue']),
  S('madhapur', N('Madhapur', 'మాధాపూర్', undefined, { ml: 'മാധാപൂർ' }), 17.43726, 78.40043, ['blue']),
  S('peddamma_gudi', N('Peddamma Gudi', 'పెద్దమ్మ గుడి', 'پیدما گڈی', { ml: 'പെദ്ദമ്മ ഗുഡി' }), 17.43065, 78.40837, ['blue']),
  S('jubilee_hills_check_post', N('Jubilee Hills Check Post', 'జూబ్లీ హిల్స్ చెక్‌పోస్ట్', undefined, { ml: 'ജൂബിലി ഹിൽസ് ചെക്ക്പോസ്റ്റ്' }), 17.4282, 78.41371, ['blue']),
  S('road_no_5_jubilee_hills', N('Road No. 5 Jubilee Hills', 'రోడ్ నం 5 జూబిలీ హిల్స్', undefined, { ml: 'റോഡ് നമ്പർ 5 ജൂബിലി ഹിൽസ്' }), 17.43005, 78.42321, ['blue']),
  S('yusufguda', N('Yusufguda', 'యూసుఫ్‌గూడ', 'یوسف گوڑہ', { ml: 'യൂസുഫ്ഗുഡ' }), 17.43511, 78.42732, ['blue'], { alias: ['Yousufguda'] }),
  S('madhura_nagar', N('Madhura Nagar', 'మధుర నగర్', 'مدھورا نگر', { ml: 'മധുര നഗർ' }), 17.43697, 78.4391, ['blue']),
  S('begumpet', N('Begumpet', 'బేగంపేట్', 'بیگم پیٹ', { ml: 'ബേഗംപേട്ട്' }), 17.43859, 78.45806, ['blue'], { connects: ['train'] }),
  S('prakash_nagar', N('Prakash Nagar', 'ప్రకాశ్‌నగర్', 'پرکاش نگر', { ml: 'പ്രകാശ് നഗർ' }), 17.44489, 78.46587, ['blue']),
  S('rasoolpura', N('Rasoolpura', 'రసూల్‌పుర', undefined, { ml: 'റസൂൽപുര' }), 17.44361, 78.47641, ['blue']),
  S('paradise', N('Paradise', 'ప్యారడైజ్', undefined, { ml: 'പാരഡൈസ്' }), 17.44347, 78.48624, ['blue']),
  S('parade_ground', N('Parade Ground', 'పెరేడ్ గ్రౌండ్స్', undefined, { ml: 'പരേഡ് ഗ്രൗണ്ട്സ്' }), 17.44319, 78.49747, ['blue', 'green'], { alias: ['Parade Grounds'] }),
  S('secunderabad_east', N('Secunderabad East', 'సికింద్రాబాద్ ఈస్ట్', 'سکندر آباد ایسٹ', { ml: 'സെക്കന്ദ്രാബാദ് ഈസ്റ്റ്' }), 17.43572, 78.50546, ['blue'], { connects: ['train'] }),
  S('mettuguda', N('Mettuguda', 'మెట్టుగూడ', 'میٹو گوڑہ', { ml: 'മേട്ടുഗുഡ' }), 17.43552, 78.51958, ['blue']),
  S('tarnaka', N('Tarnaka', 'తార్నాక', 'تارناکا', { ml: 'തർണാക' }), 17.4283, 78.52844, ['blue']),
  S('habsiguda', N('Habsiguda', 'హబ్సీగూడ', 'حبشی گوڑہ', { ml: 'ഹബ്സിഗുഡ' }), 17.42018, 78.54055, ['blue']),
  S('ngri', N('NGRI', 'ఎన్.జి.ఆర్.ఐ'), 17.41483, 78.54633, ['blue'], { alias: ['National Geophysical Research Institute'] }),
  S('stadium', N('Stadium', 'స్టేడియం', undefined, { ml: 'സ്റ്റേഡിയം' }), 17.4074, 78.55425, ['blue'], { alias: ['Uppal Stadium'] }),
  S('uppal', N('Uppal', 'ఉప్పల్', undefined, { ml: 'ഉപ്പൽ' }), 17.40016, 78.56018, ['blue']),
  S('nagole', N('Nagole', 'నాగోల్', undefined, { ml: 'നാഗോൽ' }), 17.39077, 78.55882, ['blue']),

  // ── Green (Corridor II) ──
  S('jbs_parade_ground', N('JBS Parade Ground', 'జె బి ఎస్', undefined, { ml: 'ജെബിഎസ്' }), 17.44882, 78.49648, ['green'], { connects: ['bus'], alias: ['JBS', 'Jubilee Bus Station'] }),
  S('secunderabad_west', N('Secunderabad West', 'సికింద్రాబాద్ వెస్ట్', 'سکندر آباد ویسٹ', { ml: 'സെക്കന്ദ്രാബാദ് വെസ്റ്റ്' }), 17.4338, 78.49952, ['green'], { connects: ['train'] }),
  S('gandhi_hospital', N('Gandhi Hospital', 'గాంధీ హాస్పిటల్', undefined, { ml: 'ഗാന്ധി ഹോസ്പിറ്റൽ' }), 17.42552, 78.50196, ['green']),
  S('musheerabad', N('Musheerabad', 'ముషీరాబాద్', undefined, { ml: 'മുഷീറാബാദ്' }), 17.41787, 78.49951, ['green']),
  S('rtc_x_roads', N('RTC X Roads', 'ఆర్ టీ సి క్రాస్ రోడ్స్', undefined, { ml: 'ആർ ടി സി ക്രോസ് റോഡ്സ്' }), 17.40703, 78.4968, ['green'], { alias: ['RTC Cross Roads'] }),
  S('chikkadpally', N('Chikkadpally', 'చిక్కడపల్లి', undefined, { ml: 'ചിക്കടപ്പള്ളി' }), 17.40036, 78.4949, ['green']),
  S('narayanaguda', N('Narayanaguda', 'నారాయణగూడ', undefined, { ml: 'നാരായണഗുഡ' }), 17.39437, 78.48996, ['green']),
  S('sultan_bazar', N('Sultan Bazar', 'సుల్తాన్ బజార్', undefined, { ml: 'സുൽത്താൻ ബസാർ' }), 17.38445, 78.48402, ['green']),
  // Old City extension (planned): OSM-mapped proposed station nodes.
  S('salar_jung_museum', N('Salar Jung Museum', 'సాలార్ జంగ్ మ్యూజియం'), 17.37178, 78.48226, ['green']),
  S('charminar', N('Charminar', 'చార్మినార్'), 17.36193, 78.47999, ['green']),
  S('shalibanda', N('Shalibanda', 'షా అలీ బండా', 'شاہ علی بندہ'), 17.35398, 78.47289, ['green'], { alias: ['Shah Ali Banda'] }),
  S('shamsher_gunj', N('Shamsher Gunj', 'షంషేర్గంజ్'), 17.34081, 78.46839, ['green'], { alias: ['Shamsherganj', 'Shamsheergunj'] }),
  S('falaknuma', N('Falaknuma', 'ఫలక్నుమా'), 17.33171, 78.47, ['green'], { connects: ['train'] }),
  // Not in OSM: near Chandrayangutta crossroads.
  S('chandrayangutta', N('Chandrayangutta'), 17.326, 78.48, ['green'], { geoApprox: true }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
// Official-language names with no source spelling: transliterated (see hyderabad.fill.ts); real names win.
for (const [id, n] of Object.entries(hyderabadFill)) if (stationMap[id]) for (const [l, v] of Object.entries(n)) (stationMap[id].name as Record<string, string>)[l] ??= v as string;

const XFER = (station: string, a: string, b: string, time: number) => [
  { station, from: a, to: b, time }, { station, from: b, to: a, time },
];

export const hyderabad: City = {
  id: 'hyderabad',
  name: { en: 'Hyderabad', te: 'హైదరాబాద్', hi: 'हैदराबाद', ur: 'حیدرآباد' },
  agency: 'HMR',
  languages: ['te', 'hi', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'HMRL / L&T Metro Rail Hyderabad, Wikipedia — station order',
    'L&TMRHL fare revision effective 24 May 2025 (after 10% discount)',
    'Telangana Today 11 Aug 2026, HMRL — Old City corridor status (tenders pending)',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1200,
  mapH: 1100,
  lines: [
    {
      // Peak ~3–5 min on Red/Blue (best estimate).
      id: 'red', short: 'R', color: '#e31e24', colorDark: '#f05a5e',
      name: { en: 'Red Line', te: 'రెడ్ లైన్', hi: 'रेड लाइन', ur: 'ریڈ لائن' },
      stations: RED, headway: { peak: 4, offPeak: 8 }, service: { first: '06:00', last: '23:00' },
      timetable: {
        source: 'https://ltmetro.com/?p=2426', asOf: 'timings pa',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 4.83}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 4.83}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 4.83}]},
        saturday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 4.83}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 4.83}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 4.83}]},
        sunday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 4.83}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 4.83}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 4.83}]},
      },
    },
    {
      id: 'blue', short: 'B', color: '#007abb', colorDark: '#3fa3e0',
      name: { en: 'Blue Line', te: 'బ్లూ లైన్', hi: 'ब्लू लाइन', ur: 'بلو لائن' },
      stations: BLUE, headway: { peak: 4, offPeak: 8 }, service: { first: '06:00', last: '23:00' },
      timetable: {
        source: 'https://ltmetro.com/?p=2426', asOf: 'as red',
        weekday: {'first': {'down': '06:00', 'up': '06:00'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 5.33}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 5.33}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 5.33}]},
        saturday: {'first': {'down': '06:00', 'up': '06:00'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 5.33}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 5.33}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 5.33}]},
        sunday: {'first': {'down': '06:00', 'up': '06:00'}, 'last': {'down': '23:00', 'up': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 5.33}, {'from': '08:00', 'to': '10:30', 'every': 3.67}, {'from': '10:30', 'to': '17:00', 'every': 5.33}, {'from': '17:00', 'to': '20:00', 'every': 3.67}, {'from': '20:00', 'to': '23:00', 'every': 5.33}]},
      },
    },
    {
      id: 'green', short: 'G', color: '#1f9a48', colorDark: '#40c06b',
      name: { en: 'Green Line', te: 'గ్రీన్ లైన్', hi: 'ग्रीन लाइन', ur: 'گرین لائن' },
      stations: GREEN, headway: { peak: 8, offPeak: 12 }, service: { first: '06:00', last: '23:35' },
      timetable: {
        source: 'https://ltmetro.com/?p=2426', asOf: 'timings pa',
        estimated: true,
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:35', 'down': '23:35'}},
        saturday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:35', 'down': '23:35'}},
        sunday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:35', 'down': '23:35'}},
      },
      sections: [
        // Phase II Old City corridor: no construction contract yet.
        { from: 'mgbs', to: 'chandrayangutta', status: 'planned' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: hyderabadTracks,
  segments: geoSegments({ stations: stationMap }, [RED, BLUE, GREEN]),
  transfers: [
    ...XFER('ameerpet', 'red', 'blue', 4),
    ...XFER('mgbs', 'red', 'green', 4),
    ...XFER('parade_ground', 'blue', 'green', 4),
  ],
  // Distance slabs from 24 May 2025 (L&TMRHL). The smart-card 10% discount
  // now applies only off-peak (06–08, 20–24 h), so no flat card discount.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2, fare: 11 }, { upTo: 4, fare: 17 }, { upTo: 6, fare: 28 }, { upTo: 9, fare: 37 },
      { upTo: 12, fare: 47 }, { upTo: 15, fare: 51 }, { upTo: 18, fare: 56 }, { upTo: 21, fare: 61 },
      { upTo: 24, fare: 65 }, { upTo: 999, fare: 69 },
    ],
    cardDiscount: 0,
    // every station pair, from L&T Metro Rail Hyderabad's own fare lookup
    pairs: OFFICIAL_FARES.hyderabad.find((t) => t.operator === 'hyderabad'),
  },
  geoFeatures: hyderabadWater,
  landmarks: [
    { icon: 'charminar', name: { en: 'Charminar', te: 'చార్మినార్', hi: 'चारमीनार', ur: 'چار مینار' }, geo: [17.3616, 78.4746] },
  ],
  // Ameerpet at the centre: Blue runs W→E then dives SE to Nagole, Red
  // sweeps NW→SE through Ameerpet and MGBS, Green is the N–S spine from JBS
  // through Parade Ground and MGBS into the Old City.
  layout: {
    grid: 24,
    nodes: {
      ameerpet: [12, 14], raidurg: [-4, 14], parade_ground: [20, 12], nagole: [29, 21],
      miyapur: [-2, 4], mgbs: [18, 26], lb_nagar: [28, 30],
      jbs_parade_ground: [20, 9], chandrayangutta: [18, 34],
    },
    runs: {
      'miyapur>ameerpet': 'ortho',
      'ameerpet>mgbs': 'ortho',
      'mgbs>lb_nagar': 'ortho',
      'ameerpet>parade_ground': 'diag',
      'parade_ground>mgbs': 'ortho',
    },
  },
};

export default hyderabad;
