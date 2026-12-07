import type { L10n } from '../core/types';

// Urdu station names (Urdu is Bihar's second official language) — OSM has no name:ur
// here; standard Urdu spellings, hand-transliterated (approximate — replace with PMRCL
// signage where available).
export const patnaNames: Record<string, Partial<L10n>> = {
  patna_junction: { ur: 'پٹنہ جنکشن' },
  akashvani: { ur: 'آکاش وانی' },
  gandhi_maidan: { ur: 'گاندھی میدان' },
  pmch: { ur: 'پی ایم سی ایچ' },
  patna_science_college: { ur: 'پٹنہ سائنس کالج' },
  moin_ul_haq_stadium: { ur: 'معین الحق اسٹیڈیم' },
  rajendra_nagar: { ur: 'راجندر نگر' },
  malahi_pakri: { ur: 'ملاہی پکڑی' },
  khemnichak: { ur: 'کھیمنی چک' },
  bhootnath: { ur: 'بھوت ناتھ' },
  zero_mile: { ur: 'زیرو مائل' },
  patliputra_bus_terminal: { ur: 'پاٹلی پتر بس ٹرمینل' },
  danapur_cantonment: { ur: 'دانا پور کنٹونمنٹ' },
  saguna_mor: { ur: 'سگونا موڑ' },
  rps_mor: { ur: 'آر پی ایس موڑ' },
  patliputra: { ur: 'پاٹلی پتر' },
  rukanpura: { ur: 'رکن پورہ' },
  raja_bazar: { ur: 'راجہ بازار' },
  patna_zoo: { ur: 'پٹنہ چڑیا گھر' },
  vikas_bhawan: { ur: 'وکاس بھون' },
  vidyut_bhawan: { ur: 'ودیت بھون' },
  mithapur: { ur: 'میٹھا پور' },
  ramkrishna_nagar: { ur: 'رام کرشن نگر' },
  jaganpura: { ur: 'جگن پورہ' },
};
