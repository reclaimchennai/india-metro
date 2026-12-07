import type { L10n, Lang } from './types';
import { EXTRA } from './i18n.extra';
import { MORE } from './i18n.more';

export interface LangMeta {
  id: Lang;
  /** Short native label for the switcher. */
  label: string;
  /** Name in its own script. */
  native: string;
  /** Google Fonts family that covers the script (loaded on first use). */
  font?: string;
  rtl?: boolean;
  locale: string;
}

export const LANG_META: Record<Lang, LangMeta> = {
  en: { id: 'en', label: 'EN', native: 'English', locale: 'en-IN' },
  ta: { id: 'ta', label: 'த', native: 'தமிழ்', font: 'Noto Sans Tamil', locale: 'ta-IN' },
  hi: { id: 'hi', label: 'हि', native: 'हिन्दी', font: 'Noto Sans Devanagari', locale: 'hi-IN' },
  kn: { id: 'kn', label: 'ಕ', native: 'ಕನ್ನಡ', font: 'Noto Sans Kannada', locale: 'kn-IN' },
  pa: { id: 'pa', label: 'ਪੰ', native: 'ਪੰਜਾਬੀ', font: 'Noto Sans Gurmukhi', locale: 'pa-IN' },
  ur: { id: 'ur', label: 'اُ', native: 'اردو', font: 'Noto Nastaliq Urdu', rtl: true, locale: 'ur-IN' },
  mr: { id: 'mr', label: 'म', native: 'मराठी', font: 'Noto Sans Devanagari', locale: 'mr-IN' },
  bn: { id: 'bn', label: 'বা', native: 'বাংলা', font: 'Noto Sans Bengali', locale: 'bn-IN' },
  te: { id: 'te', label: 'తె', native: 'తెలుగు', font: 'Noto Sans Telugu', locale: 'te-IN' },
  ml: { id: 'ml', label: 'മ', native: 'മലയാളം', font: 'Noto Sans Malayalam', locale: 'ml-IN' },
  gu: { id: 'gu', label: 'ગુ', native: 'ગુજરાતી', font: 'Noto Sans Gujarati', locale: 'gu-IN' },
  or: { id: 'or', label: 'ଓ', native: 'ଓଡ଼ିଆ', font: 'Noto Sans Oriya', locale: 'or-IN' },
  as: { id: 'as', label: 'অ', native: 'অসমীয়া', font: 'Noto Sans Bengali', locale: 'as-IN' },
};

/** Every language, most widely spoken first (after English). */
export const ALL_LANGS: Lang[] = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa', 'as'];

/** The language menu: English, then the city's own languages, then everything else. */
export const langMenu = (cityLangs: Lang[] | undefined): { top: LangMeta[]; rest: LangMeta[] } => {
  const top: Lang[] = ['en', ...(cityLangs ?? []).filter((l) => l !== 'en')];
  return { top: top.map((l) => LANG_META[l]), rest: ALL_LANGS.filter((l) => !top.includes(l)).map((l) => LANG_META[l]) };
};


