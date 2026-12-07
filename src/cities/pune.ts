import type { City, StationDef } from '../core/types';
import { geoSegments, officialKm } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { puneWater } from './pune.water';
import { puneTracks } from './pune.tracks';

/**
 * Pune Metro, as of Oct 2026.
 * Open (Maha Metro): Purple Line 1 PCMC–Swargate (Range Hills station still
 * shut — Army land handover; expected end-2026/Jan 2027), Aqua Line 2
 * Vanaz–Ramwadi.
 * Under construction: Purple extensions PCMC–Nigdi (Bhakti Shakti, 2027) and
 * Swargate–Katraj underground (Wikipedia: Dec 2030).
 * Line 3 (Pink, Hinjawadi–Shivajinagar; PMRDA / Pune IT City Metro Rail Ltd,
 * Tata–Siemens PPP): Maan–R K Laxman Museum (12 stations) got CMRS clearance
 * on 23 Jul 2026 and 5 more stations on 23 Sep 2026. The PM inaugurates it on
 * 3 Nov 2026; passenger service starts 4 Nov at 06:00 at 17 of 23 stations
 * (PMRDA Commissioner, 31 Oct).
 * Station names follow the 2026 renaming (old planning names kept as aliases).
 * Line 2B Ramwadi–Wagholi–Vitthalwadi: Ramwadi–Tulja Bhavani Nagar under
 * construction since Sep 2026, the rest sanctioned (OSM proposed stations).
 * Planned (not drawn): Lines 4/4A
 * Khadakwasla–Kharadi and Nal Stop–Manik Baug — station lists not final.
 * Coordinates: © OpenStreetMap contributors (ODbL). Inter-station times are
 * estimated from geometry.
 */

/** Names: Marathi (mr) and Hindi (hi); Hindi defaults to the Marathi spelling (both Devanagari). */
const S = (
  id: string, en: string, mr: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> & { hi?: string } = {},
): StationDef => {
  const { hi, ...rest } = extra;
  return { id, name: { en, mr, hi: hi ?? mr }, geo: [lat, lon], lines, ...rest };
};

const PURPLE = [
  'bhakti_shakti', 'nigdi', 'akurdi', 'chinchwad', 'pcmc', 'sant_tukaram_nagar', 'nashik_phata',
  'kasarwadi', 'phugewadi', 'dapodi', 'bopodi', 'khadki', 'range_hills', 'shivajinagar',
  'district_court', 'kasba_peth', 'mandai', 'swargate', 'market_yard', 'bibwewadi', 'padmavati',
  'balaji_nagar', 'katraj',
];
const AQUA = [
  'chandani_chowk', 'kothrud_depot', 'vanaz', 'anand_nagar', 'paud_phata', 'sndt_college',
  'garware_college', 'deccan_gymkhana', 'sambhaji_udyan', 'pmc_bhavan', 'district_court',
  'mangalwar_peth', 'pune_railway_station', 'ruby_hall_clinic', 'bund_garden', 'yerwada',
  'kalyani_nagar', 'ramwadi',
  // Line 2B east extension (Nagar Road): Ramwadi–Tulja Bhavani Nagar being built, the rest sanctioned
  'viman_nagar', 'somnath_nagar', 'kharadi_bypass', 'tulja_bhavani_nagar', 'ubale_nagar', 'upper_kharadi_road', 'wagheshwar_temple', 'wagholi', 'siddharth_nagar', 'bakori_phata', 'vitthalwadi',
];
const PINK = [
  'maan', 'maan_midc_circle', 'maan_bus_depot', 'hinjawadi_ph2_circle2', 'hinjawadi_ph2_circle1',
  'padmabhushan_chowk', 'shivaji_chowk_hinjawadi', 'hinjawadi_ph1', 'wakad_chowk',
  'mahalunge_sports_complex', 'mitcon_balewadi', 'rk_laxman_museum', 'balewadi_high_street',
  'balewadi_phata', 'baner_gaon', 'baner_pashan_link_road', 'aundh', 'sakal_nagar', 'sppu',
  'bhosalenagar_rbi', 'agriculture_college', 'shivajinagar', 'district_court',
];

// Phase 2 (Maha Metro / PIB; stations from Wikipedia, Maha Metro and OSM, some placed approximately)
const L4 = ['kharadi_bypass', 'sainath_nagar_chowk', 'hadapsar_railway_station', 'magarpatta_north', 'magarpatta_main', 'magarpatta_south', 'hadapsar', 'ramtekdi', 'fatima_nagar', 'race_course', 'pune_cantonment_board', 'seven_loves_chowk', 'swargate', 'dandekar_pul', 'deshpande_udyan', 'rajaram_pul', 'hingne_chowk', 'manik_baug', 'dhayari_phata', 'nanded_city', 'dalvewadi', 'khadakwasla'];
const L4A = ['sndt_college', 'karve_putala', 'dahanukar_colony', 'karve_nagar', 'warje', 'daulat_nagar', 'manik_baug'];
const L4B = ['hadapsar', 'hadapsar_phata', 'hadapsar_bus_depot', 'akashwani_hadapsar', 'laxmi_colony', 'manjari_phata', 'draksha_baug', 'toll_naka', 'wak_vasti', 'loni_kalbhor'];
const L4C = ['hadapsar_bus_depot', 'hadapsar_gliding_centre', 'phursungi_it_park', 'sulabh_garden', 'saswad_road_railway_station'];

