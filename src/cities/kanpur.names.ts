import type { L10n } from '../core/types';

// Urdu station names — OSM has no name:ur here; standard Urdu spellings of the place
// names, hand-transliterated (approximate — replace with UPMRC signage where available).
export const kanpurNames: Record<string, Partial<L10n>> = {
  iit_kanpur: { ur: 'آئی آئی ٹی کانپور' },
  kalyanpur: { ur: 'کلیان پور' },
  spm_hospital: { ur: 'ایس پی ایم ہسپتال' },
  vishwavidyalaya: { ur: 'وشوودیالیہ' },
  gurudev_chauraha: { ur: 'گرودیو چوراہا' },
  geeta_nagar: { ur: 'گیتا نگر' },
  rawatpur: { ur: 'راوت پور' },
  llr_hospital: { ur: 'ایل ایل آر ہسپتال' },
  moti_jheel: { ur: 'موتی جھیل' },
  chunniganj: { ur: 'چنی گنج' },
  naveen_market: { ur: 'نوین مارکیٹ' },
  bada_chauraha: { ur: 'بڑا چوراہا' },
  nayaganj: { ur: 'نیا گنج' },
  kanpur_central: { ur: 'کانپور سینٹرل' },
  jhakarkati: { ur: 'جھکرکٹی بس ٹرمینل' },
  transport_nagar: { ur: 'ٹرانسپورٹ نگر' },
  bara_devi: { ur: 'بارہ دیوی' },
  kidwai_nagar: { ur: 'قدوائی نگر' },
  vasant_vihar: { ur: 'وسنت وہار' },
  baudh_nagar: { ur: 'بودھ نگر' },
  naubasta: { ur: 'نوبستہ' },
  agriculture_university: { ur: 'زرعی یونیورسٹی' },
  kakadeo: { ur: 'کاکا دیو' },
  double_pulia: { ur: 'ڈبل پلیا' },
  vijay_nagar: { ur: 'وجے نگر چوراہا' },
  shastri_chowk: { ur: 'شاستری چوک' },
  barra_7: { ur: 'برا-7' },
  barra_8: { ur: 'برا-8' },
};
