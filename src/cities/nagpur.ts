import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { nagpurWater } from './nagpur.water';
import { nagpurTracks } from './nagpur.tracks';

/**
 * Nagpur Metro (Maha Metro), as of Oct 2026.
 * Open (Phase 1, complete since Sep 2023): Orange Line Automotive Square–Khapri
 * (18 stations) and Aqua Line Prajapati Nagar–Lokmanya Nagar (20 stations),
 * interchange at Sitabuldi.
 * Under construction (Phase 2, 43.8 km, 32 stations; Maha Metro now expects
 * stage-wise openings with full commissioning in 2028–29 — The Hitavada,
 * 10 Feb 2026):
 *  - Orange north: Automotive Square–Kanhan (12 stations, Reach 2; 31.5% spans
 *    done Feb 2026) → '2028'.
 *  - Orange south: Khapri–Butibori MIDC ESR (10 stations, Reach 1A; 3.9%) → '2029'.
 *  - Aqua east: Prajapati Nagar–Transport Nagar (3 stations, Reach 4A) → '2029'.
 *  - Aqua west: Lokmanya Nagar–Hingna (7 stations, Reach 3A) → '2029'.
 * Phase 2 station lists: Maha Metro via The Metro Rail Guy. They are not yet in
 * OpenStreetMap: positions are ROUGH estimates (geoApprox) — anchored on
 * geocoded landmarks (All India Radio Kamthi Road, Kamptee police station,
 * Dragon Palace, Kanhan, Butibori, Hingna, Kapsi Khurd) and spaced evenly along
 * Kamthi Road, Wardha Road, Hingna Road and Bhandara Road in between.
 * Phase 1 coordinates: © OpenStreetMap contributors (ODbL); Marathi names
 * from station signage (Wikipedia). Times estimated from geometry.
 */

const S = (
  id: string, en: string, mr: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, mr, hi }, geo: [lat, lon], lines, ...extra });
const A = { geoApprox: true };

const ORANGE_NORTH = [
  'kanhan_town', 'kanhan', 'golf_club', 'dragon_palace', 'kamptee_municipal_council', 'kamptee_police_station',
  'kamptee_cantonment', 'lekha_nagar', 'lok_vihar', 'kheri_fata', 'all_india_radio',
  'khasara_fata', 'pili_nadi',
];
const ORANGE_SOUTH = [
  'eco_park', 'metro_city', 'ashokvan', 'dongargaon', 'mohgaon', 'meghdoot_cidco',
  'butibori_police_station', 'mhada_colony', 'midc_kec', 'midc_esr',
];
const ORANGE = [
  ...ORANGE_NORTH,
  'automotive_square', 'nari_road', 'indora_square', 'kadvi_square', 'gaddi_godam_square',
  'kasturchand_park', 'zero_mile', 'sitabuldi', 'congress_nagar', 'rahate_colony', 'ajni_square',
  'chhatrapati_square', 'jaiprakash_nagar', 'ujjwal_nagar', 'airport', 'airport_south',
  'new_airport', 'khapri',
  ...ORANGE_SOUTH,
];
const AQUA = [
  'hingna', 'hingna_bus_station', 'raipur', 'apmc', 'wanadongri', 'rajiv_nagar', 'mount_view',
  'lokmanya_nagar', 'bansi_nagar', 'vasudev_nagar', 'rachana_ring_road', 'subhash_nagar',
  'dharampeth_college', 'lad_square', 'shankar_nagar_square', 'institution_of_engineers',
  'jhansi_rani_square', 'sitabuldi', 'cotton_market', 'nagpur_railway_station',
  'dosar_vaishya_square', 'agrasen_square', 'chitar_oli_square', 'telephone_exchange',
  'ambedkar_square', 'vaishnodevi_square', 'prajapati_nagar',
  'pardi', 'kapsi_khurd', 'transport_nagar',
];

