import type { L10n } from '../core/types';

// Urdu station names. OSM carries name:ur only for Charbagh; the rest are standard Urdu
// spellings of the place names, hand-transliterated (approximate — replace with UPMRC
// signage where available).
export const lucknowNames: Record<string, Partial<L10n>> = {
  ccs_airport: { ur: 'سی سی ایس ایئرپورٹ' },
  amausi: { ur: 'اموسی' },
  transport_nagar: { ur: 'ٹرانسپورٹ نگر' },
  krishna_nagar: { ur: 'کرشنا نگر' },
  singar_nagar: { ur: 'سنگار نگر' },
  alambagh: { ur: 'عالم باغ' },
  alambagh_bus_station: { ur: 'عالم باغ بس اسٹیشن' },
  mawaiya: { ur: 'مویا' },
  durgapuri: { ur: 'درگاپوری' },
  charbagh: { ur: 'چارباغ' },
  hussainganj: { ur: 'حسین گنج' },
  sachivalaya: { ur: 'سچیوالیہ' },
  hazratganj: { ur: 'حضرت گنج' },
  kd_singh_babu_stadium: { ur: 'کے ڈی سنگھ بابو اسٹیڈیم' },
  vishwavidyalaya: { ur: 'وشوودیالیہ' },
  it_college: { ur: 'آئی ٹی کالج' },
  badshah_nagar: { ur: 'بادشاہ نگر' },
  lekhraj_market: { ur: 'لیکھ راج مارکیٹ' },
  bhootnath_market: { ur: 'بھوت ناتھ مارکیٹ' },
  indira_nagar: { ur: 'اندرا نگر' },
  munshipulia: { ur: 'منشی پلیا' },
  gautam_buddha_marg: { ur: 'گوتم بدھ مارگ' },
  aminabad: { ur: 'امین آباد' },
  pandeyganj: { ur: 'پانڈے گنج' },
  city_railway_station: { ur: 'سٹی ریلوے اسٹیشن' },
  medical_chauraha: { ur: 'میڈیکل چوراہا' },
  nawazganj: { ur: 'چوک' },
  thakurganj: { ur: 'ٹھاکر گنج' },
  balaganj: { ur: 'بالا گنج' },
  sarfarazganj: { ur: 'سرفراز گنج' },
  musabagh: { ur: 'موسیٰ باغ' },
  vasant_kunj: { ur: 'وسنت کنج' },
};
