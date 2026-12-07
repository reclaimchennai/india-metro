import type { City, StationDef } from '../core/types';
import { geoSegments } from '../core/network';
import { delhiWater } from './delhi.water';
import { DELHI_TIMETABLE } from './delhi.timetable';
import { DELHI_GTFS_SCHEDULE, DELHI_RUN } from './delhi.gtfs';
import { delhiNames } from './delhi.names';
import { RRTS, RRTS_RUN, RRTS_STATIONS } from './delhi.rrts';
import { delhiTracks } from './delhi.tracks';
import { delhiRrtsTracks } from './delhi.rrts.tracks';
import { RRTS_FARES, RRTS_STYLE } from './namobharat';
import { DELHI_PAIRS, DELHI_PAIRS_SUNDAY } from './delhi.fares';
import { LINE1 as MEERUT, MEERUT_METRO, MEERUT_STATIONS, NB_STOPS as MEERUT_NB } from './meerut';
import { meerutTracks } from './meerut.tracks';

/**
 * Delhi Metro (DMRC), as of Oct 2026.
 * Pink is a full ring since 8 Mar 2026 (Majlis Park–Maujpur-Babarpur; Soorghat
 * not yet served) with the Shiv Vihar spur run separately. Magenta Phase 4:
 * Janakpuri West–Krishna Park Ext. (Jan 2025) and Deepali Chowk–Majlis Park
 * (Mar 2026) open; the gap is due Dec 2026 and Majlis Park–RK Ashram Marg 2027.
 * Under construction: Golden Line (Tughlakabad–Aerocity), Lajpat Nagar–Saket
 * G Block, Inderlok–Indraprastha. Not shown yet: Red extension to Narela/Kundli
 * (station names still provisional), Central Vista line. The Namo Bharat (Delhi–Meerut RRTS, NCRTC,
 * open end to end since 22 Feb 2026) is drawn as the NCR's regional railway, with its own fares; the
 * Meerut Metro on the same tracks has its own map. The NCR's other metros are part of the
 * network with their own operators and fares: Noida Metro's Aqua Line and Rapid Metro Gurugram.
 * Coordinates © OpenStreetMap contributors (ODbL); `geoApprox` marks estimates.
 * Fares: DMRC distance slabs (Airport Express has its own fares in reality).
 */

const S = (
  id: string, en: string, hi: string, lat: number, lon: number, lines: string[],
  extra: Partial<StationDef> = {},
): StationDef => ({ id, name: { en, hi }, geo: [lat, lon], lines, ...extra });

const RED = [
  'rithala', 'rohini_west', 'rohini_east', 'madhuban_chowk', 'kohat_enclave', 'netaji_subhash_place',
  'keshav_puram', 'kanhaiya_nagar', 'inderlok', 'shastri_nagar', 'pratap_nagar', 'pulbangash',
  'tis_hazari', 'kashmere_gate', 'shastri_park', 'seelampur', 'welcome', 'shahdara',
  'mansarovar_park', 'jhilmil', 'dilshad_garden', 'shaheed_nagar', 'raj_bagh',
  'major_mohit_sharma', 'shyam_park', 'mohan_nagar', 'arthala', 'hindon_river', 'shaheed_sthal',
];
const YELLOW = [
  'samaypur_badli', 'rohini_sector_18_19', 'haiderpur_badli_mor', 'jahangirpuri', 'adarsh_nagar',
  'azadpur', 'model_town', 'gtb_nagar', 'vishwavidyalaya', 'vidhan_sabha', 'civil_lines',
  'kashmere_gate', 'chandni_chowk', 'chawri_bazar', 'new_delhi', 'rajiv_chowk', 'patel_chowk',
  'central_secretariat', 'udyog_bhawan', 'lok_kalyan_marg', 'jor_bagh', 'ina', 'aiims',
  'green_park', 'hauz_khas', 'malviya_nagar', 'saket', 'qutab_minar', 'chhatarpur', 'sultanpur',
  'ghitorni', 'arjan_garh', 'guru_dronacharya', 'sikandarpur', 'mg_road', 'iffco_chowk',
  'millennium_city_centre',
];
const BLUE = [
  'dwarka_sector_21', 'dwarka_sector_8', 'dwarka_sector_9', 'dwarka_sector_10', 'dwarka_sector_11',
  'dwarka_sector_12', 'dwarka_sector_13', 'dwarka_sector_14', 'dwarka', 'dwarka_mor', 'nawada',
  'uttam_nagar_west', 'uttam_nagar_east', 'janakpuri_west', 'janakpuri_east', 'tilak_nagar',
  'subhash_nagar', 'tagore_garden', 'rajouri_garden', 'ramesh_nagar', 'moti_nagar', 'kirti_nagar',
  'shadipur', 'patel_nagar', 'rajendra_place', 'karol_bagh', 'jhandewalan', 'rk_ashram_marg',
  'rajiv_chowk', 'barakhamba_road', 'mandi_house', 'supreme_court', 'indraprastha', 'yamuna_bank',
  'akshardham', 'mayur_vihar_1', 'mayur_vihar_ext', 'new_ashok_nagar', 'noida_sector_15',
  'noida_sector_16', 'noida_sector_18', 'botanical_garden', 'golf_course', 'noida_city_centre',
  'noida_sector_34', 'noida_sector_52', 'noida_sector_61', 'noida_sector_59', 'noida_sector_62',
  'noida_electronic_city',
];
const BLUE_BRANCH = [
  'yamuna_bank', 'laxmi_nagar', 'nirman_vihar', 'preet_vihar', 'karkarduma', 'anand_vihar',
  'kaushambi', 'vaishali',
];
const GREEN = [
  'inderlok', 'ashok_park_main', 'punjabi_bagh_west', 'shivaji_park', 'madipur', 'paschim_vihar_east',
  'paschim_vihar_west', 'peera_garhi', 'udyog_nagar', 'maharaja_surajmal_stadium', 'nangloi',
  'nangloi_railway_station', 'rajdhani_park', 'mundka', 'mundka_industrial_area', 'ghevra',
  'tikri_kalan', 'tikri_border', 'pandit_shree_ram_sharma', 'bahadurgarh_city',
  'brigadier_hoshiyar_singh',
];
const GREEN_BRANCH = [
  'kirti_nagar', 'satguru_ram_singh_marg', 'ashok_park_main',
];
const VIOLET = [
  'kashmere_gate', 'lal_qila', 'jama_masjid', 'delhi_gate', 'ito', 'mandi_house', 'janpath',
  'central_secretariat', 'khan_market', 'jln_stadium', 'jangpura', 'lajpat_nagar', 'moolchand',
  'kailash_colony', 'nehru_place', 'kalkaji_mandir', 'govind_puri', 'harkesh_nagar_okhla',
  'jasola_apollo', 'sarita_vihar', 'mohan_estate', 'tughlakabad_station', 'badarpur_border',
  'sarai', 'nhpc_chowk', 'mewala_maharajpur', 'sector_28_faridabad', 'badkal_mor', 'old_faridabad',
  'neelam_chowk_ajronda', 'bata_chowk', 'escorts_mujesar', 'sant_surdas_sihi', 'raja_nahar_singh',
];
const PINK = [
  'majlis_park', 'azadpur', 'shalimar_bagh', 'netaji_subhash_place', 'shakurpur',
  'punjabi_bagh_west', 'esi_basai_darapur', 'rajouri_garden', 'mayapuri', 'naraina_vihar',
  'delhi_cantt', 'dhaula_kuan', 'moti_bagh', 'bhikaji_cama_place', 'sarojini_nagar', 'ina',
  'south_extension', 'lajpat_nagar', 'vinobapuri', 'ashram', 'sarai_kale_khan', 'mayur_vihar_1',
  'mayur_vihar_pocket_1', 'trilokpuri', 'east_vinod_nagar', 'mandawali', 'ip_extension',
  'anand_vihar', 'karkarduma', 'karkarduma_court', 'krishna_nagar', 'east_azad_nagar', 'welcome',
  'jaffrabad', 'maujpur_babarpur', 'yamuna_vihar', 'bhajanpura', 'khajuri_khas', 'sonia_vihar',
  'soorghat', 'jagatpur', 'jharoda_majra', 'burari', 'majlis_park',
];
const PINK_BRANCH = [
  'maujpur_babarpur', 'gokulpuri', 'johri_enclave', 'shiv_vihar',
];
const MAGENTA = [
  'botanical_garden', 'okhla_bird_sanctuary', 'kalindi_kunj', 'jasola_vihar_shaheen_bagh',
  'okhla_vihar', 'jamia_millia_islamia', 'sukhdev_vihar', 'okhla_nsic', 'kalkaji_mandir',
  'nehru_enclave', 'greater_kailash', 'chirag_delhi', 'panchsheel_park', 'hauz_khas', 'iit_delhi',
  'rk_puram', 'munirka', 'vasant_vihar', 'shankar_vihar', 'terminal_1_igi_airport',
  'sadar_bazaar_cantonment', 'palam', 'dashrath_puri', 'dabri_mor', 'janakpuri_west',
  'krishna_park_extension', 'keshopur', 'paschim_vihar', 'peera_garhi', 'mangolpuri',
  'mangolpur_kalan', 'pushpanjali', 'deepali_chowk', 'madhuban_chowk', 'uttari_pitampura',
  'haiderpur_village', 'haiderpur_badli_mor', 'bhalaswa', 'majlis_park', 'azadpur', 'ashok_vihar',
  'derawal_nagar', 'ghanta_ghar', 'pulbangash', 'sadar_bazar', 'nabi_karim', 'rk_ashram_marg',
];
const GREY = [
  'dwarka', 'nangli', 'najafgarh', 'dhansa_bus_stand',
];
const AIRPORT = [
  'new_delhi', 'shivaji_stadium', 'dhaula_kuan', 'delhi_aerocity', 'igi_airport',
  'dwarka_sector_21', 'yashobhoomi_dwarka_sector_25',
];
const GOLDEN = [
  'tughlakabad_station', 'tughlakabad_railway_colony', 'anandmayee_marg', 'sangam_vihar',
  'khanpur', 'ambedkar_nagar', 'saket_g_block', 'neb_sarai', 'ignou', 'chhatarpur_mandir',
  'chhatarpur', 'kishangarh', 'vasant_kunj', 'mahipalpur', 'delhi_aerocity',
];
const L11 = [
  'lajpat_nagar', 'andrews_ganj', 'gk_1', 'chirag_delhi', 'pushpa_bhawan', 'saket_district_centre',
  'pushp_vihar', 'saket_g_block',
];
const II = [
  'inderlok', 'daya_basti', 'sarai_rohilla', 'ajmal_khan_park', 'nabi_karim', 'new_delhi',
  'lnjp_hospital', 'delhi_gate', 'delhi_sachivalaya', 'indraprastha',
];