const stations: StationDef[] = [
  // ── Purple (Line 1) ──
  S('bhakti_shakti', 'Bhakti Shakti Chowk', 'भक्ती शक्ती चौक', 18.66256, 73.77457, ['purple'], { hi: 'भक्ति शक्ति चौक', alias: ['Nigdi Bhakti Shakti'] }),
  S('nigdi', 'Nigdi', 'निगडी', 18.6584, 73.7784, ['purple']),
  S('akurdi', 'Akurdi', 'आकुर्डी', 18.65116, 73.78475, ['purple'], { connects: ['train'] }),
  S('chinchwad', 'Chinchwad', 'चिंचवड', 18.63917, 73.79493, ['purple'], { connects: ['train'], alias: ['Chinchwad Station'] }),
  S('pcmc', 'PCMC Bhavan', 'पिंपरी-चिंचवड मनपा भवन', 18.62932, 73.80329, ['purple'], { hi: 'पीसीएमसी भवन', alias: ['Pimpri Chinchwad Municipal Corporation', 'PCMC', 'Pimpri'] }),
  S('sant_tukaram_nagar', 'Sant Tukaram Nagar', 'संत तुकाराम नगर', 18.61452, 73.81575, ['purple']),
  S('nashik_phata', 'Bhosari (Nashik Phata)', 'भोसरी (नाशिक फाटा)', 18.6093, 73.8201, ['purple'], { alias: ['Nashik Phata', 'Bhosari'] }),
  S('kasarwadi', 'Kasarwadi', 'कासारवाडी', 18.59962, 73.82726, ['purple'], { connects: ['train'] }),
  S('phugewadi', 'Phugewadi', 'फुगेवाडी', 18.59111, 73.83115, ['purple']),
  S('dapodi', 'Dapodi', 'दापोडी', 18.58376, 73.83377, ['purple'], { connects: ['train'] }),
  S('bopodi', 'Bopodi', 'बोपोडी', 18.56966, 73.8381, ['purple']),
  S('khadki', 'Khadki', 'खडकी', 18.56226, 73.84208, ['purple'], { connects: ['train'], alias: ['Kirkee'] }),
  // Built but not yet opened (Army land between Harris Bridge and Khadki).
  S('range_hills', 'Range Hills', 'रेंज हिल्स', 18.55029, 73.84581, ['purple'], { opens: '2026-12' }),
  S('shivajinagar', 'Shivajinagar', 'शिवाजी नगर', 18.53217, 73.84966, ['purple', 'pink'], { connects: ['train', 'bus'], alias: ['Shivaji Nagar'], lineOpens: { pink: '2027-01' }, lineGeo: { pink: [18.53043, 73.84871] } }),
  S('district_court', 'District Court', 'जिल्हा न्यायालय', 18.52671, 73.85757, ['purple', 'aqua', 'pink'], { hi: 'ज़िला न्यायालय', alias: ['Civil Court', 'District Court Pune'] }),
  S('kasba_peth', 'Kasba Peth', 'कसबा पेठ', 18.52137, 73.85962, ['purple'], { alias: ['Budhwar Peth'] }),
  S('mandai', 'Mahatma Phule Mandai', 'महात्मा फुले मंडई', 18.5129, 73.85701, ['purple'], { alias: ['Mandai'] }),
  S('swargate', 'Swargate', 'स्वारगेट', 18.49975, 73.85746, ['purple', 'l4'], { connects: ['bus'] }),
  S('market_yard', 'Market Yard', 'मार्केट यार्ड', 18.48779, 73.85752, ['purple'], { alias: ['Gultekdi'] }),
  S('bibwewadi', 'Bibwewadi', 'बिबवेवाडी', 18.47523, 73.85625, ['purple']),
  S('padmavati', 'Padmavati', 'पद्मावती', 18.46101, 73.8581, ['purple']),
  S('balaji_nagar', 'Balaji Nagar', 'बालाजी नगर', 18.45323, 73.85838, ['purple']),
  S('katraj', 'Katraj', 'कात्रज', 18.44657, 73.85901, ['purple'], { connects: ['bus'] }),

  // ── Aqua (Line 2) ──
  S('chandani_chowk', 'Chandani Chowk', 'चांदणी चौक', 18.50764, 73.7867, ['aqua']),
  S('kothrud_depot', 'Kothrud Depot', 'कोथरूड डेपो', 18.50813, 73.79295, ['aqua'], { alias: ['Kothrud Bus Depot'] }),
  S('vanaz', 'Vanaz', 'वनाज', 18.50719, 73.80519, ['aqua']),
  S('anand_nagar', 'Anand Nagar', 'आनंदनगर', 18.50957, 73.81407, ['aqua']),
  S('paud_phata', 'Ideal Colony', 'आयडियल कॉलनी', 18.50888, 73.82214, ['aqua'], { alias: ['Paud Phata'] }),
  S('sndt_college', 'Nal Stop', 'नळ स्टॉप', 18.50736, 73.82878, ['aqua', 'l4a'], { hi: 'नल स्टॉप', alias: ['SNDT College'] }),
  S('garware_college', 'Garware College', 'गरवारे महाविद्यालय', 18.51199, 73.83805, ['aqua'], { hi: 'गरवारे कॉलेज' }),
  S('deccan_gymkhana', 'Deccan Gymkhana', 'डेक्कन जिमखाना', 18.51645, 73.84445, ['aqua']),
  S('sambhaji_udyan', 'Chhatrapati Sambhaji Udyan', 'छत्रपती संभाजी उद्यान', 18.52008, 73.84738, ['aqua'], { hi: 'छत्रपति संभाजी उद्यान', alias: ['Sambhaji Park'] }),
  S('pmc_bhavan', 'PMC Bhavan', 'पुणे मनपा भवन', 18.52274, 73.85335, ['aqua'], { alias: ['Pune Municipal Corporation'] }),
  S('mangalwar_peth', 'Mangalwar Peth', 'मंगळवार पेठ', 18.53007, 73.8651, ['aqua'], { hi: 'मंगलवार पेठ' }),
  S('pune_railway_station', 'Pune Railway Station', 'पुणे रेल्वे स्थानक', 18.52976, 73.87241, ['aqua'], { hi: 'पुणे रेलवे स्टेशन', connects: ['train', 'bus'], alias: ['Pune Junction'] }),
  S('ruby_hall_clinic', 'Ruby Hall Clinic', 'रुबी हॉल क्लिनिक', 18.53272, 73.87775, ['aqua']),
  S('bund_garden', 'Bund Garden', 'बंड गार्डन', 18.54059, 73.88344, ['aqua']),
  S('yerwada', 'Yerwada', 'येरवडा', 18.54532, 73.88669, ['aqua'], { alias: ['Yeravada'] }),
  S('kalyani_nagar', 'Kalyani Nagar', 'कल्याणी नगर', 18.54448, 73.9057, ['aqua']),
  S('ramwadi', 'Ramwadi', 'रामवाडी', 18.55703, 73.90856, ['aqua']),
  // ── Line 2B east extension (Maha Metro; OSM proposed stations) ──
  S('viman_nagar', "Viman Nagar", "विमान नगर", 18.56148, 73.92039, ['aqua']),
  S('somnath_nagar', "Somnath Nagar", "सोमनाथ नगर", 18.56286, 73.92840, ['aqua']),
  S('kharadi_bypass', "Kharadi Bypass", "खराडी बायपास", 18.56236, 73.93781, ['aqua', 'l4']),
  S('tulja_bhavani_nagar', "Tulja Bhavani Nagar", "तुळजा भवानी नगर", 18.56710, 73.94684, ['aqua']),
  S('ubale_nagar', "Ubale Nagar", "उबाळे नगर", 18.57261, 73.95594, ['aqua']),
  S('upper_kharadi_road', "Upper Kharadi Road", "अप्पर खराडी रस्ता", 18.57566, 73.96264, ['aqua']),
  S('wagheshwar_temple', "Wagheshwar Temple", "वाघेश्वर मंदिर", 18.58070, 73.97900, ['aqua']),
  S('wagholi', "Wagholi", "वाघोली", 18.58061, 73.98365, ['aqua']),
  S('siddharth_nagar', "Siddharth Nagar", "सिद्धार्थ नगर", 18.58266, 73.98871, ['aqua']),
  S('bakori_phata', "Bakori Phata", "बकोरी फाटा", 18.59022, 73.99780, ['aqua']),
  S('vitthalwadi', "Vitthalwadi", "विठ्ठलवाडी", 18.59804, 74.00457, ['aqua']),

  // ── Pink (Line 3, Hinjawadi–Shivajinagar) — names per 2026 renaming ──
  S('maan', 'Maan', 'माण', 18.5779, 73.6882, ['pink'], { alias: ['Megapolis Circle', 'Megapolis'], geoApprox: true }),
  S('maan_midc_circle', 'Maan – MIDC Circle Phase II', 'माण - एमआयडीसी सर्कल फेज-II', 18.585, 73.6955, ['pink'], { alias: ['Embassy Quadron', 'Quadron'], geoApprox: true }),
  S('maan_bus_depot', 'Maan Bus Depot', 'माण बस डेपो', 18.5881, 73.7029, ['pink'], { alias: ['Dohler', 'Doehler India'] }),
  S('hinjawadi_ph2_circle2', 'Hinjawadi Phase II Circle II', 'हिंजवडी फेज-II सर्कल-II', 18.5942, 73.70922, ['pink'], { alias: ['Infosys Phase II', 'Infosys'] }),
  S('hinjawadi_ph2_circle1', 'Hinjawadi Phase II Circle I', 'हिंजवडी फेज-II सर्कल-I', 18.59659, 73.71716, ['pink'], { alias: ['Wipro Phase II', 'Wipro'] }),
  S('padmabhushan_chowk', 'Padmabhushan Chowk', 'पद्मभूषण चौक', 18.5945, 73.72781, ['pink'], { alias: ['Pall India'] }),
  S('shivaji_chowk_hinjawadi', 'Shivaji Chowk Hinjawadi', 'श्री शिव छत्रपती शिवाजी महाराज चौक हिंजवडी', 18.59239, 73.73735, ['pink'], { hi: 'शिवाजी चौक हिंजवडी', alias: ['Shree Shiv Chhatrapati Shivaji Maharaj Chowk', 'Shivaji Chowk'] }),
  S('hinjawadi_ph1', 'Hinjawadi Phase I', 'हिंजवडी फेज-I', 18.59097, 73.7463, ['pink'], { alias: ['Hinjewadi', 'Jakat Naka', 'Courtyard by Marriott'] }),
  S('wakad_chowk', 'Wakad Chowk', 'वाकड चौक', 18.5903, 73.75756, ['pink']),
  S('mahalunge_sports_complex', 'Shiv Chhatrapati Sports Complex Mahalunge', 'श्री शिवछत्रपती क्रीडा संकुल महाळुंगे', 18.57971, 73.76154, ['pink'], { hi: 'शिवछत्रपति क्रीडा संकुल महालुंगे', alias: ['Balewadi Stadium'] }),
  S('mitcon_balewadi', 'Mitcon Balewadi', 'मिटकॉन बालेवाडी', 18.57503, 73.76606, ['pink'], { alias: ['NICMAR', 'Orchid Hotel'] }),
  S('rk_laxman_museum', 'R K Laxman Museum Balewadi', 'आर. के. लक्ष्मण संग्रहालय बालेवाडी', 18.57436, 73.77178, ['pink'], { alias: ['Ram Nagar', 'Ramnagar'] }),
  S('balewadi_high_street', 'Balewadi High Street', 'बालेवाडी हाय स्ट्रीट', 18.57051, 73.77484, ['pink'], { alias: ['Laxmi Nagar'], opens: '2027-01' }),
  S('balewadi_phata', 'Balewadi Phata', 'बालेवाडी फाटा', 18.56419, 73.77977, ['pink'], { opens: '2027-01' }),
  // six stations wait for CMRS certification after the line opens (4 Nov 2026): trains pass through
  S('baner_gaon', 'Baner Gaon', 'बाणेर गाव', 18.5592, 73.7906, ['pink'], { opens: '2027-01' }),
  S('baner_pashan_link_road', 'Baner Pashan Link Road', 'बाणेर पाषाण लिंक रोड', 18.55496, 73.79794, ['pink'], { alias: ['Baner'], opens: '2027-01' }),
  S('aundh', 'Aundh', 'औंध', 18.55027, 73.80823, ['pink'], { alias: ['Krushi Anusandhan', 'IISER'] }),
  S('sakal_nagar', 'Sakal Nagar', 'सकाळ नगर', 18.54633, 73.81967, ['pink'], { hi: 'सकाल नगर', alias: ['YASHADA'] }),
  S('sppu', 'Savitribai Phule Pune University', 'सावित्रीबाई फुले पुणे विद्यापीठ', 18.54235, 73.82717, ['pink'], { hi: 'सावित्रीबाई फुले पुणे विश्वविद्यालय', alias: ['Pune University', 'SPPU'] }),
  S('bhosalenagar_rbi', 'Bhosalenagar – RBI', 'भोसलेनगर - आरबीआय', 18.53637, 73.83669, ['pink'], { alias: ['RBI', 'Reserve Bank of India'], opens: '2027-01' }),
  S('agriculture_college', 'Agriculture College', 'कृषी महाविद्यालय', 18.53301, 73.84149, ['pink'], { hi: 'कृषि महाविद्यालय' }),
  // ── Phase 2: Lines 4 and 4A (Union Cabinet, Nov 2025), 4B and 4C (state approved, Nov 2025) ──
  S('sainath_nagar_chowk', 'Sainath Nagar Chowk', 'साईनाथ नगर चौक', 18.548, 73.9364, ['l4'], { geoApprox: true }),
  S('hadapsar_railway_station', 'Hadapsar Railway Station', 'हडपसर रेल्वे स्थानक', 18.5275, 73.93, ['l4'], { geoApprox: true, connects: ['train'] }),
  S('magarpatta_north', 'Magarpatta North', 'मगरपट्टा उत्तर', 18.5203, 73.9314, ['l4'], { geoApprox: true }),
  S('magarpatta_main', 'Magarpatta Main', 'मगरपट्टा मुख्य', 18.5147, 73.932, ['l4'], { geoApprox: true }),
  S('magarpatta_south', 'Magarpatta South', 'मगरपट्टा दक्षिण', 18.5085, 73.9293, ['l4'], { geoApprox: true }),
  S('hadapsar', 'Hadapsar', 'हडपसर', 18.50367, 73.92277, ['l4', 'l4b']),
  S('ramtekdi', 'Ramtekdi', 'रामटेकडी', 18.50631, 73.91163, ['l4']),
  S('fatima_nagar', 'Fatima Nagar', 'फातिमानगर', 18.50655, 73.90053, ['l4']),
  S('race_course', 'Race Course', 'रेस कोर्स', 18.50646, 73.88939, ['l4']),
  S('pune_cantonment_board', 'Pune Cantonment Board', 'पुणे छावणी मंडळ', 18.50276, 73.87837, ['l4']),
  S('seven_loves_chowk', 'Seven Loves Chowk', 'सेव्हन लव्हज चौक', 18.50146, 73.86962, ['l4']),
  S('dandekar_pul', 'Dandekar Pul', 'दांडेकर पूल', 18.50084, 73.84518, ['l4']),
  S('deshpande_udyan', 'Deshpande Udyan', 'पु. ल. देशपांडे उद्यान', 18.49488, 73.83705, ['l4']),
  S('rajaram_pul', 'Rajaram Pul', 'राजाराम पूल', 18.4881, 73.8294, ['l4']),
  S('hingne_chowk', 'Hingne Chowk', 'हिंगणे चौक', 18.48106, 73.8258, ['l4']),
  S('manik_baug', 'Manik Baug', 'माणिक बाग', 18.46714, 73.81795, ['l4', 'l4a']),
  S('dhayari_phata', 'Dhayari Phata', 'धायरी फाटा', 18.45892, 73.8094, ['l4']),
  S('nanded_city', 'Nanded City', 'नांदेड सिटी', 18.45718, 73.80287, ['l4']),
  S('dalvewadi', 'Dalvewadi', 'डाळवेवाडी', 18.455, 73.79714, ['l4']),
  S('khadakwasla', 'Khadakwasla', 'खडकवासला', 18.4445, 73.7853, ['l4'], { geoApprox: true }),
  S('karve_putala', 'Karve Putala', 'कर्वे पुतळा', 18.5026, 73.81781, ['l4a']),
  S('dahanukar_colony', 'Dahanukar Colony', 'डहाणूकर कॉलनी', 18.49599, 73.81348, ['l4a']),
  S('karve_nagar', 'Karve Nagar', 'कर्वे नगर', 18.48808, 73.81346, ['l4a']),
  S('warje', 'Warje', 'वारजे', 18.47996, 73.80551, ['l4a']),
  S('daulat_nagar', 'Daulat Nagar', 'दौलत नगर', 18.47262, 73.81138, ['l4a']),
  S('hadapsar_phata', 'Hadapsar Phata', 'हडपसर फाटा', 18.5017, 73.932, ['l4b'], { geoApprox: true }),
  S('hadapsar_bus_depot', 'Hadapsar Bus Depot', 'हडपसर बस डेपो', 18.5, 73.93929, ['l4b', 'l4c'], { geoApprox: true }),
  S('akashwani_hadapsar', 'Akashwani Hadapsar', 'आकाशवाणी हडपसर', 18.4992, 73.95, ['l4b'], { geoApprox: true }),
  S('laxmi_colony', 'Laxmi Colony', 'लक्ष्मी कॉलनी', 18.4982, 73.9575, ['l4b'], { geoApprox: true }),
  S('manjari_phata', 'Manjari Phata', 'मांजरी फाटा', 18.4967, 73.968, ['l4b'], { geoApprox: true }),
  S('draksha_baug', 'Draksha Baug', 'द्राक्ष बाग', 18.4947, 73.983, ['l4b'], { geoApprox: true }),
  S('toll_naka', 'Toll Naka', 'टोल नाका', 18.4923, 73.9992, ['l4b'], { geoApprox: true }),
  S('wak_vasti', 'Wak Vasti', 'वाकवस्ती', 18.4909, 74.0091, ['l4b'], { geoApprox: true }),
  S('loni_kalbhor', 'Loni Kalbhor', 'लोणी काळभोर', 18.4895, 74.0203, ['l4b'], { geoApprox: true, connects: ['train'] }),
  S('hadapsar_gliding_centre', 'Hadapsar Gliding Centre', 'हडपसर ग्लायडिंग सेंटर', 18.4945, 73.9457, ['l4c'], { geoApprox: true }),
  S('phursungi_it_park', 'Phursungi IT Park', 'फुरसुंगी आयटी पार्क', 18.4865, 73.953, ['l4c'], { geoApprox: true }),
  S('sulabh_garden', 'Sulabh Garden', 'सुलभ गार्डन', 18.479, 73.9556, ['l4c'], { geoApprox: true }),
  S('saswad_road_railway_station', 'Saswad Road Railway Station', 'सासवड रोड रेल्वे स्थानक', 18.47282, 73.95452, ['l4c'], { geoApprox: true, connects: ['train'] }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

export const pune: City = {
  id: 'pune',
  name: { en: 'Pune', mr: 'पुणे', hi: 'पुणे' },
  agency: 'Maha Metro',
  languages: ['mr', 'hi'],
  asOf: '2026-11-02',
  sources: [
    'Maha Metro / Wikipedia (Pune Metro, Line 3) — station order',
    'News reports Jul–Sep 2026 (Free Press Journal, Swarajya, Hindustan Times) — Line 3 CMRS clearances',
    'Free Press Journal, 31 Oct and 1 Nov 2026; Punekar News, 1 Nov 2026; Urban Acres, 1 Nov 2026 — Line 3 opening, hours, frequency and proposed fare slabs',
    'Line 3 is built and run by PMRDA / Pune IT City Metro Rail Ltd (Tata–Siemens PPP)',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1100,
  mapH: 1000,
  lines: [
    {
      id: 'purple', short: '1', color: '#7b3f98', colorDark: '#a974c4',
      name: { en: 'Purple Line', mr: 'पर्पल लाइन', hi: 'पर्पल लाइन' },
      // Wikipedia: 6 min peak / 10 min off-peak; service 06:00–23:00.
      stations: PURPLE, headway: { peak: 6, offPeak: 10 }, service: { first: '06:00', last: '23:00' },
      timetable: {
        source: 'Maha Metro Pune (punemetrorail.org); intervals from Maha Metro statements', asOf: '2026-10',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '16:00', 'every': 10}, {'from': '16:00', 'to': '20:00', 'every': 6}, {'from': '20:00', 'to': '23:01', 'every': 10}]},
      },
      sections: [
        { from: 'bhakti_shakti', to: 'pcmc', status: 'construction', opens: '2027',
          note: { en: 'PCMC–Nigdi extension: viaduct ~75%, track laying from Aug 2026', mr: 'पीसीएमसी–निगडी विस्तार: बांधकाम सुरू' } },
        { from: 'swargate', to: 'katraj', status: 'construction', opens: '2030',
          note: { en: 'Swargate–Katraj underground extension', mr: 'स्वारगेट–कात्रज भुयारी विस्तार' } },
      ],
    },
    {
      id: 'aqua', short: '2', color: '#27b3e3', colorDark: '#5ccbf0',
      name: { en: 'Aqua Line', mr: 'ॲक्वा लाइन', hi: 'एक्वा लाइन' },
      stations: AQUA, headway: { peak: 6, offPeak: 10 }, service: { first: '06:00', last: '23:00' },
      timetable: {
        source: 'Maha Metro Pune (punemetrorail.org); intervals from Maha Metro statements', asOf: '2026-10',
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '23:00', 'down': '23:00'}, 'bands': [{'from': '06:00', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '16:00', 'every': 10}, {'from': '16:00', 'to': '20:00', 'every': 6}, {'from': '20:00', 'to': '23:01', 'every': 10}]},
      },
      sections: [
        { from: 'chandani_chowk', to: 'vanaz', status: 'planned', opens: '2029',
          note: { en: 'Vanaz–Chandani Chowk extension (approved)', mr: 'वनाज–चांदणी चौक विस्तार (मंजूर)' } },
        { from: 'ramwadi', to: 'tulja_bhavani_nagar', status: 'construction', opens: '2030',
          note: { en: 'Line 2B: work began Sep 2026 (Afcons; metro viaduct over an elevated road), 42-month contract', mr: 'मार्ग २ब: सप्टेंबर २०२६ पासून काम सुरू' } },
        { from: 'tulja_bhavani_nagar', to: 'vitthalwadi', status: 'planned', opens: '2031',
          note: { en: 'Line 2B to Wagholi and Vitthalwadi: sanctioned, not yet tendered', mr: 'मार्ग २ब वाघोली–विठ्ठलवाडी: मंजूर, निविदा बाकी' } },
      ],
    },
    {
      id: 'pink', short: '3', color: '#e4317f', colorDark: '#f0679f',
      name: { en: 'Line 3 (Hinjawadi–Shivajinagar)', mr: 'मेट्रो मार्ग ३ (हिंजवडी–शिवाजीनगर)', hi: 'लाइन 3 (हिंजवडी–शिवाजीनगर)' },
      // Open since 4 Nov 2026 at 17 of 23 stations (inaugurated 3 Nov). First trains 06:00 from both ends; last 22:30 from
      // Maan and 23:40 from District Court. Every 5 min at peak (about 07:30–09:30 and 17:00–20:00) from 5 Nov, about every
      // 10 off-peak (launch-week reports compiled by HexaHome, 21 Nov 2026; no separate weekend timetable reported).
      // The six other stations await CMRS approval: expected by January 2027.
      stations: PINK, headway: { peak: 5, offPeak: 10 }, service: { first: '06:00', last: '23:40' },
      timetable: {
        source: 'PMRDA / Pune IT City Metro launch timings, as reported Nov 2026', asOf: '2026-11-05', estimated: true,
        weekday: { first: { up: '06:00', down: '06:00' }, last: { up: '22:30', down: '23:40' },
          bands: [{ from: '06:00', to: '07:30', every: 10 }, { from: '07:30', to: '09:30', every: 5 }, { from: '09:30', to: '17:00', every: 10 },
            { from: '17:00', to: '20:00', every: 5 }, { from: '20:00', to: '23:41', every: 10 }] },
      },
      status: 'construction', opens: '2026-11-04',
      sections: [
        { from: 'maan', to: 'district_court', status: 'construction', opens: '2026-11-04',
          note: { en: 'Open at 17 of 23 stations; Balewadi High Street, Balewadi Phata, Baner Gaon, Baner Pashan Link Road, Bhosalenagar–RBI and Shivajinagar expected by January 2027. Fares ₹12–₹62, a separate ticket from Lines 1 and 2', mr: '२३ पैकी १७ स्थानके सुरू; उर्वरित स्थानके जानेवारी २०२७ पर्यंत अपेक्षित' } },
      ],
    },
    // Phase 2 (Maha Metro). Lines 4 and 4A: Union Cabinet, 26 Nov 2025, Rs 9,857.85 cr, five years;
    // contractors being appointed from Jun 2026 (Dandekar Pul–Khadakwasla first).
    {
      id: 'l4', short: '4', color: '#ef8a1c', colorDark: '#ffa94d',
      name: { en: 'Line 4 (Kharadi–Khadakwasla)', mr: 'मेट्रो मार्ग ४ (खराडी–खडकवासला)', hi: 'लाइन 4 (खराडी–खडकवासला)' },
      stations: L4, headway: { peak: 8, offPeak: 12 }, service: { first: '06:00', last: '23:00' },
      status: 'planned', opens: '2030',
    },
    {
      id: 'l4a', short: '4A', color: '#ef8a1c', colorDark: '#ffa94d',
      name: { en: 'Line 4A (Nal Stop–Manik Baug)', mr: 'मेट्रो मार्ग ४अ (नळ स्टॉप–माणिक बाग)', hi: 'लाइन 4A (नल स्टॉप–माणिक बाग)' },
      stations: L4A, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '23:00' },
      status: 'planned', opens: '2030',
    },
    // Lines 4B and 4C: approved by the state government on 4 Nov 2025 (Rs 3,445 cr and Rs 1,341 cr);
    // awaiting the Centre. Station positions approximate (none mapped yet).
    {
      id: 'l4b', short: '4B', color: '#ef8a1c', colorDark: '#ffa94d',
      name: { en: 'Line 4B (Hadapsar–Loni Kalbhor)', mr: 'मेट्रो मार्ग ४ब (हडपसर–लोणी काळभोर)', hi: 'लाइन 4B (हडपसर–लोणी कालभोर)' },
      stations: L4B, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '23:00' },
      status: 'planned', opens: '2031',
    },
    {
      id: 'l4c', short: '4C', color: '#ef8a1c', colorDark: '#ffa94d',
      name: { en: 'Line 4C (Hadapsar–Saswad Road)', mr: 'मेट्रो मार्ग ४क (हडपसर–सासवड रोड)', hi: 'लाइन 4C (हडपसर–सासवड रोड)' },
      stations: L4C, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '23:00' },
      status: 'planned', opens: '2031',
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: puneTracks,
  // Official route lengths (Maha Metro / PMRDA, Union Cabinet): the map's straight
  // station-to-station distances are scaled to them section by section.
  segments: [
    ['pcmc', 'swargate', 17.4, PURPLE], ['bhakti_shakti', 'pcmc', 4.413, PURPLE], ['swargate', 'katraj', 5.46, PURPLE],
    ['vanaz', 'ramwadi', 15.7, AQUA], ['chandani_chowk', 'vanaz', 1.12, AQUA], ['ramwadi', 'vitthalwadi', 11.63, AQUA],
    ['maan', 'district_court', 23.203, PINK],
    ['kharadi_bypass', 'khadakwasla', 25.518, L4], ['sndt_college', 'manik_baug', 6.118, L4A],
    ['hadapsar', 'loni_kalbhor', 11.352, L4B], ['hadapsar_bus_depot', 'saswad_road_railway_station', 5.573, L4C],
  ].reduce((segs, [a, b, km, line]) => officialKm(segs, line as string[], a as string, b as string, km as number),
    geoSegments({ stations: stationMap }, [PURPLE, AQUA, PINK, L4, L4A, L4B, L4C])),
  transfers: [
    { station: 'district_court', from: 'purple', to: 'aqua', time: 5, note: { en: 'Aqua Line on the elevated level', mr: 'ॲक्वा लाइन उन्नत स्तरावर', hi: 'एक्वा लाइन ऊपरी स्तर पर' } },
    { station: 'district_court', from: 'aqua', to: 'purple', time: 5, note: { en: 'Purple Line underground', mr: 'पर्पल लाइन भुयारी स्तरावर', hi: 'पर्पल लाइन भूमिगत' } },
    { station: 'district_court', from: 'pink', to: 'purple', time: 7, note: { en: 'Separate Line 3 station, linked by a walkway', mr: 'मार्ग ३ चे स्वतंत्र स्थानक, पादचारी मार्गाने जोडलेले', hi: 'लाइन 3 का अलग स्टेशन, पैदल मार्ग से जुड़ा' } },
    { station: 'district_court', from: 'purple', to: 'pink', time: 7, note: { en: 'Separate Line 3 station, linked by a walkway', mr: 'मार्ग ३ चे स्वतंत्र स्थानक, पादचारी मार्गाने जोडलेले', hi: 'लाइन 3 का अलग स्टेशन, पैदल मार्ग से जुड़ा' } },
    { station: 'district_court', from: 'pink', to: 'aqua', time: 6, note: { en: 'Separate Line 3 station, linked by a walkway', mr: 'मार्ग ३ चे स्वतंत्र स्थानक, पादचारी मार्गाने जोडलेले', hi: 'लाइन 3 का अलग स्टेशन, पैदल मार्ग से जुड़ा' } },
    { station: 'district_court', from: 'aqua', to: 'pink', time: 6, note: { en: 'Separate Line 3 station, linked by a walkway', mr: 'मार्ग ३ चे स्वतंत्र स्थानक, पादचारी मार्गाने जोडलेले', hi: 'लाइन 3 का अलग स्टेशन, पैदल मार्ग से जुड़ा' } },
    // Line 3's Shivajinagar station ("Simla Chowk") opens after the line itself (date to come): change at District Court until then
    { station: 'shivajinagar', from: 'pink', to: 'purple', time: 6, opens: '2027-01-01', note: { en: 'Separate Line 3 station across the road', mr: 'मार्ग ३ चे स्वतंत्र स्थानक', hi: 'लाइन 3 का अलग स्टेशन' } },
    { station: 'shivajinagar', from: 'purple', to: 'pink', time: 6, opens: '2027-01-01', note: { en: 'Separate Line 3 station across the road', mr: 'मार्ग ३ चे स्वतंत्र स्थानक', hi: 'लाइन 3 का अलग स्टेशन' } },
  ],
  // Maha Metro's official station-to-station fare chart (₹10–₹35); the slabs are its
  // best fit and only price stations it doesn't list. E-ticket / One Pune card 10% off
  // on weekdays (30% at weekends).
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2, fare: 10 }, { upTo: 4, fare: 15 }, { upTo: 6, fare: 20 }, { upTo: 12, fare: 25 },
      { upTo: 18, fare: 30 }, { upTo: 999, fare: 35 },
    ],
    cardDiscount: 0.1,
    pairs: OFFICIAL_FARES.pune.find((t) => t.operator === 'pune'),
    operators: [
      {
        // Line 3 is a separate PPP with its own distance slabs, ₹12–₹62, under its concession agreement: in force since it
        // opened on 4 Nov 2026, to be reviewed after six months (Free Press Journal and Punekar News, 1 Nov 2026). No card discount reported. Pairs
        // follow our station distances: no clean station-to-station chart is available yet, so a pair near a slab edge may differ.
        name: 'Pune IT City Metro Rail (Line 3)', lines: ['pink'],
        fares: {
          mode: 'distance', cardDiscount: 0,
          slabs: [{ upTo: 2, fare: 12 }, { upTo: 4, fare: 25 }, { upTo: 8, fare: 37 }, { upTo: 12, fare: 43 }, { upTo: 18, fare: 49 }, { upTo: 999, fare: 62 }],
        },
      },
    ],
  },
  geoFeatures: puneWater,
  landmarks: [
    { icon: 'shaniwar-wada', name: { en: 'Shaniwar Wada', mr: 'शनिवारवाडा', hi: 'शनिवार वाड़ा' }, geo: [18.5195, 73.8553] },
  ],
  // District Court hub: Purple N–S (PCMC above, Katraj below), Aqua W–E
  // (Vanaz → Ramwadi), Line 3 runs west along Hinjawadi then dives SE via
  // Balewadi–Baner–University into Shivajinagar.
  layout: {
    grid: 24,
    nodes: {
      bhakti_shakti: [20, 3], pcmc: [25, 8], shivajinagar: [25, 21], district_court: [27, 23],
      swargate: [27, 27], katraj: [27, 34],
      chandani_chowk: [12, 25], vanaz: [15, 25], ramwadi: [38, 19], tulja_bhavani_nagar: [43, 17], vitthalwadi: [50, 13],
      maan: [2, 8], wakad_chowk: [14, 8],
      // Phase 2: Line 4 drops from Kharadi Bypass to Hadapsar, runs due west to Swargate, one
      // 45° diagonal to Manik Baug, then on to Khadakwasla; 4A falls straight from Nal Stop to
      // Manik Baug; 4B runs due east to Loni Kalbhor; 4C falls from Hadapsar Bus Depot.
      kharadi_bypass: [40, 17], hadapsar: [40, 27], manik_baug: [19, 32], khadakwasla: [14, 32],
      sndt_college: [19, 25], hadapsar_bus_depot: [43, 27], loni_kalbhor: [52, 27], saswad_road_railway_station: [43, 32],
    },
    runs: {
      'wakad_chowk>shivajinagar': 'ortho',
      'swargate>manik_baug': [[24, 27]],
    },
  },
};

export default pune;