const loadedFonts = new Set<string>(['Noto Sans Tamil', 'Noto Sans Devanagari']);
/** Fetch a script's web font the first time that language is shown. */
export const ensureFont = (lang: Lang) => {
  const f = LANG_META[lang]?.font;
  if (!f || loadedFonts.has(f) || typeof document === 'undefined') return;
  loadedFonts.add(f);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}:wght@400;600;700&display=swap`;
  document.head.appendChild(link);
};

/** CSS font stack for a language's script (map labels, measurement). */
export const fontStack = (lang: Lang) => {
  const f = LANG_META[lang]?.font;
  return `'Schibsted Grotesk', ${f ? `'${f}', ` : ''}'Noto Sans Tamil', 'Noto Sans Devanagari', sans-serif`;
};

/** Resolve a localized string with English fallback. */
export const loc = (s: L10n | undefined, lang: Lang): string =>
  s ? (s[lang] ?? s.en) : '';

export const UI = {
  app_title: { en: 'India Metro', ta: 'இந்தியா மெட்ரோ', hi: 'भारत मेट्रो' },
  from: { en: 'From', ta: 'இருந்து', hi: 'से' },
  to: { en: 'To', ta: 'வரை', hi: 'तक' },
  choose_from: { en: 'Tap your start station', ta: 'தொடக்க நிலையத்தைத் தட்டவும்', hi: 'प्रारंभ स्टेशन चुनें' },
  choose_to: { en: 'Now tap your destination', ta: 'இப்போது சேருமிடத்தைத் தட்டவும்', hi: 'अब गंतव्य चुनें' },
  search_station: { en: 'Search station…', ta: 'நிலையம் தேடு…', hi: 'स्टेशन खोजें…' },
  min: { en: 'min', ta: 'நிமி', hi: 'मिनट' },
  km: { en: 'km', ta: 'கி.மீ', hi: 'किमी' },
  stops: { en: 'stops', ta: 'நிறுத்தங்கள்', hi: 'स्टॉप' },
  stop: { en: 'stop', ta: 'நிறுத்தம்', hi: 'स्टॉप' },
  token: { en: 'Token', ta: 'டோக்கன்', hi: 'टोकन' },
  card: { en: 'Card', ta: 'கார்டு', hi: 'कार्ड' },
  towards: { en: 'towards', ta: 'நோக்கி', hi: 'की ओर' },
  platform: { en: 'Platform', ta: 'நடைமேடை', hi: 'प्लेटफ़ॉर्म' },
  transfer_at: { en: 'Change at', ta: 'மாறவும்', hi: 'बदलें' },
  walk: { en: 'walk', ta: 'நடை', hi: 'पैदल' },
  board: { en: 'Board', ta: 'ஏறவும்', hi: 'चढ़ें' },
  car_front: { en: 'front car', ta: 'முன் பெட்டி', hi: 'अगला डिब्बा' },
  car_middle: { en: 'middle car', ta: 'நடு பெட்டி', hi: 'बीच का डिब्बा' },
  car_rear: { en: 'rear car', ta: 'பின் பெட்டி', hi: 'पिछला डिब्बा' },
  best_car_hint: { en: 'for quickest change', ta: 'விரைவான மாற்றத்திற்கு', hi: 'तेज़ बदलाव के लिए' },
  wait: { en: 'wait', ta: 'காத்திருப்பு', hi: 'प्रतीक्षा' },
  every: { en: 'every', ta: 'ஒவ்வொரு', hi: 'हर' },
  intermediate: { en: 'stations', ta: 'நிலையங்கள்', hi: 'स्टेशन' },
  closed: { en: 'Closed', ta: 'மூடப்பட்டது', hi: 'बंद' },
  service: { en: 'Service', ta: 'சேவை', hi: 'सेवा' },
  manage_service: { en: 'Manage service', ta: 'சேவையை நிர்வகி', hi: 'सेवा प्रबंधन' },
  close_station: { en: 'Close station', ta: 'நிலையத்தை மூடு', hi: 'स्टेशन बंद करें' },
  reopen: { en: 'Reopen', ta: 'மீண்டும் திற', hi: 'फिर खोलें' },
  skip_mode: { en: 'Trains skip it', ta: 'ரயில்கள் நிற்காது', hi: 'ट्रेनें नहीं रुकेंगी' },
  blocked_mode: { en: 'Line cut here', ta: 'பாதை துண்டிப்பு', hi: 'लाइन बाधित' },
  headway: { en: 'Train interval', ta: 'ரயில் இடைவெளி', hi: 'ट्रेन अंतराल' },
  normal: { en: 'Normal', ta: 'இயல்பு', hi: 'सामान्य' },
  alerts: { en: 'Alerts', ta: 'எச்சரிக்கைகள்', hi: 'अलर्ट' },
  add_alert: { en: 'Add alert', ta: 'எச்சரிக்கை சேர்', hi: 'अलर्ट जोड़ें' },
  first_train: { en: 'First train', ta: 'முதல் ரயில்', hi: 'पहली ट्रेन' },
  train_in: { en: 'Train in', ta: 'ரயில் வர', hi: 'ट्रेन आने में' },
  then_at: { en: 'then', ta: 'பிறகு', hi: 'फिर' },
  to_spare: { en: 'to spare', ta: 'நேரம் மீதம்', hi: 'का समय बचा' },
  tight_change: { en: 'Tight change', ta: 'நேரம் குறைவு', hi: 'कम समय' },
  next_train_leaves: { en: 'Next train leaves', ta: 'அடுத்த ரயில் புறப்படும் நேரம்', hi: 'अगली ट्रेन' },
  approx_times: { en: 'times estimated from average frequency', ta: 'சராசரி இடைவெளியிலிருந்து கணித்த நேரம்', hi: 'औसत अंतराल से अनुमानित समय' },
  connection_ended: { en: 'Last train on this line has left', ta: 'இந்தப் பாதையின் கடைசி ரயில் சென்றுவிட்டது', hi: 'इस लाइन की आखिरी ट्रेन जा चुकी' },
  station_info: { en: 'Station information', ta: 'நிலையத் தகவல்', hi: 'स्टेशन जानकारी' },
  entrances_h: { en: 'Entrances', ta: 'நுழைவாயில்கள்', hi: 'प्रवेश द्वार' },
  platforms_h: { en: 'Platforms', ta: 'நடைமேடைகள்', hi: 'प्लेटफ़ॉर्म' },
  lifts_h: { en: 'Lifts and escalators', ta: 'மின்தூக்கிகள், நகரும் படிக்கட்டுகள்', hi: 'लिफ़्ट और एस्केलेटर' },
  facilities_h: { en: 'Facilities', ta: 'வசதிகள்', hi: 'सुविधाएँ' },
  getting_here: { en: 'Getting here', ta: 'வந்து சேர', hi: 'यहाँ पहुँचना' },
  emergency_h: { en: 'Nearest help', ta: 'அருகிலுள்ள உதவி', hi: 'निकटतम सहायता' },
  station_map: { en: 'Station map', ta: 'நிலைய வரைபடம்', hi: 'स्टेशन मानचित्र' },
  opened_on: { en: 'Opened', ta: 'திறக்கப்பட்டது', hi: 'खुला' },
  sources_h: { en: 'Sources', ta: 'ஆதாரங்கள்', hi: 'स्रोत' },
  delays: { en: 'Train delays', ta: 'ரயில் தாமதங்கள்', hi: 'ट्रेन की देरी' },
  lifts_n: { en: 'lifts', ta: 'மின்தூக்கிகள்', hi: 'लिफ़्ट' },
  escalators_n: { en: 'escalators', ta: 'நகரும் படிக்கட்டுகள்', hi: 'एस्केलेटर' },
  show_all: { en: 'Show all', ta: 'அனைத்தும்', hi: 'सब दिखाएँ' },
  install_title: { en: 'Install India Metro', ta: 'இந்தியா மெட்ரோவை நிறுவுக', hi: 'इंडिया मेट्रो इंस्टॉल करें' },
  install_body: { en: 'Opens instantly from your home screen and works offline.', ta: 'முகப்புத் திரையிலிருந்து உடனே திறக்கும்; இணையமின்றியும் இயங்கும்.', hi: 'होम स्क्रीन से तुरंत खुलता है, ऑफ़लाइन भी चलता है।' },
  install_ios: { en: 'Tap Share, then “Add to Home Screen”.', ta: 'பகிர் → “முகப்புத் திரையில் சேர்” என்பதைத் தட்டவும்.', hi: 'शेयर दबाएँ, फिर “होम स्क्रीन में जोड़ें”।' },
  install_go: { en: 'Install', ta: 'நிறுவு', hi: 'इंस्टॉल' },
  tomorrow: { en: 'tomorrow', ta: 'நாளை', hi: 'कल' },
  departing: { en: 'Departing', ta: 'புறப்படுகிறது', hi: 'रवाना हो रही है' },
  last_train: { en: 'Last train', ta: 'கடைசி ரயில்', hi: 'आख़िरी ट्रेन' },
  last_train_warning: { en: 'Last trains have departed on part of this route', ta: 'இப்பாதையின் சில பகுதிகளில் கடைசி ரயில்கள் சென்றுவிட்டன', hi: 'इस मार्ग के कुछ हिस्सों में आख़िरी ट्रेनें जा चुकी हैं' },
  route_via: { en: 'via', ta: 'வழியாக', hi: 'के रास्ते' },
  faster: { en: 'Fastest', ta: 'வேகமானது', hi: 'सबसे तेज़' },
  alternative: { en: 'Alternative', ta: 'மாற்று', hi: 'विकल्प' },
  no_route: { en: 'No route available — check closures', ta: 'பாதை இல்லை — மூடல்களைச் சரிபார்க்கவும்', hi: 'कोई मार्ग उपलब्ध नहीं — बंद स्टेशन देखें' },
  swap: { en: 'Swap', ta: 'இடமாற்று', hi: 'अदला-बदली' },
  clear: { en: 'Clear', ta: 'அழி', hi: 'हटाएं' },
  posters: { en: 'Posters to download', ta: 'பதிவிறக்க சுவரொட்டிகள்', hi: 'डाउनलोड के लिए पोस्टर', kn: 'ಡೌನ್‌ಲೋಡ್‌ಗೆ ಪೋಸ್ಟರ್‌ಗಳು', pa: 'ਡਾਊਨਲੋਡ ਲਈ ਪੋਸਟਰ', ur: 'ڈاؤن لوڈ کے لیے پوسٹر', mr: 'डाउनलोडसाठी पोस्टर', bn: 'ডাউনলোডের জন্য পোস্টার', te: 'డౌన్‌లోడ్ కోసం పోస్టర్లు', ml: 'ഡൗൺലോഡിനുള്ള പോസ്റ്ററുകൾ', gu: 'ડાઉનલોડ માટે પોસ્ટર' },
  builder: { en: 'Draw or redesign this map', ta: 'இந்த வரைபடத்தை வரையுங்கள், மாற்றுங்கள்', hi: 'यह नक्शा बनाएँ या बदलें', kn: 'ಈ ನಕ್ಷೆಯನ್ನು ರಚಿಸಿ ಅಥವಾ ಬದಲಿಸಿ', pa: 'ਇਹ ਨਕਸ਼ਾ ਬਣਾਓ ਜਾਂ ਬਦਲੋ', ur: 'یہ نقشہ بنائیں یا بدلیں', mr: 'हा नकाशा काढा किंवा बदला', bn: 'এই মানচিত্র আঁকুন বা বদলান', te: 'ఈ మ్యాప్‌ను గీయండి లేదా మార్చండి', ml: 'ഈ മാപ്പ് വരയ്ക്കുക, മാറ്റുക', gu: 'આ નકશો દોરો અથવા બદલો' },
  closure_poster: { en: 'Download the closure poster', ta: 'மூடல் சுவரொட்டியைப் பதிவிறக்கு', hi: 'बंद स्टेशनों का पोस्टर डाउनलोड करें', pa: 'ਬੰਦ ਸਟੇਸ਼ਨਾਂ ਦਾ ਪੋਸਟਰ ਡਾਊਨਲੋਡ ਕਰੋ', ur: 'بندش کا پوسٹر ڈاؤن لوڈ کریں' },
  reopened: { en: 'All stations open again · interchange available', ta: 'அனைத்து நிலையங்களும் மீண்டும் திறப்பு · மாறுதல் வசதி உண்டு', hi: 'सभी स्टेशन फिर से खुले · इंटरचेंज उपलब्ध', pa: 'ਸਾਰੇ ਸਟੇਸ਼ਨ ਮੁੜ ਖੁੱਲ੍ਹੇ · ਇੰਟਰਚੇਂਜ ਉਪਲਬਧ', ur: 'تمام اسٹیشن دوبارہ کھل گئے · انٹرچینج دستیاب' },
  share: { en: 'Share', ta: 'பகிர்', hi: 'शेयर करें', kn: 'ಹಂಚಿಕೊಳ್ಳಿ', pa: 'ਸਾਂਝਾ ਕਰੋ', ur: 'شیئر کریں', mr: 'शेअर करा', bn: 'শেয়ার করুন', te: 'షేర్ చేయండి', ml: 'പങ്കിടുക', gu: 'શેર કરો' },
  link_copied: { en: 'Link copied', ta: 'இணைப்பு நகலெடுக்கப்பட்டது', hi: 'लिंक कॉपी हो गया', kn: 'ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ', pa: 'ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ', ur: 'لنک کاپی ہو گیا', mr: 'लिंक कॉपी झाली', bn: 'লিঙ্ক কপি হয়েছে', te: 'లింక్ కాపీ అయింది', ml: 'ലിങ്ക് പകർത്തി', gu: 'લિંક કૉપિ થઈ' },
  city: { en: 'City', ta: 'நகரம்', hi: 'शहर' },
  interchange: { en: 'Interchange', ta: 'மாறும் நிலையம்', hi: 'इंटरचेंज' },
  station_closed_msg: { en: 'This station is closed', ta: 'இந்த நிலையம் மூடப்பட்டுள்ளது', hi: 'यह स्टेशन बंद है' },
  lines: { en: 'lines', ta: 'வழித்தடங்கள்', hi: 'लाइनें' },
  stations_count: { en: 'stations', ta: 'நிலையங்கள்', hi: 'स्टेशन' },
  disruption_active: { en: 'Service changes active', ta: 'சேவை மாற்றங்கள் அமலில்', hi: 'सेवा परिवर्तन सक्रिय' },
  reset_all: { en: 'Reset all to normal', ta: 'அனைத்தையும் இயல்பாக்கு', hi: 'सब सामान्य करें' },
  done: { en: 'Done', ta: 'முடிந்தது', hi: 'हो गया' },
  minutes_short: { en: 'm', ta: 'நி', hi: 'मि' },
  depart_now: { en: 'Leaving now', ta: 'இப்போது புறப்பட்டால்', hi: 'अभी निकलें तो' },
  schematic: { en: 'Schematic', ta: 'வரைபடம்', hi: 'योजनाबद्ध' },
  geographic: { en: 'Geographic', ta: 'புவியியல்', hi: 'भौगोलिक' },
  future_lines: { en: 'Future lines', ta: 'வரவிருக்கும் வழித்தடங்கள்', hi: 'भावी लाइनें' },
  under_construction: { en: 'Under construction', ta: 'கட்டுமானத்தில்', hi: 'निर्माणाधीन' },
  planned: { en: 'Planned', ta: 'திட்டமிடப்பட்டது', hi: 'प्रस्तावित' },
  opens: { en: 'Opens', ta: 'திறப்பு', hi: 'खुलेगा' },
  expected: { en: 'expected', ta: 'எதிர்பார்ப்பு', hi: 'अनुमानित' },
  not_yet_served: { en: 'Trains pass without stopping', ta: 'ரயில்கள் நிற்காமல் செல்லும்', hi: 'ट्रेनें बिना रुके गुज़रती हैं' },
  timeline: { en: 'Coming soon', ta: 'விரைவில்', hi: 'जल्द आ रहा है' },
  open_now: { en: 'In service', ta: 'சேவையில்', hi: 'सेवा में' },
  route_from_here: { en: 'From here', ta: 'இங்கிருந்து', hi: 'यहाँ से' },
  route_to_here: { en: 'To here', ta: 'இங்கு வரை', hi: 'यहाँ तक' },
  stations_short: { en: 'stns', ta: 'நிலை.', hi: 'स्टे.' },
  map_data: { en: 'Map data', ta: 'வரைபடத் தரவு', hi: 'मानचित्र डेटा' },
  as_of: { en: 'as of', ta: 'நிலவரம்', hi: 'स्थिति' },
  entry_mode: { en: 'Entry/exit closed', ta: 'நுழைவு/வெளியேற்றம் மூடல்', hi: 'प्रवेश/निकास बंद' },
  interchange_available: { en: 'interchange available', ta: 'மாற்றுவசதி உண்டு', hi: 'इंटरचेंज उपलब्ध' },
  official_closures: { en: 'Official closures', ta: 'அதிகாரப்பூர்வ மூடல்கள்', hi: 'आधिकारिक बंदी' },
  until: { en: 'until', ta: 'வரை', hi: 'तक' },
  notice_from: { en: 'from', ta: 'முதல்', hi: 'से' },
  geo_hint: { en: 'Real geography — stations at true positions', ta: 'உண்மையான புவியியல் — நிலையங்கள் சரியான இடத்தில்', hi: 'वास्तविक भूगोल — स्टेशन सही स्थान पर' },
  // Riding along (RideAlong.tsx): large type for riders who cannot hear the announcements. Tamil and Hindi want a native reader's eye.
  ride_along: { en: 'Ride along', ta: 'பயணத்தைப் பின்தொடர்', hi: 'सफ़र के साथ चलें' },
  ride_trial: { en: 'Trial', ta: 'சோதனை', hi: 'परीक्षण' },
  // How full trains usually are (src/core/crowd.ts, Delhi from DMRC's ridership): three words, the people icon green, orange or red
  crowd_sit: { en: 'Sitting', ta: 'உட்காரலாம்', hi: 'बैठने की जगह' },
  crowd_stand: { en: 'Standing', ta: 'நின்றபடி', hi: 'खड़े होकर' },
  crowd_squeeze: { en: 'The great squeeze', ta: 'கடும் நெரிசல்', hi: 'ठसाठस भीड़' },
  ride_intro: {
    en: 'Shows the next stop in large type and buzzes before yours, for when you cannot hear the announcements. It follows the train by the phone’s motion sensor, and by GPS above ground. Nothing leaves this phone. Keep this screen open. It is a trial: check the station signs too.',
    ta: 'அறிவிப்புகளைக் கேட்க முடியாதபோது, அடுத்த நிறுத்தத்தைப் பெரிய எழுத்தில் காட்டும்; உங்கள் நிறுத்தத்திற்கு முன் அதிர்வு தரும். கைபேசியின் அசைவு உணரி மூலமும், தரைக்கு மேல் GPS மூலமும் ரயிலைப் பின்தொடர்கிறது. எதுவும் இந்தக் கைபேசியை விட்டு வெளியே செல்லாது. இந்தத் திரையைத் திறந்தே வைக்கவும். இது சோதனை நிலையில் உள்ளது: நிலையப் பலகைகளையும் பாருங்கள்.',
    hi: 'जब घोषणाएँ सुनाई न दें, तब अगला स्टेशन बड़े अक्षरों में दिखाता है और आपके स्टेशन से पहले फ़ोन कंपन करता है। यह फ़ोन के मोशन सेंसर से, और ज़मीन के ऊपर GPS से, ट्रेन के साथ चलता है। कुछ भी इस फ़ोन से बाहर नहीं जाता। यह स्क्रीन खुली रखें। यह परीक्षण है: स्टेशन के बोर्ड भी देखें।',
  },
  ride_start: { en: 'Start', ta: 'தொடங்கு', hi: 'शुरू करें' },
  ride_next: { en: 'Next stop', ta: 'அடுத்த நிறுத்தம்', hi: 'अगला स्टेशन' },
  ride_at: { en: 'Now at', ta: 'இப்போது', hi: 'अभी' },
  ride_held: { en: 'Stopped between stations', ta: 'நிலையங்களுக்கு இடையே நிற்கிறது', hi: 'स्टेशनों के बीच रुकी है' },
  ride_board: { en: 'Board the train', ta: 'ரயிலில் ஏறவும்', hi: 'ट्रेन में चढ़ें' },
  ride_walk_to: { en: 'Walk to', ta: 'நடந்து செல்லவும்:', hi: 'पैदल जाएँ:' },
  ride_get_off_next: { en: 'Get off at the next stop', ta: 'அடுத்த நிறுத்தத்தில் இறங்கவும்', hi: 'अगले स्टेशन पर उतरें' },
  ride_get_off: { en: 'Get off here', ta: 'இங்கே இறங்கவும்', hi: 'यहाँ उतरें' },
  ride_change_here: { en: 'Change trains here', ta: 'இங்கே ரயில் மாறவும்', hi: 'यहाँ ट्रेन बदलें' },
  ride_change_next: { en: 'Change trains at the next stop', ta: 'அடுத்த நிறுத்தத்தில் ரயில் மாறவும்', hi: 'अगले स्टेशन पर ट्रेन बदलें' },
  ride_not_yet: { en: 'Not yet: the train has stopped before the station', ta: 'இன்னும் இல்லை: ரயில் நிலையத்திற்கு முன் நின்றுள்ளது', hi: 'अभी नहीं: ट्रेन स्टेशन से पहले रुकी है' },
  ride_arrived: { en: 'You have arrived', ta: 'வந்து சேர்ந்தீர்கள்', hi: 'आप पहुँच गए' },
  ride_train_left: { en: 'The train is moving', ta: 'ரயில் புறப்பட்டது', hi: 'ट्रेन चल पड़ी' },
  ride_tap_stop: { en: 'Wrong? Tap the stop the train is at', ta: 'தவறா? ரயில் இருக்கும் நிறுத்தத்தைத் தட்டவும்', hi: 'ग़लत है? जिस स्टेशन पर ट्रेन है, उसे टैप करें' },
  ride_src_sensor: { en: 'Following the train by its motion', ta: 'ரயிலின் அசைவை வைத்துப் பின்தொடர்கிறது', hi: 'ट्रेन की हलचल से पता चल रहा है' },
  ride_src_gps: { en: 'Placed by GPS', ta: 'GPS மூலம்', hi: 'GPS से' },
  ride_src_rider: { en: 'As you said', ta: 'நீங்கள் சொன்னபடி', hi: 'जैसा आपने बताया' },
  ride_src_clock: { en: 'By the clock only: check the station signs', ta: 'நேரக் கணக்கு மட்டும்: நிலையப் பலகைகளைப் பாருங்கள்', hi: 'सिर्फ़ घड़ी के हिसाब से: स्टेशन के बोर्ड देखें' },
  ride_unsure: { en: 'Not sure: check the station signs', ta: 'உறுதியில்லை: நிலையப் பலகைகளைப் பாருங்கள்', hi: 'पक्का नहीं: स्टेशन के बोर्ड देखें' },
  ride_no_sensor: { en: 'This device gives no motion: tap as the train moves', ta: 'இந்தக் கருவியில் அசைவு உணரி இல்லை: ரயில் நகரும்போது தட்டவும்', hi: 'इस डिवाइस में मोशन सेंसर नहीं: ट्रेन चलने पर टैप करें' },
  ride_no_buzz: { en: 'This phone cannot buzz from a web page: watch the screen', ta: 'இந்தக் கைபேசி வலைப்பக்கத்திலிருந்து அதிர்வு தராது: திரையைப் பாருங்கள்', hi: 'यह फ़ोन वेब पेज से कंपन नहीं कर सकता: स्क्रीन देखते रहें' },
  ride_record: { en: 'Record this ride (to tune the sensor)' },
  ride_mark_station: { en: 'Doors open at a station' },
  ride_mark_moving: { en: 'Train moving' },
  ride_mark_hold: { en: 'Stopped, not at a station' },
  ride_save: { en: 'Save recording' },
} as const;

export type UIKey = keyof typeof UI;

export const t = (key: UIKey, lang: Lang): string =>
  (UI[key] as L10n)[lang] ?? EXTRA[lang]?.[key] ?? MORE[lang]?.[key] ?? UI[key].en;

const LOCALE = (l: Lang) => LANG_META[l].locale;

/**
 * Human form of an expected-opening value: "2027" → "2027",
 * "2027-Q1" → "Q1 2027", "2027-03" → "Mar 2027", "2026-10-11" → "11 Oct 2026".
 */
export const formatOpens = (opens: string, lang: Lang): string => {
  const q = /^(\d{4})-Q([1-4])$/.exec(opens);
  if (q) return `Q${q[2]} ${q[1]}`;
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(opens);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : 1);
    const opts: Intl.DateTimeFormatOptions = m[3]
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { month: 'short', year: 'numeric' };
    const s = new Intl.DateTimeFormat(LOCALE(lang), opts).format(d);
    return /\bM\d/.test(s) ? new Intl.DateTimeFormat('en-IN', opts).format(d) : s;
  }
  return opens;
};

/**
 * Short date-time ("10 Oct, 10:00 pm") in the reader's language. Some
 * browsers lack month names for some Indian locales and emit "M10"; fall
 * back to the English (India) form when that happens.
 */
/** dateOnlyAtMidnight: a start at midnight means the whole day, so show the date alone. */
export const formatDateTime = (iso: string, lang: Lang, dateOnlyAtMidnight = false): string => {
  const opts: Intl.DateTimeFormatOptions = dateOnlyAtMidnight && /T00:00(:00)?/.test(iso)
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' };
  const d = new Date(iso);
  const s = new Intl.DateTimeFormat(LOCALE(lang), opts).format(d);
  return /\bM\d/.test(s) ? new Intl.DateTimeFormat('en-IN', opts).format(d) : s;
};