// Noida Metro (NMRC) Aqua Line: its Sector 51 station is a skywalk from DMRC's Noida Sector 52,
// drawn as one interchange (as Park Town is with Chennai Central).
const AQUA = [
  'noida_sector_52', 'noida_sector_50', 'noida_sector_76', 'noida_sector_101', 'noida_sector_81', 'nsez',
  'noida_sector_83', 'noida_sector_137', 'noida_sector_142', 'noida_sector_143', 'noida_sector_144',
  'noida_sector_145', 'noida_sector_146', 'noida_sector_147', 'noida_sector_148', 'knowledge_park_2',
  'pari_chowk', 'alpha_1', 'delta_1', 'gnida_office', 'depot_greater_noida',
];
// Rapid Metro Gurugram: south to Sector 55–56, and a one-way loop through Cyber City (Sikanderpur
// → DLF Phase 2 → Belvedere Towers → Cyber City → Moulsari Avenue → Phase 3 → DLF Phase 2), drawn
// as the line to DLF Phase 2 and the loop's two one-way pieces.
const RAPID = [
  'sector_55_56', 'sector_54_chowk', 'sector_53_54', 'sector_42_43', 'dlf_phase_1', 'sikandarpur', 'dlf_phase_2',
];
// the loop, one way: DLF Phase 2 → Belvedere Towers → Cyber City → Moulsari Avenue → Phase 3 → DLF Phase 2
const RAPID_LOOP = ['dlf_phase_2', 'belvedere_towers', 'cyber_city', 'moulsari_avenue', 'phase_3'];
const RAPID_BACK = ['phase_3', 'dlf_phase_2'];

