import { bengaluruFill } from './bengaluru.fill';
import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { bengaluruWater } from './bengaluru.water';
import { bengaluruPairFares } from './bengaluru.fares';
import { bengaluruNames } from './bengaluru.names';
import { bengaluruTracks } from './bengaluru.tracks';

/**
 * Bengaluru Metro (BMRCL, "Namma Metro"), as of Oct 2026.
 * Open: Purple (Whitefield–Challaghatta), Green (Madavara–Silk Institute),
 * Yellow (RV Road–Bommasandra, Aug 2025).
 * Under construction: Pink (elevated Kalena Agrahara–Tavarekere after CMRS
 * on 6–8 Oct 2026; underground to Nagawara 2027), Blue (Silk Board–KR Puram
 * 2027, Hebbal–Airport Sep 2027, KR Puram–Hebbal 2028).
 * Planned (Phase 3): Orange JP Nagar 4th Phase–Kempapura, Grey Hosahalli–Kadabagere.
 * Coordinates: © OpenStreetMap contributors (ODbL). Inter-station times are
 * estimated from geometry.
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const PURPLE = [
  'whitefield', 'hopefarm_channasandra', 'kadugodi_tree_park', 'pattandur_agrahara',
  'sri_sathya_sai_hospital', 'nallurhalli', 'kundalahalli', 'seetharampalya', 'hoodi',
  'garudacharpalya', 'singayyanapalya', 'krishnarajapura', 'benniganahalli',
  'baiyappanahalli', 'swami_vivekananda_road', 'indiranagar', 'halasuru', 'trinity',
  'mg_road', 'cubbon_park', 'vidhana_soudha', 'central_college', 'majestic',
  'ksr_railway_station', 'magadi_road', 'hosahalli', 'vijayanagara', 'attiguppe',
  'deepanjali_nagar', 'mysuru_road', 'pantharapalya_nayandahalli', 'rajarajeshwari_nagar',
  'jnanabharathi', 'pattanagere', 'kengeri_bus_terminal', 'kengeri', 'challaghatta',
];
const GREEN = [
  'madavara', 'chikkabidarakallu', 'manjunath_nagar', 'nagasandra', 'dasarahalli',
  'jalahalli', 'peenya_industry', 'peenya', 'goraguntepalya', 'yeshwanthpur',
  'sandal_soap_factory', 'mahalakshmi', 'rajajinagar', 'mahakavi_kuvempu_road',
  'srirampura', 'mantri_square_sampige_road', 'majestic', 'chickpete',
  'krishna_rajendra_market', 'national_college', 'lalbagh', 'south_end_circle',
  'jayanagar', 'rv_road', 'banashankari', 'jaya_prakash_nagar', 'yelachenahalli',
  'konanakunte_cross', 'doddakallasandra', 'vajarahalli', 'thalaghattapura', 'silk_institute',
];
const YELLOW = [
  'rv_road', 'ragigudda', 'jayadeva_hospital', 'btm_layout', 'central_silk_board',
  'bommanahalli', 'hongasandra', 'kudlu_gate', 'singasandra', 'hosa_road',
  'beratena_agrahara', 'electronic_city', 'infosys_foundation', 'huskur_road',
  'biocon_hebbagodi', 'bommasandra',
];
const PINK = [
  'kalena_agrahara', 'hulimavu', 'iimb', 'jp_nagar_4th_phase', 'jayadeva_hospital',
  'tavarekere', 'dairy_circle', 'lakkasandra', 'langford_town', 'rashtriya_military_school',
  'mg_road', 'shivajinagar', 'cantonment', 'pottery_town', 'tannery_road',
  'venkateshpura', 'kadugundanahalli', 'nagawara',
];
const BLUE = [
  'central_silk_board', 'hsr_layout', 'agara', 'ibbaluru', 'bellandur', 'devarabeesanahalli',
  'kadubeesanahalli', 'marathahalli', 'isro', 'doddanekundi', 'bagmane_drdo',
  'saraswathi_nagar', 'krishnarajapura', 'kasturi_nagar', 'horamavu', 'hrbr_layout',
  'kalyan_nagar', 'hbr_layout', 'nagawara', 'veerannapalya', 'kempapura', 'hebbal',
  'kodigehalli', 'jakkur_cross', 'yelahanka', 'bagalur_cross', 'doddajala',
  'airport_city', 'kial_terminals',
];
const ORANGE = [
  'jp_nagar_4th_phase', 'jp_nagar_5th_phase', 'jaya_prakash_nagar', 'kadirenahalli',
  'kamakya', 'hosakerehalli', 'dwaraka_nagar', 'mysuru_road', 'nagarabhavi_circle',
  'vinayaka_layout', 'papareddy_palya', 'bda_complex_nagarbhavi', 'sumanahalli_cross',
  'prem_nagar', 'freedom_fighters_colony', 'kanteerava_nagar', 'peenya', 'muthyala_nagar',
  'bel_circle', 'nagashetty_halli', 'hebbal', 'kempapura',
];
const GREY = [
  'hosahalli', 'khb_colony', 'vinayaka_nagar', 'sumanahalli_cross', 'sunkadakatte',
  'herohalli', 'byadarahalli', 'forest_gate', 'kadabagere',
];

const stations: StationDef[] = [
  // ── Purple ──
  S('whitefield', 'Whitefield (Kadugodi)', 'व्हाइटफ़ील्ड (कडुगोडी)', 12.99574, 77.75795, ['purple'], { connects: ['bus'] }),
  S('hopefarm_channasandra', 'Hopefarm Channasandra', 'होपफार्म चन्नसंद्रा', 12.98734, 77.7538, ['purple']),
  S('kadugodi_tree_park', 'Kadugodi Tree Park', 'कडुगोडी ट्री पार्क', 12.98565, 77.74701, ['purple']),
  S('pattandur_agrahara', 'Pattandur Agrahara', 'पट्टंदूर अग्रहारा', 12.98764, 77.73777, ['purple']),
  S('sri_sathya_sai_hospital', 'Sri Sathya Sai Hospital', 'श्री सत्य साईं अस्पताल', 12.98119, 77.72754, ['purple']),
  S('nallurhalli', 'Nallurhalli', 'नल्लूरहल्ली', 12.97664, 77.72488, ['purple']),
  S('kundalahalli', 'Kundalahalli', 'कुंडलहल्ली', 12.97759, 77.71556, ['purple']),
  S('seetharampalya', 'Seetharampalya', 'सीतारामपाल्या', 12.98086, 77.70879, ['purple']),
  S('hoodi', 'Hoodi', 'हूडी', 12.9888, 77.71133, ['purple']),
  S('garudacharpalya', 'Garudacharpalya', 'गरुडाचारपाल्या', 12.99345, 77.70368, ['purple']),
  S('singayyanapalya', 'Singayyanapalya', 'सिंगय्यनपाल्या', 12.99654, 77.69272, ['purple']),
  S('krishnarajapura', 'Krishnarajapura', 'कृष्णराजपुरा', 12.9999, 77.67767, ['purple', 'blue'], { connects: ['train'], alias: ['KR Pura', 'KR Puram'] }),
  S('benniganahalli', 'Benniganahalli', 'बेन्निगनहल्ली', 12.99652, 77.66846, ['purple']),
  S('baiyappanahalli', 'Baiyappanahalli', 'बैयप्पनहल्ली', 12.99076, 77.65236, ['purple'], { connects: ['train'] }),
  S('swami_vivekananda_road', 'Swami Vivekananda Road', 'स्वामी विवेकानंद रोड', 12.98593, 77.6449, ['purple']),
  S('indiranagar', 'Indiranagar', 'इंदिरानगर', 12.97833, 77.63866, ['purple']),
  S('halasuru', 'Halasuru', 'हलसूरु', 12.9765, 77.62669, ['purple'], { alias: ['Ulsoor'] }),
  S('trinity', 'Trinity', 'ट्रिनिटी', 12.97302, 77.61702, ['purple']),
  S('mg_road', 'MG Road', 'एमजी रोड', 12.97553, 77.60679, ['purple', 'pink'], { alias: ['Mahatma Gandhi Road'] }),
  S('cubbon_park', 'Cubbon Park', 'कब्बन पार्क', 12.98096, 77.59758, ['purple']),
  S('vidhana_soudha', 'Vidhana Soudha', 'विधान सौधा', 12.97874, 77.59164, ['purple'], { alias: ['Dr. B. R. Ambedkar Station'] }),
  S('central_college', 'Central College', 'सेंट्रल कॉलेज', 12.97452, 77.58422, ['purple'], { alias: ['Sir M. Visvesvaraya Station'] }),
  S('majestic', 'Majestic', 'मैजेस्टिक', 12.97571, 77.57288, ['purple', 'green'], { connects: ['train', 'bus'], alias: ['Nadaprabhu Kempegowda Station'] }),
  S('ksr_railway_station', 'KSR Railway Station', 'केएसआर रेलवे स्टेशन', 12.97588, 77.56538, ['purple'], { connects: ['train'], alias: ['Krantivira Sangolli Rayanna'] }),
  S('magadi_road', 'Magadi Road', 'मगडी रोड', 12.97563, 77.55535, ['purple']),
  S('hosahalli', 'Hosahalli', 'होसहल्ली', 12.97429, 77.54562, ['purple', 'grey'], { alias: ['Sri Balagangadharanatha Swamiji Station'] }),
  S('vijayanagara', 'Vijayanagara', 'विजयनगर', 12.97096, 77.5374, ['purple']),
  S('attiguppe', 'Attiguppe', 'अत्तिगुप्पे', 12.96189, 77.53358, ['purple']),
  S('deepanjali_nagar', 'Deepanjali Nagar', 'दीपांजलि नगर', 12.95206, 77.53701, ['purple']),
  S('mysuru_road', 'Mysuru Road', 'मैसूरु रोड', 12.94672, 77.53016, ['purple', 'orange'], { connects: ['bus'] }),
  S('pantharapalya_nayandahalli', 'Pantharapalya–Nayandahalli', 'पंथरपाल्या–नयंदहल्ली', 12.94167, 77.52512, ['purple']),
  S('rajarajeshwari_nagar', 'Rajarajeshwari Nagar', 'राजराजेश्वरी नगर', 12.9366, 77.51968, ['purple']),
  S('jnanabharathi', 'Jnanabharathi', 'ज्ञानभारती', 12.93544, 77.51241, ['purple']),
  S('pattanagere', 'Pattanagere', 'पट्टनगेरे', 12.92425, 77.49835, ['purple']),
  S('kengeri_bus_terminal', 'Kengeri Bus Terminal', 'केंगेरी बस टर्मिनल', 12.91469, 77.48786, ['purple'], { connects: ['bus'] }),
  S('kengeri', 'Kengeri', 'केंगेरी', 12.90791, 77.47658, ['purple'], { connects: ['train'] }),
  S('challaghatta', 'Challaghatta', 'चल्लघट्टा', 12.89735, 77.46129, ['purple']),

  // ── Green ──
  S('madavara', 'Madavara', 'मादवारा', 13.05742, 77.47281, ['green']),
  S('chikkabidarakallu', 'Chikkabidarakallu', 'चिक्कबिदरकल्लु', 13.05236, 77.48792, ['green']),
  S('manjunath_nagar', 'Manjunathanagara', 'मंजुनाथनगर', 13.05009, 77.49445, ['green']),
  S('nagasandra', 'Nagasandra', 'नागसंद्रा', 13.04795, 77.50014, ['green']),
  S('dasarahalli', 'Dasarahalli', 'दासरहल्ली', 13.04326, 77.51255, ['green']),
  S('jalahalli', 'Jalahalli', 'जालहल्ली', 13.03941, 77.51974, ['green']),
  S('peenya_industry', 'Peenya Industry', 'पीन्या इंडस्ट्री', 13.03632, 77.52549, ['green']),
  S('peenya', 'Peenya', 'पीन्या', 13.03302, 77.5332, ['green', 'orange']),
  S('goraguntepalya', 'Goraguntepalya', 'गोरगुंटेपाल्या', 13.0284, 77.5409, ['green']),
  S('yeshwanthpur', 'Yeshwanthpur', 'यशवंतपुर', 13.02327, 77.54988, ['green'], { connects: ['train'] }),
  S('sandal_soap_factory', 'Sandal Soap Factory', 'सैंडल सोप फ़ैक्टरी', 13.01465, 77.55398, ['green']),
  S('mahalakshmi', 'Mahalakshmi', 'महालक्ष्मी', 13.00805, 77.54881, ['green']),
  S('rajajinagar', 'Rajajinagar', 'राजाजीनगर', 13.00052, 77.54966, ['green']),
  S('mahakavi_kuvempu_road', 'Mahakavi Kuvempu Road', 'महाकवि कुवेम्पु रोड', 12.99853, 77.5569, ['green']),
  S('srirampura', 'Srirampura', 'श्रीरामपुरा', 12.99653, 77.5632, ['green']),
  S('mantri_square_sampige_road', 'Mantri Square Sampige Road', 'मंत्री स्क्वायर संपिगे रोड', 12.99046, 77.57073, ['green']),
  S('chickpete', 'Chickpete', 'चिकपेटे', 12.9669, 77.57456, ['green']),
  S('krishna_rajendra_market', 'KR Market', 'केआर मार्केट', 12.96088, 77.57466, ['green'], { alias: ['Krishna Rajendra Market'] }),
  S('national_college', 'National College', 'नेशनल कॉलेज', 12.95053, 77.57369, ['green']),
  S('lalbagh', 'Lalbagh', 'लालबाग', 12.94653, 77.58002, ['green']),
  S('south_end_circle', 'South End Circle', 'साउथ एंड सर्कल', 12.93826, 77.58006, ['green']),
  S('jayanagar', 'Jayanagar', 'जयनगर', 12.92951, 77.58014, ['green']),
  S('rv_road', 'Rashtreeya Vidyalaya Road', 'राष्ट्रीय विद्यालय रोड', 12.92158, 77.5802, ['green', 'yellow'], { alias: ['RV Road'] }),
  S('banashankari', 'Banashankari', 'बनशंकरी', 12.91522, 77.5736, ['green']),
  S('jaya_prakash_nagar', 'JP Nagar', 'जेपी नगर', 12.90747, 77.57313, ['green', 'orange'], { alias: ['Jaya Prakash Nagar'] }),
  S('yelachenahalli', 'Yelachenahalli', 'येलचेनहल्ली', 12.89605, 77.57012, ['green']),
  S('konanakunte_cross', 'Konanakunte Cross', 'कोननकुंटे क्रॉस', 12.88897, 77.56267, ['green']),
  S('doddakallasandra', 'Doddakallasandra', 'दोड्डकल्लसंद्रा', 12.88464, 77.55275, ['green']),
  S('vajarahalli', 'Vajarahalli', 'वजरहल्ली', 12.87744, 77.54474, ['green']),
  S('thalaghattapura', 'Thalaghattapura', 'तलघट्टपुरा', 12.87141, 77.5384, ['green']),
  S('silk_institute', 'Silk Institute', 'सिल्क इंस्टीट्यूट', 12.86173, 77.52995, ['green']),

  // ── Yellow ──
  S('ragigudda', 'Ragigudda', 'रागीगुड्डा', 12.91708, 77.5883, ['yellow']),
  S('jayadeva_hospital', 'Jayadeva Hospital', 'जयदेव अस्पताल', 12.91673, 77.59997, ['yellow', 'pink']),
  S('btm_layout', 'BTM Layout', 'बीटीएम लेआउट', 12.91659, 77.60812, ['yellow']),
  S('central_silk_board', 'Central Silk Board', 'सेंट्रल सिल्क बोर्ड', 12.91658, 77.62057, ['yellow', 'blue']),
  S('bommanahalli', 'Bommanahalli', 'बोम्मनहल्ली', 12.91062, 77.62648, ['yellow']),
  S('hongasandra', 'Hongasandra', 'होंगसंद्रा', 12.9017, 77.63199, ['yellow']),
  S('kudlu_gate', 'Kudlu Gate', 'कुडलु गेट', 12.88993, 77.63922, ['yellow']),
  S('singasandra', 'Singasandra', 'सिंगसंद्रा', 12.88082, 77.64485, ['yellow']),
  S('hosa_road', 'Hosa Road', 'होसा रोड', 12.87075, 77.65245, ['yellow']),
  S('beratena_agrahara', 'Beratena Agrahara', 'बेरटेना अग्रहारा', 12.86387, 77.65786, ['yellow']),
  S('electronic_city', 'Electronic City', 'इलेक्ट्रॉनिक सिटी', 12.85651, 77.66352, ['yellow']),
  S('infosys_foundation', 'Infosys Foundation Konappana Agrahara', 'इन्फोसिस फ़ाउंडेशन कोनप्पना अग्रहारा', 12.84641, 77.67117, ['yellow']),
  S('huskur_road', 'Huskur Road', 'हुस्कुर रोड', 12.83916, 77.67737, ['yellow']),
  S('biocon_hebbagodi', 'Biocon Hebbagodi', 'बायोकॉन हेब्बगोडी', 12.82903, 77.68137, ['yellow']),
  S('bommasandra', 'Delta Electronics Bommasandra', 'डेल्टा इलेक्ट्रॉनिक्स बोम्मसंद्रा', 12.81939, 77.68835, ['yellow'], { alias: ['Bommasandra'] }),

  // ── Pink ──
  S('kalena_agrahara', 'Kalena Agrahara', 'कालेना अग्रहारा', 12.87148, 77.59368, ['pink']),
  S('hulimavu', 'Hulimavu', 'हुलिमावु', 12.88084, 77.59585, ['pink']),
  // the Centre renamed three Pink Line stations on 13 Nov 2026: IIMB, JP Nagar 4th Phase and Tavarekere
  S('iimb', 'Bilekahalli–IIMB', 'बिलेकहल्ली–आईआईएमबी', 12.89582, 77.59962, ['pink'], { alias: ['IIM Bangalore', 'IIMB', 'Bilekahalli IIM-B'] }),
  S('jp_nagar_4th_phase', 'NS Palya–JP Nagar 4th Phase', 'एनएस पाल्या–जेपी नगर चौथा चरण', 12.90678, 77.60112, ['pink', 'orange'], { alias: ['JP Nagar 4th Phase', 'NS Palya'] }),
  S('tavarekere', 'SG Palya', 'एसजी पाल्या', 12.9295, 77.6005, ['pink'], { alias: ['Suddagunte Palya', 'Tavarekere', 'Swagath Cross', 'S G Palya'] }),
  S('dairy_circle', 'Dairy Circle', 'डेयरी सर्कल', 12.94122, 77.60243, ['pink']),
  S('lakkasandra', 'Lakkasandra', 'लक्कसंद्रा', 12.94949, 77.60304, ['pink']),
  S('langford_town', 'Langford Town', 'लैंगफ़ोर्ड टाउन', 12.95623, 77.60586, ['pink']),
  S('rashtriya_military_school', 'Rashtriya Military School', 'राष्ट्रीय मिलिट्री स्कूल', 12.96528, 77.60695, ['pink'], { alias: ['National Military School'] }),
  S('shivajinagar', 'Shivajinagar', 'शिवाजीनगर', 12.98385, 77.60204, ['pink'], { connects: ['bus'] }),
  S('cantonment', 'Cantonment', 'कैंटोनमेंट', 12.99179, 77.60622, ['pink'], { connects: ['train'] }),
  S('pottery_town', 'Pottery Town', 'पॉटरी टाउन', 13.00065, 77.60943, ['pink']),
  S('tannery_road', 'Tannery Road', 'टैनरी रोड', 13.00959, 77.61395, ['pink']),
  S('venkateshpura', 'Venkateshpura', 'वेंकटेशपुरा', 13.01731, 77.61802, ['pink']),
  S('kadugundanahalli', 'Kadugundanahalli', 'कडुगुंडनहल्ली', 13.02996, 77.62073, ['pink'], { alias: ['KG Halli'] }),
  S('nagawara', 'Nagawara', 'नागवारा', 13.04122, 77.62502, ['pink', 'blue']),

  // ── Blue ──
  S('hsr_layout', 'HSR Layout', 'एचएसआर लेआउट', 12.91639, 77.63311, ['blue']),
  S('agara', 'Agara', 'अगरा', 12.92068, 77.64373, ['blue']),
  S('ibbaluru', 'Ibbaluru', 'इब्बलूरु', 12.92082, 77.66275, ['blue']),
  S('bellandur', 'Prestige Bellanduru', 'प्रेस्टीज बेल्लंदूरु', 12.92763, 77.67995, ['blue'], { alias: ['Bellandur'] }),
  S('devarabeesanahalli', 'Embassy TechVillage Devarabeesanahalli', 'एम्बेसी टेकविलेज देवरबीसनहल्ली', 12.93248, 77.68788, ['blue']),
  S('kadubeesanahalli', 'Kadubeesanahalli', 'कडुबीसनहल्ली', 12.9442, 77.6978, ['blue']),
  S('marathahalli', 'Marathahalli', 'मारथहल्ली', 12.95739, 77.7012, ['blue']),
  S('isro', 'ISRO', 'इसरो', 12.9681, 77.70162, ['blue']),
  S('doddanekundi', 'Doddanekundi', 'दोड्डनेकुंडी', 12.97589, 77.69701, ['blue']),
  S('bagmane_drdo', 'Bagmane–DRDO Sports Complex', 'बागमने–डीआरडीओ स्पोर्ट्स कॉम्प्लेक्स', 12.98592, 77.69076, ['blue']),
  S('saraswathi_nagar', 'Saraswathi Nagara', 'सरस्वती नगर', 12.99363, 77.68572, ['blue']),
  S('kasturi_nagar', 'Kasturi Nagara', 'कस्तूरी नगर', 13.00756, 77.66272, ['blue']),
  S('horamavu', 'Horamavu', 'होरमावु', 13.01727, 77.65982, ['blue']),
  S('hrbr_layout', 'HRBR Layout', 'एचआरबीआर लेआउट', 13.02271, 77.64725, ['blue']),
  S('kalyan_nagar', 'Kalyana Nagara', 'कल्याण नगर', 13.02624, 77.63781, ['blue']),
  S('hbr_layout', 'HBR Layout', 'एचबीआर लेआउट', 13.03296, 77.62957, ['blue']),
  S('veerannapalya', 'Veerannapalya', 'वीरन्नपाल्या', 13.041, 77.61805, ['blue']),
  S('kempapura', 'Kempapura', 'केम्पापुरा', 13.0437, 77.60516, ['blue', 'orange']),
  S('hebbal', 'Hebbala', 'हेब्बाल', 13.04396, 77.59278, ['blue', 'orange'], { connects: ['train'], alias: ['Hebbal'] }),
  S('kodigehalli', 'Kodigehalli', 'कोडिगेहल्ली', 13.05687, 77.59377, ['blue']),
  S('jakkur_cross', 'Jakkuru Cross', 'जक्कूरु क्रॉस', 13.07321, 77.59283, ['blue']),
  S('yelahanka', 'Yelahanka', 'येलहंका', 13.10309, 77.60044, ['blue'], { connects: ['train'] }),
  S('bagalur_cross', 'Bagaluru Cross', 'बागलूरु क्रॉस', 13.11943, 77.6098, ['blue']),
  S('doddajala', 'Doddajala', 'दोड्डजाला', 13.188, 77.64443, ['blue']),
  S('airport_city', 'Airport City', 'एयरपोर्ट सिटी', 13.19841, 77.68494, ['blue']),
  S('kial_terminals', 'KIA Terminals', 'केआईए टर्मिनल', 13.19818, 77.71291, ['blue'], { connects: ['flight'], alias: ['Kempegowda International Airport'] }),

  // ── Orange (Phase 3, planned) ──
  S('jp_nagar_5th_phase', 'JP Nagar 5th Phase', 'जेपी नगर पाँचवाँ चरण', 12.90635, 77.58631, ['orange']),
  S('kadirenahalli', 'Kadirenahalli', 'कदिरेनहल्ली', 12.91319, 77.56662, ['orange']),
  S('kamakya', 'Kamakya Bus Depot', 'कामाख्या बस डिपो', 12.92369, 77.55414, ['orange'], { alias: ['Kamakhya Junction'] }),
  S('hosakerehalli', 'Hosakerehalli', 'होसकेरेहल्ली', 12.92951, 77.5445, ['orange']),
  S('dwaraka_nagar', 'Dwaraka Nagar', 'द्वारका नगर', 12.93543, 77.53617, ['orange']),
  S('nagarabhavi_circle', 'Nagarabhavi Circle', 'नागरभावी सर्कल', 12.9562, 77.51947, ['orange']),
  S('vinayaka_layout', 'Vinayaka Layout', 'विनायक लेआउट', 12.96086, 77.50879, ['orange']),
  S('papareddy_palya', 'Papireddy Palya', 'पापिरेड्डी पाल्या', 12.96772, 77.50557, ['orange']),
  S('bda_complex_nagarbhavi', 'Nagarbhavi BDA Complex', 'नागरभावी बीडीए कॉम्प्लेक्स', 12.979, 77.51055, ['orange']),
  S('sumanahalli_cross', 'Sumanahalli Cross', 'सुमनहल्ली क्रॉस', 12.98797, 77.51801, ['orange', 'grey']),
  S('prem_nagar', 'Prem Nagar', 'प्रेम नगर', 12.99645, 77.52304, ['orange'], { alias: ['Chowdeshwari Nagara'] }),
  S('freedom_fighters_colony', 'Freedom Fighters Colony', 'फ़्रीडम फ़ाइटर्स कॉलोनी', 13.00629, 77.5267, ['orange']),
  S('kanteerava_nagar', 'Kanteerava Nagar', 'कंटीरव नगर', 13.01673, 77.53126, ['orange']),
  S('muthyala_nagar', 'Muthyala Nagar', 'मुत्याला नगर', 13.04213, 77.54839, ['orange']),
  S('bel_circle', 'BEL Circle', 'बीईएल सर्कल', 13.04367, 77.55975, ['orange']),
  S('nagashetty_halli', 'Nagashetty Halli', 'नागशेट्टी हल्ली', 13.04717, 77.5717, ['orange']),

  // ── Grey (Phase 3, planned) ──
  S('khb_colony', 'KHB Colony', 'केएचबी कॉलोनी', 12.981, 77.53592, ['grey']),
  S('vinayaka_nagar', 'Vinayaka Nagar', 'विनायक नगर', 12.98543, 77.52517, ['grey'], { alias: ['Kamakshipalya'] }),
  S('sunkadakatte', 'Sunkadakatte', 'सुंकदकट्टे', 12.9898, 77.50232, ['grey']),
  S('herohalli', 'Herohalli', 'हेरोहल्ली', 12.98652, 77.48989, ['grey']),
  S('byadarahalli', 'Byadarahalli', 'ब्यादरहल्ली', 12.98698, 77.4761, ['grey']),
  S('forest_gate', 'Forest Gate', 'फ़ॉरेस्ट गेट', 12.99164, 77.46413, ['grey'], { alias: ['Kamath Layout'] }),
  S('kadabagere', 'Kadabagere', 'कदबगेरे', 12.98904, 77.44947, ['grey']),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));
// Official-language names with no source spelling: transliterated (see bengaluru.fill.ts); real names win.
for (const [id, n] of Object.entries(bengaluruFill)) if (stationMap[id]) for (const [l, v] of Object.entries(n)) (stationMap[id].name as Record<string, string>)[l] ??= v as string;
for (const [id, n] of Object.entries(bengaluruNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);

export const bengaluru: City = {
  id: 'bengaluru',
  name: { en: 'Bengaluru', kn: 'ಬೆಂಗಳೂರು', ta: 'பெங்களூரு', hi: 'बेंगलुरु' },
  agency: 'BMRCL',
  languages: ['kn'],
  asOf: '2026-10-10',
  sources: [
    'BMRCL / Wikipedia line articles — station order',
    'News reports Sep–Oct 2026 — opening targets (dates may slip)',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1200,
  mapH: 1100,
  lines: [
    {
      id: 'purple', short: 'P', color: '#92278e', colorDark: '#c35fbf',
      name: { en: 'Purple Line', hi: 'पर्पल लाइन' },
      stations: PURPLE, headway: { peak: 4, offPeak: 7 }, service: { first: '05:00', last: '23:05' },
      timetable: {
        source: 'https://english.bmrc.co.in/metro-timings/', asOf: 'Timetable ',
        weekday: {'first': {'up': '05:00', 'down': '05:00'}, 'last': {'up': '22:45', 'down': '23:05'}, 'bands': [{'from': '05:00', 'to': '05:20', 'every': 20}, {'from': '05:20', 'to': '10:57', 'every': 10}, {'from': '10:57', 'to': '15:21', 'every': 8}, {'from': '15:21', 'to': '22:01', 'every': 10}, {'from': '22:01', 'to': '22:45', 'every': 15}]},
        saturday: {'first': {'up': '05:00', 'down': '05:00'}, 'last': {'up': '22:45', 'down': '23:05'}, 'bands': [{'from': '05:00', 'to': '05:20', 'every': 20}, {'from': '05:20', 'to': '10:57', 'every': 10}, {'from': '10:57', 'to': '15:21', 'every': 8}, {'from': '15:21', 'to': '22:01', 'every': 10}, {'from': '22:01', 'to': '22:45', 'every': 15}]},
        sunday: {'first': {'up': '07:00', 'down': '07:00'}, 'last': {'up': '22:45', 'down': '23:05'}, 'bands': [{'from': '07:00', 'to': '10:33', 'every': 10}, {'from': '10:33', 'to': '20:01', 'every': 8}, {'from': '20:01', 'to': '22:31', 'every': 10}, {'from': '22:31', 'to': '22:45', 'every': 14}]},
      },
    },
    {
      id: 'green', short: 'G', color: '#4caf47', colorDark: '#6fcb68',
      name: { en: 'Green Line', hi: 'ग्रीन लाइन' },
      stations: GREEN, headway: { peak: 5, offPeak: 8 }, service: { first: '05:00', last: '23:05' },
      timetable: {
        source: 'https://english.bmrc.co.in/metro-timings/', asOf: 'Timetable ',
        weekday: {'first': {'up': '05:00', 'down': '05:00'}, 'last': {'up': '22:57', 'down': '23:05'}, 'bands': [{'from': '05:00', 'to': '06:15', 'every': 15}, {'from': '06:15', 'to': '10:25', 'every': 11}, {'from': '10:25', 'to': '10:39', 'every': 7}, {'from': '10:39', 'to': '15:51', 'every': 8}, {'from': '15:51', 'to': '19:44', 'every': 10}, {'from': '19:44', 'to': '20:24', 'every': 8}, {'from': '20:24', 'to': '22:40', 'every': 10}, {'from': '22:40', 'to': '22:57', 'every': 15}]},
        saturday: {'first': {'up': '05:00', 'down': '05:00'}, 'last': {'up': '23:00', 'down': '23:05'}, 'bands': [{'from': '05:00', 'to': '06:15', 'every': 15}, {'from': '06:15', 'to': '10:39', 'every': 11}, {'from': '10:39', 'to': '16:01', 'every': 8}, {'from': '16:01', 'to': '16:23', 'every': 5.5}, {'from': '16:23', 'to': '19:52', 'every': 11}, {'from': '19:52', 'to': '20:24', 'every': 8}, {'from': '20:24', 'to': '22:04', 'every': 10}, {'from': '22:04', 'to': '23:00', 'every': 15}]},
        sunday: {'first': {'up': '07:00', 'down': '07:00'}, 'last': {'up': '23:00', 'down': '23:05'}, 'bands': [{'from': '07:00', 'to': '10:47', 'every': 10}, {'from': '10:47', 'to': '20:15', 'every': 8}, {'from': '20:15', 'to': '22:05', 'every': 10}, {'from': '22:05', 'to': '22:29', 'every': 12}, {'from': '22:29', 'to': '23:00', 'every': 15}]},
      },
    },
    {
      id: 'yellow', short: 'Y', color: '#e2b100', colorDark: '#f5cf3a',
      name: { en: 'Yellow Line', hi: 'येलो लाइन' },
      stations: YELLOW, headway: { peak: 9, offPeak: 12 }, service: { first: '06:00', last: '23:55' },
      timetable: {
        source: 'https://english.bmrc.co.in/metro-timings/', asOf: 'Images upd',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:55', 'down': '22:42'}, 'bands': [{'from': '06:00', 'to': '06:40', 'every': 20}, {'from': '06:40', 'to': '06:56', 'every': 16}, {'from': '06:56', 'to': '07:07', 'every': 11}, {'from': '07:07', 'to': '08:27', 'every': 10}, {'from': '08:27', 'to': '09:15', 'every': 8}, {'from': '09:15', 'to': '09:29', 'every': 7}, {'from': '09:29', 'to': '10:47', 'every': 6}, {'from': '10:47', 'to': '10:55', 'every': 8}, {'from': '10:55', 'to': '11:04', 'every': 9}, {'from': '11:04', 'to': '16:34', 'every': 10}, {'from': '16:34', 'to': '16:41', 'every': 7}, {'from': '16:41', 'to': '20:11', 'every': 6}, {'from': '20:11', 'to': '21:07', 'every': 8}, {'from': '21:07', 'to': '21:57', 'every': 10}, {'from': '21:57', 'to': '22:10', 'every': 13}, {'from': '22:10', 'to': '22:40', 'every': 15}, {'from': '22:40', 'to': '23:55', 'every': 25}]},
        saturday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:55', 'down': '22:42'}, 'bands': [{'from': '06:00', 'to': '07:05', 'every': 20}, {'from': '07:05', 'to': '07:20', 'every': 15}, {'from': '07:20', 'to': '07:31', 'every': 11}, {'from': '07:31', 'to': '20:31', 'every': 10}, {'from': '20:31', 'to': '22:07', 'every': 12}, {'from': '22:07', 'to': '22:25', 'every': 18}, {'from': '22:25', 'to': '23:05', 'every': 20}, {'from': '23:05', 'to': '23:55', 'every': 25}]},
        sunday: {'first': {'up': '07:00', 'down': '07:00'}, 'last': {'up': '23:55', 'down': '22:42'}, 'bands': [{'from': '07:00', 'to': '08:48', 'every': 18}, {'from': '08:48', 'to': '09:58', 'every': 14}, {'from': '09:58', 'to': '10:46', 'every': 12}, {'from': '10:46', 'to': '20:56', 'every': 10}, {'from': '20:56', 'to': '22:20', 'every': 12}, {'from': '22:20', 'to': '22:50', 'every': 15}, {'from': '22:50', 'to': '23:30', 'every': 20}, {'from': '23:30', 'to': '23:55', 'every': 25}]},
      },
    },
    {
      id: 'pink', short: 'Pk', color: '#e4317f', colorDark: '#f0679f',
      name: { en: 'Pink Line', hi: 'पिंक लाइन' },
      // Kalena Agrahara–SG Palya (7.5 km, elevated): inaugurated 13 Nov 2026, passengers from 06:00 on 14 Nov. Trains about
      // every 8 minutes (four in service); first trains 06:00 (07:00 on Sundays; on Mondays 04:55 from Kalena Agrahara and
      // 05:00 from SG Palya, not modelled), last 22:50 from Kalena Agrahara and 22:54 from SG Palya (BMRCL's timetable as
      // reported by Deccan Herald and Oneindia, 14 Nov 2026). Fares on BMRCL's distance slabs: ₹10–₹30, ₹30 end to end.
      stations: PINK, headway: { peak: 8, offPeak: 8 }, service: { first: '06:00', last: '22:54' },
      timetable: {
        source: "BMRCL's Pink Line timetable, as reported 14 Nov 2026", asOf: '2026-11-14', estimated: true,
        weekday: { first: { up: '06:00', down: '06:00' }, last: { up: '22:50', down: '22:54' }, bands: [{ from: '06:00', to: '22:55', every: 8 }] },
        sunday: { first: { up: '07:00', down: '07:00' }, last: { up: '22:50', down: '22:54' }, bands: [{ from: '07:00', to: '22:55', every: 8 }] },
      },
      status: 'construction', opens: '2027-Q2',
      sections: [
        { from: 'kalena_agrahara', to: 'tavarekere', status: 'construction', opens: '2026-11-14' },
      ],
    },
    {
      id: 'blue', short: 'B', color: '#1e6fd9', colorDark: '#5b9cf0',
      name: { en: 'Blue Line', hi: 'ब्लू लाइन' },
      stations: BLUE, headway: { peak: 8, offPeak: 12 }, service: { first: '05:00', last: '23:00' },
      status: 'construction', opens: '2028-Q1',
      sections: [
        { from: 'central_silk_board', to: 'krishnarajapura', status: 'construction', opens: '2027' },
        { from: 'hebbal', to: 'kial_terminals', status: 'construction', opens: '2027-09' },
      ],
    },
    {
      id: 'orange', short: 'O', color: '#ef7d00', colorDark: '#ff9d3a',
      name: { en: 'Orange Line', hi: 'ऑरेंज लाइन' },
      stations: ORANGE, headway: { peak: 8, offPeak: 12 }, service: { first: '05:00', last: '23:00' },
      status: 'planned', opens: '2030',
    },
    {
      id: 'grey', short: 'Gy', color: '#7d8590', colorDark: '#a3abb5',
      name: { en: 'Grey Line', hi: 'ग्रे लाइन' },
      stations: GREY, headway: { peak: 8, offPeak: 12 }, service: { first: '05:00', last: '23:00' },
      status: 'planned', opens: '2030',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: bengaluruTracks,
  segments: geoSegments({ stations: stationMap }, [PURPLE, GREEN, YELLOW, PINK, BLUE, ORANGE, GREY]),
  transfers: [
    { station: 'majestic', from: 'purple', to: 'green', time: 4, note: { en: 'Green Line one level below', hi: 'ग्रीन लाइन एक स्तर नीचे' } },
    { station: 'majestic', from: 'green', to: 'purple', time: 4, note: { en: 'Purple Line one level above', hi: 'पर्पल लाइन एक स्तर ऊपर' } },
    { station: 'rv_road', from: 'green', to: 'yellow', time: 3, note: { en: 'Upper deck', hi: 'ऊपरी डेक' } },
    { station: 'rv_road', from: 'yellow', to: 'green', time: 3, note: { en: 'Lower deck', hi: 'निचला डेक' } },
  ],
  fares: {
    mode: 'distance',
    slabs: [
      // fitted to BMRCL's official pair fares against this map's track distances
      { upTo: 2.9, fare: 10 }, { upTo: 5.3, fare: 20 }, { upTo: 7.4, fare: 30 }, { upTo: 9.7, fare: 40 },
      { upTo: 12, fare: 50 }, { upTo: 18.5, fare: 60 }, { upTo: 24.5, fare: 70 }, { upTo: 30, fare: 80 },
      { upTo: 999, fare: 90 },
    ],
    cardDiscount: 0.05,
    // exact station-to-station fares from BMRCL; the slabs above only cover stations it doesn't list yet
    pairs: bengaluruPairFares,
  },
  geoFeatures: bengaluruWater,
  landmarks: [
    { icon: 'vidhana-soudha', name: { en: 'Vidhana Soudha', kn: 'ವಿಧಾನ ಸೌಧ' }, geo: [12.9796, 77.5907] },
    { icon: 'lalbagh-glasshouse', name: { en: 'Lalbagh Glass House', kn: 'ಲಾಲ್‌ಬಾಗ್ ಗಾಜಿನ ಮನೆ' }, geo: [12.9507, 77.5848] },
    { icon: 'nandi', name: { en: 'Bull Temple', kn: 'ದೊಡ್ಡ ಬಸವನ ಗುಡಿ' }, geo: [12.9426, 77.5683] },
  ],
  // Majestic at the centre: Purple east–west, Green NW→S, Pink a N–S spine
  // through MG Road, Blue loops Silk Board → ORR → KR Puram → Nagawara →
  // Hebbal → Airport; Orange (planned) forms the western arc.
  layout: {
    grid: 24,
    nodes: {
      whitefield: [46.5, 26], krishnarajapura: [34, 26], mg_road: [25, 26], majestic: [20, 26],
      hosahalli: [16, 26], mysuru_road: [12.5, 29], challaghatta: [6.5, 35],
      madavara: [5, 14], peenya: [14, 14], yeshwanthpur: [17, 17], rv_road: [20, 34.5],
      jaya_prakash_nagar: [20, 37.5], silk_institute: [15, 43.5],
      jayadeva_hospital: [25, 34.5], central_silk_board: [27.5, 34.5], bommasandra: [37, 44],
      kalena_agrahara: [25, 40.5], jp_nagar_4th_phase: [25, 36], nagawara: [25, 17],
      kempapura: [22, 14], hebbal: [20, 14], kial_terminals: [26, 2],
      sumanahalli_cross: [12.5, 22.5], kadabagere: [5.5, 22.5],
    },
    runs: {
      'jaya_prakash_nagar>silk_institute': 'ortho',
      'central_silk_board>krishnarajapura': [[37, 34.5], [37, 29]],
      'hebbal>kial_terminals': 'ortho',
      'sumanahalli_cross>peenya': 'ortho',
    },
  },
};

export default bengaluru;