const stations: StationDef[] = [
  // ── Orange, Phase 2 north (under construction) ──
  S('kanhan_town', 'Kanhan', 'कन्हान', 'कन्हान', 21.2268, 79.2525, ['orange'], { ...A, alias: ['Kanhan Town'] }),
  S('kanhan', 'Kanhan River', 'कन्हान नदी', 'कन्हान नदी', 21.22905, 79.23964, ['orange'], { ...A, alias: ['Kanhan'] }),
  S('golf_club', 'Golf Club', 'गोल्फ क्लब', 'गोल्फ क्लब', 21.21843, 79.22147, ['orange'], A),
  S('dragon_palace', 'Dragon Palace', 'ड्रॅगन पॅलेस', 'ड्रैगन पैलेस', 21.20781, 79.20331, ['orange'], A),
  S('kamptee_municipal_council', 'Kamptee Municipal Council', 'कामठी नगर परिषद', 'कामठी नगर परिषद', 21.21706, 79.19642, ['orange'], A),
  S('kamptee_police_station', 'Kamptee Police Station', 'कामठी पोलीस स्टेशन', 'कामठी पुलिस स्टेशन', 21.21549, 79.1918, ['orange'], A),
  S('kamptee_cantonment', 'Cantonment', 'कॅन्टोन्मेंट', 'कैंटोनमेंट', 21.21287, 79.18243, ['orange'], { ...A, alias: ['Kamptee Cantonment'] }),
  S('lekha_nagar', 'Lekha Nagar', 'लेखा नगर', 'लेखा नगर', 21.21025, 79.17306, ['orange'], A),
  S('lok_vihar', 'Lok Vihar', 'लोक विहार', 'लोक विहार', 21.20764, 79.1637, ['orange'], A),
  S('kheri_fata', 'Kheri Fata', 'खेरी फाटा', 'खेरी फाटा', 21.20502, 79.15433, ['orange'], A),
  S('all_india_radio', 'All India Radio', 'आकाशवाणी', 'ऑल इंडिया रेडियो', 21.2024, 79.14496, ['orange'], { ...A, alias: ['Akashvani'] }),
  S('khasara_fata', 'Khasara Fata', 'खसारा फाटा', 'खसारा फाटा', 21.19686, 79.13648, ['orange'], A),
  S('pili_nadi', 'Pili Nadi', 'पिवळी नदी', 'पीली नदी', 21.19133, 79.12799, ['orange'], A),

  // ── Orange, Phase 1 (open) ──
  S('automotive_square', 'Automotive Square', 'ऑटोमोटिव्ह चौक', 'ऑटोमोटिव चौक', 21.18579, 79.11951, ['orange']),
  S('nari_road', 'Nari Road', 'नारी रोड', 'नारी रोड', 21.1795, 79.10978, ['orange']),
  S('indora_square', 'Indora Square', 'इंदोरा चौक', 'इंदोरा चौक', 21.17369, 79.10073, ['orange']),
  S('kadvi_square', 'Kadvi Chowk', 'कडबी चौक', 'कडबी चौक', 21.16867, 79.09242, ['orange'], { alias: ['Kadbi Chowk', 'Kadvi Square'] }),
  S('gaddi_godam_square', 'Gaddi Godam Square', 'गड्डीगोदाम चौक', 'गड्डीगोदाम चौक', 21.16163, 79.08373, ['orange']),
  S('kasturchand_park', 'Kasturchand Park', 'कस्तुरचंद पार्क', 'कस्तूरचंद पार्क', 21.15436, 79.08148, ['orange']),
  S('zero_mile', 'Zero Mile Freedom Park', 'झिरो माइल फ्रीडम पार्क', 'ज़ीरो माइल फ्रीडम पार्क', 21.14669, 79.08063, ['orange'], { alias: ['Zero Mile'] }),
  S('sitabuldi', 'Sitabuldi', 'सिताबर्डी', 'सीताबर्डी', 21.14166, 79.08259, ['orange', 'aqua'], { alias: ['Sitabardi', 'Munje Square'] }),
  S('congress_nagar', 'Congress Nagar', 'काँग्रेस नगर', 'कांग्रेस नगर', 21.1282, 79.08255, ['orange']),
  S('rahate_colony', 'Rahate Colony', 'रहाटे कॉलनी', 'रहाटे कॉलोनी', 21.12738, 79.0754, ['orange']),
  S('ajni_square', 'Ajni Square', 'अजनी चौक', 'अजनी चौक', 21.11821, 79.07211, ['orange'], { connects: ['train'] }),
  S('chhatrapati_square', 'Chhatrapati Square', 'छत्रपती चौक', 'छत्रपति चौक', 21.10914, 79.06961, ['orange']),
  S('jaiprakash_nagar', 'Jaiprakash Nagar', 'जयप्रकाश नगर', 'जयप्रकाश नगर', 21.10364, 79.06818, ['orange']),
  S('ujjwal_nagar', 'Ujjwal Nagar', 'उज्ज्वल नगर', 'उज्ज्वल नगर', 21.09635, 79.06632, ['orange']),
  S('airport', 'Airport', 'एअरपोर्ट', 'एयरपोर्ट', 21.08622, 79.06379, ['orange'], { connects: ['flight'], alias: ['Dr. Babasaheb Ambedkar International Airport'] }),
  S('airport_south', 'Airport South', 'एअरपोर्ट साउथ', 'एयरपोर्ट साउथ', 21.07906, 79.06053, ['orange'], { depth: 'at-grade' }),
  S('new_airport', 'New Airport', 'न्यू एअरपोर्ट', 'न्यू एयरपोर्ट', 21.06604, 79.05583, ['orange'], { depth: 'at-grade' }),
  S('khapri', 'Khapri', 'खापरी', 'खापरी', 21.04935, 79.04784, ['orange'], { depth: 'at-grade', connects: ['train'] }),

  // ── Orange, Phase 2 south (under construction) ──
  S('eco_park', 'Eco Park', 'इको पार्क', 'इको पार्क', 21.03204, 79.04202, ['orange'], A),
  S('metro_city', 'Metro City', 'मेट्रो सिटी', 'मेट्रो सिटी', 21.01473, 79.03619, ['orange'], A),
  S('ashokvan', 'Ashokvan', 'अशोकवन', 'अशोकवन', 20.99742, 79.03037, ['orange'], A),
  S('dongargaon', 'Dongargaon', 'डोंगरगाव', 'डोंगरगांव', 20.98012, 79.02455, ['orange'], A),
  S('mohgaon', 'Mohgaon', 'मोहगाव', 'मोहगांव', 20.96281, 79.01873, ['orange'], A),
  S('meghdoot_cidco', 'Meghdoot CIDCO', 'मेघदूत सिडको', 'मेघदूत सिडको', 20.9455, 79.0129, ['orange'], A),
  S('butibori_police_station', 'Butibori Police Station', 'बुटीबोरी पोलीस स्टेशन', 'बुटीबोरी पुलिस स्टेशन', 20.92819, 79.00708, ['orange'], A),
  S('mhada_colony', 'MHADA Colony', 'म्हाडा कॉलनी', 'म्हाडा कॉलोनी', 20.92046, 78.99472, ['orange'], A),
  S('midc_kec', 'MIDC KEC', 'एमआयडीसी केईसी', 'एमआईडीसी केईसी', 20.91273, 78.98236, ['orange'], A),
  S('midc_esr', 'MIDC ESR', 'एमआयडीसी ईएसआर', 'एमआईडीसी ईएसआर', 20.905, 78.97, ['orange'], { ...A, alias: ['Butibori MIDC'] }),

  // ── Aqua, Phase 2 west (under construction) ──
  S('hingna', 'Hingna', 'हिंगणा', 'हिंगणा', 21.068, 78.966, ['aqua'], A),
  S('hingna_bus_station', 'Hingna Bus Station', 'हिंगणा बस स्थानक', 'हिंगणा बस स्टेशन', 21.07515, 78.96607, ['aqua'], A),
  S('raipur', 'Raipur', 'रायपूर', 'रायपुर', 21.0823, 78.96615, ['aqua'], A),
  S('apmc', 'APMC', 'एपीएमसी', 'एपीएमसी', 21.08945, 78.96623, ['aqua'], A),
  S('wanadongri', 'Wanadongri', 'वानाडोंगरी', 'वानाडोंगरी', 21.0966, 78.9663, ['aqua'], A),
  S('rajiv_nagar', 'Rajiv Nagar', 'राजीव नगर', 'राजीव नगर', 21.10133, 78.97812, ['aqua'], A),
  S('mount_view', 'Hingna Mount View', 'हिंगणा माउंट व्ह्यू', 'हिंगणा माउंट व्यू', 21.10607, 78.98993, ['aqua'], { ...A, alias: ['Mount View'] }),

  // ── Aqua, Phase 1 (open) ──
  S('lokmanya_nagar', 'Lokmanya Nagar', 'लोकमान्य नगर', 'लोकमान्य नगर', 21.1108, 79.00175, ['aqua']),
  S('bansi_nagar', 'Bansi Nagar', 'बंसी नगर', 'बंसी नगर', 21.1162, 79.0126, ['aqua']),
  S('vasudev_nagar', 'Vasudev Nagar', 'माधव नेत्रालय वासुदेव नगर', 'माधव नेत्रालय वासुदेव नगर', 21.11879, 79.01947, ['aqua'], { alias: ['Madhav Netralaya Vasudev Nagar'] }),
  S('rachana_ring_road', 'Rachana Ring Road Junction', 'रचना रिंग रोड जंक्शन', 'रचना रिंग रोड जंक्शन', 21.12152, 79.02941, ['aqua'], { alias: ['Rachna Ring Road'] }),
  S('subhash_nagar', 'Subhash Nagar', 'सुभाष नगर', 'सुभाष नगर', 21.12332, 79.04205, ['aqua']),
  S('dharampeth_college', 'Dharampeth College', 'धरमपेठ महाविद्यालय', 'धरमपेठ महाविद्यालय', 21.12869, 79.04574, ['aqua'], { alias: ['Ambazari Lake'] }),
  S('lad_square', 'LAD Square', 'एलएडी चौक', 'एलएडी चौक', 21.13292, 79.0548, ['aqua'], { alias: ['LAD College'] }),
  S('shankar_nagar_square', 'Shankar Nagar Square', 'शंकर नगर चौक', 'शंकर नगर चौक', 21.13621, 79.06164, ['aqua']),
  S('institution_of_engineers', 'Institution of Engineers', 'इन्स्टिट्युशन ऑफ इंजिनिअर्स', 'इंस्टिट्यूशन ऑफ इंजीनियर्स', 21.13831, 79.07009, ['aqua'], { alias: ['Institute of Engineers'] }),
  S('jhansi_rani_square', 'Jhansi Rani Square', 'झाशी राणी चौक', 'झांसी रानी चौक', 21.14072, 79.07783, ['aqua']),
  S('cotton_market', 'Cotton Market', 'कॉटन मार्केट', 'कॉटन मार्केट', 21.14599, 79.08977, ['aqua']),
  S('nagpur_railway_station', 'Nagpur Railway Station', 'नागपूर रेल्वे स्थानक', 'नागपुर रेलवे स्टेशन', 21.15138, 79.09044, ['aqua'], { connects: ['train', 'bus'], alias: ['Nagpur Junction'] }),
  S('dosar_vaishya_square', 'Dosar Vaishya Square', 'दोसर वैश्य चौक', 'दोसर वैश्य चौक', 21.15297, 79.09492, ['aqua'], { alias: ['Dosar Vaisya Square'] }),
  S('agrasen_square', 'Agrasen Square', 'अग्रसेन चौक', 'अग्रसेन चौक', 21.15105, 79.10291, ['aqua']),
  S('chitar_oli_square', 'Chitar Oli Chowk', 'चितारओळी चौक', 'चितार ओली चौक', 21.14965, 79.11039, ['aqua'], { alias: ['Chitaroli Square'] }),
  S('telephone_exchange', 'Telephone Exchange', 'टेलिफोन एक्स्चेंज', 'टेलीफोन एक्सचेंज', 21.14881, 79.11824, ['aqua']),
  S('ambedkar_square', 'Ambedkar Square', 'आंबेडकर चौक', 'आंबेडकर चौक', 21.14832, 79.12949, ['aqua']),
  S('vaishnodevi_square', 'Vaishnodevi Square', 'वैष्णोदेवी चौक', 'वैष्णोदेवी चौक', 21.14803, 79.13641, ['aqua']),
  S('prajapati_nagar', 'Prajapati Nagar', 'प्रजापती नगर', 'प्रजापति नगर', 21.15015, 79.14882, ['aqua']),

  // ── Aqua, Phase 2 east (under construction) ──
  S('pardi', 'Pardi', 'पारडी', 'पारडी', 21.1491, 79.16621, ['aqua'], A),
  S('kapsi_khurd', 'Kapsi Khurd', 'कापसी खुर्द', 'कापसी खुर्द', 21.14805, 79.18361, ['aqua'], A),
  S('transport_nagar', 'Transport Nagar', 'ट्रान्सपोर्ट नगर', 'ट्रांसपोर्ट नगर', 21.147, 79.201, ['aqua'], { ...A, alias: ['Kapsi'] }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const nagpur: City = {
  id: 'nagpur',
  name: { en: 'Nagpur', mr: 'नागपूर', hi: 'नागपुर' },
  agency: 'Maha Metro',
  languages: ['mr', 'hi'],
  asOf: '2026-10-10',
  sources: [
    'Maha Metro / Wikipedia (Orange, Aqua Line) — Phase 1 station order and Marathi names',
    'Maha Metro via The Metro Rail Guy — Phase 2 station lists; The Hitavada 10 Feb 2026 — Phase 2 2028–29',
    '© OpenStreetMap contributors (ODbL) — Phase 1 coordinates; Phase 2 positions estimated',
  ],
  mapW: 1300,
  mapH: 1400,
  lines: [
    {
      // Headway/hours: not officially published per line; estimates.
      id: 'orange', short: 'O', color: '#f37021', colorDark: '#ff9351',
      name: { en: 'Orange Line', mr: 'ऑरेंज लाईन', hi: 'ऑरेंज लाइन' },
      stations: ORANGE, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:00' },
      timetable: {
        source: 'Maha Metro Nagpur working timetable', asOf: '2024',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '22:00', 'down': '22:00'}, 'bands': [{'from': '06:00', 'to': '07:00', 'every': 20}, {'from': '07:00', 'to': '08:00', 'every': 15}, {'from': '08:00', 'to': '20:00', 'every': 10}, {'from': '20:00', 'to': '21:00', 'every': 15}, {'from': '21:00', 'to': '22:01', 'every': 20}]},
      },
      sections: [
        { from: 'kanhan_town', to: 'kanhan', status: 'planned', opens: '2028',
          note: { en: 'Kanhan Town extension across the river (state approval Jul 2026, going to tender)', mr: 'नदीपलीकडे कन्हान शहर विस्तार (राज्य मंजुरी जुलै २०२६)' } },
        { from: 'kanhan', to: 'automotive_square', status: 'construction', opens: '2028' },
        { from: 'khapri', to: 'midc_esr', status: 'construction', opens: '2029' },
      ],
    },
    {
      id: 'aqua', short: 'A', color: '#16a6c9', colorDark: '#4cc6e3',
      name: { en: 'Aqua Line', mr: 'अ‍ॅक्वा लाईन', hi: 'एक्वा लाइन' },
      stations: AQUA, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:00' },
      timetable: {
        source: 'Maha Metro Nagpur working timetable', asOf: '2024',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '22:00', 'down': '22:00'}, 'bands': [{'from': '06:00', 'to': '07:00', 'every': 20}, {'from': '07:00', 'to': '08:00', 'every': 15}, {'from': '08:00', 'to': '20:00', 'every': 10}, {'from': '20:00', 'to': '21:00', 'every': 15}, {'from': '21:00', 'to': '22:01', 'every': 20}]},
      },
      sections: [
        { from: 'hingna', to: 'lokmanya_nagar', status: 'construction', opens: '2029' },
        { from: 'prajapati_nagar', to: 'transport_nagar', status: 'construction', opens: '2029' },
      ],
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: nagpurTracks,
  segments: geoSegments({ stations: stationMap }, [ORANGE, AQUA]),
  transfers: [
    // Stacked interchange: the two lines cross at different levels.
    { station: 'sitabuldi', from: 'orange', to: 'aqua', time: 4, note: { en: 'Change level', mr: 'मजला बदला', hi: 'स्तर बदलें' } },
    { station: 'sitabuldi', from: 'aqua', to: 'orange', time: 4, note: { en: 'Change level', mr: 'मजला बदला', hi: 'स्तर बदलें' } },
  ],
  // Maha Metro's official fare chart (metrorailnagpur.com, 2 Sep 2026): ₹10–₹40 in ₹5
  // steps, station to station; the slabs are its best fit. Maha Card 10% off.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 3, fare: 10 }, { upTo: 6, fare: 15 }, { upTo: 9, fare: 20 }, { upTo: 12, fare: 25 },
      { upTo: 14, fare: 30 }, { upTo: 18, fare: 35 }, { upTo: 999, fare: 40 },
    ],
    cardDiscount: 0.1,
    pairs: OFFICIAL_FARES.nagpur.find((t) => t.operator === 'nagpur'),
  },
  geoFeatures: nagpurWater,
  landmarks: [
    { icon: 'deekshabhoomi', name: { en: 'Deekshabhoomi', mr: 'दीक्षाभूमी', hi: 'दीक्षाभूमि' }, geo: [21.1282, 79.0669] },
  ],
  // Sitabuldi at the centre: Orange from Kanhan (north-east, Phase 2) via
  // Automotive Square down to Khapri and on to Butibori (Phase 2); Aqua from
  // Hingna (south-west, Phase 2) east via Lokmanya Nagar to Prajapati Nagar
  // and Transport Nagar (Phase 2).
  layout: {
    grid: 24,
    nodes: {
      sitabuldi: [28, 24], automotive_square: [36, 16], kanhan: [48, 4], kanhan_town: [50, 2], khapri: [28, 40],
      midc_esr: [22, 56], lokmanya_nagar: [8, 24], hingna: [2, 33], prajapati_nagar: [44, 24],
      transport_nagar: [50, 24],
    },
  },
};

export default nagpur;
