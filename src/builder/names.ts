import type { L10n, Lang } from '../core/types';
import { ALL_LANGS } from '../core/i18n';
import { fromDevanagari, toDevanagari } from '../core/translit';

/**
 * Names in every language for stations a user adds. English (as typed, or
 * the street map's place name) is spelled out in Devanagari by Indian
 * place-name habits, then carried into each script. The result is a first
 * draft: the builder marks these names "auto" until someone edits them.
 */

const WORDS: Record<string, string> = {
  central: 'सेंट्रल', airport: 'एयरपोर्ट', park: 'पार्क', road: 'रोड', college: 'कॉलेज', beach: 'बीच', fort: 'फोर्ट',
  high: 'हाई', court: 'कोर्ट', government: 'गवर्नमेंट', estate: 'एस्टेट', junction: 'जंक्शन', station: 'स्टेशन', bus: 'बस',
  terminus: 'टर्मिनस', stand: 'स्टैंड', stadium: 'स्टेडियम', hospital: 'हॉस्पिटल', university: 'यूनिवर्सिटी', market: 'मार्केट',
  gate: 'गेट', lights: 'लाइट्स', thousand: 'थाउज़ेंड', east: 'ईस्ट', west: 'वेस्ट', north: 'नॉर्थ', south: 'साउथ', new: 'न्यू',
  old: 'ओल्ड', nagar: 'नगर', bridge: 'ब्रिज', tower: 'टावर', square: 'स्क्वायर', circle: 'सर्कल', cross: 'क्रॉस', colony: 'कॉलोनी',
  sector: 'सेक्टर', phase: 'फेज़', metro: 'मेट्रो', city: 'सिटी', centre: 'सेंटर', center: 'सेंटर', mall: 'मॉल', temple: 'टेम्पल',
  main: 'मेन', lake: 'लेक', hills: 'हिल्स', hill: 'हिल', island: 'आइलैंड', port: 'पोर्ट', harbour: 'हार्बर', museum: 'म्यूज़ियम',
  zoo: 'ज़ू', garden: 'गार्डन', gardens: 'गार्डन्स', avenue: 'एवेन्यू', street: 'स्ट्रीट', depot: 'डिपो', medical: 'मेडिकल',
  institute: 'इंस्टीट्यूट', technology: 'टेक्नोलॉजी', industrial: 'इंडस्ट्रियल', corporation: 'कॉर्पोरेशन', office: 'ऑफ़िस',
  secretariat: 'सचिवालय', assembly: 'असेंबली', collectorate: 'कलेक्टरेट', st: 'सेंट', saint: 'सेंट', mount: 'माउंट',
  thomas: 'थॉमस', college_: 'कॉलेज', railway: 'रेलवे', international: 'इंटरनेशनल', domestic: 'डोमेस्टिक', terminal: 'टर्मिनल',
  tech: 'टेक', it: 'आईटी', corridor: 'कॉरिडोर', ring: 'रिंग', outer: 'आउटर', inner: 'इनर', layout: 'लेआउट', town: 'टाउन',
  hall: 'हॉल', nehru: 'नेहरू', gandhi: 'गांधी', indira: 'इंदिरा', rajiv: 'राजीव', anna: 'अन्ना', and: 'एंड', of: 'ऑफ़', the: 'द',
  express: 'एक्सप्रेस', highway: 'हाईवे', river: 'रिवर', front: 'फ्रंट', palace: 'पैलेस', race: 'रेस', course: 'कोर्स',
  cantonment: 'कैंटोनमेंट', line: 'लाइन', cantt: 'कैंट', depot_: 'डिपो', sports: 'स्पोर्ट्स', complex: 'कॉम्प्लेक्स', world: 'वर्ल्ड', trade: 'ट्रेड',
};

