import type { FareTable } from '../core/types';
import { NCRTC_PAIRS } from './ncrtc.fares';

/** The Namo Bharat on both maps it appears on: Delhi's metro map and the suburban map. */
export const RRTS_STYLE = {
  short: 'NB', color: '#e4572e', colorDark: '#ff8159',
  name: { en: 'Namo Bharat (Delhi–Meerut RRTS)', hi: 'नमो भारत (दिल्ली–मेरठ आरआरटीएस)' },
};

/**
 * Standard class: NCRTC's own fare for every pair of stations (scripts/ncrtc_fares.py; ₹20 to ₹210 Sarai Kale
 * Khan–Modipuram). The slabs, fitted to it by distance, cover a stop not yet in NCRTC's list (Jangpura).
 */
export const RRTS_FARES: FareTable = {
  mode: 'distance', cardDiscount: 0, pairs: NCRTC_PAIRS,
  slabs: [
    ...Array.from({ length: 15 }, (_, i) => ({ upTo: Math.round((5 + (i * 50.6) / 14) * 10) / 10, fare: 20 + i * 10 })),
    ...Array.from({ length: 5 }, (_, i) => ({ upTo: i === 4 ? 999 : Math.round((55.6 + ((i + 1) * 26.4) / 5) * 10) / 10, fare: 170 + i * 10 })),
  ],
};