const stations: StationDef[] = [
  S('rithala', 'Rithala', 'रिठाला', 28.72081, 77.10718, ['red']),
  S('rohini_west', 'Dr. Baba Saheb Ambedkar Hospital', 'डॉ. बाबा साहेब आंबेडकर अस्पताल', 28.71496, 77.11539, ['red'], { alias: ['Rohini West'] }),
  // lineGeo (here and below): where one line's own station stands apart from the point the map draws, from that
  // line's station or stop node in OpenStreetMap (scripts/osm_tracks.py finds each line's track from there).
  // Rohini East is Rohini since May 2026 (The New Indian Express, 28 May 2026); the id stays.
  S('rohini_east', 'Rohini', 'रोहिणी', 28.70758, 77.126, ['red'], { alias: ['Rohini East'] }),
  S('kohat_enclave', 'Kohat Enclave', 'कोहाट एन्क्लेव', 28.69804, 77.14054, ['red']),
  S('netaji_subhash_place', 'Netaji Subhash Place', 'नेताजी सुभाष प्लेस', 28.69538, 77.15337, ['red', 'pink']),
  S('keshav_puram', 'Keshav Puram', 'केशव पुरम', 28.68893, 77.16168, ['red']),
  S('kanhaiya_nagar', 'Kanhaiya Nagar', 'कन्हैया नगर', 28.68241, 77.16478, ['red']),
  S('inderlok', 'Inderlok', 'इंदरलोक', 28.67273, 77.17034, ['red', 'green', 'ii']),
  S('shastri_nagar', 'Shastri Nagar', 'शास्त्री नगर', 28.67009, 77.18186, ['red']),
  S('pratap_nagar', 'Pratap Nagar', 'प्रताप नगर', 28.66672, 77.1989, ['red']),
  S('pulbangash', 'Pulbangash', 'पुलबंगश', 28.66669, 77.20787, ['red', 'magenta']),
  S('tis_hazari', 'Tis Hazari', 'तीस हज़ारी', 28.66716, 77.21663, ['red']),
  S('kashmere_gate', 'Kashmere Gate', 'कश्मीरी गेट', 28.66806, 77.22815, ['red', 'yellow', 'violet'], { connects: ['bus'] }),
  S('shastri_park', 'Shastri Park', 'शास्त्री पार्क', 28.66843, 77.25053, ['red']),
  S('seelampur', 'Seelampur', 'सीलमपुर', 28.66982, 77.26681, ['red']),
  S('welcome', 'Welcome', 'वेलकम', 28.6721, 77.27744, ['red', 'pink']),
  S('shahdara', 'Shahdara', 'शाहदरा', 28.67343, 77.28989, ['red'], { connects: ['train'] }),
  S('mansarovar_park', 'Mansarovar Park', 'मानसरोवर पार्क', 28.67538, 77.30087, ['red']),
  S('jhilmil', 'Jhilmil', 'झिलमिल', 28.67572, 77.31239, ['red']),
  S('dilshad_garden', 'Dilshad Garden', 'दिलशाद गार्डन', 28.67587, 77.32145, ['red']),
  S('shaheed_nagar', 'Shaheed Nagar', 'शहीद नगर', 28.67666, 77.33392, ['red']),
  S('raj_bagh', 'Raj Bagh', 'राज बाग़', 28.67709, 77.34683, ['red']),
  S('major_mohit_sharma', 'Major Mohit Sharma Rajendra Nagar', 'मेजर मोहित शर्मा राजेंद्र नगर', 28.67761, 77.35814, ['red'], { alias: ['Major Mohit Sharma'] }),
  S('shyam_park', 'Shyam Park', 'श्याम पार्क', 28.67823, 77.37065, ['red']),
  S('mohan_nagar', 'Mohan Nagar', 'मोहन नगर', 28.67854, 77.384, ['red']),
  S('arthala', 'Arthala', 'अर्थला', 28.677, 77.39189, ['red']),
  S('hindon_river', 'Hindon River', 'हिंडन रिवर', 28.67343, 77.40654, ['red']),
  S('shaheed_sthal', 'Shaheed Sthal', 'शहीद स्थल', 28.67064, 77.41547, ['red', 'rrts'], { connects: ['train'], alias: ['Ghaziabad', 'New Bus Adda'], lineGeo: { rrts: [28.67255, 77.41373] }, lineName: { rrts: { en: 'Ghaziabad', hi: 'गाज़ियाबाद' } } }),
  S('samaypur_badli', 'Samaypur Badli', 'समयपुर बादली', 28.74464, 77.13827, ['yellow']),
  S('rohini_sector_18_19', 'Rohini Sector 18–19', 'रोहिणी सेक्टर 18–19', 28.73838, 77.13985, ['yellow']),
  S('haiderpur_badli_mor', 'Haiderpur Badli Mor', 'हैदरपुर बादली मोड़', 28.72994, 77.1491, ['yellow', 'magenta']),
  S('jahangirpuri', 'Jahangirpuri', 'जहांगीरपुरी', 28.72597, 77.16266, ['yellow']),
  S('adarsh_nagar', 'Adarsh Nagar', 'आदर्श नगर', 28.71658, 77.17042, ['yellow']),
  S('azadpur', 'Azadpur', 'आज़ादपुर', 28.70646, 77.18066, ['yellow', 'pink', 'magenta']),
  S('model_town', 'Model Town', 'मॉडल टाउन', 28.70271, 77.19399, ['yellow']),
  S('gtb_nagar', 'Guru Teg Bahadur Nagar', 'जीटीबी नगर', 28.69813, 77.2064, ['yellow'], { alias: ['GTB Nagar'] }),
  S('vishwavidyalaya', 'Vishwavidyalaya', 'विश्वविद्यालय', 28.69508, 77.21475, ['yellow']),
  S('vidhan_sabha', 'Vidhan Sabha', 'विधान सभा', 28.68632, 77.22173, ['yellow']),
  S('civil_lines', 'Civil Lines', 'सिविल लाइंस', 28.67685, 77.22503, ['yellow']),
  S('chandni_chowk', 'Chandni Chowk', 'चांदनी चौक', 28.65842, 77.23034, ['yellow'], { connects: ['train'] }),
  S('chawri_bazar', 'Chawri Bazar', 'चावड़ी बाज़ार', 28.64926, 77.22652, ['yellow']),
  S('new_delhi', 'New Delhi', 'नई दिल्ली', 28.64341, 77.22418, ['yellow', 'airport', 'ii'], { connects: ['train'] }),
  S('rajiv_chowk', 'Rajiv Chowk', 'राजीव चौक', 28.63274, 77.21951, ['yellow', 'blue']),
  S('patel_chowk', 'Patel Chowk', 'पटेल चौक', 28.62297, 77.21403, ['yellow']),
  S('central_secretariat', 'Central Secretariat', 'केंद्रीय सचिवालय', 28.61588, 77.21228, ['yellow', 'violet']),
  S('udyog_bhawan', 'Seva Teerth', 'सेवा तीर्थ', 28.60951, 77.2118, ['yellow'], { alias: ['Udyog Bhawan'] }),
  S('lok_kalyan_marg', 'Lok Kalyan Marg', 'लोक कल्याण मार्ग', 28.59735, 77.2111, ['yellow']),
  S('jor_bagh', 'Jor Bagh', 'जोर बाग़', 28.58651, 77.21253, ['yellow']),
  S('ina', 'Dilli Haat–INA', 'दिल्ली हाट–आईएनए', 28.57391, 77.20844, ['yellow', 'pink'], { alias: ['INA'] }),
  S('aiims', 'AIIMS', 'एम्स', 28.56686, 77.20781, ['yellow']),
  S('green_park', 'Green Park', 'ग्रीन पार्क', 28.55801, 77.20679, ['yellow']),
  S('hauz_khas', 'Hauz Khas', 'हौज़ ख़ास', 28.54381, 77.20588, ['yellow', 'magenta']),
  S('malviya_nagar', 'Malviya Nagar', 'मालवीय नगर', 28.52907, 77.20482, ['yellow']),
  S('saket', 'Saket', 'साकेत', 28.52078, 77.20263, ['yellow']),
  S('qutab_minar', 'Qutab Minar', 'क़ुतुब मीनार', 28.51295, 77.18645, ['yellow']),
  S('chhatarpur', 'Chhatarpur', 'छतरपुर', 28.50672, 77.175, ['yellow', 'golden']),
  S('sultanpur', 'Sultanpur', 'सुल्तानपुर', 28.49912, 77.16137, ['yellow']),
  S('ghitorni', 'Ghitorni', 'घिटोरनी', 28.49375, 77.14919, ['yellow']),
  S('arjan_garh', 'Arjan Garh', 'अर्जन गढ़', 28.48074, 77.12576, ['yellow']),
  S('guru_dronacharya', 'Guru Dronacharya', 'गुरु द्रोणाचार्य', 28.48202, 77.10227, ['yellow']),
  S('sikandarpur', 'Sikandarpur', 'सिकंदरपुर', 28.48127, 77.093, ['yellow', 'rapid'], { alias: ['Sikanderpur'] }),
  S('mg_road', 'MG Road', 'एमजी रोड', 28.47955, 77.07989, ['yellow']),
  S('iffco_chowk', 'IFFCO Chowk', 'इफ्को चौक', 28.47233, 77.07242, ['yellow']),
  S('millennium_city_centre', 'Millennium City Centre', 'मिलेनियम सिटी सेंटर', 28.45934, 77.07266, ['yellow']),
  S('dwarka_sector_21', 'Dwarka Sector 21', 'द्वारका सेक्टर 21', 28.55192, 77.05856, ['blue', 'airport']),
  S('dwarka_sector_8', 'Dwarka Sector 8', 'द्वारका सेक्टर 8', 28.56561, 77.06704, ['blue']),
  S('dwarka_sector_9', 'Dwarka Sector 9', 'द्वारका सेक्टर 9', 28.57427, 77.06533, ['blue']),
  S('dwarka_sector_10', 'Dwarka Sector 10', 'द्वारका सेक्टर 10', 28.58106, 77.0575, ['blue']),
  S('dwarka_sector_11', 'Dwarka Sector 11', 'द्वारका सेक्टर 11', 28.58644, 77.04944, ['blue']),
  S('dwarka_sector_12', 'Dwarka Sector 12', 'द्वारका सेक्टर 12', 28.59224, 77.04073, ['blue']),
  S('dwarka_sector_13', 'Dwarka Sector 13', 'द्वारका सेक्टर 13', 28.59701, 77.03354, ['blue']),
  S('dwarka_sector_14', 'Dwarka Sector 14', 'द्वारका सेक्टर 14', 28.60222, 77.02598, ['blue']),
  S('dwarka', 'Dwarka–Kakrola', 'द्वारका–ककरोला', 28.61541, 77.0226, ['blue', 'grey'], { alias: ['Dwarka'] }),
  S('dwarka_mor', 'Dwarka Mor', 'द्वारका मोड़', 28.61931, 77.03328, ['blue']),
  S('nawada', 'Nawada', 'नवादा', 28.62028, 77.04508, ['blue']),
  S('uttam_nagar_west', 'Uttam Nagar West', 'उत्तम नगर पश्चिम', 28.62176, 77.05571, ['blue']),
  S('uttam_nagar_east', 'Uttam Nagar East', 'उत्तम नगर पूर्व', 28.62485, 77.06529, ['blue']),
  S('janakpuri_west', 'Janakpuri West', 'जनकपुरी पश्चिम', 28.62927, 77.07802, ['blue', 'magenta']),
  S('janakpuri_east', 'Janakpuri East', 'जनकपुरी पूर्व', 28.63302, 77.08676, ['blue']),
  S('tilak_nagar', 'Tilak Nagar', 'तिलक नगर', 28.63655, 77.0965, ['blue']),
  S('subhash_nagar', 'Subhash Nagar', 'सुभाष नगर', 28.64046, 77.10518, ['blue']),
  S('tagore_garden', 'Tagore Garden', 'टैगोर गार्डन', 28.64373, 77.11282, ['blue']),
  S('rajouri_garden', 'Rajouri Garden', 'राजौरी गार्डन', 28.65012, 77.12349, ['blue', 'pink']),
  S('ramesh_nagar', 'Ramesh Nagar', 'रमेश नगर', 28.65274, 77.13165, ['blue']),
  S('moti_nagar', 'Moti Nagar', 'मोती नगर', 28.65786, 77.14243, ['blue']),
  S('kirti_nagar', 'Kirti Nagar', 'कीर्ति नगर', 28.65422, 77.15056, ['blue', 'green_branch'], { connects: ['train'] }),
  S('shadipur', 'Shadipur', 'शादीपुर', 28.65158, 77.15826, ['blue']),
  S('patel_nagar', 'Patel Nagar', 'पटेल नगर', 28.64501, 77.16928, ['blue']),
  S('rajendra_place', 'Rajendra Place', 'राजेंद्र प्लेस', 28.6425, 77.17828, ['blue']),
  S('karol_bagh', 'Karol Bagh', 'करोल बाग़', 28.64401, 77.18852, ['blue']),
  S('jhandewalan', 'Jhandewalan', 'झंडेवालान', 28.64432, 77.19992, ['blue']),
  S('rk_ashram_marg', 'Ramakrishna Ashram Marg', 'आरके आश्रम मार्ग', 28.63958, 77.20795, ['blue', 'magenta'], { alias: ['RK Ashram Marg'] }),
  S('barakhamba_road', 'Barakhamba Road', 'बाराखंभा रोड', 28.62977, 77.225, ['blue']),
  S('mandi_house', 'Mandi House', 'मंडी हाउस', 28.62556, 77.23419, ['blue', 'violet']),
  S('supreme_court', 'Supreme Court', 'सुप्रीम कोर्ट', 28.62348, 77.24253, ['blue']),
  S('indraprastha', 'Indraprastha', 'इंद्रप्रस्थ', 28.61905, 77.24953, ['blue', 'ii'], { lineGeo: { blue: [28.6206, 77.24955] } }),
  S('yamuna_bank', 'Yamuna Bank', 'यमुना बैंक', 28.62331, 77.26801, ['blue', 'blue_branch']),
  S('akshardham', 'Akshardham', 'अक्षरधाम', 28.61793, 77.27942, ['blue']),
  S('mayur_vihar_1', 'Mayur Vihar–I', 'मयूर विहार–I', 28.60385, 77.29024, ['blue', 'pink']),
  S('mayur_vihar_ext', 'Mayur Vihar Ext.', 'मयूर विहार विस्तार', 28.59419, 77.29462, ['blue']),
  S('new_ashok_nagar', 'New Ashok Nagar', 'न्यू अशोक नगर', 28.58909, 77.30151, ['blue', 'rrts'], { connects: ['train'], lineGeo: { rrts: [28.59132, 77.30252] } }),
  S('noida_sector_15', 'Noida Sector 15', 'नोएडा सेक्टर 15', 28.58488, 77.31161, ['blue']),
  S('noida_sector_16', 'Noida Sector 16', 'नोएडा सेक्टर 16', 28.57808, 77.31778, ['blue']),
  S('noida_sector_18', 'Noida Sector 18', 'नोएडा सेक्टर 18', 28.57076, 77.32608, ['blue']),
  S('botanical_garden', 'Botanical Garden', 'बोटैनिकल गार्डन', 28.56392, 77.33412, ['blue', 'magenta']),
  S('golf_course', 'Golf Course', 'गोल्फ़ कोर्स', 28.56738, 77.34632, ['blue']),
  S('noida_city_centre', 'Noida City Centre', 'नोएडा सिटी सेंटर', 28.57473, 77.35616, ['blue']),
  S('noida_sector_34', 'Noida Sector 34', 'नोएडा सेक्टर 34', 28.58025, 77.36349, ['blue']),
  S('noida_sector_52', 'Noida Sector 52', 'नोएडा सेक्टर 52', 28.58687, 77.37302, ['blue', 'aqua'], { alias: ['Noida Sector 51'], lineGeo: { aqua: [28.58572, 77.37526] }, lineName: { aqua: { en: 'Noida Sector 51', hi: 'नोएडा सेक्टर 51' } } }),
  S('noida_sector_61', 'Noida Sector 61', 'नोएडा सेक्टर 61', 28.59758, 77.37237, ['blue']),
  S('noida_sector_59', 'Noida Sector 59', 'नोएडा सेक्टर 59', 28.60653, 77.37268, ['blue']),
  S('noida_sector_62', 'Noida Sector 62', 'नोएडा सेक्टर 62', 28.61699, 77.37359, ['blue']),
  S('noida_electronic_city', 'Noida Electronic City', 'नोएडा इलेक्ट्रॉनिक सिटी', 28.62826, 77.375, ['blue']),
  S('laxmi_nagar', 'Laxmi Nagar', 'लक्ष्मी नगर', 28.6306, 77.27752, ['blue_branch']),
  S('nirman_vihar', 'Nirman Vihar', 'निर्माण विहार', 28.63646, 77.28681, ['blue_branch']),
  S('preet_vihar', 'Preet Vihar', 'प्रीत विहार', 28.64142, 77.29528, ['blue_branch']),
  S('karkarduma', 'Karkarduma', 'कड़कड़डूमा', 28.64883, 77.30579, ['blue_branch', 'pink']),
  S('anand_vihar', 'Anand Vihar', 'आनंद विहार', 28.64672, 77.3157, ['blue_branch', 'pink', 'rrts'], { connects: ['train', 'bus'] }),
  S('kaushambi', 'Kaushambi', 'कौशांबी', 28.64529, 77.32434, ['blue_branch']),
  S('vaishali', 'Vaishali', 'वैशाली', 28.64967, 77.33957, ['blue_branch']),
  S('ashok_park_main', 'Ashok Park Main', 'अशोक पार्क मेन', 28.6716, 77.15529, ['green', 'green_branch']),
  S('shivaji_park', 'Shivaji Park', 'शिवाजी पार्क', 28.67503, 77.13047, ['green']),
  S('madipur', 'Madipur', 'मादीपुर', 28.67648, 77.11936, ['green']),
  S('paschim_vihar_east', 'Paschim Vihar East', 'पश्चिम विहार पूर्व', 28.67736, 77.11228, ['green']),
  S('paschim_vihar_west', 'Paschim Vihar West', 'पश्चिम विहार पश्चिम', 28.6786, 77.10222, ['green']),
  S('peera_garhi', 'Peera Garhi', 'पीरा गढ़ी', 28.67981, 77.09268, ['green', 'magenta']),
  S('udyog_nagar', 'Udyog Nagar', 'उद्योग नगर', 28.6811, 77.08085, ['green']),
  S('maharaja_surajmal_stadium', 'Maharaja Surajmal Stadium', 'महाराजा सूरजमल स्टेडियम', 28.68188, 77.074, ['green']),
  S('nangloi', 'Nangloi', 'नांगलोई', 28.6824, 77.06473, ['green']),
  S('nangloi_railway_station', 'Nangloi Railway Stn.', 'नांगलोई रेलवे स्टेशन', 28.6822, 77.05625, ['green']),
  S('rajdhani_park', 'Rajdhani Park', 'राजधानी पार्क', 28.68231, 77.04394, ['green']),
  S('mundka', 'Mundka', 'मुंडका', 28.68243, 77.03057, ['green']),
  S('mundka_industrial_area', 'Mundka Industrial Area', 'मुंडका औद्योगिक क्षेत्र', 28.68337, 77.01715, ['green']),
  S('ghevra', 'Ghevra', 'घेवरा', 28.68524, 76.99616, ['green']),
  S('tikri_kalan', 'Tikri Kalan', 'टीकरी कलां', 28.68688, 76.97721, ['green']),
  S('tikri_border', 'Tikri Border', 'टीकरी बॉर्डर', 28.68803, 76.96408, ['green']),
  S('pandit_shree_ram_sharma', 'Pandit Shree Ram Sharma', 'पंडित श्री राम शर्मा', 28.68928, 76.9512, ['green']),
  S('bahadurgarh_city', 'Bahadurgarh City', 'बहादुरगढ़ सिटी', 28.69078, 76.93548, ['green']),
  S('brigadier_hoshiyar_singh', 'Brigadier Hoshiyar Singh', 'ब्रिगेडियर होशियार सिंह', 28.69746, 76.9192, ['green']),
  S('satguru_ram_singh_marg', 'Satguru Ram Singh Marg', 'सतगुरु राम सिंह मार्ग', 28.66205, 77.1577, ['green_branch']),
  S('lal_qila', 'Lal Qila', 'लाल क़िला', 28.65748, 77.23666, ['violet']),
  S('jama_masjid', 'Jama Masjid', 'जामा मस्जिद', 28.65001, 77.23768, ['violet']),
  S('delhi_gate', 'Delhi Gate', 'दिल्ली गेट', 28.63956, 77.24176, ['violet', 'ii']),
  S('ito', 'ITO', 'आईटीओ', 28.62819, 77.24104, ['violet']),
  S('janpath', 'Janpath', 'जनपथ', 28.62405, 77.21926, ['violet']),
  S('khan_market', 'Khan Market', 'ख़ान मार्केट', 28.60224, 77.22913, ['violet']),
  S('jln_stadium', 'JLN Stadium', 'जेएलएन स्टेडियम', 28.58823, 77.23378, ['violet']),
  S('jangpura', 'Jangpura', 'जंगपुरा', 28.58304, 77.23932, ['violet', 'rrts']),
  S('lajpat_nagar', 'Lajpat Nagar', 'लाजपत नगर', 28.57026, 77.23703, ['violet', 'pink', 'l11']),
  S('moolchand', 'Moolchand', 'मूलचंद', 28.5644, 77.23426, ['violet']),
  S('kailash_colony', 'Kailash Colony', 'कैलाश कॉलोनी', 28.55533, 77.24196, ['violet']),
  S('nehru_place', 'Nehru Place', 'नेहरू प्लेस', 28.55142, 77.25174, ['violet'], { connects: ['bus'] }),
  S('kalkaji_mandir', 'Kalkaji Mandir', 'कालकाजी मंदिर', 28.54992, 77.25802, ['violet', 'magenta']),
  S('govind_puri', 'Govind Puri', 'गोविंद पुरी', 28.54455, 77.26428, ['violet']),
  S('harkesh_nagar_okhla', 'Harkesh Nagar Okhla', 'हरकेश नगर ओखला', 28.54293, 77.27504, ['violet']),
  S('jasola_apollo', 'Jasola Apollo', 'जसोला अपोलो', 28.53818, 77.28327, ['violet']),
  S('sarita_vihar', 'Sarita Vihar', 'सरिता विहार', 28.52864, 77.28835, ['violet']),
  S('mohan_estate', 'Mohan Estate', 'मोहन एस्टेट', 28.51958, 77.2946, ['violet']),
  S('tughlakabad_station', 'Tughlakabad', 'तुग़लकाबाद', 28.50244, 77.29931, ['violet', 'golden']),
  S('badarpur_border', 'Badarpur Border', 'बदरपुर बॉर्डर', 28.49326, 77.30303, ['violet']),
  S('sarai', 'Sarai', 'सराय', 28.47808, 77.30483, ['violet']),
  S('nhpc_chowk', 'NHPC Chowk', 'एनएचपीसी चौक', 28.4625, 77.307, ['violet'], { geoApprox: true }),
  S('mewala_maharajpur', 'Mewala Maharajpur', 'मेवला महाराजपुर', 28.44848, 77.30829, ['violet']),
  S('sector_28_faridabad', 'Sector 28', 'सेक्टर 28', 28.43821, 77.30906, ['violet']),
  S('badkal_mor', 'Badkal Mor', 'बड़कल मोड़', 28.42271, 77.31035, ['violet']),
  S('old_faridabad', 'Old Faridabad', 'ओल्ड फ़रीदाबाद', 28.41083, 77.31141, ['violet']),
  S('neelam_chowk_ajronda', 'Neelam Chowk Ajronda', 'नीलम चौक अजरौंदा', 28.39766, 77.31236, ['violet']),
  S('bata_chowk', 'Bata Chowk', 'बाटा चौक', 28.38595, 77.31344, ['violet']),
  S('escorts_mujesar', 'Escorts Mujesar', 'एस्कॉर्ट्स मुजेसर', 28.3701, 77.31492, ['violet']),
  S('sant_surdas_sihi', 'Sant Surdas–Sihi', 'संत सूरदास–सीही', 28.35469, 77.31625, ['violet']),
  S('raja_nahar_singh', 'Raja Nahar Singh', 'राजा नाहर सिंह', 28.34, 77.31645, ['violet']),
  S('majlis_park', 'Majlis Park', 'मजलिस पार्क', 28.7244, 77.18184, ['pink', 'magenta']),
  S('shalimar_bagh', 'Shalimar Bagh', 'शालीमार बाग़', 28.70209, 77.16518, ['pink']),
  S('shakurpur', 'Shakurpur', 'शकूरपुर', 28.68577, 77.14961, ['pink']),
  // Pink's Punjabi Bagh West and Green's Punjabi Bagh: one interchange, joined by a skywalk
  S('punjabi_bagh_west', 'Punjabi Bagh West', 'पंजाबी बाग़ पश्चिम', 28.67277, 77.1392, ['pink', 'green'], { alias: ['Punjabi Bagh'], lineGeo: { green: [28.67404, 77.14057] } }),
  S('esi_basai_darapur', 'ESI–Basai Darapur', 'ईएसआई–बसई दारापुर', 28.65807, 77.12727, ['pink']),
  S('mayapuri', 'Mayapuri', 'मायापुरी', 28.63718, 77.12973, ['pink']),
  S('naraina_vihar', 'Naraina Vihar', 'नारायणा विहार', 28.62439, 77.13644, ['pink']),
  S('delhi_cantt', 'Delhi Cantt', 'दिल्ली कैंट', 28.60862, 77.14042, ['pink']),
  S('moti_bagh', 'Sir M. Vishweshwaraiah Moti Bagh', 'मोती बाग़', 28.57853, 77.17574, ['pink']),
  S('bhikaji_cama_place', 'Bhikaji Cama Place', 'भीकाजी कामा प्लेस', 28.57026, 77.18787, ['pink']),
  S('sarojini_nagar', 'Sarojini Nagar', 'सरोजिनी नगर', 28.57582, 77.19808, ['pink']),
  S('south_extension', 'South Extension', 'साउथ एक्सटेंशन', 28.56857, 77.22057, ['pink']),
  S('vinobapuri', 'Vinobapuri', 'विनोबापुरी', 28.56587, 77.2493, ['pink']),
  S('ashram', 'Ashram', 'आश्रम', 28.57242, 77.2586, ['pink']),
  S('sarai_kale_khan', 'Sarai Kale Khan–Nizamuddin', 'सराय काले ख़ाँ–निज़ामुद्दीन', 28.58875, 77.25725, ['pink', 'rrts'], { connects: ['train', 'bus'], alias: ['Sarai Kale Khan'] }),
  S('mayur_vihar_pocket_1', 'Shri Ram Mandir Mayur Vihar', 'श्री राम मंदिर मयूर विहार', 28.60586, 77.2987, ['pink'], { alias: ['Mayur Vihar Pocket 1'] }),
  S('trilokpuri', 'Trilokpuri Sanjay Lake', 'त्रिलोकपुरी संजय झील', 28.61345, 77.30885, ['pink']),
  S('east_vinod_nagar', 'East Vinod Nagar–Mayur Vihar-II', 'ईस्ट विनोद नगर–मयूर विहार-II', 28.62004, 77.30541, ['pink'], { alias: ['East Vinod Nagar'] }),
  S('mandawali', 'Mandawali–West Vinod Nagar', 'मंडावली–वेस्ट विनोद नगर', 28.62498, 77.30445, ['pink'], { alias: ['Mandawali West Vinod Nagar'] }),
  S('ip_extension', 'IP Extension', 'आईपी एक्सटेंशन', 28.6319, 77.31072, ['pink']),
  S('karkarduma_court', 'Karkarduma Court', 'कड़कड़डूमा कोर्ट', 28.6536, 77.29579, ['pink']),
  S('krishna_nagar', 'Krishna Nagar', 'कृष्णा नगर', 28.65781, 77.29012, ['pink']),
  S('east_azad_nagar', 'East Azad Nagar', 'ईस्ट आज़ाद नगर', 28.66468, 77.28484, ['pink']),
  S('jaffrabad', 'Jafrabad', 'जाफ़राबाद', 28.68268, 77.27481, ['pink'], { alias: ['Jaffrabad'] }),
  S('maujpur_babarpur', 'Maujpur–Babarpur', 'मौजपुर–बाबरपुर', 28.69208, 77.2797, ['pink', 'pink_branch']),
  S('yamuna_vihar', 'Yamuna Vihar', 'यमुना विहार', 28.70238, 77.27731, ['pink']),
  S('bhajanpura', 'Bhajanpura', 'भजनपुरा', 28.7036, 77.26265, ['pink']),
  S('khajuri_khas', 'Khajuri Khas', 'खजूरी खास', 28.70526, 77.2545, ['pink']),
  S('sonia_vihar', 'Nanaksar–Sonia Vihar', 'नानकसर–सोनिया विहार', 28.70872, 77.24251, ['pink']),
  S('soorghat', 'Soorghat', 'सूरघाट', 28.71022, 77.22745, ['pink']),
  S('jagatpur', 'Jagatpur–Wazirabad', 'जगतपुर–वज़ीराबाद', 28.72112, 77.224, ['pink']),
  S('jharoda_majra', 'Jharoda Majra', 'झड़ौदा माजरा', 28.72496, 77.21371, ['pink']),
  S('burari', 'Burari', 'बुराड़ी', 28.72983, 77.19957, ['pink']),
  S('gokulpuri', 'Gokulpuri', 'गोकुलपुरी', 28.70248, 77.28613, ['pink_branch']),
  S('johri_enclave', 'Johri Enclave', 'जौहरी एन्क्लेव', 28.71288, 77.29013, ['pink_branch']),
  S('shiv_vihar', 'Shiv Vihar', 'शिव विहार', 28.72138, 77.28946, ['pink_branch']),
  S('okhla_bird_sanctuary', 'Okhla Bird Sanctuary', 'ओखला पक्षी विहार', 28.55294, 77.3216, ['magenta']),
  S('kalindi_kunj', 'Kalindi Kunj', 'कालिंदी कुंज', 28.54292, 77.31011, ['magenta']),
  S('jasola_vihar_shaheen_bagh', 'Jasola Vihar Shaheen Bagh', 'जसोला विहार शाहीन बाग़', 28.54583, 77.29666, ['magenta']),
  S('okhla_vihar', 'Okhla Vihar', 'ओखला विहार', 28.5613, 77.29188, ['magenta']),
  S('jamia_millia_islamia', 'Jamia Millia Islamia', 'जामिया मिलिया इस्लामिया', 28.56305, 77.28634, ['magenta']),
  S('sukhdev_vihar', 'Sukhdev Vihar', 'सुखदेव विहार', 28.55975, 77.2749, ['magenta']),
  S('okhla_nsic', 'Okhla NSIC', 'ओखला एनएसआईसी', 28.55449, 77.26488, ['magenta']),
  S('nehru_enclave', 'Nehru Enclave', 'नेहरू एन्क्लेव', 28.54606, 77.25151, ['magenta']),
  S('greater_kailash', 'Greater Kailash', 'ग्रेटर कैलाश', 28.54827, 77.23353, ['magenta'], { lineGeo: { magenta: [28.54191, 77.23849] } }),
  S('chirag_delhi', 'Chirag Delhi', 'चिराग़ दिल्ली', 28.54062, 77.23125, ['magenta', 'l11']),
  S('panchsheel_park', 'Panchsheel Park', 'पंचशील पार्क', 28.54237, 77.22109, ['magenta']),
  S('iit_delhi', 'IIT Delhi', 'आईआईटी दिल्ली', 28.54701, 77.19455, ['magenta']),
  S('rk_puram', 'RK Puram', 'आरके पुरम', 28.55038, 77.18552, ['magenta']),
  S('munirka', 'Munirka', 'मुनिरका', 28.5569, 77.17506, ['magenta']),
  S('vasant_vihar', 'Vasant Vihar', 'वसंत विहार', 28.55783, 77.16112, ['magenta']),
  S('shankar_vihar', 'Shankar Vihar', 'शंकर विहार', 28.56085, 77.14028, ['magenta']),
  S('terminal_1_igi_airport', 'Terminal 1 IGI Airport', 'टर्मिनल 1 आईजीआई एयरपोर्ट', 28.56483, 77.12266, ['magenta'], { connects: ['flight'] }),
  S('sadar_bazaar_cantonment', 'Sadar Bazaar Cantonment', 'सदर बाज़ार छावनी', 28.57711, 77.11113, ['magenta']),
  S('palam', 'Palam', 'पालम', 28.58891, 77.08308, ['magenta']),
  S('dashrath_puri', 'Dashrath Puri', 'दशरथ पुरी', 28.60185, 77.08238, ['magenta']),
  S('dabri_mor', 'Dabri Mor–Janakpuri South', 'डाबड़ी मोड़–जनकपुरी साउथ', 28.61572, 77.08519, ['magenta'], { alias: ['Dabri Mor'] }),
  S('krishna_park_extension', 'Krishna Park Extension', 'कृष्णा पार्क एक्सटेंशन', 28.64779, 77.08434, ['magenta']),
  S('keshopur', 'Keshopur', 'केशोपुर', 28.6555, 77.09, ['magenta'], { geoApprox: true }),
  S('paschim_vihar', 'Paschim Vihar', 'पश्चिम विहार', 28.66849, 77.09283, ['magenta']),
  S('mangolpuri', 'Mangolpuri', 'मंगोलपुरी', 28.68732, 77.09603, ['magenta']),
  S('mangolpur_kalan', 'Mangolpur Kalan–West Enclave', 'मंगोलपुर कलां–वेस्ट एन्क्लेव', 28.6915, 77.1025, ['magenta'], { geoApprox: true }),
  S('pushpanjali', 'Pushpanjali', 'पुष्पांजलि', 28.69562, 77.1088, ['magenta']),
  S('deepali_chowk', 'Deepali Chowk', 'दीपाली चौक', 28.6981, 77.11828, ['magenta']),
  // Magenta's Madhuban Chowk and Red's Rohini East: one interchange, joined by a foot overbridge from 30 Nov 2026
  // The Red Line's Pitampura station, renamed Madhuban Chowk (CM's announcement, Nov 2025; DMRC, Feb 2026), where the
  // Magenta Line's Phase 4 station (open 8 Mar 2026) meets it across the road.
  S('madhuban_chowk', 'Madhuban Chowk', 'मधुबन चौक', 28.70342, 77.13116, ['magenta', 'red'], { alias: ['Pitampura'], lineGeo: { red: [28.70327, 77.13225] } }),
  S('uttari_pitampura', 'Uttari Pitampura–Prashant Vihar', 'उत्तरी पीतमपुरा–प्रशांत विहार', 28.71307, 77.13873, ['magenta'], { alias: ['Prashant Vihar'] }),
  // planned as North Pitampura (renamed before opening, Feb 2026)
  S('haiderpur_village', 'Haiderpur Village', 'हैदरपुर गाँव', 28.7249, 77.14247, ['magenta'], { alias: ['North Pitampura'] }),
  S('bhalaswa', 'Bhalaswa', 'भलस्वा', 28.73696, 77.16809, ['magenta']),
  S('ashok_vihar', 'Ashok Vihar', 'अशोक विहार', 28.69945, 77.18483, ['magenta']),
  S('derawal_nagar', 'Nanak Piao–Derawal Nagar', 'नानक प्याऊ–डेरावल नगर', 28.69275, 77.19039, ['magenta']),
  S('ghanta_ghar', 'Ghanta Ghar', 'घंटा घर', 28.67735, 77.20173, ['magenta']),
  S('sadar_bazar', 'Sadar Bazar', 'सदर बाज़ार', 28.65935, 77.21593, ['magenta']),
  S('nabi_karim', 'Nabi Karim', 'नबी करीम', 28.65275, 77.21121, ['magenta', 'ii']),
  S('nangli', 'Nangli', 'नांगली', 28.6173, 77.01044, ['grey']),
  S('najafgarh', 'Najafgarh', 'नजफ़गढ़', 28.61245, 76.98651, ['grey']),
  S('dhansa_bus_stand', 'Dhansa Bus Stand', 'ढांसा बस स्टैंड', 28.61191, 76.97853, ['grey']),
  S('shivaji_stadium', 'Shivaji Stadium', 'शिवाजी स्टेडियम', 28.6289, 77.21132, ['airport']),
  // the Airport Express's Dhaula Kuan and the Pink Line's Durgabai Deshmukh South Campus: one interchange, joined by
  // a 1.2 km foot overbridge with travelators (the longest in the network)
  S('dhaula_kuan', 'Dhaula Kuan', 'धौला कुआं', 28.59187, 77.16172, ['airport', 'pink'], { alias: ['Durgabai Deshmukh South Campus', 'South Campus'], lineGeo: { pink: [28.58929, 77.16946] }, lineName: { pink: { en: 'Durgabai Deshmukh South Campus', hi: 'दुर्गाबाई देशमुख साउथ कैंपस' } } }),
  S('delhi_aerocity', 'Delhi Aerocity', 'दिल्ली एरोसिटी', 28.54878, 77.12079, ['airport', 'golden']),
  S('igi_airport', 'IGI Airport T3', 'आईजीआई एयरपोर्ट T3', 28.55646, 77.0867, ['airport'], { connects: ['flight'] }),
  S('yashobhoomi_dwarka_sector_25', 'Yashobhoomi Dwarka Sec. 25', 'यशोभूमि द्वारका सेक्टर 25', 28.55083, 77.04531, ['airport']),
  S('tughlakabad_railway_colony', 'Tughlakabad Railway Colony', 'तुगलकाबाद रेलवे कॉलोनी', 28.50157, 77.29082, ['golden']),
  S('anandmayee_marg', 'Anandmayee Marg Jn.', 'आनंदमयी मार्ग जं.', 28.5066, 77.2735, ['golden'], { geoApprox: true }),
  S('sangam_vihar', 'Sangam Vihar–Tigri', 'संगम विहार–तिगड़ी', 28.5115, 77.247, ['golden'], { geoApprox: true }),
  S('khanpur', 'Khanpur–Vayusenabad', 'खानपुर–वायुसेनाबाद', 28.5125, 77.236, ['golden'], { geoApprox: true }),
  S('ambedkar_nagar', 'Ambedkar Nagar', 'अंबेडकर नगर', 28.51536, 77.22782, ['golden']),
  S('saket_g_block', 'Saket G Block', 'साकेत जी ब्लॉक', 28.51735, 77.21822, ['golden', 'l11']),
  S('neb_sarai', 'Neb Sarai', 'नेब सराय', 28.5135, 77.205, ['golden'], { geoApprox: true }),
  S('ignou', 'IGNOU', 'इग्नू', 28.518, 77.196, ['golden'], { geoApprox: true }),
  S('chhatarpur_mandir', 'Chhatarpur Mandir', 'छतरपुर मंदिर', 28.5075, 77.183, ['golden'], { geoApprox: true }),
  S('kishangarh', 'Kishangarh', 'किशनगढ़', 28.52198, 77.168, ['golden']),
  S('vasant_kunj', 'Vasant Kunj', 'वसंत कुंज', 28.53, 77.154, ['golden'], { geoApprox: true }),
  S('mahipalpur', 'Mahipalpur', 'महिपालपुर', 28.54131, 77.1299, ['golden']),
  S('andrews_ganj', 'Andrews Ganj', 'एंड्रयूज़ गंज', 28.56231, 77.23239, ['l11']),
  S('gk_1', 'Greater Kailash-1', 'ग्रेटर कैलाश-1', 28.55463, 77.22857, ['l11']),
  S('pushpa_bhawan', 'Pushpa Bhawan', 'पुष्पा भवन', 28.534, 77.229, ['l11'], { geoApprox: true }),
  S('saket_district_centre', 'Saket District Centre', 'साकेत डिस्ट्रिक्ट सेंटर', 28.5285, 77.2205, ['l11'], { geoApprox: true }),
  S('pushp_vihar', 'Pushp Vihar', 'पुष्प विहार', 28.524, 77.2245, ['l11'], { geoApprox: true }),
  S('daya_basti', 'Daya Basti', 'दया बस्ती', 28.66763, 77.18049, ['ii']),
  S('sarai_rohilla', 'Sarai Rohilla', 'सराय रोहिल्ला', 28.65984, 77.1851, ['ii']),
  S('ajmal_khan_park', 'Ajmal Khan Park', 'अजमल ख़ान पार्क', 28.65331, 77.19589, ['ii']),
  S('lnjp_hospital', 'LNJP Hospital', 'एलएनजेपी अस्पताल', 28.64014, 77.23505, ['ii']),
  S('delhi_sachivalaya', 'Delhi Sachivalaya', 'दिल्ली सचिवालय', 28.6305, 77.242, ['ii'], { geoApprox: true }),
  // ── Aqua Line (NMRC). Positions: OpenStreetMap. ──
  S('noida_sector_50', 'Noida Sector 50', 'नोएडा सेक्टर 50', 28.57436, 77.37826, ['aqua'], { alias: ['Rainbow'] }),
  S('noida_sector_76', 'Noida Sector 76', 'नोएडा सेक्टर 76', 28.56534, 77.37969, ['aqua']),
  S('noida_sector_101', 'Noida Sector 101', 'नोएडा सेक्टर 101', 28.55607, 77.38497, ['aqua']),
  S('noida_sector_81', 'Noida Sector 81', 'नोएडा सेक्टर 81', 28.54931, 77.38996, ['aqua']),
  S('nsez', 'NSEZ', 'एनएसईज़ेड', 28.53242, 77.39478, ['aqua'], { alias: ['Noida Special Economic Zone'] }),
  S('noida_sector_83', 'Noida Sector 83', 'नोएडा सेक्टर 83', 28.52229, 77.39646, ['aqua']),
  S('noida_sector_137', 'Noida Sector 137', 'नोएडा सेक्टर 137', 28.51079, 77.40363, ['aqua']),
  S('noida_sector_142', 'Noida Sector 142', 'नोएडा सेक्टर 142', 28.49901, 77.41287, ['aqua']),
  S('noida_sector_143', 'Noida Sector 143', 'नोएडा सेक्टर 143', 28.49428, 77.42239, ['aqua']),
  S('noida_sector_144', 'Noida Sector 144', 'नोएडा सेक्टर 144', 28.48631, 77.43309, ['aqua']),
  S('noida_sector_145', 'Noida Sector 145', 'नोएडा सेक्टर 145', 28.47902, 77.44242, ['aqua']),
  S('noida_sector_146', 'Noida Sector 146', 'नोएडा सेक्टर 146', 28.46888, 77.45519, ['aqua']),
  S('noida_sector_147', 'Noida Sector 147', 'नोएडा सेक्टर 147', 28.45934, 77.46621, ['aqua']),
  S('noida_sector_148', 'Noida Sector 148', 'नोएडा सेक्टर 148', 28.44808, 77.47662, ['aqua']),
  S('knowledge_park_2', 'Knowledge Park II', 'नॉलेज पार्क II', 28.45707, 77.5003, ['aqua']),
  S('pari_chowk', 'Pari Chowk', 'परी चौक', 28.46341, 77.50834, ['aqua']),
  S('alpha_1', 'Alpha 1', 'अल्फ़ा 1', 28.47105, 77.51271, ['aqua']),
  S('delta_1', 'Delta 1', 'डेल्टा 1', 28.47849, 77.52569, ['aqua']),
  S('gnida_office', 'GNIDA Office', 'जीएनआईडीए ऑफ़िस', 28.4847, 77.53648, ['aqua']),
  S('depot_greater_noida', 'Depot', 'डिपो', 28.48903, 77.54398, ['aqua'], { alias: ['Depot Station', 'Greater Noida Depot'] }),
  // ── Rapid Metro Gurugram. Positions: OpenStreetMap. ──
  S('sector_55_56', 'Sector 55–56', 'सेक्टर 55–56', 28.4233, 77.10509, ['rapid']),
  S('sector_54_chowk', 'Sector 54 Chowk', 'सेक्टर 54 चौक', 28.43296, 77.10481, ['rapid']),
  S('sector_53_54', 'Sector 53–54', 'सेक्टर 53–54', 28.44638, 77.10044, ['rapid']),
  S('sector_42_43', 'Sector 42–43', 'सेक्टर 42–43', 28.45742, 77.09693, ['rapid']),
  S('dlf_phase_1', 'DLF Phase 1', 'डीएलएफ़ फ़ेज़ 1', 28.47143, 77.09394, ['rapid']),
  S('dlf_phase_2', 'DLF Phase 2', 'डीएलएफ़ फ़ेज़ 2', 28.48756, 77.09299, ['rapid', 'rapid_loop', 'rapid_back']),
  S('belvedere_towers', 'Belvedere Towers', 'बेल्वेडियर टावर्स', 28.4917, 77.08813, ['rapid_loop']),
  S('cyber_city', 'Cyber City', 'साइबर सिटी', 28.49806, 77.08916, ['rapid_loop']),
  S('moulsari_avenue', 'Moulsari Avenue', 'मौलसरी एवेन्यू', 28.50078, 77.09463, ['rapid_loop']),
  S('phase_3', 'Phase 3', 'फ़ेज़ 3', 28.49357, 77.09366, ['rapid_loop', 'rapid_back'], { alias: ['DLF Phase 3'] }),
];

