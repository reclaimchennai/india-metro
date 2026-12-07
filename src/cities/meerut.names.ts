import type { L10n } from '../core/types';

// Urdu station names — OSM has no name:ur here; standard Urdu spellings, hand-
// transliterated (approximate — replace with NCRTC signage where available).
export const meerutNames: Record<string, Partial<L10n>> = {
  meerut_south: { ur: 'میرٹھ ساؤتھ' },
  partapur: { ur: 'پرتاپور' },
  rithani: { ur: 'رٹھانی' },
  shatabdi_nagar: { ur: 'شتابدی نگر' },
  brahmapuri: { ur: 'برہم پوری' },
  meerut_central: { ur: 'میرٹھ سینٹرل' },
  bhaisali: { ur: 'بھینسالی' },
  begumpul: { ur: 'بیگم پل' },
  mes_colony: { ur: 'ایم ای ایس کالونی' },
  daurli: { ur: 'ڈورلی' },
  meerut_north: { ur: 'میرٹھ نارتھ' },
  modipuram: { ur: 'مودی پورم' },
  modipuram_depot: { ur: 'مودی پورم ڈپو' },
};
