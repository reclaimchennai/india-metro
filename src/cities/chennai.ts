import { chennaiParking } from './chennai.facilities';
import { CHENNAI_PAIRS } from './chennai.fares';
import type { City, SpecialDay, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { chennaiPlatformNos } from './chennai.platforms';
import { MRTS_RUN, MRTS_SCHEDULE, MRTS_TRIPS } from './chennai.mrts';
import { chennaiWater } from './chennai.water';
import { chennaiTracks } from './chennai.tracks';

/**
 * Chennai Metro (CMRL) — Phase I + Phase II.
 *
 * Phase I (Blue, Green): segment times/distances, fares and platforms verified
 * against the official CMRL API and fare-chart PDFs (see ../metro_app).
 *
 * Phase II (Purple C3, Yellow C4, Red C5): station list and order from the
 * official "Chennai Metro Rail Phase II Map" (CMRL, updated). Coordinates from
 * OpenStreetMap where mapped, otherwise from the official PDF georeferenced
 * against 81 OSM-known stations (median error ≈ 40 m). Names on sections now in
 * service follow station signage (OSM); the PDF names are kept as aliases.
 * C4 and C5 share a double-decker viaduct, Alapakkam ↔ Alwarthirunagar; C5
 * starts at Madhavaram Milk Colony (shared with C3) and skips Porur Junction.
 * Phase II inter-station times are estimates from geometry until CMRL publishes.
 */

type Extra = Partial<StationDef>;
const S = (
  id: string, en: string, ta: string, hi: string,
  lat: number, lon: number, lines: string[], extra: Extra = {},
): StationDef => ({ id, name: { en, ta, hi }, geo: [lat, lon], lines, ...extra });

// ── line orders ──────────────────────────────────────────────────────────
const BLUE = [
  'airport', 'meenambakkam', 'nanganallur_road', 'alandur', 'guindy', 'little_mount',
  'saidapet', 'nandanam', 'teynampet', 'ag_dms', 'thousand_lights', 'lic',
  'government_estate', 'central', 'high_court', 'mannadi', 'washermenpet',
  'thiyagaraya_college', 'tondiarpet', 'new_washermenpet', 'tollgate',
  'kaladipet', 'thiruvottriyur_theradi', 'thiruvotriyur', 'wimco_nagar', 'wimco_nagar_depot',
];
const GREEN = [
  'st_thomas_mount', 'alandur', 'ekkattuthangal', 'ashok_nagar', 'vadapalani',
  'arumbakkam', 'cmbt', 'koyambedu', 'thirumangalam', 'anna_nagar_tower',
  'anna_nagar_east', 'shenoy_nagar', 'pachaiyappas_college', 'kilpauk',
  'nehru_park', 'egmore', 'central',
];
const PURPLE = [
  'madhavaram_milk_colony', 'madhavaram_high_road', 'moolakkadai',
  'sembiyam', 'perambur_market', 'perambur', 'ayanavaram', 'otteri', 'pattalam',
  'perambur_barracks_road', 'purasaiwakkam', 'kellys', 'kilpauk', 'chetpet',
  'sterling_road', 'nungambakkam', 'anna_flyover', 'thousand_lights', 'royapettah',
  'dr_radhakrishnan_salai', 'thirumayilai', 'mandaiveli', 'greenways_road',
  'adyar_junction', 'adyar_depot', 'indira_nagar', 'thiruvanmiyur', 'tharamani',
  'nehru_nagar', 'kandanchavadi', 'perungudi', 'thoraipakkam', 'mettukuppam',
  'ptc_colony', 'okkiyampet', 'karapakkam', 'okkiyam_thoraipakkam', 'sholinganallur',
  'sholinganallur_lake_1', 'sholinganallur_lake_2', 'semmancheri_1', 'semmancheri_2',
  'gandhi_nagar', 'navallur', 'siruseri', 'siruseri_sipcot_1', 'siruseri_sipcot_2',
];
const YELLOW = [
  'poonamallee_bypass', 'poonamallee', 'mullaithottam', 'karayanchavadi',
  'kumananchavadi', 'kattupakkam', 'iyyappanthangal', 'thelliyaragaram',
  'porur_bypass', 'porur_junction', 'alapakkam', 'karambakkam', 'valasaravakkam',
  'alwarthirunagar', 'saligramam_warehouse', 'saligramam', 'vadapalani',
  'kodambakkam_power_house', 'kodambakkam', 'panagal_park', 'nandanam', 'boat_club',
  'bharathidasan_road', 'alwarpet', 'thirumayilai', 'kutchery_road', 'lighthouse',
];
const RED = [
  'madhavaram_milk_colony', 'madhavaram_depot', 'assissi_nagar', 'manjambakkam', 'velumurugan_nagar',
  'madhavaram_bus_terminal', 'shastri_nagar', 'retteri_junction', 'kolathur_junction',
  'srinivasa_nagar', 'villivakkam', 'villivakkam_bus_terminus', 'villivakkam_mth_road',
  'anna_nagar_west', 'thirumangalam_junction', 'anna_nagar_kv', 'koyambedu', 'koyambedu_market',
  'natesan_nagar', 'virugambakkam', 'alwarthirunagar', 'valasaravakkam', 'karambakkam',
  'alapakkam', 'mugalivakkam', 'ramapuram', 'manapakkam',
  'chennai_trade_centre', 'butt_road', 'alandur', 'st_thomas_mount', 'adambakkam',
  'vanuvampet', 'ullagaram', 'madipakkam', 'kilkattalai', 'echangadu', 'kovilambakkam',
  'velakkal', 'medavakkam_1', 'medavakkam_2', 'perumbakkam', 'classical_tamil_institute',
  'elcot_park', 'sholinganallur',
];

// MRTS: Chennai Beach–Velachery–St. Thomas Mount (Southern Railway; extended to St. Thomas Mount 14 Mar 2026)
/** MRTS platforms ('up' = towards St. Thomas Mount), from Southern Railway's live running screens, Oct 2026. */
const MRTS_PLATFORMS: Record<string, { up?: string; down?: string }> = {
  chennai_beach: { up: '7' }, chennai_fort: { up: '4', down: '3' }, central: { up: '2' },
  ...Object.fromEntries(['chintadripet', 'chepauk', 'thiruvallikeni', 'lighthouse', 'mundakakanni_amman_koil', 'thirumayilai', 'mandaveli',
    'greenways_road_mrts', 'kotturpuram', 'kasturba_nagar', 'indira_nagar', 'thiruvanmiyur'].map((id) => [id, { up: '1', down: '2' }])),
  taramani_mrts: { up: '1', down: '2' }, perungudi_mrts: { up: '2', down: '1' }, velachery: { up: '2', down: '1' },
  puzhuthivakkam: { up: '2', down: '1' }, st_thomas_mount: { down: '1' },
};
const MRTS = ['chennai_beach', 'chennai_fort', 'central', 'chintadripet', 'chepauk', 'thiruvallikeni', 'lighthouse', 'mundakakanni_amman_koil', 'thirumayilai', 'mandaveli', 'greenways_road_mrts', 'kotturpuram', 'kasturba_nagar', 'indira_nagar', 'thiruvanmiyur', 'taramani_mrts', 'perungudi_mrts', 'velachery', 'puzhuthivakkam', 'adambakkam', 'st_thomas_mount'];

const stations: StationDef[] = [
  // ── Blue (Phase I) ──
  S('airport', 'Airport', 'விமான நிலையம்', 'हवाई अड्डा', 12.98081, 80.1642, ['blue'], { connects: ['flight', 'train'] }),
  S('meenambakkam', 'Meenambakkam', 'மீனம்பாக்கம்', 'मीनमबक्कम', 12.98767, 80.17648, ['blue'], { connects: ['train'] }),
  S('nanganallur_road', 'OTA–Nanganallur Road', 'நங்கநல்லூர் சாலை', 'नंगनल्लूर रोड', 12.99988, 80.19401, ['blue']),
  S('alandur', 'Alandur', 'ஆலந்தூர்', 'अलंदूर', 13.00426, 80.20145, ['blue', 'green', 'red'], { alias: ['Arignar Anna Alandur'] }),
  S('guindy', 'Guindy', 'கிண்டி', 'गिंडी', 13.00927, 80.21308, ['blue'], { connects: ['train', 'bus'] }),
  S('little_mount', 'Little Mount', 'சின்னமலை', 'लिटिल माउंट', 13.01466, 80.22417, ['blue']),
  S('saidapet', 'Saidapet', 'சைதாப்பேட்டை', 'सैदापेट', 13.024, 80.22812, ['blue'], { connects: ['train', 'bus'] }),
  S('nandanam', 'Nandanam', 'நந்தனம்', 'नंदनम', 13.03171, 80.2412, ['blue', 'yellow']),
  S('teynampet', 'Teynampet', 'தேனாம்பேட்டை', 'तेयनमपेट', 13.0368, 80.24642, ['blue']),
  S('ag_dms', 'AG–DMS', 'ஏஜி-டிஎம்எஸ்', 'एजी-डीएमएस', 13.04589, 80.24828, ['blue']),
  S('thousand_lights', 'Thousand Lights', 'ஆயிரம் விளக்கு', 'थाउज़ेंड लाइट्स', 13.05852, 80.25878, ['blue', 'purple']),
  S('lic', 'LIC', 'எல்.ஐ.சி', 'एलआईसी', 13.06437, 80.26585, ['blue']),
  S('government_estate', 'Government Estate', 'அரசினர் தோட்டம்', 'गवर्नमेंट एस्टेट', 13.06963, 80.27304, ['blue']),
  // lineGeo: a line's own station where it stands apart from this point. The MRTS's are OpenStreetMap's Southern Railway
  // station nodes (Park Town for Central, Light House, Thirumayilai, Indira Nagar, Tiruvanmiyur).
  S('central', 'Chennai Central', 'சென்ட்ரல்', 'चेन्नई सेंट्रल', 13.08173, 80.27392, ['blue', 'green', 'mrts'], { connects: ['train', 'bus'], alias: ['Puratchi Thalaivar Dr. M.G. Ramachandran Central'], lineGeo: { mrts: [13.07959, 80.27629] }, lineName: { mrts: { en: 'Chennai Park Town' } } }),
  S('high_court', 'High Court', 'உயர்நீதிமன்றம்', 'हाई कोर्ट', 13.08727, 80.28498, ['blue'], { connects: ['bus'] }),
  S('mannadi', 'Mannadi', 'மண்ணடி', 'मन्नाडी', 13.09545, 80.28613, ['blue']),
  S('washermenpet', 'Washermenpet', 'வண்ணாரப்பேட்டை', 'वाशरमेनपेट', 13.10785, 80.28095, ['blue'], { connects: ['train'] }),
  S('thiyagaraya_college', 'Sir Theagaraya College', 'தியாகராயா கல்லூரி', 'त्यागराय कॉलेज', 13.11575, 80.28474, ['blue']),
  S('tondiarpet', 'Tondiarpet', 'தண்டையார்பேட்டை', 'तोंडियारपेट', 13.12453, 80.28886, ['blue']),
  S('new_washermenpet', 'New Washermenpet', 'புது வண்ணாரப்பேட்டை', 'न्यू वाशरमेनपेट', 13.13452, 80.293, ['blue']),
  S('tollgate', 'Tollgate', 'சுங்கச்சாவடி', 'टोलगेट', 13.14313, 80.29633, ['blue'], { connects: ['bus'] }),
  S('kaladipet', 'Kaladipet', 'காலடிபேட்டை', 'कालाडीपेट', 13.15067, 80.29939, ['blue']),
  S('thiruvottriyur_theradi', 'Thiruvottriyur Theradi', 'திருவொற்றியூர் தேரடி', 'तिरुवोट्रियूर थेराडी', 13.16022, 80.30245, ['blue']),
  S('thiruvotriyur', 'Thiruvottriyur', 'திருவொற்றியூர்', 'तिरुवोट्रियूर', 13.1718, 80.30527, ['blue'], { connects: ['bus'] }),
  S('wimco_nagar', 'Wimco Nagar', 'விம்கோ நகர்', 'विमको नगर', 13.17929, 80.30734, ['blue'], { connects: ['train'] }),
  S('wimco_nagar_depot', 'Wimco Nagar Depot', 'விம்கோ நகர் பணிமனை', 'विमको नगर डिपो', 13.18397, 80.30899, ['blue']),

  // ── Green (Phase I) ──
  S('st_thomas_mount', 'St. Thomas Mount', 'பரங்கிமலை', 'सेंट थॉमस माउंट', 12.99504, 80.19837, ['green', 'red', 'mrts'], { connects: ['train'] }),
  S('ekkattuthangal', 'Ekkattuthangal', 'ஈக்காட்டுத்தாங்கல்', 'एक्कट्टुथंगल', 13.01692, 80.20542, ['green']),
  S('ashok_nagar', 'Ashok Nagar', 'அசோக் நகர்', 'अशोक नगर', 13.03548, 80.21111, ['green']),
  S('vadapalani', 'Vadapalani', 'வடபழனி', 'वडापलानी', 13.05094, 80.21206, ['green', 'yellow']),
  S('arumbakkam', 'Arumbakkam', 'அரும்பாக்கம்', 'अरुंबक्कम', 13.06167, 80.21166, ['green']),
  S('cmbt', 'CMBT', 'சி.எம்.பி.டி', 'सीएमबीटी', 13.06852, 80.20398, ['green'], { connects: ['bus'], alias: ['Puratchi Thalaivi Dr. J. Jayalalithaa CMBT'] }),
  S('koyambedu', 'Koyambedu', 'கோயம்பேடு', 'कोयम्बेडु', 13.07345, 80.19484, ['green', 'red']),
  S('thirumangalam', 'Thirumangalam', 'திருமங்கலம்', 'थिरुमंगलम', 13.08526, 80.20198, ['green']),
  S('anna_nagar_tower', 'Anna Nagar Tower', 'அண்ணா நகர் கோபுரம்', 'अन्ना नगर टॉवर', 13.08498, 80.20928, ['green']),
  S('anna_nagar_east', 'Anna Nagar East', 'அண்ணா நகர் கிழக்கு', 'अन्ना नगर ईस्ट', 13.08461, 80.21995, ['green']),
  S('shenoy_nagar', 'Shenoy Nagar', 'செனாய் நகர்', 'शेनॉय नगर', 13.07862, 80.22549, ['green']),
  S('pachaiyappas_college', "Pachaiyappa's College", 'பச்சையப்பன் கல்லூரி', 'पचैयप्पा कॉलेज', 13.07555, 80.23285, ['green']),
  S('kilpauk', 'Kilpauk', 'கீழ்ப்பாக்கம்', 'किलपॉक', 13.07764, 80.24262, ['green', 'purple'], { alias: ['KMC'] }),
  S('nehru_park', 'Nehru Park', 'நேரு பூங்கா', 'नेहरू पार्क', 13.07878, 80.25047, ['green']),
  S('egmore', 'Egmore', 'எழும்பூர்', 'एगमोर', 13.08028, 80.26305, ['green'], { connects: ['train'] }),

  // ── Purple, Corridor 3 ──
  S('madhavaram_depot', 'Madhavaram Depot', 'மாதவரம் பணிமனை', 'माधवरम डिपो', 13.15576, 80.23866, ['red'], { alias: ['Venugopal Nagar'], depth: 'at-grade' }),
  S('madhavaram_milk_colony', 'Madhavaram Milk Colony', 'மாதவரம் பால் பண்ணை', 'माधवरम मिल्क कॉलोनी', 13.14967, 80.24142, ['purple', 'red']),
  S('madhavaram_high_road', 'Madhavaram High Road', 'மாதவரம் நெடுஞ்சாலை', 'माधवरम हाई रोड', 13.13679, 80.23765, ['purple'], { alias: ['Thapalpetti'] }),
  S('moolakkadai', 'Moolakkadai', 'மூலக்கடை', 'मूलक्कडई', 13.12846, 80.24109, ['purple']),
  S('sembiyam', 'Sembiyam', 'செம்பியம்', 'सेम्बियम', 13.1224, 80.24198, ['purple']),
  S('perambur_market', 'Perambur Market', 'பெரம்பூர் மார்க்கெட்', 'पेरम्बूर मार्केट', 13.11749, 80.24416, ['purple']),
  S('perambur', 'Perambur', 'பெரம்பூர்', 'पेरम्बूर', 13.10843, 80.24373, ['purple'], { connects: ['train'] }),
  S('ayanavaram', 'Ayanavaram', 'அயனாவரம்', 'अयनावरम', 13.09955, 80.24238, ['purple']),
  S('otteri', 'Otteri', 'ஓட்டேரி', 'ओट्टेरी', 13.09773, 80.24949, ['purple']),
  S('pattalam', 'Pattalam', 'பட்டாளம்', 'पट्टालम', 13.09758, 80.25578, ['purple']),
  S('perambur_barracks_road', 'Perambur Barracks Road', 'பெரம்பூர் பாரக்ஸ் சாலை', 'पेरम्बूर बैरक्स रोड', 13.09191, 80.25838, ['purple']),
  S('purasaiwakkam', 'Purasaiwakkam', 'புரசைவாக்கம்', 'पुरसैवाक्कम', 13.08586, 80.24961, ['purple']),
  S('kellys', 'Kellys', 'கெல்லீஸ்', 'केलीज़', 13.08391, 80.2441, ['purple']),
  S('chetpet', 'Chetpet', 'சேத்துப்பட்டு', 'चेटपेट', 13.07276, 80.24113, ['purple'], { connects: ['train'] }),
  S('sterling_road', 'Sterling Road', 'ஸ்டெர்லிங் சாலை', 'स्टर्लिंग रोड', 13.06534, 80.24324, ['purple']),
  S('nungambakkam', 'Nungambakkam', 'நுங்கம்பாக்கம்', 'नुंगमबक्कम', 13.06065, 80.24706, ['purple']),
  S('anna_flyover', 'Anna Flyover', 'அண்ணா மேம்பாலம்', 'अन्ना फ़्लाईओवर', 13.05522, 80.24903, ['purple'], { alias: ['Gemini'] }),
  S('royapettah', 'Royapettah', 'ராயப்பேட்டை', 'रायपेट्टा', 13.05451, 80.26424, ['purple'], { alias: ['Royapettah Government Hospital'] }),
  S('dr_radhakrishnan_salai', 'Dr. Radhakrishnan Salai', 'டாக்டர் ராதாகிருஷ்ணன் சாலை', 'डॉ. राधाकृष्णन सलाई', 13.04572, 80.2662, ['purple']),
  S('thirumayilai', 'Thirumayilai', 'திருமயிலை', 'तिरुमयिलै', 13.03683, 80.26765, ['purple', 'yellow', 'mrts'], { connects: ['train'], alias: ['Mylapore'], lineGeo: { mrts: [13.0354, 80.26751] } }),
  S('mandaiveli', 'Mandaiveli', 'மந்தைவெளி', 'मंडैवेली', 13.02681, 80.26575, ['purple']),
  S('greenways_road', 'Greenways Road', 'கிரீன்வேஸ் சாலை', 'ग्रीनवेज़ रोड', 13.01963, 80.26199, ['purple'], { connects: ['train'] }),
  S('adyar_junction', 'Adyar Junction', 'அடையாறு சந்திப்பு', 'अड्यार जंक्शन', 13.0081, 80.2585, ['purple']),
  S('adyar_depot', 'Adyar Depot', 'அடையாறு பணிமனை', 'अड्यार डिपो', 12.99914, 80.25583, ['purple']),
  S('indira_nagar', 'Indira Nagar', 'இந்திரா நகர்', 'इंदिरा नगर', 12.99515, 80.25222, ['purple', 'mrts'], { connects: ['train'], lineGeo: { mrts: [12.99606, 80.24972] } }),
  S('thiruvanmiyur', 'Thiruvanmiyur', 'திருவான்மியூர்', 'तिरुवनमियूर', 12.98999, 80.25058, ['purple', 'mrts'], { connects: ['bus'], lineGeo: { mrts: [12.98898, 80.25159] } }),
  S('tharamani', 'Tharamani', 'தரமணி', 'तरमणि', 12.98177, 80.25235, ['purple'], { alias: ['Taramani Road Junction'] }),
  S('nehru_nagar', 'Nehru Nagar', 'நேரு நகர்', 'नेहरू नगर', 12.97181, 80.24963, ['purple']),
  S('kandanchavadi', 'Kandanchavadi', 'கந்தன்சாவடி', 'कंदनचावडी', 12.96433, 80.24676, ['purple']),
  S('perungudi', 'Perungudi', 'பெருங்குடி', 'पेरुंगुडी', 12.95499, 80.24267, ['purple']),
  S('thoraipakkam', 'Thoraipakkam', 'துரைப்பாக்கம்', 'थोरैपक्कम', 12.94907, 80.24053, ['purple']),
  S('mettukuppam', 'Mettukuppam', 'மேட்டுக்குப்பம்', 'मेट्टुकुप्पम', 12.94132, 80.23596, ['purple']),
  S('ptc_colony', 'PTC Colony', 'பி.டி.சி காலனி', 'पीटीसी कॉलोनी', 12.93316, 80.23236, ['purple']),
  S('okkiyampet', 'Okkiyampet', 'ஒக்கியம்பேட்டை', 'ओक्कियमपेट', 12.92577, 80.23073, ['purple']),
  S('karapakkam', 'Karapakkam', 'காரப்பாக்கம்', 'करापक्कम', 12.91811, 80.22972, ['purple']),
  S('okkiyam_thoraipakkam', 'Okkiyam Thoraipakkam', 'ஒக்கியம் துரைப்பாக்கம்', 'ओक्कियम थोरैपक्कम', 12.90942, 80.22848, ['purple']),
  S('sholinganallur', 'Sholinganallur', 'சோழிங்கநல்லூர்', 'शोलिंगनल्लूर', 12.90096, 80.22796, ['purple', 'red']),
  S('sholinganallur_lake_1', 'Sholinganallur Lake I', 'சோழிங்கநல்லூர் ஏரி I', 'शोलिंगनल्लूर लेक I', 12.89108, 80.2272, ['purple']),
  S('sholinganallur_lake_2', 'Sholinganallur Lake II', 'சோழிங்கநல்லூர் ஏரி II', 'शोलिंगनल्लूर लेक II', 12.88376, 80.22657, ['purple']),
  S('semmancheri_1', 'Semmancheri I', 'செம்மஞ்சேரி I', 'सेम्मनचेरी I', 12.87231, 80.22653, ['purple']),
  S('semmancheri_2', 'Semmancheri II', 'செம்மஞ்சேரி II', 'सेम्मनचेरी II', 12.85984, 80.22627, ['purple']),
  S('gandhi_nagar', 'Gandhi Nagar', 'காந்தி நகர்', 'गांधी नगर', 12.85177, 80.22653, ['purple']),
  S('navallur', 'Navallur', 'நாவலூர்', 'नावलूर', 12.84427, 80.22656, ['purple']),
  S('siruseri', 'Siruseri', 'சிறுசேரி', 'सिरुसेरी', 12.83583, 80.22841, ['purple']),
  S('siruseri_sipcot_1', 'Siruseri SIPCOT I', 'சிறுசேரி சிப்காட் I', 'सिरुसेरी सिपकॉट I', 12.83125, 80.2214, ['purple']),
  S('siruseri_sipcot_2', 'Siruseri SIPCOT II', 'சிறுசேரி சிப்காட் II', 'सिरुसेरी सिपकॉट II', 12.82309, 80.21931, ['purple']),

  // ── Yellow, Corridor 4 ──
  S('poonamallee_bypass', 'Poonamallee Bypass', 'பூந்தமல்லி புறவழிச்சாலை', 'पूनमल्ली बाईपास', 13.04799, 80.08179, ['yellow']),
  S('poonamallee', 'Poonamallee Bus Stand', 'பூந்தமல்லி பேருந்து நிலையம்', 'पूनमल्ली बस स्टैंड', 13.05092, 80.09492, ['yellow'], { connects: ['bus'], alias: ['Poonamallee'] }),
  S('mullaithottam', 'Poonamallee Govt. Hospital', 'பூந்தமல்லி அரசு மருத்துவமனை', 'पूनमल्ली सरकारी अस्पताल', 13.04971, 80.102, ['yellow'], { alias: ['Mullaithottam'] }),
  S('karayanchavadi', 'Karayanchavadi', 'கரையான்சாவடி', 'करयनचावडी', 13.04671, 80.11091, ['yellow']),
  S('kumananchavadi', 'Kumananchavadi', 'குமணன்சாவடி', 'कुमनंचावडी', 13.04468, 80.11891, ['yellow']),
  S('kattupakkam', 'Kattupakkam', 'காட்டுப்பாக்கம்', 'कट्टुपक्कम', 13.04198, 80.12538, ['yellow']),
  S('iyyappanthangal', 'Iyyappanthangal', 'ஐயப்பன்தாங்கல்', 'अय्यप्पनथंगल', 13.03818, 80.13499, ['yellow'], { connects: ['bus'] }),
  S('thelliyaragaram', 'Thelliyaragaram', 'தெள்ளியரகரம்', 'थेल्लियारगरम', 13.03686, 80.14186, ['yellow']),
  S('porur_bypass', 'Porur Bypass', 'போரூர் புறவழிச்சாலை', 'पोरूर बाईपास', 13.03623, 80.14997, ['yellow'], { alias: ['Porur Bypass Crossing'] }),
  S('porur_junction', 'Porur Junction', 'போரூர் சந்திப்பு', 'पोरूर जंक्शन', 13.03586, 80.15676, ['yellow']),
  S('alapakkam', 'Alapakkam', 'ஆலப்பாக்கம்', 'आलपक्कम', 13.03818, 80.16359, ['yellow', 'red'], { opens: '2027-03' }),
  S('karambakkam', 'Karambakkam', 'காரம்பாக்கம்', 'करम्बक्कम', 13.03957, 80.17024, ['yellow', 'red'], { opens: '2027-03' }),
  S('valasaravakkam', 'Valasaravakkam', 'வளசரவாக்கம்', 'वलसरवाक्कम', 13.04222, 80.18039, ['yellow', 'red'], { opens: '2027-03' }),
  S('alwarthirunagar', 'Alwarthirunagar', 'ஆழ்வார்திருநகர்', 'अलवारतिरुनगर', 13.04629, 80.18869, ['yellow', 'red'], { opens: '2027-03' }),
  S('saligramam_warehouse', 'Virugambakkam South', 'விருகம்பாக்கம் தெற்கு', 'विरुगमबक्कम साउथ', 13.04746, 80.19656, ['yellow'], { opens: '2027-03',  alias: ['Saligramam Warehouse'] }),
  S('saligramam', 'Saligramam', 'சாலிகிராமம்', 'सालिग्रामम', 13.04833, 80.20524, ['yellow'], { opens: '2027-03' }),
  S('kodambakkam_power_house', 'Kodambakkam Power House', 'கோடம்பாக்கம் மின் நிலையம்', 'कोडंबक्कम पावर हाउस', 13.05165, 80.21787, ['yellow']),
  S('kodambakkam', 'Kodambakkam', 'கோடம்பாக்கம்', 'कोडंबक्कम', 13.05212, 80.23113, ['yellow'], { connects: ['train'] }),
  S('panagal_park', 'Panagal Park', 'பனகல் பூங்கா', 'पनगल पार्क', 13.04103, 80.23345, ['yellow']),
  S('boat_club', 'Boat Club', 'படகு குழாம்', 'बोट क्लब', 13.02935, 80.2477, ['yellow']),
  S('bharathidasan_road', 'Bharathidasan Road', 'பாரதிதாசன் சாலை', 'भारतीदासन रोड', 13.03581, 80.25498, ['yellow']),
  S('alwarpet', 'Alwarpet', 'ஆழ்வார்பேட்டை', 'अलवरपेट', 13.0383, 80.25965, ['yellow']),
  S('kutchery_road', 'Kutchery Road', 'கச்சேரி சாலை', 'कचेरी रोड', 13.03436, 80.27323, ['yellow']),
  S('lighthouse', 'Lighthouse', 'கலங்கரை விளக்கம்', 'लाइटहाउस', 13.04384, 80.28004, ['yellow', 'mrts'], { lineGeo: { mrts: [13.04554, 80.27699] } }),

  // ── Red, Corridor 5 ──
  S('assissi_nagar', 'Assisi Nagar', 'அசிசி நகர்', 'असीसी नगर', 13.16037, 80.23236, ['red'], { alias: ['Assissi Nagar'] }),
  S('manjambakkam', 'Manjambakkam', 'மஞ்சம்பாக்கம்', 'मंजम्बक्कम', 13.1614, 80.22705, ['red']),
  S('velumurugan_nagar', 'Velumurugan Nagar', 'வேல்முருகன் நகர்', 'वेलमुरुगन नगर', 13.1532, 80.22369, ['red'], { alias: ['Velmurugan Nagar'] }),
  S('madhavaram_bus_terminal', 'Madhavaram Bus Terminal', 'மாதவரம் பேருந்து முனையம்', 'माधवरम बस टर्मिनल', 13.14559, 80.22078, ['red'], { connects: ['bus'] }),
  S('shastri_nagar', 'Shastri Nagar', 'சாஸ்திரி நகர்', 'शास्त्री नगर', 13.13889, 80.21772, ['red']),
  S('retteri_junction', 'Retteri Junction', 'ரெட்டேரி சந்திப்பு', 'रेट्टेरी जंक्शन', 13.13226, 80.21484, ['red']),
  S('kolathur_junction', 'Kolathur Junction', 'கொளத்தூர் சந்திப்பு', 'कोलाथुर जंक्शन', 13.12527, 80.20527, ['red']),
  S('srinivasa_nagar', 'Srinivasa Nagar', 'சீனிவாச நகர்', 'श्रीनिवास नगर', 13.11837, 80.2089, ['red']),
  S('villivakkam', 'Villivakkam', 'வில்லிவாக்கம்', 'विल्लिवाक्कम', 13.11101, 80.2108, ['red'], { connects: ['train'] }),
  S('villivakkam_bus_terminus', 'Villivakkam Bus Terminus', 'வில்லிவாக்கம் பேருந்து நிலையம்', 'विल्लिवाक्कम बस टर्मिनस', 13.10491, 80.20774, ['red'], { connects: ['bus'] }),
  S('villivakkam_mth_road', 'Villivakkam MTH Road', 'வில்லிவாக்கம் எம்.டி.எச் சாலை', 'विल्लिवाक्कम एमटीएच रोड', 13.10337, 80.20161, ['red'], { alias: ['Nathamuni'] }),
  S('anna_nagar_west', 'Anna Nagar West', 'அண்ணா நகர் மேற்கு', 'अन्ना नगर वेस्ट', 13.09625, 80.19845, ['red'], { alias: ['Anna Nagar Depot'] }),
  // Red Line's own station (CMRL: "Thirumangalam Junction Metro"), separate from the Green
  // Line's underground Thirumangalam; Red and Green meet only at Koyambedu.
  S('thirumangalam_junction', 'Thirumangalam Junction', 'திருமங்கலம் சந்திப்பு', 'थिरुमंगलम जंक्शन', 13.0866, 80.1993, ['red'], { geoApprox: true }),
  S('anna_nagar_kv', 'Anna Nagar KV', 'அண்ணா நகர் கே.வி', 'अन्ना नगर केवी', 13.08003, 80.19886, ['red']),
  S('koyambedu_market', 'Koyambedu Market', 'கோயம்பேடு சந்தை', 'कोयम्बेडु मार्केट', 13.06498, 80.1982, ['red']),
  S('natesan_nagar', 'Natesan Nagar', 'நடேசன் நகர்', 'नटेसन नगर', 13.05836, 80.19475, ['red']),
  S('virugambakkam', 'Virugambakkam North', 'விருகம்பாக்கம் வடக்கு', 'विरुगमबक्कम नॉर्थ', 13.05102, 80.19206, ['red'], { alias: ['Virugambakkam'] }),
  S('mugalivakkam', 'Mugalivakkam', 'முகலிவாக்கம்', 'मुगलिवाक्कम', 13.03211, 80.1638, ['red']),
  S('ramapuram', 'Ramapuram', 'ராமாபுரம்', 'रामापुरम', 13.02632, 80.17418, ['red'], { alias: ['DLF IT SEZ'] }),
  S('manapakkam', 'Manapakkam', 'மணப்பாக்கம்', 'मनपक्कम', 13.02147, 80.18285, ['red']),
  S('chennai_trade_centre', 'Chennai Trade Centre', 'சென்னை வர்த்தக மையம்', 'चेन्नई ट्रेड सेंटर', 13.01564, 80.1913, ['red']),
  S('butt_road', 'Butt Road', 'பட் சாலை', 'बट रोड', 13.0086, 80.1991, ['red']),
  // MRTS trains pass Adambakkam without stopping until it opens (Sep 2027)
  S('adambakkam', 'Adambakkam', 'ஆதம்பாக்கம்', 'आदमबक्कम', 12.98238, 80.19689, ['red', 'mrts'], { opens: '2027-09' }),
  S('vanuvampet', 'Vanuvampet', 'வாணுவம்பேட்டை', 'वानुवमपेट', 12.9781, 80.1942, ['red'], { geoApprox: true }),
  S('ullagaram', 'Ullagaram', 'உள்ளகரம்', 'उल्लगरम', 12.97397, 80.19188, ['red']),
  S('madipakkam', 'Madipakkam', 'மடிப்பாக்கம்', 'मडिपक्कम', 12.9663, 80.18859, ['red']),
  S('kilkattalai', 'Kilkattalai', 'கீழ்க்கட்டளை', 'कीलकट्टलै', 12.95663, 80.18685, ['red']),
  S('echangadu', 'Echangadu', 'ஈச்சங்காடு', 'ईचंगाडु', 12.95014, 80.18553, ['red']),
  S('kovilambakkam', 'Kovilambakkam', 'கோவிலம்பாக்கம்', 'कोविलम्बक्कम', 12.94157, 80.18274, ['red']),
  S('velakkal', 'Velakkal', 'வெள்ளக்கல்', 'वेल्लक्कल', 12.93216, 80.18162, ['red'], { alias: ['Vellakkal'] }),
  S('medavakkam_1', 'Medavakkam I', 'மேடவாக்கம் I', 'मेडवाक्कम I', 12.91964, 80.18695, ['red']),
  S('medavakkam_2', 'Medavakkam II', 'மேடவாக்கம் II', 'मेडवाक्कम II', 12.9152, 80.19453, ['red']),
  S('perumbakkam', 'Perumbakkam', 'பெரும்பாக்கம்', 'पेरुम्बक्कम', 12.90775, 80.19989, ['red']),
  S('classical_tamil_institute', 'Classical Tamil Institute', 'செம்மொழித் தமிழாய்வு நிறுவனம்', 'शास्त्रीय तमिल संस्थान', 12.90529, 80.2085, ['red']),
  S('elcot_park', 'ELCOT Park', 'எல்காட் பூங்கா', 'एलकॉट पार्क', 12.90177, 80.21874, ['red']),
  // ── MRTS (Southern Railway today; planned to become part of Chennai Metro). Positions: Wikidata. ──
  S('chennai_beach', 'Chennai Beach', 'சென்னைக் கடற்கரை', 'चेन्नई बीच', 13.09034, 80.2916, ['mrts'], { connects: ['train'] }),
  S('chennai_fort', 'Chennai Fort', 'சென்னை கோட்டை', 'चेन्नई फोर्ट', 13.08354, 80.28294, ['mrts'], { connects: ['train'] }),
  S('chintadripet', 'Chintadripet', 'சிந்தாதிரிப்பேட்டை', 'चिंताद्रिपेट', 13.07376, 80.27385, ['mrts']),
  S('chepauk', 'Chepauk', 'சேப்பாக்கம்', 'चेपॉक', 13.06214, 80.28059, ['mrts']),
  S('thiruvallikeni', 'Thiruvallikeni', 'திருவல்லிக்கேணி', 'तिरुवल्लिकेणी', 13.05541, 80.28057, ['mrts']),
  S('mundakakanni_amman_koil', 'Mundakakanni Amman Koil', 'முண்டகக்கண்ணியம்மன் கோயில்', 'मुंडककण्णी अम्मन कोविल', 13.04072, 80.26989, ['mrts']),
  S('mandaveli', 'Mandaveli', 'மந்தைவெளி', 'मंदवेली', 13.02786, 80.26051, ['mrts']),
  S('greenways_road_mrts', 'Greenways Road', 'பசுமைவழிச் சாலை', 'ग्रीनवेज़ रोड', 13.02028, 80.25172, ['mrts']),
  S('kotturpuram', 'Kotturpuram', 'கோட்டூர்புரம்', 'कोट्टूरपुरम', 13.01384, 80.24821, ['mrts']),
  S('kasturba_nagar', 'Kasturba Nagar', 'கசுதூரிபாய் நகர்', 'कस्तूरबा नगर', 13.00561, 80.24809, ['mrts']),
  S('taramani_mrts', 'Taramani', 'தரமணி', 'तारामणि', 12.97844, 80.24008, ['mrts']),
  S('perungudi_mrts', 'Perungudi', 'பெருங்குடி', 'पेरुंगुडी', 12.97522, 80.23136, ['mrts']),
  S('velachery', 'Velachery', 'வேளச்சேரி', 'वेलाचेरी', 12.96709, 80.21922, ['mrts']),
  S('puzhuthivakkam', 'Puzhuthivakkam', 'புழுதிவாக்கம்', 'पुलुतिवाक्कम', 12.9775, 80.20444, ['mrts']),
];

// Phase I segment data (official CMRL figures).
const PHASE1_SEGMENTS = [
  { from: 'airport', to: 'meenambakkam', time: 3, distance: 1.56 },
  { from: 'meenambakkam', to: 'nanganallur_road', time: 5, distance: 2.33 },
  { from: 'nanganallur_road', to: 'alandur', time: 2, distance: 1.06 },
  { from: 'alandur', to: 'guindy', time: 3, distance: 1.43 },
  { from: 'guindy', to: 'little_mount', time: 2, distance: 1.32 },
  { from: 'little_mount', to: 'saidapet', time: 3, distance: 1.23 },
  { from: 'saidapet', to: 'nandanam', time: 3, distance: 1.67 },
  { from: 'nandanam', to: 'teynampet', time: 2, distance: 0.9 },
  { from: 'teynampet', to: 'ag_dms', time: 2, distance: 0.9 },
  { from: 'ag_dms', to: 'thousand_lights', time: 4, distance: 1.9 },
  { from: 'thousand_lights', to: 'lic', time: 2, distance: 1.0 },
  { from: 'lic', to: 'government_estate', time: 2, distance: 1.0 },
  { from: 'government_estate', to: 'central', time: 3, distance: 1.8 },
  { from: 'central', to: 'high_court', time: 4, distance: 1.7 },
  { from: 'high_court', to: 'mannadi', time: 1, distance: 0.9 },
  { from: 'mannadi', to: 'washermenpet', time: 4, distance: 1.6 },
  { from: 'washermenpet', to: 'thiyagaraya_college', time: 2, distance: 1.0 },
  { from: 'thiyagaraya_college', to: 'tondiarpet', time: 3, distance: 1.1 },
  { from: 'tondiarpet', to: 'new_washermenpet', time: 2, distance: 1.2 },
  { from: 'new_washermenpet', to: 'tollgate', time: 2, distance: 1.1 },
  { from: 'tollgate', to: 'kaladipet', time: 2, distance: 1.1 },
  { from: 'kaladipet', to: 'thiruvottriyur_theradi', time: 2, distance: 1.0 },
  { from: 'thiruvottriyur_theradi', to: 'thiruvotriyur', time: 2, distance: 1.0 },
  { from: 'thiruvotriyur', to: 'wimco_nagar', time: 2, distance: 0.8 },
  { from: 'wimco_nagar', to: 'wimco_nagar_depot', time: 2, distance: 0.7 },
  { from: 'st_thomas_mount', to: 'alandur', time: 3, distance: 1.29 },
  { from: 'alandur', to: 'ekkattuthangal', time: 3, distance: 1.43 },
  { from: 'ekkattuthangal', to: 'ashok_nagar', time: 5, distance: 2.25 },
  { from: 'ashok_nagar', to: 'vadapalani', time: 2, distance: 0.93 },
  { from: 'vadapalani', to: 'arumbakkam', time: 2, distance: 0.9 },
  { from: 'arumbakkam', to: 'cmbt', time: 2, distance: 0.9 },
  { from: 'cmbt', to: 'koyambedu', time: 2, distance: 0.9 },
  { from: 'koyambedu', to: 'thirumangalam', time: 2, distance: 0.9 },
  { from: 'thirumangalam', to: 'anna_nagar_tower', time: 2, distance: 0.8 },
  { from: 'anna_nagar_tower', to: 'anna_nagar_east', time: 2, distance: 0.8 },
  { from: 'anna_nagar_east', to: 'shenoy_nagar', time: 2, distance: 0.7 },
  { from: 'shenoy_nagar', to: 'pachaiyappas_college', time: 2, distance: 0.7 },
  { from: 'pachaiyappas_college', to: 'kilpauk', time: 2, distance: 0.7 },
  { from: 'kilpauk', to: 'nehru_park', time: 2, distance: 0.6 },
  { from: 'nehru_park', to: 'egmore', time: 2, distance: 0.7 },
  { from: 'egmore', to: 'central', time: 3, distance: 1.47 },
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

/** A change between the metro and the MRTS on foot: on the posters a dumbbell (two rings, a double bar). */
const PASSAGE = <T extends object>(xs: T[]) => xs.map((x) => ({ ...x, mark: 'passage' as const }));
const XFER = (station: string, a: string, b: string, time: number, en?: string, ta?: string, hi?: string) => {
  const note = en ? { en, ta, hi } : undefined;
  // a separate station means down to the street, across, and up again
  const move = en && /separate station|street/i.test(en) ? ('down-up' as const) : en && /skywalk/i.test(en) ? ('walk' as const) : undefined;
  return [
    { station, from: a, to: b, time, note, move },
    { station, from: b, to: a, time, note, move },
  ];
};

// Facilities: CMRL's parking list and its universal-access statement (see chennai.facilities.ts).
for (const [id, parking] of Object.entries(chennaiParking)) if (stationMap[id]) stationMap[id].facilities = { parking, stepFree: true };

// Deepavali, 5 and 6 Nov 2026 (CMRL press release of 5 Nov): the evening peak runs to 21:00 instead of 20:00,
// on the 6th from 16:00 instead of 17:00, and that night's last trains leave the terminals at midnight
// (Blue, Green; usually 23:00) and 23:00 (Yellow; usually 21:00).
const DEEPAVALI_5: SpecialDay = {
  peak: [['08:00', '11:00'], ['17:00', '21:00']],
  note: { en: 'Deepavali: evening peak service until 9 pm today (usually 8 pm) on the Blue, Green and Yellow Lines',
    ta: 'தீபாவளி: இன்று நீலம், பச்சை, மஞ்சள் வழித்தடங்களில் மாலை உச்ச நேர சேவை இரவு 9 மணி வரை (வழக்கமாக 8 மணி)' },
  source: 'CMRL press release: metro train service update for 5 and 6 November 2026 (Deepavali)',
};
const DEEPAVALI_6: SpecialDay = {
  peak: [['08:00', '11:00'], ['16:00', '21:00']],
  note: { en: 'Deepavali: evening peak service 4 pm to 9 pm today; last trains at midnight on the Blue and Green Lines, 11 pm on the Yellow Line',
    ta: 'தீபாவளி: இன்று மாலை உச்ச நேர சேவை 4 மணி முதல் இரவு 9 மணி வரை; கடைசி ரயில் நீலம், பச்சை வழித்தடங்களில் நள்ளிரவு 12 மணி, மஞ்சள் வழித்தடத்தில் இரவு 11 மணி' },
  source: 'CMRL press release: metro train service update for 5 and 6 November 2026 (Deepavali)',
};

export const chennai: City = {
  id: 'chennai',
  name: { en: 'Chennai', ta: 'சென்னை', hi: 'चेन्नई' },
  agency: 'CMRL',
  languages: ['ta'],
  asOf: '2026-10-10',
  sources: [
    'CMRL official API and fare charts (Phase I)',
    'CMRL Phase II Map (updated) — station order',
    '© OpenStreetMap contributors (ODbL) — station coordinates',
  ],
  mapW: 1100,
  mapH: 1500,
  lines: [
    {
      id: 'blue', short: '1', color: '#1565c0', colorDark: '#4f9cf0',
      name: { en: 'Blue Line', ta: 'நீல வழித்தடம்', hi: 'ब्लू लाइन' },
      stations: BLUE,
      headway: { peak: 5, offPeak: 8 },
      service: { first: '04:51', last: '23:00' },
      specialDays: { '2026-11-05': DEEPAVALI_5, '2026-11-06': { ...DEEPAVALI_6, last: '00:00' } },
    },
    {
      id: 'green', short: '2', color: '#2e9d4f', colorDark: '#3fc06a',
      name: { en: 'Green Line', ta: 'பச்சை வழித்தடம்', hi: 'ग्रीन लाइन' },
      stations: GREEN,
      headway: { peak: 5, offPeak: 9 },
      service: { first: '05:01', last: '23:00' },
      specialDays: { '2026-11-05': DEEPAVALI_5, '2026-11-06': { ...DEEPAVALI_6, last: '00:00' } },
    },
    {
      id: 'purple', short: '3', color: '#8e44c9', colorDark: '#b47ee8',
      name: { en: 'Purple Line (Corridor 3)', ta: 'ஊதா வழித்தடம் (வழித்தடம் 3)', hi: 'पर्पल लाइन (कॉरिडोर 3)' },
      stations: PURPLE,
      headway: { peak: 6, offPeak: 10 },
      service: { first: '05:00', last: '23:00' },
      status: 'construction',
      opens: '2028',
      sections: [
        // Elevated OMR stretch is ahead of the underground core.
        { from: 'nehru_nagar', to: 'siruseri_sipcot_2', status: 'construction', opens: '2027' },
      ],
    },
    {
      id: 'yellow', short: '4', color: '#e2b100', colorDark: '#f5cf3a',
      name: { en: 'Yellow Line', ta: 'மஞ்சள் வழித்தடம்', hi: 'येलो लाइन' },
      stations: YELLOW,
      // Poonamallee Bypass–Vadapalani opened 11 Oct 2026. Its six other stations (Alapakkam, Karambakkam, Valasaravakkam,
      // Alwarthirunagar, Virugambakkam South, Saligramam) missed their end-2026 date: CMRL is seeking an extension of the
      // CMRS provisional authorisation to March 2027 (The Hindu via Swarajya, 29 Oct 2026); a later report puts it at
      // June–July 2027 (RaillyNews, 23 Nov 2026).
      // CMRL's revised timings from 23 Oct 2026: 06:00–21:00 from both terminals; Monday–Saturday
      // every 10 min at peak (08–11, 17–20) and 15 off-peak; Sundays and holidays every 15 all day.
      headway: { peak: 10, offPeak: 15 },
      service: { first: '06:00', last: '21:00' },
      specialDays: { '2026-11-05': DEEPAVALI_5, '2026-11-06': { ...DEEPAVALI_6, last: '23:00' } },
      timetable: {
        source: 'CMRL notice: Phase 2 Corridor 4 Stage 1A & 1B revised service timings', asOf: '2026-10-23',
        weekday: { first: { up: '06:00', down: '06:00' }, last: { up: '21:00', down: '21:00' },
          bands: [{ from: '06:00', to: '08:00', every: 15 }, { from: '08:00', to: '11:00', every: 10 }, { from: '11:00', to: '17:00', every: 15 },
            { from: '17:00', to: '20:00', every: 10 }, { from: '20:00', to: '21:01', every: 15 }] },
        sunday: { first: { up: '06:00', down: '06:00' }, last: { up: '21:00', down: '21:00' }, bands: [{ from: '06:00', to: '21:01', every: 15 }] },
      },
      status: 'construction',
      opens: '2028',
      sections: [
        { from: 'poonamallee_bypass', to: 'vadapalani', status: 'construction', opens: '2026-10-11' },
        { from: 'vadapalani', to: 'panagal_park', status: 'construction', opens: '2027-03' },
      ],
    },
    {
      // CMRL's Phase I & II map of 28 Jul 2026 draws Corridor 5 purple, one line with Corridor 3: trains
      // run on through Madhavaram Milk Colony (no change there); Sholinganallur is where the two meet.
      // The id stays 'red' so saved links and data keep working.
      id: 'red', short: '5', color: '#8e44c9', colorDark: '#b47ee8',
      extendsLine: 'purple', extendsAt: 'madhavaram_milk_colony',
      name: { en: 'Purple Line (Corridor 5)', ta: 'ஊதா வழித்தடம் (வழித்தடம் 5)', hi: 'पर्पल लाइन (कॉरिडोर 5)' },
      stations: RED,
      headway: { peak: 6, offPeak: 10 },
      service: { first: '05:00', last: '23:00' },
      status: 'construction',
      opens: '2028',
      sections: [
        // Sources conflict for the north end (CMRL: end-2026; others: 2028).
        { from: 'madhavaram_milk_colony', to: 'retteri_junction', status: 'construction', opens: '2027' },
        { from: 'koyambedu', to: 'alwarthirunagar', status: 'construction', opens: '2027-Q1' },
        // Alwarthirunagar–Alapakkam is the shared double-decker (C5 deck).
        { from: 'alwarthirunagar', to: 'alandur', status: 'construction', opens: '2027-Q1' },
        { from: 'alandur', to: 'sholinganallur', status: 'construction', opens: '2027-12' },
      ],
    },
    {
      // Chennai MRTS (Beach–Velachery–St. Thomas Mount), run today by Southern Railway as a
      // suburban service; shown as a future part of the metro until the planned handover to CMRL.
      // Interchanges where the stations stand together or a short walk apart.
      id: 'mrts', short: 'M', color: '#8b9097', colorDark: '#9aa1a9', style: 'rail',
      name: { en: 'MRTS (Beach–St. Thomas Mount)', ta: 'பறக்கும் ரயில் (கடற்கரை–பரங்கிமலை)', hi: 'एमआरटीएस (बीच–सेंट थॉमस माउंट)' },
      stations: MRTS, headway: { peak: 20, offPeak: 30 }, service: { first: '05:00', last: '23:10' },
      // Every train of Southern Railway's Annexure C, all days alike
      timetable: { source: 'Southern Railway timetable from 1 Nov 2026', asOf: '2026-11-01', weekday: MRTS_SCHEDULE },
      trips: MRTS_TRIPS,
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py)
  tracks: chennaiTracks,
  // MRTS running times from the timetable (Puzhuthivakkam–St. Thomas Mount split across Adambakkam)
  segments: geoSegments({ stations: stationMap }, [PURPLE, YELLOW, RED, MRTS], PHASE1_SEGMENTS).map((sg) => {
    const k = [sg.from, sg.to].sort().join('|');
    const t = { ...MRTS_RUN, 'adambakkam|puzhuthivakkam': 5, 'adambakkam|st_thomas_mount': 4 }[k];
    return t ? { ...sg, time: t } : sg;
  }),
  transfers: [
    {
      station: 'alandur', from: 'blue', to: 'green', time: 3,
      // Arriving on Blue: the stairs to the upper (Green) level sit near the
      // front of a Wimco-bound train and the rear of an Airport-bound one.
      bestCar: { up: 'front', down: 'rear' },
      move: 'up',
      note: { en: 'Upper level — Platform 3/4', ta: 'மேல் தளம் — நடைமேடை 3/4', hi: 'ऊपरी स्तर — प्लेटफ़ॉर्म 3/4' },
    },
    {
      station: 'alandur', from: 'green', to: 'blue', time: 3,
      bestCar: { up: 'middle', down: 'middle' },
      move: 'down',
      note: { en: 'Lower level — Platform 1/2', ta: 'கீழ் தளம் — நடைமேடை 1/2', hi: 'निचला स्तर — प्लेटफ़ॉर्म 1/2' },
    },
    // CMRL station page: escalators 25/26 and 30/49 (both ends, "EFO 01/02") and Lift 18 run
    // straight between the Green platforms (1, 2) and the Blue platforms below (5, 6); no gates.
    {
      station: 'central', from: 'blue', to: 'green', time: 3,
      move: 'up',
      note: { en: 'Up one level to Platform 1/2 — escalators at either end, Lift 18', ta: 'ஒரு தளம் மேலே — நடைமேடை 1/2; இரு முனைகளிலும் நகரும் படிக்கட்டு, மின்தூக்கி 18', hi: 'एक स्तर ऊपर — प्लेटफ़ॉर्म 1/2; दोनों सिरों पर एस्केलेटर, लिफ़्ट 18' },
    },
    {
      station: 'central', from: 'green', to: 'blue', time: 3,
      move: 'down',
      note: { en: 'Down one level to Platform 5/6 — escalators at either end, Lift 18', ta: 'ஒரு தளம் கீழே — நடைமேடை 5/6; இரு முனைகளிலும் நகரும் படிக்கட்டு, மின்தூக்கி 18', hi: 'एक स्तर नीचे — प्लेटफ़ॉर्म 5/6; दोनों सिरों पर एस्केलेटर, लिफ़्ट 18' },
    },
    ...XFER('alandur', 'blue', 'red', 5),
    // MRTS interchanges
    { station: 'adambakkam', from: 'mrts', to: 'red', time: 3, move: 'up', walk: true, mark: 'passage', note: { en: 'Metro one level above the MRTS platforms', ta: 'மெட்ரோ, பறக்கும் ரயில் நடைமேடைக்கு ஒரு தளம் மேலே', hi: 'मेट्रो एमआरटीएस प्लेटफ़ॉर्म से एक स्तर ऊपर' } },
    { station: 'adambakkam', from: 'red', to: 'mrts', time: 3, move: 'down', walk: true, mark: 'passage', note: { en: 'MRTS one level below the metro', ta: 'பறக்கும் ரயில், மெட்ரோவுக்கு ஒரு தளம் கீழே', hi: 'एमआरटीएस मेट्रो से एक स्तर नीचे' } },
    // metro and MRTS have separate fare gates (down a level, out of the metro, across, up to the MRTS),
    // but it is one station: one ring on the map
    ...(['green', 'red'] as const).flatMap((m) => [
      { station: 'st_thomas_mount', from: m, to: 'mrts', time: 8, move: 'down-up' as const, mark: 'same' as const, note: {
        en: 'Down one level, out through the metro gates, across to the MRTS side, up one level to the platform (Platform 1 for Beach)',
        ta: 'ஒரு தளம் கீழே இறங்கி, மெட்ரோ வாயில்கள் வழியே வெளியேறி, பறக்கும் ரயில் பக்கம் கடந்து, ஒரு தளம் மேலே நடைமேடைக்கு (கடற்கரைக்கு நடைமேடை 1)',
        hi: 'एक स्तर नीचे, मेट्रो गेट से बाहर, एमआरटीएस की ओर पार करें, एक स्तर ऊपर प्लेटफ़ॉर्म पर (बीच के लिए प्लेटफ़ॉर्म 1)' } },
      { station: 'st_thomas_mount', from: 'mrts', to: m, time: 8, move: 'down-up' as const, mark: 'same' as const, note: {
        en: 'Down one level from the MRTS platform, across to the metro side, in through the metro gates, up one level to the platforms',
        ta: 'பறக்கும் ரயில் நடைமேடையிலிருந்து ஒரு தளம் கீழே, மெட்ரோ பக்கம் கடந்து, மெட்ரோ வாயில்கள் வழியே உள்ளே, ஒரு தளம் மேலே நடைமேடைக்கு',
        hi: 'एमआरटीएस प्लेटफ़ॉर्म से एक स्तर नीचे, मेट्रो की ओर पार करें, मेट्रो गेट से अंदर, एक स्तर ऊपर प्लेटफ़ॉर्म पर' } },
    ]),
    ...PASSAGE(XFER('central', 'blue', 'mrts', 7, 'Park Town MRTS: separate station, pedestrian subway', 'பார்க் டவுன் நிலையம்: தனி நிலையம், சுரங்க நடைபாதை', 'पार्क टाउन एमआरटीएस: अलग स्टेशन, पैदल सबवे')),
    ...PASSAGE(XFER('central', 'green', 'mrts', 7, 'Park Town MRTS: separate station, pedestrian subway', 'பார்க் டவுன் நிலையம்: தனி நிலையம், சுரங்க நடைபாதை', 'पार्क टाउन एमआरटीएस: अलग स्टेशन, पैदल सबवे')),
    ...PASSAGE(XFER('lighthouse', 'yellow', 'mrts', 6, 'Separate station — street-level walk (390 m)', 'தனி நிலையம் — தெரு வழி நடை (390 மீ)', 'अलग स्टेशन — सड़क से पैदल (390 मी)')),
    ...PASSAGE(XFER('thirumayilai', 'purple', 'mrts', 4, 'Separate station — street-level walk (220 m)', 'தனி நிலையம் — தெரு வழி நடை (220 மீ)', 'अलग स्टेशन — सड़क से पैदल (220 मी)')),
    ...PASSAGE(XFER('thirumayilai', 'yellow', 'mrts', 4, 'Separate station — street-level walk (220 m)', 'தனி நிலையம் — தெரு வழி நடை (220 மீ)', 'अलग स्टेशन — सड़क से पैदल (220 मी)')),
    ...PASSAGE(XFER('indira_nagar', 'purple', 'mrts', 5, 'Separate station — street-level walk (320 m)', 'தனி நிலையம் — தெரு வழி நடை (320 மீ)', 'अलग स्टेशन — सड़क से पैदल (320 मी)')),
    ...PASSAGE(XFER('thiruvanmiyur', 'purple', 'mrts', 3, 'Separate station — street-level walk (100 m)', 'தனி நிலையம் — தெரு வழி நடை (100 மீ)', 'अलग स्टेशन — सड़क से पैदल (100 मी)')),
    ...XFER('alandur', 'green', 'red', 4),
    ...XFER('st_thomas_mount', 'green', 'red', 3),
    ...XFER('thousand_lights', 'blue', 'purple', 6, 'Separate station — street-level walk', 'தனி நிலையம் — தெரு வழி நடை', 'अलग स्टेशन — सड़क से पैदल'),
    ...XFER('nandanam', 'blue', 'yellow', 5),
    // Separate stations joined by a ~120 m covered skywalk: platform → concourse, the
    // skywalk (~1.7 min at walking pace), concourse → platform: about 6 min in all.
    ...XFER('vadapalani', 'green', 'yellow', 6, 'Skywalk to the other station, about 120 m', 'மற்ற நிலையத்திற்கு ஆகாய நடைபாதை, சுமார் 120 மீ', 'दूसरे स्टेशन तक स्काईवॉक, लगभग 120 मी'),
    ...XFER('kilpauk', 'green', 'purple', 4),
    ...XFER('koyambedu', 'green', 'red', 4),
    ...XFER('thirumayilai', 'purple', 'yellow', 3),
    // the same trains run on from one corridor to the other: not a change
    ...XFER('madhavaram_milk_colony', 'purple', 'red', 0),
    ...XFER('sholinganallur', 'purple', 'red', 4),
    ...['alapakkam', 'karambakkam', 'valasaravakkam', 'alwarthirunagar'].flatMap((s) =>
      XFER(s, 'yellow', 'red', 2, 'Double-decker: change level', 'இரட்டை அடுக்கு — தளம் மாறவும்', 'डबल-डेकर: स्तर बदलें'),
    ),
  ],
  fares: {
    // MRTS: an Indian Railways suburban ticket, bought separately (second class ordinary:
    // ₹5 up to 20 km, ₹10 beyond — travel guides; Southern Railway's table not yet in hand)
    operators: [{ name: 'Southern Railway (MRTS)', lines: ['mrts'], fares: { mode: 'distance', slabs: [{ upTo: 20, fare: 5 }, { upTo: 999, fare: 10 }], cardDiscount: 0 } }],
    // CMRL fares go by distance: up to 2 km ₹10, 5 km ₹20, 12 km ₹30, 21 km ₹40, beyond ₹50; QR, card and app
    // tickets 20% off. Between Phase I stations the official fare of each pair is used (CMRL's fare chart,
    // scripts/chennai_fares.py); the slabs, on the app's distances, cover Phase II until CMRL publishes its fares.
    mode: 'distance',
    slabs: [
      { upTo: 2, fare: 10 },
      { upTo: 5, fare: 20 },
      { upTo: 12, fare: 30 },
      { upTo: 21, fare: 40 },
      { upTo: 999, fare: 50 },
    ],
    cardDiscount: 0.2,
    pairs: CHENNAI_PAIRS,
  },
  // Platform numbers from CMRL's station pages; levels where lines are stacked.
  platforms: {
    ...chennaiPlatformNos,
    alandur: {
      blue: { ...chennaiPlatformNos.alandur.blue, note: { en: 'Lower level', ta: 'கீழ் தளம்', hi: 'निचला स्तर' } },
      green: { ...chennaiPlatformNos.alandur.green, note: { en: 'Upper level', ta: 'மேல் தளம்', hi: 'ऊपरी स्तर' } },
    },
    central: {
      blue: { ...chennaiPlatformNos.central.blue, note: { en: 'Lower level', ta: 'கீழ் தளம்', hi: 'निचला स्तर' } },
      green: { ...chennaiPlatformNos.central.green, note: { en: 'Upper level', ta: 'மேல் தளம்', hi: 'ऊपरी स्तर' } },
    },
  },
  // Schematic: Blue/Green/Purple/Yellow meet in a core triangle (Thousand
  // Lights, Nandanam, Thirumayilai); long outer tails are compressed.
  geoFeatures: chennaiWater,
  landmarks: [
    { icon: 'chennai-central', name: { en: 'Chennai Central', ta: 'சென்னை சென்ட்ரல்' }, geo: [13.0827, 80.2757] },
    { icon: 'chennai-lighthouse', name: { en: 'Lighthouse', ta: 'கலங்கரை விளக்கம்' }, geo: [13.0397, 80.2793] },
    { icon: 'kapaleeshwarar', name: { en: 'Kapaleeshwarar Temple', ta: 'கபாலீசுவரர் கோயில்' }, geo: [13.0339, 80.2696] },
    { icon: 'valluvar-kottam', name: { en: 'Valluvar Kottam', ta: 'வள்ளுவர் கோட்டம்' }, geo: [13.05, 80.241] },
  ],
  layout: {
    grid: 24,
    nodes: {
      // Blue
      wimco_nagar_depot: [42, -9],
      central: [39, 7],
      thousand_lights: [37, 12],
      nandanam: [32, 17],
      alandur: [27, 22],
      airport: [24, 25],
      // Green
      kilpauk: [32, 7],
      // Green: due north from Koyambedu to Thirumangalam, one 45° bend, then due east under
      // Anna Nagar. Red keeps its own column a step west (Anna Nagar West, Thirumangalam
      // Junction, Anna Nagar KV) and meets Green only at Koyambedu, on one 45° diagonal.
      thirumangalam: [24, 8],
      anna_nagar_kv: [23, 9],
      koyambedu: [24, 10],
      vadapalani: [27, 14],
      st_thomas_mount: [27, 24],
      // Purple
      madhavaram_milk_colony: [32, -8],
      thirumayilai: [37, 17],
      // OMR drifts west south of Thiruvanmiyur; drawn as a jog and a diagonal, not one rigid column
      sholinganallur: [36, 39],
      siruseri_sipcot_2: [33, 51],
      // Yellow
      poonamallee_bypass: [7, 8],
      porur_junction: [15.5, 14],
      alapakkam: [17, 14],
      alwarthirunagar: [22, 14],
      lighthouse: [40, 15],
      // Red
      // short flat top so neither bend sits on the station
      manjambakkam: [28, -11],
      // MRTS: 45° from Beach into Park Town–Central, down the coast to Light House, its own
      // column beside Purple to Indira Nagar, shared Indira Nagar–Thiruvanmiyur, due west
      // through Velachery, one 45° into Adambakkam (Red, one level above) and up to St. Thomas Mount
      chennai_beach: [43, 5],
      // Phase 3 proposals: Blue south along GST Road to Kilambakkam and Chengalpattu; Yellow
      // west to Sunguvarchatram and Parandur; the Pattabiram branch west from Koyambedu, then
      // one diagonal up to Avadi
      tambaram: [24, 32], kilambakkam_bus_terminus: [24, 39], chengalpattu: [24, 45],
      sunguvarchatram: [-14, 8], parandur_airport: [-21, 8],
      pattabiram_outer_ring_road: [4, 4],
      indira_nagar: [37, 22],
      thiruvanmiyur: [37, 23],
      adambakkam: [27, 26],
    },
    runs: {
      'mrts:chennai_beach>central': [[43, 7]],
      'p_koyambedu_pattabiram:koyambedu>pattabiram_outer_ring_road': [[16, 10], [10, 4]],
      'mrts:central>lighthouse': [[40, 8]],
      'mrts:lighthouse>thirumayilai': [[40, 17]],
      'mrts:thirumayilai>indira_nagar': [[38, 18], [38, 21]],
      'mrts:thiruvanmiyur>adambakkam': [[33, 23], [30, 26]],
      'vadapalani>nandanam': 'ortho',
      'porur_junction>poonamallee_bypass': 'ortho',
      'yellow:thirumayilai>lighthouse': 'diag',
      'st_thomas_mount>sholinganallur': [[27, 31], [35, 39]],
      'thirumayilai>sholinganallur': [[37, 24], [36, 25]],
      'madhavaram_milk_colony>manjambakkam': [[29, -11]],
      // the turn into Koyambedu is a bend of its own (rounded), with Anna Nagar KV on the diagonal
      'manjambakkam>anna_nagar_kv': [[27, -11], [22, -6], [22, 8]],
      'kilpauk>thirumangalam': [[25, 7]],
    },
  },
};

// MRTS platforms join the metro's at shared stations
for (const [id, mrts] of Object.entries(MRTS_PLATFORMS)) chennai.platforms![id] = { ...chennai.platforms![id], mrts };

export default chennai;