// Namo Bharat stops of its own, on to Meerut
const RRTS_STOPS: StationDef[] = RRTS_STATIONS.map((r) => S(r.id, r.en, r.hi, r.geo[0], r.geo[1], ['rrts'], { connects: ['train'] }));

// the Meerut Metro (NCRTC), on the Namo Bharat's track in Meerut: its own stations, and the four it shares
const MEERUT_STOPS: StationDef[] = MEERUT_STATIONS.filter((m) => !RRTS.includes(m.id)).map((m) => ({ ...m, lines: ['meerut'] }));
for (const st of RRTS_STOPS) if (MEERUT.includes(st.id)) st.lines = ['rrts', 'meerut'];
const stationMap = Object.fromEntries([...stations, ...RRTS_STOPS, ...MEERUT_STOPS].map((s) => [s.id, s]));
for (const [id, n] of Object.entries(delhiNames)) if (stationMap[id]) Object.assign(stationMap[id].name, n);
stationMap.soorghat.opens = 'TBD';

/** DMRC's card fare is 10% off, shown to the rupee as the slabs give it. */
const cardRounded = (p: NonNullable<City['fares']['pairs']>) => ({ ...p, zones: p.zones.map((z) => ({ ...z, card: Math.round(z.card) })) });

const X = (station: string, a: string, b: string, time: number, en?: string, hi?: string) => {
  const note = en ? { en, hi } : undefined;
  return [{ station, from: a, to: b, time, note }, { station, from: b, to: a, time, note }];
};

