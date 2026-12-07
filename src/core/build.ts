/** The suburban rail map (vite.suburban.config.ts): the same app with its own cities, under /suburban/. */
export const SUBURBAN = import.meta.env?.VITE_SUBURBAN === '1';
/** Path the app is served under, without a trailing slash ('' for the metro map). */
export const BASE = SUBURBAN ? '/suburban' : '';
