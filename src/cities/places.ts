import type { MapPlace } from '../core/types';

/**
 * Major railway stations and bus stands for every city, marked on the map with
 * rail / bus pictograms. Positions: OpenStreetMap via Nominatim (ODbL), 2026-10-10;
 * `approx` ones are placed from the stand's known location. Local-script names are
 * OSM's name:<lang> tags where they exist. Places within a short walk of a metro
 * station put their pictogram on that station's name instead of a separate marker.
 */
export const PLACES: Record<string, MapPlace[]> = {
  agra: [
    { id: 'agc_rly', name: { en: "Agra Cantt", hi: "आगरा छावनी", ur: "آگرہ چھاؤنی جنکشن" }, geo: [27.15895, 77.99005], kind: 'rail' },
    { id: 'af_rly', name: { en: "Agra Fort", ur: "آگرہ قلعہ ریلوے اسٹیشن" }, geo: [27.18287, 78.01851], kind: 'rail' },
    { id: 'isbt_agra', name: { en: "ISBT Agra" }, geo: [27.20775, 77.97751], kind: 'bus' },
  ],
  ahmedabad: [
    { id: 'adi_rly', name: { en: "Ahmedabad Junction" }, geo: [23.02633, 72.601], kind: 'rail' },
    { id: 'sbi_rly', name: { en: "Sabarmati" }, geo: [23.07126, 72.58703], kind: 'rail' },
    { id: 'mama_rly', name: { en: "Maninagar" }, geo: [22.9987, 72.61094], kind: 'rail' },
    { id: 'geeta_mandir_bus', name: { en: "Geeta Mandir bus stand" }, geo: [23.0147, 72.5905], kind: 'bus', approx: true },
  ],
  bengaluru: [
    { id: 'sbc', name: { en: "KSR Bengaluru", kn: "ಕ್ರಾಂತಿವೀರ ಸಂಗೊಳ್ಳಿ ರಾಯಣ್ಣ ರೈಲ್ವೆ ನಿಲ್ದಾಣ" }, geo: [12.97817, 77.56956], kind: 'rail' },
    { id: 'ypr', name: { en: "Yesvantpur", kn: "ಯಶವಂತಪುರ ಜಂಕ್ಷನ್" }, geo: [13.02377, 77.55077], kind: 'rail' },
    { id: 'smvb', name: { en: "SMVT Bengaluru" }, geo: [12.99966, 77.64115], kind: 'rail' },
    { id: 'byc', name: { en: "Bengaluru Cantonment", kn: "ಕಂಟೋನ್ಮೆಂಟ್ ರೈಲ್ವೆ ನಿಲ್ದಾಣ" }, geo: [12.99348, 77.59722], kind: 'rail' },
    { id: 'kjm', name: { en: "Krishnarajapuram", kn: "ಕೃಷ್ಣರಾಜಪುರಂ" }, geo: [13.00057, 77.67433], kind: 'rail' },
    { id: 'kbs', name: { en: "Kempegowda Bus Station" }, geo: [12.97763, 77.57318], kind: 'bus' },
    { id: 'satellite_bus', name: { en: "Mysuru Road Satellite Bus Station", kn: "ಕ. ರಾ. ರ. ಸಾ. ನಿ. ಬಸ್ ನಿಲ್ದಾಣ, ಮೈಸೂರು ರಸ್ತೆ" }, geo: [12.95342, 77.54364], kind: 'bus' },
  ],
  bhopal: [
    { id: 'bpl_rly', name: { en: "Bhopal Junction" }, geo: [23.26648, 77.41308], kind: 'rail' },
    { id: 'rkmp_rly', name: { en: "Rani Kamlapati", hi: "रानी कमलापति" }, geo: [23.22088, 77.43937], kind: 'rail' },
    { id: 'isbt_bpl', name: { en: "ISBT Bhopal" }, geo: [23.22906, 77.44368], kind: 'bus' },
  ],
  chennai: [
    { id: 'central_rly', name: { en: "Chennai Central", ta: "சென்னை சென்ட்ரல்" }, geo: [13.08173, 80.27392], kind: 'rail' },
    { id: 'egmore_rly', name: { en: "Chennai Egmore", ta: "சென்னை எழும்பூர்" }, geo: [13.07775, 80.26126], kind: 'rail' },
    { id: 'tambaram_rly', name: { en: "Tambaram", ta: "தாம்பரம்" }, geo: [12.92933, 80.12069], kind: 'rail' },
    { id: 'beach_rly', name: { en: "Chennai Beach", ta: "சென்னை கடற்கரை" }, geo: [13.09194, 80.29211], kind: 'rail' },
    { id: 'perambur_rly', name: { en: "Perambur", ta: "பெரம்பூர்" }, geo: [13.10806, 80.24456], kind: 'rail' },
    { id: 'cmbt_bus', name: { en: "CMBT Koyambedu", ta: "கோயம்பேடு பேருந்து நிலையம்" }, geo: [13.06852, 80.20398], kind: 'bus' },
    { id: 'kilambakkam_bus', name: { en: "Kilambakkam bus terminus", ta: "கிளாம்பாக்கம் பேருந்து முனையம்" }, geo: [12.87225, 80.08151], kind: 'bus' },
    { id: 'madhavaram_bus', name: { en: "Madhavaram bus terminus", ta: "மாதவரம் பேருந்து முனையம்" }, geo: [13.1461, 80.2217], kind: 'bus' },
    { id: 'broadway_bus', name: { en: "Broadway bus terminus", ta: "பிராட்வே பேருந்து நிலையம்" }, geo: [13.08688, 80.28377], kind: 'bus' },
  ],
  delhi: [
    { id: 'ndls', name: { en: "New Delhi" }, geo: [28.64028, 77.22041], kind: 'rail' },
    { id: 'dli', name: { en: "Old Delhi", hi: "दिल्ली जंक्शन", ur: "دہلی جنکشن" }, geo: [28.66093, 77.22765], kind: 'rail' },
    { id: 'nzm', name: { en: "Hazrat Nizamuddin" }, geo: [28.58641, 77.25298], kind: 'rail' },
    { id: 'anvt', name: { en: "Anand Vihar Terminal" }, geo: [28.64885, 77.3155], kind: 'rail' },
    { id: 'dee', name: { en: "Delhi Sarai Rohilla", hi: "दिल्ली सराय रोहिल्ला", ur: "دہلی سرائے روہلہ" }, geo: [28.66275, 77.18526], kind: 'rail' },
    { id: 'dec', name: { en: "Delhi Cantt" }, geo: [28.6135, 77.11634], kind: 'rail' },
    { id: 'ggn', name: { en: "Gurugram", hi: "गुड़गाँव", ur: "گڑگاؤں" }, geo: [28.48909, 77.01116], kind: 'rail' },
    { id: 'isbt_kg', name: { en: "ISBT Kashmere Gate" }, geo: [28.6687, 77.23042], kind: 'bus' },
    { id: 'isbt_av', name: { en: "ISBT Anand Vihar" }, geo: [28.64675, 77.318], kind: 'bus' },
    { id: 'isbt_skk', name: { en: "ISBT Sarai Kale Khan", hi: "सराय काले खाँ" }, geo: [28.5906, 77.25788], kind: 'bus' },
  ],
  hyderabad: [
    { id: 'sc_rly', name: { en: "Secunderabad", te: "సికింద్రాబాద్ జంక్షన్", hi: "सिकंदराबाद जंक्शन", ur: "سکندر آباد جنکشن" }, geo: [17.43386, 78.50205], kind: 'rail' },
    { id: 'hyb_rly', name: { en: "Hyderabad Deccan (Nampally)", te: "హైదరాబాద్ దక్కన్ నాంపల్లి", ur: "حیدرآباد دکن" }, geo: [17.39242, 78.4676], kind: 'rail' },
    { id: 'kcg_rly', name: { en: "Kacheguda" }, geo: [17.38927, 78.49918], kind: 'rail' },
    { id: 'lpi_rly', name: { en: "Lingampally" }, geo: [17.48362, 78.31684], kind: 'rail' },
    { id: 'chz_rly', name: { en: "Charlapalli", te: "చర్లపల్లి", ur: "چرلہ پلی" }, geo: [17.4586, 78.60661], kind: 'rail' },
    { id: 'mgbs_bus', name: { en: "MGBS", te: "ఎం.జి. బస్. స్టేషన్", ur: "مہاتما گاندھی بس اسٹیشن (ریڈ لائن)" }, geo: [17.37981, 78.48621], kind: 'bus' },
    { id: 'jbs_bus', name: { en: "JBS", te: "జె బి ఎస్" }, geo: [17.44882, 78.49648], kind: 'bus' },
  ],
  indore: [
    { id: 'indb_rly', name: { en: "Indore Junction", hi: "इंदौर जंक्शन" }, geo: [22.71701, 75.86847], kind: 'rail' },
    { id: 'sarwate_bus', name: { en: "Sarwate bus stand", hi: "सरवटे बस स्टैंड" }, geo: [22.71446, 75.86848], kind: 'bus' },
  ],
  jaipur: [
    { id: 'jp_rly', name: { en: "Jaipur Junction", hi: "जयपुर जंक्शन" }, geo: [26.92079, 75.78665], kind: 'rail' },
    { id: 'gadj_rly', name: { en: "Gandhinagar Jaipur" }, geo: [26.8728, 75.79922], kind: 'rail' },
    { id: 'sindhi_camp_bus', name: { en: "Sindhi Camp bus stand" }, geo: [26.9233, 75.80063], kind: 'bus' },
  ],
  kanpur: [
    { id: 'cnb_rly', name: { en: "Kanpur Central" }, geo: [26.45386, 80.35124], kind: 'rail' },
    { id: 'jhakarkati_bus', name: { en: "Jhakarkati bus stand" }, geo: [26.45042, 80.34022], kind: 'bus' },
  ],
  kochi: [
    { id: 'ers_rly', name: { en: "Ernakulam Junction" }, geo: [9.97061, 76.29097], kind: 'rail' },
    { id: 'erm_rly', name: { en: "Ernakulam Town", ml: "എറണാകുളം ടൗൺ" }, geo: [9.99166, 76.28636], kind: 'rail' },
    { id: 'awy_rly', name: { en: "Aluva" }, geo: [10.10804, 76.35632], kind: 'rail' },
    { id: 'vyttila_bus', name: { en: "Vyttila Mobility Hub" }, geo: [9.96956, 76.3211], kind: 'bus' },
    { id: 'ksrtc_ekm_bus', name: { en: "KSRTC Ernakulam", ml: "എറണാകുളം ബസ് സ്റ്റാൻഡ്" }, geo: [9.97755, 76.28898], kind: 'bus' },
  ],
  kolkata: [
    { id: 'howrah_rly', name: { en: "Howrah" }, geo: [22.58287, 88.34281], kind: 'rail' },
    { id: 'sealdah_rly', name: { en: "Sealdah", bn: "শিয়ালদহ", hi: "सियालदाह" }, geo: [22.56738, 88.37102], kind: 'rail' },
    { id: 'kolkata_rly', name: { en: "Kolkata (Chitpur)", bn: "কলকাতা স্টেশন বাস টার্মিনাল", hi: "कोलकाता स्टेशन बस टर्मिनल" }, geo: [22.60151, 88.38221], kind: 'rail' },
    { id: 'shalimar_rly', name: { en: "Shalimar" }, geo: [22.55515, 88.31539], kind: 'rail' },
    { id: 'esplanade_bus', name: { en: "Esplanade bus terminus" }, geo: [22.56256, 88.3498], kind: 'bus' },
    { id: 'karunamoyee_bus', name: { en: "Karunamoyee bus terminus", bn: "করুণাময়ী" }, geo: [22.58629, 88.42157], kind: 'bus' },
  ],
  lucknow: [
    { id: 'lko_rly', name: { en: "Lucknow Charbagh", hi: "चारबाग़ रेलवे स्टेशन", ur: "لکھنؤ چارباغ اسٹیشن" }, geo: [26.83242, 80.92311], kind: 'rail' },
    { id: 'ljn_rly', name: { en: "Lucknow Junction", hi: "लखनऊ जंक्शन", ur: "لکھنؤ جنکشن" }, geo: [26.83151, 80.9223], kind: 'rail' },
    { id: 'gomti_nagar_rly', name: { en: "Gomti Nagar" }, geo: [26.86117, 81.00392], kind: 'rail' },
    { id: 'alambagh_bus', name: { en: "Alambagh bus terminal" }, geo: [26.81954, 80.90681], kind: 'bus' },
    { id: 'kaiserbagh_bus', name: { en: "Kaiserbagh bus stand" }, geo: [26.85299, 80.92833], kind: 'bus' },
  ],
  meerut: [
    { id: 'mtc_rly', name: { en: "Meerut City", hi: "मेरठ नगर जंक्शन", ur: "میرٹھ نگر جنکشن" }, geo: [28.97897, 77.6757], kind: 'rail' },
    { id: 'mut_rly', name: { en: "Meerut Cantt" }, geo: [29.01653, 77.68769], kind: 'rail' },
    { id: 'bhaisali_bus', name: { en: "Bhaisali bus stand", hi: "भैंसाली बस स्टैंड" }, geo: [28.98932, 77.70136], kind: 'bus' },
  ],
  mumbai: [
    { id: 'csmt_rly', name: { en: "CSMT", mr: "छत्रपती शिवाजी महाराज टर्मिनस", hi: "छत्रपती शिवाजी महाराज टर्मिनस" }, geo: [18.94083, 72.83186], kind: 'rail' },
    { id: 'mmct', name: { en: "Mumbai Central", mr: "मुंबई सेंट्रल", hi: "मुंबई सेंट्रल" }, geo: [18.96959, 72.81932], kind: 'rail' },
    { id: 'dadar_rly', name: { en: "Dadar", mr: "दादर", hi: "दादर" }, geo: [19.02362, 72.83922], kind: 'rail' },
    { id: 'ltt', name: { en: "Lokmanya Tilak Terminus" }, geo: [19.07033, 72.89271], kind: 'rail' },
    { id: 'bdts', name: { en: "Bandra Terminus" }, geo: [19.06238, 72.84098], kind: 'rail' },
    { id: 'bvi', name: { en: "Borivali", mr: "बोरिवली", hi: "बोरिवली" }, geo: [19.22907, 72.85736], kind: 'rail' },
    { id: 'tna', name: { en: "Thane", mr: "ठाणे रेल्वे स्थानक", hi: "ठाणे रेल्वे स्टेशन" }, geo: [19.18461, 72.97103], kind: 'rail' },
    { id: 'mumbai_central_bus', name: { en: "Mumbai Central bus depot" }, geo: [18.9697, 72.8203], kind: 'bus', approx: true },
  ],
  nagpur: [
    { id: 'ngp_rly', name: { en: "Nagpur Junction" }, geo: [21.15237, 79.08824], kind: 'rail' },
    { id: 'ajni_rly', name: { en: "Ajni" }, geo: [21.1276, 79.08294], kind: 'rail' },
    { id: 'ganeshpeth_bus', name: { en: "Ganeshpeth bus stand" }, geo: [21.1406, 79.1012], kind: 'bus', approx: true },
  ],
  patna: [
    { id: 'pnbe_rly', name: { en: "Patna Junction", hi: "पटना जंक्शन" }, geo: [25.60321, 85.13769], kind: 'rail' },
    { id: 'rjpb_rly', name: { en: "Rajendra Nagar Terminal", hi: "राजेंद्र नगर टर्मिनल", ur: "راجندر نگر ٹرمینل" }, geo: [25.60301, 85.16235], kind: 'rail' },
    { id: 'pplj_rly', name: { en: "Patliputra Junction" }, geo: [25.62162, 85.06887], kind: 'rail' },
    { id: 'dnr_rly', name: { en: "Danapur", ur: "دانا پور" }, geo: [25.5823, 85.04632], kind: 'rail' },
    { id: 'isbt_patna', name: { en: "Patliputra bus terminal", hi: "पाटलिपुत्र बस टर्मिनल" }, geo: [25.57632, 85.18974], kind: 'bus' },
  ],
  pune: [
    { id: 'pune_rly', name: { en: "Pune Junction", mr: "पुणे जंक्शन", hi: "पुणे जंक्शन" }, geo: [18.52888, 73.87441], kind: 'rail' },
    { id: 'shivajinagar_rly', name: { en: "Shivajinagar" }, geo: [18.53047, 73.84857], kind: 'rail' },
    { id: 'swargate_bus', name: { en: "Swargate bus stand", mr: "स्वारगेट राज्य परिवहन महामंडळ बस स्थानक" }, geo: [18.49994, 73.85891], kind: 'bus' },
    { id: 'shivajinagar_bus', name: { en: "Shivajinagar bus stand", mr: "बजाज केटीएम" }, geo: [18.53875, 73.85145], kind: 'bus' },
  ],
  surat: [
    { id: 'st_rly', name: { en: "Surat" }, geo: [21.20388, 72.84168], kind: 'rail' },
    { id: 'udhna_rly', name: { en: "Udhna", hi: "उधना जंक्शन" }, geo: [21.17043, 72.85099], kind: 'rail' },
    { id: 'surat_bus', name: { en: "Surat Central bus station" }, geo: [21.20383, 72.83966], kind: 'bus' },
  ],
};