const LINE = (id: string, short: string, color: string, colorDark: string, en: string, hi: string,
  stations: string[], peak: number, off: number, extra: Partial<City['lines'][number]> = {}) =>
  ({ id, short, color, colorDark, name: { en, hi }, stations, headway: { peak, offPeak: off },
    service: { first: '06:00', last: '23:00' }, timetable: DELHI_TIMETABLE[id], ...extra });

export const delhi: City = {
  id: 'delhi',
  name: { en: 'Delhi NCR', ta: 'டெல்லி', hi: 'दिल्ली एनसीआर' },
  agency: 'DMRC',
  // Delhi's official languages: Hindi, Punjabi, Urdu (plus English).
  languages: ['hi', 'pa', 'ur'],
  asOf: '2026-10-10',
  sources: [
    'Namo Bharat stops and running times: NCRTC static GTFS; track: OpenStreetMap',
    'DMRC / Wikipedia line articles — station order',
    'News reports 2025–26 — Phase 4 openings and targets (dates may slip)',
    '© OpenStreetMap contributors (ODbL) — station coordinates and 2026 renames',
  ],
  mapW: 1800,
  mapH: 1800,
  lines: [
    LINE('red', '1', '#d6262b', '#f05a5e', 'Red Line', 'रेड लाइन', RED, 4, 7),
    LINE('yellow', '2', '#e6b000', '#f4cd3c', 'Yellow Line', 'येलो लाइन', YELLOW, 3, 6),
    LINE('blue', '3', '#1a6dd1', '#4d95ea', 'Blue Line', 'ब्लू लाइन', BLUE, 3, 6),
    LINE('blue_branch', '4', '#1a6dd1', '#4d95ea', 'Blue Line (Vaishali)', 'ब्लू लाइन (वैशाली)', BLUE_BRANCH, 5, 9),
    LINE('green', '5', '#2c9a47', '#4cc06a', 'Green Line', 'ग्रीन लाइन', GREEN, 4, 7),
    LINE('green_branch', '5', '#2c9a47', '#4cc06a', 'Green Line (Kirti Nagar)', 'ग्रीन लाइन (कीर्ति नगर)', GREEN_BRANCH, 6, 10),
    LINE('violet', '6', '#7a2fa6', '#a868d0', 'Violet Line', 'वायलेट लाइन', VIOLET, 4, 7),
    LINE('pink', '7', '#e5679f', '#f08fba', 'Pink Line', 'पिंक लाइन', PINK, 5, 8, { loop: true }),
    LINE('pink_branch', '7', '#e5679f', '#f08fba', 'Pink Line (Shiv Vihar)', 'पिंक लाइन (शिव विहार)', PINK_BRANCH, 8, 12),
    LINE('magenta', '8', '#b0137a', '#d9479f', 'Magenta Line', 'मैजेंटा लाइन', MAGENTA, 5, 8, {
      sections: [
        { from: 'krishna_park_extension', to: 'deepali_chowk', status: 'construction', opens: '2026-12' },
        { from: 'majlis_park', to: 'rk_ashram_marg', status: 'construction', opens: '2027' },
      ],
    }),
    LINE('grey', '9', '#8a8f96', '#aab0b8', 'Grey Line', 'ग्रे लाइन', GREY, 8, 12),
    LINE('airport', 'A', '#ef7a00', '#ff9b38', 'Airport Express', 'एयरपोर्ट एक्सप्रेस', AIRPORT, 10, 15, {
      service: { first: '04:45', last: '23:40' },
    }),
    LINE('golden', '10', '#c79a1e', '#e2bb4d', 'Golden Line', 'गोल्डन लाइन', GOLDEN, 6, 10, {
      status: 'construction', opens: '2027',
      sections: [{ from: 'tughlakabad_station', to: 'sangam_vihar', status: 'construction', opens: '2026-12' }],
    }),
    LINE('l11', '11', '#c79a1e', '#e2bb4d', 'Golden Line (Lajpat Nagar–Saket G Block)', 'गोल्डन लाइन (लाजपत नगर–साकेत जी ब्लॉक)', L11, 8, 12, {
      status: 'construction', opens: '2029-03',
    }),
    // NCR metros run by others, part of the same network: own operator and fares (see fares.operators)
    LINE('aqua', 'Aq', '#00a5b8', '#3fc7d6', 'Aqua Line (Noida Metro)', 'एक्वा लाइन (नोएडा मेट्रो)', AQUA, 5, 5, {
      service: { first: '06:00', last: '22:00' }, ...(DELHI_GTFS_SCHEDULE.aqua ? { timetable: { source: "DMRC static GTFS (Delhi Transport Stack), weekday trips", asOf: '2025-12-31', weekday: DELHI_GTFS_SCHEDULE.aqua } } : {}) }),
    LINE('rapid', 'R', '#4a4a50', '#9a9aa2', 'Rapid Metro Gurugram', 'रैपिड मेट्रो गुरुग्राम', RAPID, 5, 6, {
      service: { first: '06:00', last: '23:54' }, ...(DELHI_GTFS_SCHEDULE.rapid ? { timetable: { source: "DMRC static GTFS (Delhi Transport Stack), weekday trips", asOf: '2025-12-31', weekday: DELHI_GTFS_SCHEDULE.rapid } } : {}) }),
    LINE('rapid_loop', 'R', '#4a4a50', '#9a9aa2', 'Rapid Metro (Cyber City loop)', 'रैपिड मेट्रो (साइबर सिटी लूप)', RAPID_LOOP, 4, 8, {
      service: { first: '06:05', last: '00:00' }, oneWay: true }),
    LINE('rapid_back', 'R', '#4a4a50', '#9a9aa2', 'Rapid Metro (Cyber City loop)', 'रैपिड मेट्रो (साइबर सिटी लूप)', RAPID_BACK, 4, 8, {
      service: { first: '06:05', last: '00:00' }, oneWay: true }),
    // Namo Bharat: NCRTC's regional railway to Meerut, own fares (see fares.operators). 06:00–22:00 (Sundays
    // from 08:00), about every 10 minutes at peak and 15 otherwise. Jangpura, one stop on, is still being built.
    LINE('rrts', RRTS_STYLE.short, RRTS_STYLE.color, RRTS_STYLE.colorDark, RRTS_STYLE.name.en, RRTS_STYLE.name.hi, RRTS, 10, 15, {
      style: 'rail', service: { first: '06:00', last: '22:00' },
      sections: [{ from: 'jangpura', to: 'sarai_kale_khan', status: 'construction',
        note: { en: 'Jangpura stop still being built; trains run from Sarai Kale Khan', hi: 'जंगपुरा स्टॉप निर्माणाधीन; ट्रेनें सराय काले खाँ से' } }],
    }),
    // Meerut Metro: NCRTC's 3-car trains on the Namo Bharat's track in Meerut, stopping everywhere (src/cities/meerut.ts)
    { ...MEERUT_METRO, id: 'meerut' },
    // DMRC builds it as a Magenta Line extension (work began 9 Jul 2026)
    LINE('ii', '8', '#b0137a', '#d9479f', 'Magenta Line (Inderlok–Indraprastha)', 'मैजेंटा लाइन (इंद्रलोक–इंद्रप्रस्थ)', II, 6, 10, {
      status: 'construction', opens: '2030',
    }),
  ],
  stations: stationMap,
  // the real track between neighbouring stations, from OpenStreetMap (scripts/osm_tracks.py); the Namo Bharat's in its own file
  tracks: { ...delhiTracks, ...delhiRrtsTracks, ...meerutTracks },
  segments: geoSegments({ stations: stationMap }, [RED, YELLOW, BLUE, BLUE_BRANCH, GREEN, GREEN_BRANCH, VIOLET, PINK, PINK_BRANCH, MAGENTA, GREY, AIRPORT, GOLDEN, L11, II, AQUA, RAPID, RAPID_LOOP, RAPID_BACK, RRTS, MEERUT])
    // the Aqua Line runs end to end in about 45 minutes (2.3 a stop), the Rapid Metro about 2 a stop
    // running times from DMRC's own GTFS where it times the pair; else estimates (Aqua by distance, Rapid 2 a stop)
    .map((sg) => {
      const k = [sg.from, sg.to].sort().join('|');
      if (RRTS_RUN[k] && RRTS.includes(sg.from) && RRTS.includes(sg.to)) return { ...sg, ...RRTS_RUN[k] };
      const gt = DELHI_RUN[k];
      if (gt) return { ...sg, time: gt };
      const on = (ids: string[]) => ids.includes(sg.from) && ids.includes(sg.to);
      return on(AQUA) ? { ...sg, time: Math.max(1, Math.round(sg.distance / 0.66)) } // ~40 km/h with stops: 29.7 km in about 45 min
        : on([...RAPID, ...RAPID_LOOP]) ? { ...sg, time: 2 } : sg;
    }),
  transfers: [
    ...X('kashmere_gate', 'yellow', 'violet', 3, 'Cross-platform', 'सामने का प्लेटफ़ॉर्म'),
    ...X('kashmere_gate', 'yellow', 'red', 5),
    ...X('kashmere_gate', 'red', 'violet', 6),
    ...X('rajiv_chowk', 'yellow', 'blue', 4, 'Lower concourse', 'निचला कॉनकोर्स'),
    ...X('central_secretariat', 'yellow', 'violet', 3, 'Cross-platform', 'सामने का प्लेटफ़ॉर्म'),
    ...X('mandi_house', 'blue', 'violet', 3),
    ...X('yamuna_bank', 'blue', 'blue_branch', 2, 'Same platform', 'वही प्लेटफ़ॉर्म'),
    ...X('kirti_nagar', 'blue', 'green_branch', 3),
    ...X('ashok_park_main', 'green', 'green_branch', 2),
    ...X('maujpur_babarpur', 'pink', 'pink_branch', 2, 'Same platform', 'वही प्लेटफ़ॉर्म'),
    ...X('hauz_khas', 'yellow', 'magenta', 5, 'Deep interchange — long escalators', 'गहरा इंटरचेंज — लंबे एस्केलेटर'),
    ...X('botanical_garden', 'blue', 'magenta', 3),
    ...X('janakpuri_west', 'blue', 'magenta', 3),
    ...X('new_delhi', 'yellow', 'airport', 6, 'Long walkway', 'लंबा रास्ता'),
    ...X('dwarka_sector_21', 'blue', 'airport', 4),
    ...X('delhi_aerocity', 'airport', 'golden', 4),
    ...X('dhaula_kuan', 'airport', 'pink', 15, "1.2 km foot overbridge with travelators to the Pink Line's Durgabai Deshmukh South Campus", 'ट्रैवलेटर वाला 1.2 किमी फ़ुट ओवरब्रिज, पिंक लाइन के दुर्गाबाई देशमुख साउथ कैंपस तक').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('punjabi_bagh_west', 'green', 'pink', 7, "Skywalk between the Green Line's Punjabi Bagh and the Pink Line's Punjabi Bagh West", 'हरी लाइन के पंजाबी बाग़ और पिंक लाइन के पंजाबी बाग़ पश्चिम के बीच स्काईवॉक').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('madhuban_chowk', 'red', 'magenta', 6, "Foot overbridge across the road between the Red and Magenta Line stations (opens 30 Nov 2026)", 'सड़क के पार रेड और मैजेंटा लाइन स्टेशनों के बीच फ़ुट ओवरब्रिज (30 नवंबर 2026 से)').map((x) => ({ ...x, move: 'walk' as const, opens: '2026-11-30' })),
    // Namo Bharat: its stations are apart from the metro's, joined by foot overbridges or subways; separate tickets
    ...X('sarai_kale_khan', 'pink', 'rrts', 7, "Foot overbridge to the Namo Bharat station; separate tickets", 'फ़ुट ओवरब्रिज से नमो भारत स्टेशन तक; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('new_ashok_nagar', 'blue', 'rrts', 5, "Foot overbridge to the Namo Bharat station; separate tickets", 'फ़ुट ओवरब्रिज से नमो भारत स्टेशन तक; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('anand_vihar', 'blue_branch', 'rrts', 6, "Walkway to the underground Namo Bharat station; separate tickets", 'भूमिगत नमो भारत स्टेशन तक पैदल रास्ता; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('anand_vihar', 'pink', 'rrts', 7, "Walkway to the underground Namo Bharat station; separate tickets", 'भूमिगत नमो भारत स्टेशन तक पैदल रास्ता; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('shaheed_sthal', 'red', 'rrts', 6, "Foot overbridge to Ghaziabad Namo Bharat station; separate tickets", 'फ़ुट ओवरब्रिज से ग़ाज़ियाबाद नमो भारत स्टेशन तक; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    // Meerut: the metro and the Namo Bharat in the same stations, on their own platforms; one NCRTC ticket covers both
    ...MEERUT_NB.flatMap((st) => X(st, 'meerut', 'rrts', 3, 'Namo Bharat platforms in the same station; same ticket', 'उसी स्टेशन में नमो भारत प्लेटफ़ॉर्म; वही टिकट').map((x) => ({ ...x, mark: 'same' as const }))),
    // separate stations joined by skywalks; out through one operator's gates, in through the other's
    ...X('noida_sector_52', 'blue', 'aqua', 7, "Skywalk to the Aqua Line's Noida Sector 51 station, about 300 m; separate tickets", 'स्काईवॉक से एक्वा लाइन के नोएडा सेक्टर 51 स्टेशन तक, लगभग 300 मी; अलग टिकट').map((x) => ({ ...x, move: 'walk' as const })),
    ...X('sikandarpur', 'yellow', 'rapid', 5, 'Skywalk to the Rapid Metro platforms; separate gates', 'स्काईवॉक से रैपिड मेट्रो प्लेटफ़ॉर्म तक; अलग गेट').map((x) => ({ ...x, move: 'walk' as const })),
    // the loop's trains run on from the main line and back onto it: same train, no change
    ...X('dlf_phase_2', 'rapid', 'rapid_loop', 0, 'Same train continues', 'वही ट्रेन आगे'),
    ...X('dlf_phase_2', 'rapid', 'rapid_back', 0, 'Same train continues', 'वही ट्रेन आगे'),
    ...X('phase_3', 'rapid_loop', 'rapid_back', 0, 'Same train continues', 'वही ट्रेन आगे'),
  ],
  fares: {
    mode: 'distance',
    slabs: [
      { upTo: 2, fare: 11 }, { upTo: 5, fare: 21 }, { upTo: 12, fare: 32 },
      { upTo: 21, fare: 43 }, { upTo: 32, fare: 54 }, { upTo: 999, fare: 64 },
    ],
    cardDiscount: 0.1,
    // DMRC's own fare between every two stations (its journey planner, by the shortest route; scripts/delhi_fares.py):
    // the slabs above go by the app's distances, which miss a slab edge for about one pair in five
    pairs: cardRounded(DELHI_PAIRS),
    // Sundays and 26 Jan, 15 Aug, 2 Oct: one slab lower (DMRC fare table, 25 Aug 2025).
    sunday: {
      slabs: [{ upTo: 2, fare: 11 }, { upTo: 5, fare: 11 }, { upTo: 12, fare: 21 }, { upTo: 21, fare: 32 }, { upTo: 32, fare: 43 }, { upTo: 999, fare: 54 }],
      holidays: ['01-26', '08-15', '10-02'],
      pairs: cardRounded(DELHI_PAIRS_SUNDAY),
    },
    operators: [
      {
        name: 'Namo Bharat and Meerut Metro (NCRTC)', lines: ['rrts', 'meerut'], fares: RRTS_FARES,
      },
      {
        // NMRC distance slabs (last published table; estimate until a current one is found)
        name: 'Noida Metro (NMRC)', lines: ['aqua'],
        // by stations travelled (NMRC fare table, which these slabs reproduce for all 210 pairs, its journey planner checked); Sundays and national holidays one slab lower
        fares: {
          mode: 'stations', slabs: [{ upTo: 1, fare: 10 }, { upTo: 2, fare: 15 }, { upTo: 6, fare: 20 }, { upTo: 9, fare: 30 }, { upTo: 16, fare: 40 }, { upTo: 999, fare: 50 }], cardDiscount: 0.1,
          sunday: { slabs: [{ upTo: 2, fare: 10 }, { upTo: 6, fare: 15 }, { upTo: 9, fare: 20 }, { upTo: 16, fare: 30 }, { upTo: 999, fare: 40 }], holidays: ['01-26', '08-15', '10-02'] },
        },
      },
      {
        // flat fare on the whole Rapid Metro (estimate)
        name: 'Rapid Metro Gurugram', lines: ['rapid', 'rapid_loop', 'rapid_back'],
        fares: { mode: 'distance', slabs: [{ upTo: 999, fare: 20 }], cardDiscount: 0 },
      },
      {
        // Airport Express has its own station-to-station fares (delhimetrorail.com/fare-for-airport-express-line).
        name: 'DMRC Airport Express', lines: ['airport'],
        fares: {
          mode: 'distance', slabs: [{ upTo: 999, fare: 64 }], cardDiscount: 0.1,
          pairs: { source: 'DMRC Airport Express fare table', asOf: '2025-08-25', ids: ['new_delhi', 'shivaji_stadium', 'dhaula_kuan', 'delhi_aerocity', 'igi_airport', 'dwarka_sector_21', 'yashobhoomi_dwarka_sector_25'], zone: '245667235672356234232', zones: [{ name: '₹11', token: 11, card: 9.9 }, { name: '₹21', token: 21, card: 18.9 }, { name: '₹32', token: 32, card: 28.8 }, { name: '₹43', token: 43, card: 38.7 }, { name: '₹54', token: 54, card: 48.6 }, { name: '₹64', token: 64, card: 57.6 }, { name: '₹75', token: 75, card: 67.5 }] },
        },
      },
    ],
  },
  geoFeatures: delhiWater,
  landmarks: [
    { icon: 'red-fort', name: { en: 'Red Fort', hi: 'लाल क़िला', pa: 'ਲਾਲ ਕਿਲਾ', ur: 'لال قلعہ' }, geo: [28.6562, 77.241] },
    { icon: 'jama-masjid', name: { en: 'Jama Masjid', hi: 'जामा मस्जिद', pa: 'ਜਾਮਾ ਮਸਜਿਦ', ur: 'جامع مسجد' }, geo: [28.6507, 77.2334] },
    { icon: 'india-gate', name: { en: 'India Gate', hi: 'इंडिया गेट', pa: 'ਇੰਡੀਆ ਗੇਟ', ur: 'انڈیا گیٹ' }, geo: [28.6129, 77.2295] },
    { icon: 'humayun-tomb', name: { en: "Humayun's Tomb", hi: 'हुमायूँ का मक़बरा', pa: 'ਹੁਮਾਯੂੰ ਦਾ ਮਕਬਰਾ', ur: 'ہمایوں کا مقبرہ' }, geo: [28.5933, 77.2507] },
    { icon: 'lotus-temple', name: { en: 'Lotus Temple', hi: 'कमल मंदिर', pa: 'ਕਮਲ ਮੰਦਰ', ur: 'کنول مندر' }, geo: [28.5535, 77.2588] },
    { icon: 'qutub-minar', name: { en: 'Qutub Minar', hi: 'क़ुतुब मीनार', pa: 'ਕੁਤੁਬ ਮੀਨਾਰ', ur: 'قطب مینار' }, geo: [28.5245, 77.1855] },
    { icon: 'signature-bridge', name: { en: 'Signature Bridge', hi: 'सिग्नेचर ब्रिज', pa: 'ਸਿਗਨੇਚਰ ਬ੍ਰਿਜ', ur: 'سگنیچر برج' }, geo: [28.7046, 77.229], span: [[28.7069, 77.2330], [28.7047, 77.2393]] },
  ],
  // Yellow is the N–S spine and Blue the W–E axis through Rajiv Chowk; Red
  // runs along the north, Pink rings the core, Magenta/Airport/Golden fill the
  // south-west. Line crossings sit between stations, where the real lines cross.
  layout: {
    grid: 24,
    nodes: {
      shivaji_stadium: [31.25, 22.25], // shared by the Airport Line and the planned Central Vista Magenta spur
      // Yellow
      samaypur_badli: [30, -2], haiderpur_badli_mor: [30, 1], azadpur: [30, 5.5],
      kashmere_gate: [36, 11.5], new_delhi: [36, 17.5], rajiv_chowk: [36, 19.5],
      central_secretariat: [36, 23], ina: [36, 30], hauz_khas: [36, 34.5],
      chhatarpur: [36, 40.5], millennium_city_centre: [28, 48.5],
      // Red
      rithala: [19.5, 5.5], netaji_subhash_place: [25.5, 8.5],
      // Red meets Magenta's diagonal at Madhuban Chowk (the former Pitampura)
      madhuban_chowk: [25.5, 5.5], inderlok: [28.5, 11.5],
      pulbangash: [33, 11.5], welcome: [43, 11.5], shaheed_sthal: [59, 11.5],
      // Blue
      dwarka_sector_21: [10.5, 35], dwarka: [10.5, 24.5], janakpuri_west: [15.5, 19.5],
      rajouri_garden: [21.8, 19.5], kirti_nagar: [26.5, 19.5], rk_ashram_marg: [33, 19.5],
      mandi_house: [39, 19.5], indraprastha: [42, 19.5], yamuna_bank: [44, 19.5],
      mayur_vihar_1: [46.5, 22], botanical_garden: [54, 34.5], noida_electronic_city: [58.5, 21.5],
      karkarduma: [48.5, 15], anand_vihar: [50, 15], vaishali: [53, 15],
      // Green
      ashok_park_main: [26.5, 13.5], peera_garhi: [18.5, 13.5], brigadier_hoshiyar_singh: [2, 13.5],
      // Violet
      delhi_gate: [39, 14.5], lajpat_nagar: [39, 30], kalkaji_mandir: [43, 34.5],
      tughlakabad_station: [49, 40.5], raja_nahar_singh: [49, 56],
      // Pink, Magenta, others
      majlis_park: [32, 3.5], maujpur_babarpur: [46, 8.5], shiv_vihar: [49, 5.5],
      chirag_delhi: [39, 34.5], punjabi_bagh_west: [24.5, 12.2], nabi_karim: [33, 15.5], dhansa_bus_stand: [6, 24.5],
      // Dhaula Kuan where the Airport Express crosses the Pink Line
      delhi_aerocity: [26.5, 40.5], dhaula_kuan: [27.9, 25.6], yashobhoomi_dwarka_sector_25: [8, 37.5], saket_g_block: [41, 40.5],
      // Aqua Line: east off the Blue Line at Noida Sector 52, south beside it, then out to Greater Noida
      noida_sector_52: [54, 27.07], depot_greater_noida: [66, 42],
      // Rapid Metro: south from Sikanderpur to Sector 55–56; its one-way Cyber City loop to the east
      sikandarpur: [31, 45.5], sector_55_56: [31, 52],
      // Namo Bharat: from Jangpura across the river to New Ashok Nagar, north clear of the Blue Line to Anand
      // Vihar, between the Blue branch and Red to Ghaziabad (Shaheed Sthal), then north-east and up to Meerut
      jangpura: [39, 27.9], sarai_kale_khan: [44.5, 24], new_ashok_nagar: [47, 27.5], sahibabad: [55.5, 13.5],
      // Meerut: the Meerut Metro just west of the Namo Bharat, all 13 stations pinned, 1.8 apart (src/cities/meerut.ts)
      ...Object.fromEntries([...MEERUT].map((id, k) => [id, [MEERUT_NB.includes(id) ? 63 : 62.55, -1 - 1.8 * k] as [number, number]])),
      dlf_phase_2: [33.5, 45.5], belvedere_towers: [36.5, 45.5], cyber_city: [36.5, 43], moulsari_avenue: [34.5, 43], phase_3: [33.5, 44],
    },
    // the Meerut Metro's own points at the stations it shares with the Namo Bharat
    lineNodes: Object.fromEntries(MEERUT_NB.map((id) => [`meerut:${id}`, [62.55, -1 - 1.8 * MEERUT.indexOf(id)] as [number, number]])),
    runs: {
      'rithala>netaji_subhash_place': 'ortho',
      'azadpur>pulbangash': 'ortho',
      'peera_garhi>haiderpur_badli_mor': 'ortho',
      'janakpuri_west>peera_garhi': 'ortho',
      'hauz_khas>janakpuri_west': 'ortho',
      'lajpat_nagar>sarai_kale_khan': 'ortho',
      'mayur_vihar_1>anand_vihar': 'ortho',
      'karkarduma>welcome': 'ortho',
      'punjabi_bagh_west>rajouri_garden': 'ortho',
      'mayur_vihar_1>new_ashok_nagar': 'ortho',
      'botanical_garden>noida_electronic_city': 'ortho',
      'delhi_aerocity>dwarka_sector_21': 'ortho',
      'chirag_delhi>saket_g_block': 'ortho',
      'airport:dhaula_kuan>delhi_aerocity': [[26.5, 27]],
      'rrts:jangpura>sarai_kale_khan': [[42.9, 24]],
      'rrts:new_ashok_nagar>anand_vihar': [[51, 27.5], [51, 16]],
      'rrts:anand_vihar>sahibabad': [[51.5, 13.5]],
      'rrts:sahibabad>shaheed_sthal': [[57, 13.5]],
      'rrts:shaheed_sthal>meerut_south': [[63, 7.5]],
      'aqua:noida_sector_52>depot_greater_noida': [[56, 27.07], [56, 38], [60, 42]],
    },
  },
};

export default delhi;
