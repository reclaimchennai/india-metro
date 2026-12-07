import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { OFFICIAL_FARES } from './fares.official';
import { mumbaiWater } from './mumbai.water';
import { mumbaiTracks } from './mumbai.tracks';
import { mumbaiMonoTracks } from './mumbai.mono.tracks';

/**
 * Mumbai Metropolitan Region rapid transit, as of Oct 2026 — one city file
 * for every operator, since riders treat it as one network:
 *   MMOPL (Line 1, now MMRDA-owned), MMMOCL (Lines 2A, 7, 9, 2B; future 4,
 *   5, 6), MMRC (Line 3 Aqua), MMRDA (Monorail) and CIDCO / Maha Metro
 *   (Navi Mumbai Line 1). `agency` is therefore the umbrella label 'MMR'.
 *
 * Open: Line 1 Versova–Ghatkopar; 2A Dahisar E–Andheri W; 7 Dahisar E–
 * Gundavali + 9 Phase 1 Dahisar E–Kashigaon (opened 7/8 Apr 2026, through
 * service — drawn as one Red Line); 3 Aqua Aarey JVLR–Cuffe Parade (full
 * line since Oct 2025); 2B Mandale–Diamond Garden (8 Apr 2026) and Chembur
 * (13 Aug 2026); Navi Mumbai Line 1 Belapur–Pendhar.
 * Suspended: Monorail Chembur–Sant Gadge Maharaj Chowk — shut since 20 Sep
 * 2025 for CBTC signalling / new rakes; CMRS cleared CBTC in Jun 2026 but as
 * of Sep 2026 MMRDA still awaits IIT Bombay advice on guideway gaps, so no
 * reopening date (modelled as not running).
 * Under construction: 4/4A Gaimukh–Cadbury Jn (Diwali / end-2026 target,
 * CMRS pending), rest of Line 4 (2026-12 / 2027-11), 9 Phase 2 (Dec 2026),
 * 2B western half (Dec 2026 / Dec 2027), 5 Phase 1 Kapurbawdi–Dhamankar Naka
 * (Dec 2026), 7A Gundavali–Airport T2 (OHE height dispute, 2027+), 6 Swami
 * Samarth Nagar–Vikhroli (2028 per Wikipedia).
 * Thane Integral Ring Metro (22 stations, viaduct contract Dec 2025, 2029)
 * and Line 12 Kalyan APMC–Amandoot/Taloja (Dec 2027 target) are drawn as
 * under construction; many of their positions are approximate.
 * Not drawn (no reliable station positions / lists yet): Line 5 beyond
 * Bhiwandi, Line 12A, Lines 10, 11, 14, Navi Mumbai Lines 2–4.
 * Separate-but-linked interchange stations (D.N. Nagar/Andheri W, WEH/
 * Gundavali, Adarsh Nagar/Lower Oshiwara, JVLR/Jogeshwari E, SEEPZ Village/
 * Aarey JVLR, Income Tax Office/BKC, Siddharth Colony/EEH) share one id and
 * carry the other name as an alias.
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

const L1 = [
  'versova', 'andheri_west', 'azad_nagar', 'andheri', 'gundavali', 'chakala', 'airport_road',
  'marol_naka', 'saki_naka', 'asalpha', 'jagruti_nagar', 'ghatkopar',
];
const L2A = [
  'dahisar_east', 'anand_nagar', 'kandarpada', 'mandapeshwar', 'eksar', 'borivali_west',
  'shimpoli', 'kandivali_west', 'dahanukarwadi', 'valnai_meeth_chowky', 'malad_west',
  'lower_malad', 'bangur_nagar', 'goregaon_west', 'oshiwara', 'lower_oshiwara', 'andheri_west',
];
const L2B = [
  'andheri_west', 'hrhk_mandir_juhu', 'prem_nagar', 'indira_nagar', 'nanavati_hospital',
  'khira_nagar', 'saraswat_nagar', 'national_college', 'bandra', 'bandra_kurla_complex', 'ilfs',
  'mtnl', 'sg_barve_marg', 'kurla_east', 'eeh', 'chembur', 'diamond_garden',
  'shivaji_chowk_chembur', 'deonar', 'mankhurd', 'mandale',
];
const L3 = [
  'aarey_jvlr', 'seepz', 'midc_andheri', 'marol_naka', 'csmia_t2', 'sahar_road', 'csmia_t1',
  'santacruz', 'bandra_colony', 'bandra_kurla_complex', 'dharavi', 'shitaladevi_mandir', 'dadar',
  'siddhivinayak', 'worli', 'acharya_atre_chowk', 'science_centre', 'mahalaxmi',
  'jagannath_shankar_sheth', 'grant_road', 'girgaon', 'kalbadevi', 'csmt', 'hutatma_chowk',
  'churchgate', 'vidhan_bhavan', 'cuffe_parade',
];
const L4 = [
  'bhakti_park', 'wadala_tt', 'anik_nagar_bus_depot', 'suman_nagar', 'eeh', 'amar_mahal',
  'garodia_nagar', 'pant_nagar', 'laxmi_nagar', 'shreyas_cinema', 'godrej_company', 'vikhroli',
  'surya_nagar', 'kanjurmarg', 'naval_housing', 'bhandup_mahapalika', 'bhandup', 'shangrila',
  'sonapur', 'mulund_fire_station', 'mulund_naka', 'teen_haath_naka', 'rto_thane',
  'mahapalika_marg', 'cadbury_junction', 'majiwada', 'kapurbawdi', 'manpada', 'tikujiniwadi',
  'dongripada', 'vijay_garden', 'kasarvadavali', 'gowniwada', 'gaimukh',
];
const L5 = ['kapurbawdi', 'balkum_naka', 'kasheli', 'kalher', 'purna', 'anjur_phata', 'dhamankar_naka'];
const L6 = [
  'swami_samarth_nagar', 'lower_oshiwara', 'jogeshwari_west', 'jogeshwari_east', 'shyam_nagar',
  'mahakali_caves', 'aarey_jvlr', 'saki_vihar_road', 'rambaug', 'powai_lake', 'iit_powai',
  'kanjurmarg', 'vikhroli_eeh',
];
const RED = [
  'subhash_chandra_bose_stadium', 'shahid_bhagat_singh_garden', 'medtiya_nagar', 'sai_baba_nagar',
  'kashigaon', 'miragaon', 'pandurang_wadi', 'dahisar_east', 'ovaripada', 'rashtriya_udyan',
  'devipada', 'magathane', 'poisar', 'akurli', 'kurar', 'dindoshi', 'aarey', 'goregaon_east',
  'jogeshwari_east', 'mogra', 'gundavali', 'airport_colony', 'csmia_t2',
];
const MONO = [
  'chembur_monorail', 'vnp_rc_marg', 'fertiliser_township', 'bharat_petroleum', 'mysore_colony',
  'bhakti_park', 'wadala_depot', 'gtb_nagar', 'antop_hill', 'acharya_atre_nagar', 'wadala_bridge',
  'dadar_east', 'naigaon', 'ambedkar_nagar', 'mint_colony', 'lower_parel', 'sant_gadge_maharaj_chowk',
];
// Thane Integral Ring Metro (Maha Metro): a closed loop from Thane Junction round Ghodbunder Road and back
const RING = [
  'thane_junction', 'new_thane', 'raila_devi', 'wagle_circle', 'lokmanya_nagar_bus_depot', 'shivai_nagar', 'neelkanth_terminal', 'gandhi_nagar_thane', 'ghanekar_natyagruha', 'manpada_ring', 'dongripada', 'vijay_nagari', 'waghbil', 'waterfront', 'patlipada', 'azad_nagar_bus_stop', 'manorama_nagar', 'kolshet_industrial_area', 'balkum_naka', 'balkumpada', 'rabodi', 'shivaji_chowk_thane', 'thane_junction',
];
// Line 12 Kalyan APMC–Amandoot (Taloja), MMRDA
const L12 = [
  'kalyan_apmc', 'ganesh_nagar_kalyan', 'pisavali_gaon', 'golavali', 'dombivli_midc', 'sagaon', 'sonarpada', 'manpada_dombivli', 'hedutane', 'kolegaon', 'nilje_gaon', 'vadavali', 'bale', 'waklan', 'turbhe_taloja', 'pisarve_depot', 'pisarve', 'amandoot',
];
const NM1 = [
  'cbd_belapur', 'rbi_colony', 'belpada', 'utsav_chowk', 'kendriya_vihar', 'kharghar_village',
  'central_park', 'pethpada', 'sector_34', 'panchanand', 'pendhar',
];

const stations: StationDef[] = [
  // ── Line 1 (Blue) ──
  S('versova', 'Versova', 'वर्सोवा', 19.13028, 72.82139, ['l1']),
  S('andheri_west', 'D.N. Nagar / Andheri (West)', 'डी. एन. नगर / अंधेरी (पश्चिम)', 19.12913, 72.83143, ['l1', '2a', '2b'], { hi: 'डी. एन. नगर / अंधेरी (पश्चिम)', alias: ['D. N. Nagar', 'DN Nagar', 'Andheri West'] }),
  S('azad_nagar', 'Azad Nagar', 'आझाद नगर', 19.12681, 72.83827, ['l1'], { hi: 'आज़ाद नगर' }),
  S('andheri', 'Andheri', 'अंधेरी', 19.12056, 72.84884, ['l1'], { connects: ['train'] }),
  S('gundavali', 'WEH / Gundavali', 'पश्चिम द्रुतगती महामार्ग / गुंदवली', 19.11451, 72.85516, ['l1', 'red'], { lineGeo: { l1: [19.11586, 72.85643] }, lineName: { l1: { en: 'Western Express Highway', mr: 'पश्चिम द्रुतगती महामार्ग', hi: 'वेस्टर्न एक्सप्रेस हाईवे' } }, hi: 'डब्ल्यूईएच / गुंदवली', alias: ['Western Express Highway', 'WEH', 'Gundavali', 'Andheri (East)'] }),
  S('chakala', 'Chakala (J.B. Nagar)', 'चकाला (जे. बी. नगर)', 19.11191, 72.86824, ['l1'], { alias: ['J.B. Nagar'] }),
  S('airport_road', 'Airport Road', 'विमानतळ रस्ता', 19.10991, 72.8748, ['l1'], { hi: 'एयरपोर्ट रोड' }),
  S('marol_naka', 'Marol Naka', 'मरोळ नाका', 19.1085, 72.87858, ['l1', 'l3'], { hi: 'मरोल नाका' }),
  S('saki_naka', 'Saki Naka', 'साकी नाका', 19.10322, 72.88851, ['l1']),
  S('asalpha', 'Asalpha', 'असल्फा', 19.0961, 72.89541, ['l1']),
  S('jagruti_nagar', 'Jagruti Nagar', 'जागृती नगर', 19.09217, 72.9026, ['l1'], { hi: 'जागृति नगर' }),
  S('ghatkopar', 'Ghatkopar', 'घाटकोपर', 19.08569, 72.90837, ['l1'], { connects: ['train'] }),

  // ── Line 2A (Yellow) ──
  S('dahisar_east', 'Dahisar (East)', 'दहिसर (पूर्व)', 19.25173, 72.86733, ['2a', 'red'], { connects: ['train'], alias: ['Dahisar East'] }),
  S('anand_nagar', 'Anand Nagar', 'आनंद नगर', 19.25721, 72.86635, ['2a']),
  S('kandarpada', 'Kandarpada', 'कांदरपाडा', 19.25663, 72.8505, ['2a']),
  S('mandapeshwar', 'Mandapeshwar', 'मंडपेश्वर', 19.24959, 72.8458, ['2a'], { alias: ['I.C. Colony'] }),
  S('eksar', 'Eksar', 'एकसर', 19.24038, 72.84345, ['2a']),
  S('borivali_west', 'Borivali (West)', 'बोरिवली (पश्चिम)', 19.23139, 72.84086, ['2a']),
  S('shimpoli', 'Shimpoli', 'शिंपोली', 19.22283, 72.84094, ['2a'], { hi: 'शिम्पोली' }),
  S('kandivali_west', 'Kandivali (West)', 'कांदिवली (पश्चिम)', 19.214, 72.83731, ['2a']),
  S('dahanukarwadi', 'Dahanukarwadi', 'डहाणूकरवाडी', 19.20623, 72.83481, ['2a']),
  S('valnai_meeth_chowky', 'Valnai–Meeth Chowky', 'वळनई - मीठ चौकी', 19.19683, 72.83378, ['2a'], { hi: 'वलनई - मीठ चौकी' }),
  S('malad_west', 'Malad (West)', 'मालाड (पश्चिम)', 19.18529, 72.83586, ['2a']),
  S('lower_malad', 'Lower Malad', 'लोअर मालाड', 19.1731, 72.83648, ['2a']),
  S('bangur_nagar', 'Bangur Nagar', 'बांगुर नगर', 19.16247, 72.83487, ['2a']),
  S('goregaon_west', 'Goregaon (West)', 'गोरेगाव (पश्चिम)', 19.15302, 72.83567, ['2a'], { hi: 'गोरेगाँव (पश्चिम)' }),
  S('oshiwara', 'Oshiwara', 'ओशिवरा', 19.14604, 72.83395, ['2a']),
  S('lower_oshiwara', 'Lower Oshiwara', 'लोअर ओशिवरा', 19.1407, 72.83171, ['2a', 'l6'], { alias: ['Adarsh Nagar'] }),

  // ── Line 2B (Yellow) ──
  S('hrhk_mandir_juhu', 'Hare Rama Hare Krishna Mandir – Juhu', 'हरे राम हरे कृष्ण मंदिर - जुहू', 19.11657, 72.82986, ['2b'], { alias: ['ESIC Nagar', 'ISKCON Juhu'] }),
  S('prem_nagar', 'Prem Nagar', 'प्रेम नगर', 19.11004, 72.83716, ['2b']),
  S('indira_nagar', 'Indira Nagar (Vile Parle)', 'इंदिरा नगर (विलेपार्ले)', 19.10289, 72.83687, ['2b']),
  S('nanavati_hospital', 'Nanavati Hospital', 'नानावटी रुग्णालय', 19.09608, 72.83951, ['2b'], { hi: 'नानावटी अस्पताल' }),
  S('khira_nagar', 'Khira Nagar', 'खिरा नगर', 19.08292, 72.83796, ['2b'], { connects: ['train'], alias: ['Santacruz (West)'] }),
  S('saraswat_nagar', 'Saraswat Nagar', 'सारस्वत नगर', 19.07467, 72.83755, ['2b']),
  S('national_college', 'National College (Bandra)', 'नॅशनल कॉलेज (वांद्रे)', 19.06482, 72.83731, ['2b'], { hi: 'नेशनल कॉलेज (बांद्रा)' }),
  // No OSM node yet: placed at Bandra (W) suburban station, which it serves.
  S('bandra', 'Bandra', 'वांद्रे', 19.05507, 72.84014, ['2b'], { hi: 'बांद्रा', connects: ['train'], geoApprox: true }),
  S('ilfs', 'ILFS', 'आयएलएफएस', 19.06364, 72.86004, ['2b'], { alias: ['IL&FS'] }),
  S('mtnl', 'MTNL', 'एमटीएनएल', 19.07049, 72.87063, ['2b'], { alias: ['MTNL Metro'] }),
  S('sg_barve_marg', 'S.G. Barve Marg', 'एस. जी. बर्वे मार्ग', 19.0758, 72.87741, ['2b']),
  S('kurla_east', 'Kurla (East)', 'कुर्ला (पूर्व)', 19.063, 72.88471, ['2b'], { connects: ['train'], alias: ['Kurla East'] }),
  S('eeh', 'Siddharth Colony / EEH', 'सिद्धार्थ कॉलनी / पूर्व द्रुतगती महामार्ग', 19.05662, 72.88752, ['2b', 'l4'], { hi: 'सिद्धार्थ कॉलोनी / ईईएच', alias: ['Eastern Express Highway', 'Siddharth Colony'] }),
  S('chembur', 'Chembur', 'चेंबूर', 19.05413, 72.89281, ['2b'], { connects: ['train', 'monorail'], alias: ['Chembur Naka'] }),
  S('diamond_garden', 'Diamond Garden', 'डायमंड गार्डन', 19.05172, 72.90184, ['2b'], { alias: ['Deshbhakt N.G. Acharya Udyan'] }),
  S('shivaji_chowk_chembur', 'Shivaji Chowk (Chembur)', 'छत्रपती शिवाजी महाराज चौक (चेंबूर)', 19.04794, 72.90698, ['2b'], { hi: 'छत्रपति शिवाजी महाराज चौक (चेंबूर)', alias: ['Chhatrapati Shivaji Maharaj Chowk'] }),
  S('deonar', 'Deonar', 'देवनार', 19.04483, 72.9175, ['2b']),
  S('mankhurd', 'Mankhurd', 'मानखुर्द', 19.04922, 72.93123, ['2b'], { connects: ['train'] }),
  S('mandale', 'Mandale', 'मंडाले', 19.04959, 72.93866, ['2b'], { alias: ['Maharashtranagar Mandale'] }),

  // ── Line 3 (Aqua) ──
  S('aarey_jvlr', 'Aarey JVLR', 'आरे जेव्हीएलआर', 19.13043, 72.88435, ['l3', 'l6'], { hi: 'आरे जेवीएलआर', alias: ['SEEPZ Village', 'Aarey Colony'] }),
  S('seepz', 'SEEPZ', 'सीप्झ', 19.126, 72.87373, ['l3'], { hi: 'सीप्ज़' }),
  S('midc_andheri', 'MIDC Andheri', 'एमआयडीसी अंधेरी', 19.11735, 72.8736, ['l3'], { hi: 'एमआईडीसी अंधेरी' }),
  S('csmia_t2', 'Airport Terminal 2', 'विमानतळ टर्मिनल २', 19.10233, 72.87447, ['l3', 'red'], { hi: 'हवाई अड्डा टर्मिनल 2', connects: ['flight'], alias: ['CSMIA T2', 'Chhatrapati Shivaji Maharaj International Airport T2'] }),
  S('sahar_road', 'Sahar Road', 'सहार रोड', 19.1022, 72.86524, ['l3']),
  S('csmia_t1', 'Airport Terminal 1', 'विमानतळ टर्मिनल १', 19.0939, 72.85358, ['l3'], { hi: 'हवाई अड्डा टर्मिनल 1', connects: ['flight'], alias: ['CSMIA T1', 'Domestic Airport'] }),
  S('santacruz', 'Santacruz', 'सांताक्रूझ', 19.07929, 72.84712, ['l3'], { hi: 'सांताक्रूज़' }),
  S('bandra_colony', 'Bandra Colony', 'वांद्रे कॉलनी', 19.06996, 72.84936, ['l3'], { hi: 'बांद्रा कॉलोनी' }),
  S('bandra_kurla_complex', 'BKC', 'वांद्रे कुर्ला संकुल', 19.06066, 72.85468, ['l3', '2b'], { hi: 'बांद्रा कुर्ला कॉम्प्लेक्स', alias: ['Bandra Kurla Complex', 'Income Tax Office'] }),
  S('dharavi', 'Dharavi', 'धारावी', 19.04626, 72.84974, ['l3']),
  S('shitaladevi_mandir', 'Shitaladevi Mandir', 'शितलादेवी मंदिर', 19.03846, 72.84196, ['l3'], { hi: 'शीतला देवी मंदिर' }),
  S('dadar', 'Dadar', 'दादर', 19.02362, 72.83922, ['l3'], { connects: ['train'] }),
  S('siddhivinayak', 'Siddhivinayak', 'सिद्धिविनायक', 19.01589, 72.83092, ['l3']),
  S('worli', 'Worli', 'वरळी', 19.00861, 72.81927, ['l3'], { hi: 'वर्ली' }),
  S('acharya_atre_chowk', 'Acharya Atre Chowk', 'आचार्य अत्रे चौक', 18.99782, 72.81772, ['l3']),
  S('science_centre', 'Science Centre', 'विज्ञान केंद्र', 18.99089, 72.82135, ['l3'], { hi: 'साइंस सेंटर', alias: ['Science Museum', 'Nehru Science Centre'] }),
  S('mahalaxmi', 'Mahalaxmi', 'महालक्ष्मी', 18.97947, 72.8254, ['l3'], { connects: ['train'] }),
  S('jagannath_shankar_sheth', 'Jagannath Shankar Sheth', 'जगन्नाथ शंकर शेठ', 18.96999, 72.82118, ['l3'], { alias: ['Mumbai Central'], connects: ['train'] }),
  S('grant_road', 'Grant Road', 'ग्रँट रोड', 18.96322, 72.81804, ['l3'], { hi: 'ग्रांट रोड', connects: ['train'] }),
  S('girgaon', 'Girgaon', 'गिरगाव', 18.9521, 72.82221, ['l3'], { hi: 'गिरगांव' }),
  S('kalbadevi', 'Kalbadevi', 'काळबादेवी', 18.94633, 72.82719, ['l3'], { hi: 'कालबादेवी' }),
  S('csmt', 'CSMT', 'छत्रपती शिवाजी महाराज टर्मिनस', 18.94083, 72.83186, ['l3'], { hi: 'छत्रपति शिवाजी महाराज टर्मिनस', connects: ['train'], alias: ['Chhatrapati Shivaji Maharaj Terminus', 'VT', 'Victoria Terminus'] }),
  S('hutatma_chowk', 'Hutatma Chowk', 'हुतात्मा चौक', 18.93418, 72.8325, ['l3'], { alias: ['Flora Fountain'] }),
  S('churchgate', 'Churchgate', 'चर्चगेट', 18.93149, 72.82694, ['l3'], { connects: ['train'] }),
  S('vidhan_bhavan', 'Vidhan Bhavan', 'विधान भवन', 18.92478, 72.82549, ['l3']),
  S('cuffe_parade', 'Cuffe Parade', 'कफ परेड', 18.91357, 72.82072, ['l3'], { hi: 'कफ़ परेड' }),

  // ── Line 4 / 4A (Green) ──
  S('bhakti_park', 'Bhakti Park', 'भक्ती पार्क', 19.02897, 72.87757, ['l4', 'mono'], { hi: 'भक्ति पार्क', alias: ['Wadala'] }),
  S('wadala_tt', 'Wadala Truck Terminal', 'वडाळा ट्रक टर्मिनल', 19.03807, 72.88026, ['l4'], { hi: 'वडाला ट्रक टर्मिनल', alias: ['Wadala TT'] }),
  S('anik_nagar_bus_depot', 'Anik Nagar Bus Depot', 'अणिक नगर बस डेपो', 19.04583, 72.87863, ['l4'], { hi: 'अणिक नगर बस डिपो' }),
  S('suman_nagar', 'Suman Nagar', 'सुमन नगर', 19.05386, 72.88362, ['l4']),
  S('amar_mahal', 'Amar Mahal Junction', 'अमर महल जंक्शन', 19.06741, 72.9, ['l4']),
  S('garodia_nagar', 'Garodia Nagar', 'गरोडिया नगर', 19.07257, 72.90232, ['l4']),
  S('pant_nagar', 'Pant Nagar', 'पंत नगर', 19.08218, 72.91269, ['l4']),
  S('laxmi_nagar', 'Laxmi Nagar (Ghatkopar)', 'लक्ष्मी नगर (घाटकोपर)', 19.08898, 72.91844, ['l4']),
  S('shreyas_cinema', 'Shreyas Cinema', 'श्रेयस सिनेमा', 19.09763, 72.9162, ['l4']),
  S('godrej_company', 'Godrej Company', 'गोदरेज कंपनी', 19.10291, 72.92036, ['l4'], { alias: ['Godrej Colony'] }),
  S('vikhroli', 'Vikhroli', 'विक्रोळी', 19.11148, 72.92802, ['l4'], { hi: 'विक्रोली', connects: ['train'] }),
  S('surya_nagar', 'Surya Nagar', 'सूर्य नगर', 19.11766, 72.92608, ['l4']),
  S('kanjurmarg', 'Kanjurmarg (Gandhi Nagar)', 'कांजूरमार्ग (गांधी नगर)', 19.12539, 72.92525, ['l4', 'l6'], { connects: ['train'], alias: ['Gandhi Nagar', 'Kanjurmarg West', 'Kanjur Marg'] }),
  S('naval_housing', 'Naval Housing', 'नेव्हल हाऊसिंग', 19.13289, 72.92772, ['l4'], { hi: 'नेवल हाउसिंग' }),
  S('bhandup_mahapalika', 'Bhandup Mahapalika', 'भांडुप महापालिका', 19.13874, 72.93077, ['l4']),
  S('bhandup', 'Bhandup', 'भांडुप', 19.14609, 72.93606, ['l4'], { connects: ['train'] }),
  S('shangrila', 'Shangrila', 'शांग्रीला', 19.15375, 72.93752, ['l4']),
  S('sonapur', 'Sonapur', 'सोनापूर', 19.1662, 72.93843, ['l4'], { hi: 'सोनापुर' }),
  S('mulund_fire_station', 'Mulund Fire Station', 'मुलुंड अग्निशमन केंद्र', 19.17568, 72.94256, ['l4'], { hi: 'मुलुंड फायर स्टेशन' }),
  S('mulund_naka', 'Mulund Naka', 'मुलुंड नाका', 19.18342, 72.95084, ['l4'], { alias: ['Mulund Check Naka'] }),
  S('teen_haath_naka', 'Teen Haath Naka (Thane)', 'तीन हात नाका (ठाणे)', 19.18746, 72.96244, ['l4'], { alias: ['Marathon Chowk'] }),
  S('rto_thane', 'RTO Thane', 'आरटीओ ठाणे', 19.19252, 72.96275, ['l4']),
  S('mahapalika_marg', 'Mahapalika Marg', 'महापालिका मार्ग', 19.20125, 72.96506, ['l4'], { alias: ['Mahapalika Bhavan Marg'] }),
  S('cadbury_junction', 'Cadbury Junction', 'कॅडबरी जंक्शन', 19.20642, 72.97045, ['l4'], { hi: 'कैडबरी जंक्शन' }),
  S('majiwada', 'Majiwada', 'माजिवडा', 19.21156, 72.97577, ['l4']),
  S('kapurbawdi', 'Kapurbawdi', 'कापूरबावडी', 19.22414, 72.97742, ['l4', 'l5']),
  S('manpada', 'Manpada (Thane)', 'मानपाडा (ठाणे)', 19.2314, 72.97658, ['l4']),
  S('tikujiniwadi', 'Tikuji-ni-wadi', 'टिकुजीनीवाडी', 19.23836, 72.97561, ['l4']),
  S('dongripada', 'Dongripada', 'डोंगरीपाडा', 19.25059, 72.97326, ['l4', 'ring']),
  S('vijay_garden', 'Vijay Garden', 'विजय गार्डन', 19.25873, 72.97013, ['l4']),
  S('kasarvadavali', 'Kasarvadavali', 'कासारवडवली', 19.26743, 72.96665, ['l4']),
  S('gowniwada', 'Gowniwada', 'गोवणीवाडा', 19.27675, 72.95823, ['l4']),
  S('gaimukh', 'Gaimukh', 'गायमुख', 19.28443, 72.94681, ['l4']),

  // ── Line 5 Phase 1 (Orange) — only Kapurbawdi and Balkum are mapped in OSM ──
  S('balkum_naka', 'Balkum Naka', 'बाळकुम नाका', 19.22055, 72.98793, ['l5', 'ring'], { hi: 'बालकुम नाका' }),
  // Positions below: the named bus stops / village on NH-848 (Thane–Bhiwandi road) the stations sit on.
  S('kasheli', 'Kasheli', 'कशेळी', 19.23627, 73.01471, ['l5'], { hi: 'कशेली', geoApprox: true }),
  S('kalher', 'Kalher', 'काल्हेर', 19.24815, 73.01799, ['l5'], { geoApprox: true }),
  S('purna', 'Purna', 'पूर्णा', 19.25812, 73.02668, ['l5'], { geoApprox: true }),
  S('anjur_phata', 'Anjur Phata', 'अंजूर फाटा', 19.27282, 73.04128, ['l5'], { geoApprox: true }),
  S('dhamankar_naka', 'Dhamankar Naka', 'धामणकर नाका', 19.288, 73.0545, ['l5'], { geoApprox: true }),

  // ── Line 6 (Pink) ──
  S('swami_samarth_nagar', 'Swami Samarth Nagar (Lokhandwala)', 'स्वामी समर्थ नगर (लोखंडवाला)', 19.14366, 72.81971, ['l6'], { alias: ['Lokhandwala'], geoApprox: true }),
  S('jogeshwari_west', 'Jogeshwari (West)', 'जोगेश्वरी (पश्चिम)', 19.13978, 72.84596, ['l6'], { connects: ['train'], alias: ['Momin Nagar'] }),
  S('jogeshwari_east', 'Jogeshwari (East) / JVLR', 'जोगेश्वरी (पूर्व) / जेव्हीएलआर', 19.14295, 72.85519, ['red', 'l6'], { hi: 'जोगेश्वरी (पूर्व) / जेवीएलआर', alias: ['JVLR Junction', 'Jogeshwari East'] }),
  S('shyam_nagar', 'Shyam Nagar', 'श्याम नगर', 19.13922, 72.8619, ['l6'], { alias: ['Majas'] }),
  S('mahakali_caves', 'Mahakali Caves', 'महाकाली लेणी', 19.13349, 72.87468, ['l6'], { hi: 'महाकाली गुफाएँ' }),
  S('saki_vihar_road', 'Saki Vihar Road', 'साकी विहार रोड', 19.1262, 72.89051, ['l6']),
  S('rambaug', 'Rambaug (Powai)', 'रामबाग (पवई)', 19.12159, 72.89897, ['l6'], { alias: ['Powai Udyan', 'Ram Baug'] }),
  S('powai_lake', 'Powai Lake', 'पवई तलाव', 19.12001, 72.90597, ['l6'], { hi: 'पवई झील' }),
  S('iit_powai', 'IIT Powai', 'आयआयटी पवई', 19.12423, 72.91374, ['l6'], { hi: 'आईआईटी पवई' }),
  S('vikhroli_eeh', 'Vikhroli EEH', 'विक्रोळी पूर्व द्रुतगती महामार्ग', 19.12478, 72.93648, ['l6'], { hi: 'विक्रोली ईईएच' }),

  // ── Red Line: Line 9 (north), Line 7, Line 7A (airport) ──
  S('subhash_chandra_bose_stadium', 'Subhash Chandra Bose Stadium', 'सुभाषचंद्र बोस मैदान', 19.29424, 72.84313, ['red'], { hi: 'सुभाष चंद्र बोस स्टेडियम', alias: ['Bhayandar'] }),
  S('shahid_bhagat_singh_garden', 'Shahid Bhagat Singh Garden', 'शहीद भगतसिंह उद्यान', 19.29481, 72.84936, ['red'], { hi: 'शहीद भगत सिंह गार्डन' }),
  S('medtiya_nagar', 'Deepak Hospital (Medtiya Nagar)', 'दीपक हॉस्पिटल (मेडतिया नगर)', 19.29372, 72.86037, ['red'], { alias: ['Medtiya Nagar', 'Meditya Nagar'] }),
  S('sai_baba_nagar', 'Sai Baba Nagar', 'साईबाबा नगर', 19.28452, 72.87088, ['red'], { hi: 'साईं बाबा नगर' }),
  S('kashigaon', 'Kashigaon', 'काशिगाव', 19.27767, 72.88024, ['red'], { hi: 'काशीगांव', alias: ['Mira Road'] }),
  S('miragaon', 'Miragaon', 'मिरागाव', 19.27101, 72.8807, ['red'], { hi: 'मीरागांव' }),
  S('pandurang_wadi', 'Pandurang Wadi', 'पांडुरंग वाडी', 19.25973, 72.87249, ['red']),
  S('ovaripada', 'Ovaripada', 'ओवरीपाडा', 19.24315, 72.86414, ['red'], { hi: 'ओवरीपाड़ा' }),
  S('rashtriya_udyan', 'Rashtriya Udyan', 'राष्ट्रीय उद्यान', 19.23461, 72.86314, ['red'], { alias: ['National Park'] }),
  S('devipada', 'Devipada', 'देवीपाडा', 19.22404, 72.86433, ['red']),
  S('magathane', 'Magathane', 'मागाठाणे', 19.2168, 72.8668, ['red']),
  S('poisar', 'Poisar', 'पोईसर', 19.20377, 72.86332, ['red']),
  S('akurli', 'Akurli', 'आकुर्ली', 19.19816, 72.86049, ['red']),
  S('kurar', 'Kurar', 'कुरार', 19.1873, 72.85845, ['red']),
  S('dindoshi', 'Dindoshi', 'दिंडोशी', 19.17976, 72.8583, ['red']),
  S('aarey', 'Aarey', 'आरे', 19.16932, 72.85879, ['red'], { alias: ['Aarey Road Junction'] }),
  S('goregaon_east', 'Goregaon (East)', 'गोरेगाव (पूर्व)', 19.15245, 72.8566, ['red'], { hi: 'गोरेगाँव (पूर्व)' }),
  S('mogra', 'Mogra', 'मोगरा', 19.12844, 72.85546, ['red']),
  S('airport_colony', 'Airport Colony', 'एअरपोर्ट कॉलनी', 19.10582, 72.85402, ['red'], { hi: 'एयरपोर्ट कॉलोनी' }),

  // ── Monorail ──
  S('chembur_monorail', 'Chembur (Monorail)', 'चेंबूर (मोनोरेल)', 19.06121, 72.89759, ['mono'], { connects: ['train'] }),
  S('vnp_rc_marg', 'VNP & RC Marg Junction', 'व्ही.एन.पी. आणि आर.सी. मार्ग जंक्शन', 19.05264, 72.89428, ['mono'], { hi: 'वी.एन.पी. और आर.सी. मार्ग जंक्शन' }),
  S('fertiliser_township', 'Fertiliser Township', 'फर्टिलायझर टाऊनशिप', 19.04388, 72.89346, ['mono'], { hi: 'फ़र्टिलाइज़र टाउनशिप' }),
  S('bharat_petroleum', 'Bharat Petroleum', 'भारत पेट्रोलियम', 19.03528, 72.89556, ['mono']),
  S('mysore_colony', 'Mysore Colony', 'म्हैसूर कॉलनी', 19.02772, 72.89144, ['mono'], { hi: 'मैसूर कॉलोनी' }),
  S('wadala_depot', 'Wadala Depot', 'वडाळा डेपो', 19.03882, 72.87402, ['mono'], { hi: 'वडाला डिपो' }),
  S('gtb_nagar', 'Guru Tegh Bahadur Nagar', 'गुरू तेग बहादूर नगर', 19.03669, 72.87079, ['mono'], { hi: 'गुरु तेग़ बहादुर नगर', connects: ['train'], alias: ['GTB Nagar'] }),
  S('antop_hill', 'Antop Hill', 'अँटॉप हिल', 19.03018, 72.86695, ['mono'], { hi: 'एंटॉप हिल' }),
  S('acharya_atre_nagar', 'Acharya Atre Nagar', 'आचार्य अत्रे नगर', 19.02365, 72.8638, ['mono']),
  S('wadala_bridge', 'Wadala Bridge', 'वडाळा ब्रिज', 19.01748, 72.85932, ['mono'], { hi: 'वडाला ब्रिज' }),
  S('dadar_east', 'Dadar (East)', 'दादर (पूर्व)', 19.01625, 72.85223, ['mono']),
  S('naigaon', 'Naigaon', 'नायगाव', 19.00954, 72.84787, ['mono'], { hi: 'नायगांव' }),
  S('ambedkar_nagar', 'Ambedkar Nagar', 'आंबेडकर नगर', 19.00159, 72.84423, ['mono'], { hi: 'अंबेडकर नगर' }),
  S('mint_colony', 'Mint Colony', 'मिंट कॉलनी', 18.99451, 72.84331, ['mono'], { hi: 'मिंट कॉलोनी' }),
  S('lower_parel', 'Lower Parel (Monorail)', 'लोअर परळ (मोनोरेल)', 18.99312, 72.83147, ['mono'], { hi: 'लोअर परेल (मोनोरेल)' }),
  S('sant_gadge_maharaj_chowk', 'Sant Gadge Maharaj Chowk', 'संत गाडगे महाराज चौक', 18.98309, 72.82859, ['mono'], { alias: ['Jacob Circle', 'Mahalaxmi'] }),

  // ── Navi Mumbai Metro Line 1 (CIDCO) ──
  S('cbd_belapur', 'CBD Belapur', 'सी.बी.डी. बेलापूर', 19.0206, 73.04027, ['nm1'], { hi: 'सी.बी.डी. बेलापुर', alias: ['Belapur Terminal'] }),
  S('rbi_colony', 'RBI Colony', 'आर.बी.आय. कॉलनी', 19.02298, 73.04794, ['nm1'], { hi: 'आर.बी.आई. कॉलोनी', alias: ['Sector 7 Belapur'] }),
  S('belpada', 'Belpada', 'बेलपाडा', 19.02526, 73.05495, ['nm1'], { alias: ['Science Park'] }),
  S('utsav_chowk', 'Utsav Chowk', 'उत्सव चौक', 19.03259, 73.05898, ['nm1']),
  S('kendriya_vihar', 'Kendriya Vihar', 'केंद्रीय विहार', 19.03765, 73.06408, ['nm1'], { alias: ['Sector 11 Kharghar'] }),
  S('kharghar_village', 'Kharghar Village', 'खारघर गाव', 19.04321, 73.07438, ['nm1'], { hi: 'खारघर गांव', alias: ['Sector 14 Kharghar'] }),
  S('central_park', 'Central Park', 'सेंट्रल पार्क', 19.05367, 73.07603, ['nm1']),
  S('pethpada', 'Pethpada', 'पेठपाडा', 19.06387, 73.07739, ['nm1']),
  S('sector_34', 'Sector 34 Kharghar', 'सेक्टर ३४ खारघर', 19.07365, 73.08186, ['nm1'], { hi: 'सेक्टर 34 खारघर' }),
  S('panchanand', 'Panchanand', 'पंचानंद', 19.0746, 73.09064, ['nm1']),
  S('pendhar', 'Pendhar', 'पेंढार', 19.07221, 73.09784, ['nm1'], { alias: ['Pendhar Terminal', 'Taloja'] }),
  // ── Thane ring metro (construction; positions marked approximate are interpolated) ──
  S('thane_junction', "Thane Junction", "ठाणे जंक्शन", 19.18650, 72.97500, ['ring'], { geoApprox: true }),
  S('new_thane', "New Thane", "नवीन ठाणे", 19.17952, 72.96326, ['ring'], { geoApprox: true }),
  S('raila_devi', "Raila Devi", "रायला देवी", 19.19000, 72.95950, ['ring'], { geoApprox: true }),
  S('wagle_circle', "Wagle Circle", "वागळे सर्कल", 19.19628, 72.94925, ['ring']),
  S('lokmanya_nagar_bus_depot', "Lokmanya Nagar Bus Depot", "लोकमान्य नगर बस डेपो", 19.20886, 72.95146, ['ring']),
  S('shivai_nagar', "Shivai Nagar", "शिवाई नगर", 19.21739, 72.95417, ['ring']),
  S('neelkanth_terminal', "Neelkanth Terminal", "नीळकंठ टर्मिनल", 19.22119, 72.95939, ['ring']),
  S('gandhi_nagar_thane', "Gandhi Nagar", "गांधी नगर", 19.21911, 72.96752, ['ring']),
  S('ghanekar_natyagruha', "Dr. Kashinath Ghanekar Natyagruha", "डॉ. काशिनाथ घाणेकर नाट्यगृह", 19.22917, 72.96988, ['ring']),
  S('manpada_ring', "Manpada", "मानपाडा", 19.23548, 72.97130, ['ring']),
  S('vijay_nagari', "Vijay Nagari", "विजय नगरी", 19.25547, 72.97352, ['ring']),
  S('waghbil', "Waghbil", "वाघबीळ", 19.26392, 72.97943, ['ring']),
  S('waterfront', "Waterfront", "वॉटर फ्रंट", 19.26249, 72.98841, ['ring']),
  S('patlipada', "Patlipada", "पातलीपाडा", 19.24730, 72.98318, ['ring']),
  S('azad_nagar_bus_stop', "Azad Nagar Bus Stop", "आझाद नगर बस स्टॉप", 19.24104, 72.98100, ['ring']),
  S('manorama_nagar', "Manorama Nagar", "मनोरमा नगर", 19.23195, 72.98026, ['ring'], { geoApprox: true }),
  S('kolshet_industrial_area', "Kolshet Industrial Area", "कोलशेत औद्योगिक क्षेत्र", 19.23039, 72.99478, ['ring'], { geoApprox: true }),
  S('balkumpada', "Balkumpada", "बाळकुमपाडा", 19.21300, 72.98500, ['ring'], { geoApprox: true }),
  S('rabodi', "Rabodi", "राबोडी", 19.20300, 72.98000, ['ring'], { geoApprox: true }),
  S('shivaji_chowk_thane', "Shivaji Chowk", "शिवाजी चौक", 19.19500, 72.97700, ['ring'], { geoApprox: true }),
  // ── Line 12 Kalyan–Taloja (construction; no stations in OSM yet: geocoded localities) ──
  S('kalyan_apmc', "Kalyan APMC", "कल्याण एपीएमसी", 19.23510, 73.12240, ['l12'], { geoApprox: true }),
  S('ganesh_nagar_kalyan', "Ganesh Nagar (Kalyan)", "गणेश नगर (कल्याण)", 19.22700, 73.12350, ['l12'], { geoApprox: true }),
  S('pisavali_gaon', "Pisavali Gaon", "पिसवली गाव", 19.21960, 73.12190, ['l12'], { geoApprox: true }),
  S('golavali', "Golavali", "गोळवली", 19.21300, 73.11200, ['l12'], { geoApprox: true }),
  S('dombivli_midc', "Dombivli MIDC", "डोंबिवली एमआयडीसी", 19.20700, 73.10300, ['l12'], { geoApprox: true }),
  S('sagaon', "Sagaon", "सागाव", 19.20160, 73.09640, ['l12'], { geoApprox: true }),
  S('sonarpada', "Sonarpada", "सोनारपाडा", 19.19800, 73.09800, ['l12'], { geoApprox: true }),
  S('manpada_dombivli', "Manpada (Dombivli East)", "मानपाडा (डोंबिवली पूर्व)", 19.18682, 73.09196, ['l12'], { geoApprox: true }),
  S('hedutane', "Hedutane", "हेदुटणे", 19.17700, 73.08950, ['l12'], { geoApprox: true }),
  S('kolegaon', "Kolegaon", "कोळेगाव", 19.16869, 73.08663, ['l12'], { geoApprox: true }),
  S('nilje_gaon', "Nilje Gaon", "निळजे गाव", 19.16388, 73.08012, ['l12'], { geoApprox: true }),
  S('vadavali', "Vadavali", "वडवली", 19.14800, 73.08900, ['l12'], { geoApprox: true }),
  S('bale', "Bale", "बाळे", 19.13500, 73.09100, ['l12'], { geoApprox: true }),
  S('waklan', "Waklan", "वाकळण", 19.12500, 73.09400, ['l12'], { geoApprox: true }),
  S('turbhe_taloja', "Turbhe", "तुर्भे", 19.11117, 73.09641, ['l12'], { geoApprox: true }),
  S('pisarve_depot', "Pisarve Depot", "पिसार्वे आगार", 19.10000, 73.09400, ['l12'], { geoApprox: true }),
  S('pisarve', "Pisarve", "पिसार्वे", 19.09062, 73.09182, ['l12'], { geoApprox: true }),
  S('amandoot', "Amandoot (Taloja)", "अमनदूत", 19.07950, 73.08900, ['l12'], { geoApprox: true }),
];

const stationMap = Object.fromEntries(stations.map((s) => [s.id, s]));

const SEP = (en: string, mr: string, hi: string) => ({ en, mr, hi });
const fob = SEP('Separate station — linked by a footbridge', 'स्वतंत्र स्थानक — पादचारी पुलाने जोडलेले', 'अलग स्टेशन — फुटओवर ब्रिज से जुड़ा');

export const mumbai: City = {
  id: 'mumbai',
  name: { en: 'Mumbai', mr: 'मुंबई', hi: 'मुंबई' },
  // Umbrella label: MMRDA/MMMOCL, MMRC, MMOPL and CIDCO run separate lines.
  agency: 'MMR',
  languages: ['mr', 'hi'],
  asOf: '2026-10-10',
  sources: [
    'MMRDA / MMRC / CIDCO and Wikipedia line articles — station order',
    'News reports Apr–Oct 2026 (Free Press Journal, Swarajya, Business Today, ETV Bharat) — openings and targets (may slip)',
    '© OpenStreetMap contributors (ODbL) — station coordinates (a few estimated, marked)',
  ],
  mapW: 1100,
  mapH: 1600,
  lines: [
    {
      id: 'l1', short: '1', color: '#1b75bc', colorDark: '#5aa2e0',
      name: { en: 'Line 1 (Blue)', mr: 'मेट्रो मार्ग १ (निळी)', hi: 'लाइन 1 (ब्लू)' },
      // ~3.5–4 min peak, 8 min off-peak; 05:30–00:00 (Metro One timetable, approx.).
      stations: L1, headway: { peak: 4, offPeak: 8 }, service: { first: '05:30', last: '23:50' },
      timetable: {
        source: 'MMOPL timetable page (reliancemumbaimetro.com); intervals from MMOPL statements', asOf: '2026-10',
        weekday: {'first': {'up': '05:30', 'down': '05:30'}, 'last': {'up': '23:25', 'down': '23:50'}, 'bands': [{'from': '05:30', 'to': '08:00', 'every': 7}, {'from': '08:00', 'to': '11:00', 'every': 3.5}, {'from': '11:00', 'to': '17:00', 'every': 7}, {'from': '17:00', 'to': '20:00', 'every': 3.5}, {'from': '20:00', 'to': '23:59', 'every': 7}]},
      },
    },
    {
      id: '2a', short: '2A', color: '#f2b900', colorDark: '#f5cf3a',
      name: { en: 'Line 2A (Yellow)', mr: 'मेट्रो मार्ग २अ (पिवळी)', hi: 'लाइन 2ए (येलो)' },
      // Estimates (MMMOCL: ~6–8 min peak).
      stations: L2A, headway: { peak: 7, offPeak: 10 }, service: { first: '05:55', last: '23:00' },
      timetable: {
        source: 'MMMOCL first/last trains (mmmocl.co.in); intervals from news', asOf: '2026-10',
        estimated: true,
        weekday: {'first': {'up': '06:00', 'down': '05:55'}, 'last': {'up': '22:35', 'down': '23:00'}, 'bands': [{'from': '05:55', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '20:00', 'every': 6}, {'from': '20:00', 'to': '23:59', 'every': 10}]},
      },
    },
    {
      id: '2b', short: '2B', color: '#e3a400', colorDark: '#f0c24a',
      name: { en: 'Line 2B (Yellow)', mr: 'मेट्रो मार्ग २ब (पिवळी)', hi: 'लाइन 2बी (येलो)' },
      // Isolated Chembur–Mandale shuttle for now; headway estimated.
      stations: L2B, headway: { peak: 12, offPeak: 15 }, service: { first: '06:00', last: '22:30' },
      timetable: {
        source: 'MMMOCL (Mandale–Chembur), Apr 2026; interval from news', asOf: '2026-04',
        estimated: true,
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '22:30', 'down': '22:15'}, 'bands': [{'from': '06:00', 'to': '23:00', 'every': 9.5}]},
      },
      status: 'construction', opens: '2027-12',
      sections: [
        { from: 'chembur', to: 'mandale', status: 'open' },
        { from: 'andheri_west', to: 'saraswat_nagar', status: 'construction', opens: '2026-12',
          note: { en: 'Wikipedia target; no recent official date', mr: 'अधिकृत तारीख जाहीर नाही', hi: 'आधिकारिक तारीख घोषित नहीं' } },
      ],
    },
    {
      id: 'l3', short: '3', color: '#00a5b5', colorDark: '#3cc8d6',
      name: { en: 'Line 3 (Aqua)', mr: 'मेट्रो मार्ग ३ (ॲक्वा)', hi: 'लाइन 3 (एक्वा)' },
      // MMRC: ~5 min peak; 05:55–22:30.
      stations: L3, headway: { peak: 5, offPeak: 8 }, service: { first: '05:55', last: '22:30' },
      timetable: {
        source: 'MMRC (news; MMRC publishes no timetable)', asOf: '2026-01',
        estimated: true,
        weekday: {'first': {'up': '05:55', 'down': '05:55'}, 'last': {'up': '22:30', 'down': '22:30'}, 'bands': [{'from': '05:55', 'to': '23:00', 'every': 6.5}]},
        saturday: {'bands': [{'from': '05:55', 'to': '23:00', 'every': 8.5}], 'first': {'up': '05:55', 'down': '05:55'}, 'last': {'up': '22:30', 'down': '22:30'}},
        sunday: {'bands': [{'from': '05:55', 'to': '23:00', 'every': 10}], 'first': {'up': '05:55', 'down': '05:55'}, 'last': {'up': '22:30', 'down': '22:30'}},
      },
    },
    {
      id: 'red', short: '7', color: '#d7262e', colorDark: '#f0605f',
      name: { en: 'Line 7 / 9 (Red)', mr: 'मेट्रो मार्ग ७ / ९ (लाल)', hi: 'लाइन 7 / 9 (रेड)' },
      // Line 9 trains run through to Gundavali. Estimates.
      stations: RED, headway: { peak: 7, offPeak: 10 }, service: { first: '05:50', last: '23:00' },
      timetable: {
        source: 'MMMOCL first/last trains (mmmocl.co.in); intervals from news', asOf: '2026-10',
        estimated: true,
        weekday: {'first': {'up': '05:50', 'down': '06:00'}, 'last': {'up': '22:30', 'down': '23:00'}, 'bands': [{'from': '05:50', 'to': '08:00', 'every': 10}, {'from': '08:00', 'to': '11:00', 'every': 6}, {'from': '11:00', 'to': '17:00', 'every': 10}, {'from': '17:00', 'to': '20:00', 'every': 6}, {'from': '20:00', 'to': '23:59', 'every': 10}]},
      },
      sections: [
        { from: 'subhash_chandra_bose_stadium', to: 'kashigaon', status: 'construction', opens: '2026-12',
          note: { en: 'Line 9 Phase 2', mr: 'मार्ग ९ टप्पा २', hi: 'लाइन 9 चरण 2' } },
        { from: 'gundavali', to: 'csmia_t2', status: 'construction', opens: '2027',
          note: { en: 'Line 7A — delayed by an overhead-wire height issue near the airport', mr: 'मार्ग ७अ — विमानतळाजवळील उंचीच्या अडचणीमुळे विलंब', hi: 'लाइन 7ए — हवाई अड्डे के पास ऊँचाई की समस्या से विलंब' } },
      ],
    },
    {
      id: 'l4', short: '4', color: '#2e9e47', colorDark: '#4fc06a',
      name: { en: 'Line 4 / 4A (Green)', mr: 'मेट्रो मार्ग ४ / ४अ (हिरवी)', hi: 'लाइन 4 / 4ए (ग्रीन)' },
      stations: L4, headway: { peak: 8, offPeak: 12 }, service: { first: '06:00', last: '22:30' },
      status: 'construction', opens: '2027-11',
      sections: [
        { from: 'cadbury_junction', to: 'gaimukh', status: 'construction', opens: '2026-Q4',
          note: { en: 'Trials on; CMRS sanction pending (target Diwali–Dec 2026)', mr: 'चाचण्या सुरू; सीएमआरएस मंजुरी प्रलंबित', hi: 'ट्रायल जारी; सीएमआरएस मंज़ूरी बाकी' } },
        { from: 'kanjurmarg', to: 'cadbury_junction', status: 'construction', opens: '2026-12',
          note: { en: 'State government target', mr: 'राज्य सरकारचे लक्ष्य', hi: 'राज्य सरकार का लक्ष्य' } },
      ],
    },
    {
      id: 'l5', short: '5', color: '#f18a00', colorDark: '#ffa53a',
      name: { en: 'Line 5 (Orange)', mr: 'मेट्रो मार्ग ५ (केशरी)', hi: 'लाइन 5 (ऑरेंज)' },
      stations: L5, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:30' },
      status: 'construction', opens: '2026-12',
    },
    {
      id: 'l6', short: '6', color: '#e4317f', colorDark: '#f0679f',
      name: { en: 'Line 6 (Pink)', mr: 'मेट्रो मार्ग ६ (गुलाबी)', hi: 'लाइन 6 (पिंक)' },
      stations: L6, headway: { peak: 8, offPeak: 12 }, service: { first: '06:00', last: '22:30' },
      status: 'construction', opens: '2028',
    },
    {
      id: 'mono', short: 'M', color: '#7d55a6', colorDark: '#a785cc',
      name: { en: 'Monorail', mr: 'मोनोरेल', hi: 'मोनोरेल' },
      // Pre-suspension: every 15 min, 06:00–22:07.
      stations: MONO, headway: { peak: 15, offPeak: 15 }, service: { first: '06:00', last: '22:07' },
      status: 'construction', opens: '2026-Q4',
      sections: [
        { from: 'chembur_monorail', to: 'sant_gadge_maharaj_chowk', status: 'construction', opens: '2026-Q4',
          note: { en: 'Services suspended since 20 Sep 2025 for upgrades; no restart date', mr: 'सुधारणांसाठी २० सप्टेंबर २०२५ पासून सेवा बंद', hi: 'उन्नयन हेतु 20 सितंबर 2025 से सेवा बंद' } },
      ],
    },
    {
      id: 'ring', short: 'TR', color: '#4f5fc4', colorDark: '#8391e6',
      name: { en: 'Thane Ring Metro', mr: 'ठाणे वर्तुळाकार मेट्रो', hi: 'ठाणे रिंग मेट्रो' },
      stations: RING, loop: true, headway: { peak: 8, offPeak: 12 }, service: { first: '06:00', last: '22:30' },
      status: 'construction', opens: '2029',
    },
    {
      id: 'l12', short: '12', color: '#f18a00', colorDark: '#ffa53a',
      name: { en: 'Line 12 (Kalyan–Taloja)', mr: 'मेट्रो मार्ग १२ (कल्याण–तळोजा)', hi: 'लाइन 12 (कल्याण–तलोजा)' },
      stations: L12, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:30' },
      status: 'construction', opens: '2027-12',
    },
    {
      id: 'nm1', short: 'NM1', color: '#77248b', colorDark: '#a45ec0',
      name: { en: 'Navi Mumbai Line 1', mr: 'नवी मुंबई मेट्रो मार्ग १', hi: 'नवी मुंबई लाइन 1' },
      stations: NM1, headway: { peak: 10, offPeak: 15 }, service: { first: '06:00', last: '22:00' },
      timetable: {
        source: 'CIDCO / Maha Metro (news)', asOf: '2024-09',
        estimated: true,
        weekday: {'first': {'up': '06:00', 'down': '06:00'}, 'last': {'up': '22:00', 'down': '21:45'}, 'bands': [{'from': '06:00', 'to': '07:30', 'every': 15}, {'from': '07:30', 'to': '10:00', 'every': 10}, {'from': '10:00', 'to': '17:30', 'every': 15}, {'from': '17:30', 'to': '20:00', 'every': 10}, {'from': '20:00', 'to': '22:01', 'every': 15}]},
      },
    },
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py); the monorail's in its own file
  tracks: { ...mumbaiTracks, ...mumbaiMonoTracks },
  segments: geoSegments({ stations: stationMap }, [L1, L2A, L2B, L3, L4, L5, L6, RED, MONO, NM1, RING, L12]),
  transfers: [
    { station: 'andheri_west', from: 'l1', to: '2a', time: 6, note: fob },
    { station: 'andheri_west', from: '2a', to: 'l1', time: 6, note: fob },
    { station: 'gundavali', from: 'l1', to: 'red', time: 6, note: fob },
    { station: 'gundavali', from: 'red', to: 'l1', time: 6, note: fob },
    { station: 'marol_naka', from: 'l1', to: 'l3', time: 5, note: SEP('Line 3 underground', 'मार्ग ३ भुयारी', 'लाइन 3 भूमिगत') },
    { station: 'marol_naka', from: 'l3', to: 'l1', time: 5, note: SEP('Line 1 elevated', 'मार्ग १ उन्नत', 'लाइन 1 एलिवेटेड') },
    { station: 'dahisar_east', from: '2a', to: 'red', time: 3 },
    { station: 'dahisar_east', from: 'red', to: '2a', time: 3 },
    { station: 'kanjurmarg', from: 'l4', to: 'l6', time: 4 },
    { station: 'kanjurmarg', from: 'l6', to: 'l4', time: 4 },
    { station: 'bandra_kurla_complex', from: 'l3', to: '2b', time: 6, note: SEP('Income Tax Office station (Line 2B)', 'इन्कम टॅक्स ऑफिस स्थानक (मार्ग २ब)', 'इनकम टैक्स ऑफिस स्टेशन (लाइन 2बी)') },
    { station: 'bandra_kurla_complex', from: '2b', to: 'l3', time: 6, note: SEP('BKC station (Line 3, underground)', 'बीकेसी स्थानक (मार्ग ३, भुयारी)', 'बीकेसी स्टेशन (लाइन 3, भूमिगत)') },
    { station: 'csmia_t2', from: 'l3', to: 'red', time: 5 },
    { station: 'csmia_t2', from: 'red', to: 'l3', time: 5 },
  ],
  // MMRDA distance slabs used on Lines 2A, 7, 9, 2B (and planned for 4, 5, 6):
  // ₹10 ≤3 km, ₹20 ≤12, ₹30 ≤18, ₹40 ≤24, ₹50 ≤30, ₹60 ≤36, ₹70 ≤42, ₹80 beyond
  // (FPJ 2020/2022). Mumbai 1 card: 5% off. Other operators differ:
  //  • Line 1 (MMOPL): ₹10–₹40 on its own shorter slabs (≈ ₹10 ≤2 km, ₹20 ≤5, ₹30 ≤8, ₹40 beyond);
  //  • Line 3 (MMRC): same bands as MMRDA, ₹10–₹70;
  //  • Navi Mumbai Line 1 (CIDCO, 2023): ₹10 ≤2 km, ₹15 ≤4, ₹20 ≤6, ₹25 ≤8, ₹30 ≤10, ₹40 beyond;
  //  • Monorail (when running): ₹10–₹40 on the MMRDA bands.
  // Separate tickets are needed between operators; the app sums one fare per trip.
  // Each operator charges its own fares; a trip across operators buys a ticket from each.
  // Default (MMRDA lines: 2A, 7, 9, 2B and those being built): MMMOCL slabs, Mumbai 1
  // card 5% off (10% on Sundays). Station-to-station fares from the operators' own
  // fare calculators where published.
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 3, fare: 10 }, { upTo: 12, fare: 20 }, { upTo: 18, fare: 30 }, { upTo: 24, fare: 40 },
      { upTo: 30, fare: 50 }, { upTo: 36, fare: 60 }, { upTo: 42, fare: 70 }, { upTo: 999, fare: 80 },
    ],
    cardDiscount: 0.05,
    pairs: OFFICIAL_FARES.mumbai.find((t) => t.operator === 'mmmocl'),
    operators: [
      {
        // Mumbai Metro One (MMOPL): ₹10–₹40; the store-value card is not discounted.
        name: 'MMOPL', lines: ['l1'],
        fares: { mode: 'distance', slabs: [{ upTo: 2, fare: 10 }, { upTo: 5, fare: 20 }, { upTo: 8, fare: 30 }, { upTo: 999, fare: 40 }], cardDiscount: 0, pairs: OFFICIAL_FARES.mumbai.find((t) => t.operator === 'mmopl') },
      },
      {
        // MMRC Line 3 (Aqua): its own distance slabs, ₹10–₹70, no card discount.
        name: 'MMRC', lines: ['l3'],
        fares: {
          mode: 'distance', cardDiscount: 0, pairs: OFFICIAL_FARES.mumbai.find((t) => t.operator === 'mmrc'),
          slabs: [{ upTo: 2, fare: 10 }, { upTo: 5, fare: 20 }, { upTo: 8, fare: 30 }, { upTo: 12, fare: 40 }, { upTo: 18, fare: 50 }, { upTo: 25, fare: 60 }, { upTo: 999, fare: 70 }],
        },
      },
      {
        // Navi Mumbai Line 1 (CIDCO), fares cut on 7 Sep 2024: ₹10 up to 4 km, ₹20 up to 8, ₹30 beyond.
        name: 'CIDCO', lines: ['nm1'],
        fares: { mode: 'distance', slabs: [{ upTo: 4, fare: 10 }, { upTo: 8, fare: 20 }, { upTo: 999, fare: 30 }], cardDiscount: 0 },
      },
    ],
  },
  geoFeatures: mumbaiWater,
  landmarks: [
    { icon: 'csmt', name: { en: 'Chhatrapati Shivaji Maharaj Terminus', mr: 'छत्रपती शिवाजी महाराज टर्मिनस', hi: 'छत्रपति शिवाजी महाराज टर्मिनस' }, geo: [18.9398, 72.8355] },
    { icon: 'gateway-of-india', name: { en: 'Gateway of India', mr: 'गेटवे ऑफ इंडिया', hi: 'गेटवे ऑफ़ इंडिया' }, geo: [18.922, 72.8347] },
    { icon: 'sea-link', name: { en: 'Bandra–Worli Sea Link', mr: 'वांद्रे–वरळी सागरी सेतू', hi: 'बांद्रा–वर्ली सी लिंक' }, geo: [19.038, 72.8172], span: [[19.0466, 72.8203], [19.0145, 72.8164]] },
  ],
  // North at top. Red (7/9) is the western N–S spine with 2A to its west;
  // L1 and L6 cross east–west at Andheri and Jogeshwari; Aqua (3) drops from
  // Aarey through the airport and BKC to Cuffe Parade; 2B runs Andheri →
  // BKC → EEH → Mandale; Green (4) climbs from Wadala via EEH and Kanjurmarg
  // to Thane and Gaimukh, with Line 5 branching east at Kapurbawdi. Monorail
  // hangs south-west from Chembur; Navi Mumbai Line 1 sits apart to the SE.
  layout: {
    grid: 24,
    nodes: {
      subhash_chandra_bose_stadium: [6, 9], kashigaon: [12, 9], dahisar_east: [12, 13],
      swami_samarth_nagar: [2, 26], lower_oshiwara: [5, 26], jogeshwari_east: [12, 26],
      aarey_jvlr: [17, 26], kanjurmarg: [26, 26], vikhroli_eeh: [28.5, 26],
      versova: [2, 31], andheri_west: [5, 31], gundavali: [12, 31], marol_naka: [17, 31],
      csmia_t2: [17, 33], ghatkopar: [23, 34],
      bandra_kurla_complex: [12, 40], eeh: [20, 40], mandale: [29, 40], cuffe_parade: [12, 63],
      chembur_monorail: [26, 42], bhakti_park: [20, 45], sant_gadge_maharaj_chowk: [14, 57],
      kapurbawdi: [26, 9], dhamankar_naka: [34, 6], gaimukh: [20, 2],
      cbd_belapur: [30, 51], pendhar: [40, 44],
      // Thane ring round Line 4 / Line 5
      thane_junction: [29, 15], new_thane: [24, 17.5], wagle_circle: [21, 13], neelkanth_terminal: [21, 10],
      dongripada: [23, 6], waghbil: [23, 3], waterfront: [25, 3], balkum_naka: [27, 8],
      // Line 12 down the east side to Taloja
      kalyan_apmc: [38, 8], amandoot: [38.5, 42],
    },
    runs: {
      'dahisar_east>lower_oshiwara': [[5, 13]],
      'andheri_west>bandra_kurla_complex': 'ortho',
      'chembur_monorail>bhakti_park': 'ortho',
    },
  },
};

export default mumbai;