const CONS: [string, string][] = [
  ['ksh', 'क्ष'], ['chh', 'छ'], ['tch', 'च'], ['sch', 'स्क'],
  ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['zh', 'ळ'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'ट'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['f', 'फ'], ['b', 'ब'],
  ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['z', 'ज़'], ['q', 'क़'], ['x', 'क्स'],
];
const VOW: [string, string, string][] = [
  ['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ei', 'ई', 'ी'], ['ey', 'ए', 'े'], ['ay', 'ए', 'े'],
  ['oo', 'ऊ', 'ू'], ['ou', 'औ', 'ौ'], ['ow', 'औ', 'ौ'], ['oa', 'ओ', 'ो'], ['ie', 'ई', 'ी'],
  ['a', 'अ', ''], ['e', 'ए', 'े'], ['i', 'इ', 'ि'], ['o', 'ओ', 'ो'], ['u', 'उ', 'ु'],
];
const HAL = '्';

const LETTERS: Record<string, string> = {
  a: 'ए', b: 'बी', c: 'सी', d: 'डी', e: 'ई', f: 'एफ', g: 'जी', h: 'एच', i: 'आई', j: 'जे', k: 'के', l: 'एल', m: 'एम',
  n: 'एन', o: 'ओ', p: 'पी', q: 'क्यू', r: 'आर', s: 'एस', t: 'टी', u: 'यू', v: 'वी', w: 'डब्ल्यू', x: 'एक्स', y: 'वाई', z: 'ज़ेड',
};

/** One word of an Indian place name, spelled in Devanagari. `dental`: th → त (South Indian names). */
const word = (w: string, dental: boolean): string => {
  const lw = w.toLowerCase();
  if (WORDS[lw]) return WORDS[lw];
  // initials (PN Pudur, KK Nagar, MGR): letter names
  if (/^[A-Z]{1,4}\.?$/.test(w.replace(/\./g, '')) && w.length <= 5 && w === w.toUpperCase()) return [...lw.replace(/\./g, '')].map((c) => LETTERS[c] ?? c).join('');
  let s = lw.replace(/[^a-z]/g, '');
  if (!s) return w;
  // silent final e after one consonant (Egmore, College)
  if (s.length > 4 && /[aeiou][bcdfgklmnprstvz]e$/.test(s) && !/ee$/.test(s)) s = s.slice(0, -1);
  let out = '';
  let i = 0;
  let prevCons = false;
  while (i < s.length) {
    // gu + i is one sound (Guindy, Guide)
    if (s[i] === 'u' && s[i + 1] === 'i' && s[i - 1] === 'g') { i++; continue; }
    // vowels
    const v = VOW.find(([k]) => s.startsWith(k, i));
    // 'y' between consonants or at the end is a vowel
    if (s[i] === 'y' && prevCons && (i === s.length - 1 || !/[aeiou]/.test(s[i + 1]))) {
      out += i === s.length - 1 ? 'ी' : 'ै';
      i++; prevCons = false; continue;
    }
    if (v) {
      let [, ind, mat] = v;
      const end = i + v[0].length >= s.length;
      if (v[0] === 'a' && end && prevCons && s.length > 2) mat = 'ा';           // Anna, Nagara: a final a is long
      if (v[0] === 'i' && end && prevCons) mat = 'ी';                           // final i is long in Hindi spelling
      if (v[0] === 'u' && end && prevCons) mat = 'ू';
      out += prevCons ? mat : ind;
      i += v[0].length; prevCons = false; continue;
    }
    // doubled consonant: one half-letter then the letter
    // South Indian spellings: th is the dental t, a plain d is retroflex (Kodambakkam, Adyar)
    let c = (s.startsWith('th', i) ? ['th', dental ? 'त' : 'थ'] : CONS.find(([k]) => s.startsWith(k, i))) as [string, string] | undefined;
    if (c && c[0] === 'd' && dental) c = ['d', 'ड'];
    if (!c) { i++; continue; }
    const next = s[i + c[0].length];
    // n / m before another consonant: a nasal sign
    if ((c[0] === 'n' || c[0] === 'm') && next && !/[aeiouyh]/.test(next) && next !== c[0] && out && !prevCons) {
      out += 'ं';
      i += 1; prevCons = false; continue;
    }
    if (prevCons) out += HAL;
    out += c[1];
    i += c[0].length; prevCons = true;
  }
  return out;
};

const SOUTH: Lang[] = ['ta', 'ml', 'kn', 'te'];

/** English place name → Devanagari draft. */
export const latinToDevanagari = (en: string, cityLangs: Lang[] = []): string => {
  const dental = cityLangs.some((l) => SOUTH.includes(l));
  return en.split(/(\s+|-|\/)/).map((p) => (/^(\s+|-|\/)$/.test(p) ? p : word(p.replace(/'s$/i, ''), dental))).join('');
};

/**
 * Fill every missing language of `name` (in place). Returns the languages it
 * wrote. `force` rewrites those in `auto` (names that were drafts before).
 */
export const fillNames = (name: L10n, cityLangs: Lang[], auto: Lang[] = []): Lang[] => {
  const n = name as Record<string, string | undefined>;
  const real = (l: Lang) => !!n[l] && !auto.includes(l);
  let deva: string | undefined;
  if (real('hi')) deva = n.hi;
  else if (real('mr')) deva = n.mr;
  else {
    for (const l of ['bn', 'te', 'kn', 'ml', 'gu', 'or', 'ta'] as const) if (real(l)) { deva = toDevanagari(n[l]!, l); break; }
  }
  deva ??= latinToDevanagari(n.en ?? '', cityLangs);
  const wrote: Lang[] = [];
  for (const l of ALL_LANGS) {
    if (l === 'en' || real(l)) continue;
    const v = l === 'as' && real('bn') ? n.bn!.replace(/র/g, 'ৰ') : fromDevanagari(deva, l, n.en);
    if (v) { n[l] = v; wrote.push(l); }
  }
  return wrote;
};
