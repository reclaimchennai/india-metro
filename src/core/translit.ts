/**
 * Transliteration between Indian scripts, for filling station names in a
 * city's official languages where no source spelling exists. Brahmic scripts
 * share one Unicode layout (each block is 0x80 wide, letters at the same
 * offsets), so most letters map by offset; the fixes below handle letters a
 * script lacks and spelling conventions. Output is approximate and is always
 * marked as generated in the data files that use it.
 */

const BLOCK: Record<string, number> = { hi: 0x0900, bn: 0x0980, pa: 0x0a00, gu: 0x0a80, or: 0x0b00, te: 0x0c00, kn: 0x0c80, ml: 0x0d00, ta: 0x0b80 };
const inBlock = (c: number, base: number) => c >= base && c < base + 0x80;

/** Telugu / Bengali / Kannada / … → Devanagari (Hindi spelling conventions). */
const ZWNJ = String.fromCharCode(0x200c), ZWJ = String.fromCharCode(0x200d);
export const toDevanagari = (s: string, from: keyof typeof BLOCK): string => {
  const base = BLOCK[from];
  // A halant shown on purpose (halant + ZWNJ) is a plain final consonant in Hindi: drop it.
  const src = s.split(String.fromCodePoint(base + 0x4d) + ZWNJ).join('').split(ZWNJ).join('').split(ZWJ).join('');
  let out = '';
  for (const ch of src) {
    const c = ch.codePointAt(0)!;
    if (from === 'bn' && c === 0x09df) out += 'य';          // য়
    else if (from === 'bn' && c === 0x09ce) out += 'त';     // ৎ
    else if (from === 'bn' && c === 0x09dc) out += 'ड़';
    else if (from === 'bn' && c === 0x09dd) out += 'ढ़';
    else if (c >= base + 0x66 && c <= base + 0x6f) out += String.fromCodePoint(0x30 + c - base - 0x66); // digits
    else if (from !== 'bn' && c === base + 0x0e) out += 'ए'; // short e
    else if (from !== 'bn' && c === base + 0x12) out += 'ओ'; // short o
    else if (from !== 'bn' && c === base + 0x46) out += 'े';
    else if (from !== 'bn' && c === base + 0x4a) out += 'ो';
    else if (inBlock(c, base)) {
      const d = String.fromCodePoint(c - base + 0x0900);
      out += d === 'ऱ' ? 'र' : d === 'ळ' ? 'ल' : d;
    } else out += ch;
  }
  // Bengali য় arrives as য + nukta; Hindi drops the word-final halant (अमीरपेट).
  return out.split('य़').join('य').replace(/्(?=\s|-|–|\.|$)/g, '');
};

/** Kannada letter names for initialisms (HSR → ಎಚ್‌ಎಸ್‌ಆರ್). */
const KN_LETTER: Record<string, string> = {
  A: 'ಎ', B: 'ಬಿ', C: 'ಸಿ', D: 'ಡಿ', E: 'ಇ', F: 'ಎಫ್', G: 'ಜಿ', H: 'ಎಚ್', I: 'ಐ', J: 'ಜೆ', K: 'ಕೆ', L: 'ಎಲ್', M: 'ಎಂ',
  N: 'ಎನ್', O: 'ಒ', P: 'ಪಿ', Q: 'ಕ್ಯೂ', R: 'ಆರ್', S: 'ಎಸ್', T: 'ಟಿ', U: 'ಯು', V: 'ವಿ', W: 'ಡಬ್ಲ್ಯೂ', X: 'ಎಕ್ಸ್', Y: 'ವೈ', Z: 'ಝಡ್',
};
const KN_WORD: Record<string, string> = {
  ISRO: 'ಇಸ್ರೋ', Phase: 'ಹಂತ', Road: 'ರೋಡ್', Layout: 'ಲೇಔಟ್', Town: 'ಟೌನ್', Cross: 'ಕ್ರಾಸ್', Circle: 'ಸರ್ಕಲ್',
  Colony: 'ಕಾಲೋನಿ', Gate: 'ಗೇಟ್', Dairy: 'ಡೈರಿ', Pottery: 'ಪಾಟರಿ', Tannery: 'ಟ್ಯಾನರಿ', City: 'ಸಿಟಿ', Airport: 'ಏರ್‌ಪೋರ್ಟ್',
  Terminals: 'ಟರ್ಮಿನಲ್ಸ್', Complex: 'ಕಾಂಪ್ಲೆಕ್ಸ್', Depot: 'ಡಿಪೋ', Bus: 'ಬಸ್', School: 'ಸ್ಕೂಲ್', Forest: 'ಫಾರೆಸ್ಟ್',
};
const knFromDeva = (w: string) => {
  let out = '';
  for (const ch of w.normalize('NFD').replace(/\u093c/g, '').normalize('NFC')) {
    const c = ch.codePointAt(0)!;
    if (ch === 'ॉ') out += 'ಾ';
    else if (ch === 'ॅ') out += 'ೆ';
    else if (ch === 'ऑ') out += 'ಆ';
    else if (inBlock(c, 0x0900)) out += String.fromCodePoint(c - 0x0900 + 0x0c80);
    else out += ch;
  }
  return out;
};

/**
 * Devanagari → Kannada, guided by the English name word for word:
 * initialisms are spelled letter by letter, ordinals become 4ನೇ, common English
 * words take their usual Kannada spelling, and native words follow Kannada
 * place-name habits (short e/o, -ಹಳ್ಳಿ, -ಪಾಳ್ಯ, no Hindi long final ā).
 */
export const devanagariToKannada = (s: string, en = ''): string => {
  const hw = s.split(/\s+/), ew = en.split(/\s+/);
  const aligned = hw.length === ew.length;
  return hw.map((w, i) => {
    const e = aligned ? ew[i] : '';
    const ord = e.match(/^(\d+)(st|nd|rd|th)$/i);
    if (ord) return `${ord[1]}ನೇ`;
    if (KN_WORD[e]) return KN_WORD[e];
    if (/^[A-Z]{2,}(-[A-Z]+)?$/.test(e)) return e.split('-').map((part) => [...part].map((c) => KN_LETTER[c]).join(ZWNJ)).join('-');
    let out = knFromDeva(w)
      .replace(/ೇ/g, 'ೆ').replace(/ೋ/g, 'ೊ').replace(/^ಏ/, 'ಎ').replace(/^ಓ/, 'ಒ')
      .replace(/ಹಲ್ಲೀ$|ಹಲ್ಲಿ$/, 'ಹಳ್ಳಿ').replace(/ಪಾಲ್ಯಾ?$/, 'ಪಾಳ್ಯ').replace(/ೀ$/, 'ಿ');
    if (/ಾ$/.test(out) && /a$/i.test(e)) out = out.slice(0, -1);
    // English words ending in a consonant keep a final halant.
    if (/[^aeiouy\d.)]$/i.test(e) && /[ಕ-ಹ]$/.test(out)) out += '್';
    return out;
  }).join(' ');
};

// ---- Devanagari → Gurmukhi (same layout, offset 0x100, few fixes) ----
// Long vowels take bindi ਂ for nasalisation; short ones tippi ੰ.
const LONG = new Set(['ਆ', 'ਈ', 'ਊ', 'ਏ', 'ਐ', 'ਓ', 'ਔ', 'ਾ', 'ੀ', 'ੇ', 'ੈ', 'ੋ', 'ੌ']);
export const toGurmukhi = (s: string) => {
  // doubled consonants take the addak (अड्डा → ਅੱਡਾ)
  s = s.replace(/([\u0915-\u0939])\u094d\1/g, 'ॱ$1');
  const chars = [...s];
  let out = '';
  chars.forEach((ch, i) => {
    const c = ch.codePointAt(0)!;
    const prev = [...out].pop() ?? '';
    if (ch === 'ॱ') out += 'ੱ';
    else if (ch === 'ऋ') out += 'ਰਿ';
    else if (ch === 'ृ') out += '੍ਰਿ';
    else if (ch === 'ॉ') out += 'ਾ';
    else if (ch === 'ॅ') out += 'ੈ';
    else if (ch === 'ं' || ch === 'ँ') out += LONG.has(prev) ? 'ਂ' : 'ੰ';
    else if (ch === 'ष') out += 'ਸ਼';
    // Gurmukhi keeps the halant only for subjoined ਰ, ਵ, ਹ.
    else if (ch === '्') out += ['र', 'व', 'ह'].includes(chars[i + 1]) ? '੍' : '';
    else if (c >= 0x0900 && c <= 0x097f) out += String.fromCodePoint(c + 0x100);
    else out += ch;
  });
  return out;
};

// ---- Devanagari → Urdu (approximate, conventional spellings for place names) ----
const UR_C: Record<string, string> = {
  क: 'ک', ख: 'کھ', ग: 'گ', घ: 'گھ', ङ: 'ن', च: 'چ', छ: 'چھ', ज: 'ج', झ: 'جھ', ञ: 'ن', ट: 'ٹ', ठ: 'ٹھ', ड: 'ڈ',
  ढ: 'ڈھ', ण: 'ن', त: 'ت', थ: 'تھ', द: 'د', ध: 'دھ', न: 'ن', प: 'پ', फ: 'پھ', ब: 'ب', भ: 'بھ', म: 'م', य: 'ی',
  र: 'ر', ल: 'ل', व: 'و', श: 'ش', ष: 'ش', स: 'س', ह: 'ہ', क़: 'ق', ख़: 'خ', ग़: 'غ', ज़: 'ز', फ़: 'ف', ड़: 'ڑ', ढ़: 'ڑھ',
};
const UR_V: Record<string, string> = { अ: 'ا', आ: 'آ', इ: 'ا', ई: 'ای', उ: 'ا', ऊ: 'او', ए: 'اے', ऐ: 'اے', ओ: 'او', औ: 'او', ऑ: 'آ' };
export const toUrdu = (s: string) =>
  s.normalize('NFC').split(/(\s+|-|–)/).map((word) => {
    const chars = [...word.normalize('NFD').replace(/़/g, '').normalize('NFC')];
    let out = '';
    chars.forEach((ch, i) => {
      const last = i === chars.length - 1;
      if (UR_C[ch]) out += UR_C[ch];
      else if (UR_V[ch]) out += UR_V[ch];
      else if (ch === 'ा') out += 'ا';
      else if (ch === 'ी') out += 'ی';
      else if (ch === 'ू' || ch === 'ो' || ch === 'ौ') out += 'و';
      else if (ch === 'े' || ch === 'ै') out += last ? 'ے' : 'ی';
      else if (ch === 'ि' || ch === 'ु' || ch === '्' || ch === 'ॉ') out += ch === 'ॉ' ? 'ا' : '';
      else if (ch === 'ं' || ch === 'ँ') out += last ? 'ں' : 'ن';
      else if (ch === 'ः') out += 'ہ';
      else out += ch;
    });
    return out;
  }).join('');

// ---- Devanagari → every other script ----

const TA_C: Record<string, string> = {
  क: 'க', ख: 'க', ग: 'க', घ: 'க', ङ: 'ங', च: 'ச', छ: 'ச', ज: 'ஜ', झ: 'ஜ', ञ: 'ஞ', ट: 'ட', ठ: 'ட', ड: 'ட', ढ: 'ட', ण: 'ண',
  त: 'த', थ: 'த', द: 'த', ध: 'த', न: 'ந', प: 'ப', फ: 'ப', ब: 'ப', भ: 'ப', म: 'ம', य: 'ய', र: 'ர', ल: 'ல', ळ: 'ள', व: 'வ',
  श: 'ஷ', ष: 'ஷ', स: 'ஸ', ह: 'ஹ', ऴ: 'ழ', ऱ: 'ற', ऩ: 'ன',
};
const isDevaConsonant = (ch: string) => /[क-हक़-य़]/.test(ch);

/** Devanagari → Tamil: one letter per sound class, Tamil's word-final pulli, ந/ன by position. */
const toTamil = (s: string) => s.normalize('NFD').replace(/़/g, '').normalize('NFC').split(/(\s+|-|–)/).map((w) => {
  const chars = [...w];
  let out = '';
  chars.forEach((ch, i) => {
    const next = chars[i + 1];
    if (TA_C[ch]) {
      out += ch === 'न' && i > 0 ? (next === undefined || next === '्' ? 'ன' : 'ன') : TA_C[ch];
      // a bare word-final consonant is silent-vowelled in Hindi spelling: Tamil writes the pulli
      if (next === undefined && isDevaConsonant(ch)) out += '்';
    } else if (ch === 'ी' && next === undefined) { out += 'ி';                  // Tamil names end on a short i (தில்லி)
    } else if (ch === 'ं' || ch === 'ँ') out += /[पफबभम]/.test(next ?? '') ? 'ம்' : /[कखगघ]/.test(next ?? '') ? 'ங்' : /[तथदध]/.test(next ?? '') ? 'ந்' : /[टठडढ]/.test(next ?? '') ? 'ண்' : /[चछजझ]/.test(next ?? '') ? 'ஞ்' : 'ன்';
    else if (ch === 'ॉ') out += 'ா';
    else if (ch === 'ॅ') out += 'ெ';
    else if (ch === 'ऑ') out += 'ஆ';
    else if (ch === 'ः') out += 'ஃ';
    else if (ch === 'ृ') out += '்ரு';
    else if (ch === 'ऋ') out += 'ரு';
    else {
      const c = ch.codePointAt(0)!;
      out += c >= 0x0900 && c < 0x0980 ? String.fromCodePoint(c - 0x0900 + 0x0b80) : ch;
    }
  });
  return out;
}).join('');

/** Common English words as Tamil signage writes them (CMRL: சந்திப்பு, நிலையம், ரோடு …). */
const TA_WORD: Record<string, string> = {
  Circle: 'சர்க்கிள்', Road: 'ரோடு', Junction: 'சந்திப்பு', Station: 'நிலையம்', Railway: 'ரயில்', Nagar: 'நகர்',
  Market: 'மார்க்கெட்', Colony: 'காலனி', Cross: 'கிராஸ்', Layout: 'லேஅவுட்', Gate: 'கேட்', Depot: 'டிப்போ',
  Airport: 'விமான நிலையம்', Terminal: 'முனையம்', Terminals: 'முனையங்கள்', Terminus: 'முனையம்', Bus: 'பேருந்து',
  Stand: 'நிலையம்', Hospital: 'மருத்துவமனை', College: 'கல்லூரி', University: 'பல்கலைக்கழகம்', Park: 'பூங்கா',
  Stadium: 'விளையாட்டரங்கம்', Temple: 'கோயில்', Lake: 'ஏரி', Bridge: 'பாலம்', East: 'கிழக்கு', West: 'மேற்கு',
  North: 'வடக்கு', South: 'தெற்கு', Main: 'மெயின்', City: 'சிட்டி', Centre: 'சென்டர்', Center: 'சென்டர்',
  Square: 'சதுக்கம்', Chowk: 'சௌக்', Sector: 'செக்டார்', Phase: 'கட்டம்', Industrial: 'தொழிற்பேட்டை',
  Area: 'பகுதி', Garden: 'கார்டன்', Gardens: 'கார்டன்ஸ்', Hills: 'ஹில்ஸ்', Old: 'பழைய', New: 'புதிய', Fort: 'கோட்டை',
  Camp: 'கேம்ப்', Palace: 'அரண்மனை', Museum: 'அருங்காட்சியகம்', Court: 'நீதிமன்றம்', High: 'உயர்', Medical: 'மருத்துவ',
};
/** How each Devanagari letter may be spelt in an English name, to follow it letter by letter. */
const EN_C: Record<string, string[]> = {
  क: ['k', 'c', 'q'], ख: ['kh', 'k'], ग: ['g'], घ: ['gh', 'g'], च: ['ch', 'c'], छ: ['chh', 'ch'], ज: ['j', 'z'], झ: ['jh', 'j'],
  ट: ['t'], ठ: ['th', 't'], ड: ['d', 'r'], ढ: ['dh', 'd', 'rh'], ण: ['n'], त: ['t'], थ: ['th', 't'], द: ['d'], ध: ['dh', 'd'], न: ['n'],
  प: ['p'], फ: ['ph', 'f'], ब: ['b'], भ: ['bh', 'b'], म: ['m'], य: ['y', 'i', 'e'], र: ['r'], ल: ['l'], ळ: ['l', 'zh'], व: ['v', 'w'],
  श: ['sh', 's'], ष: ['sh', 's'], स: ['s', 'c'], ह: ['h'], क़: ['q', 'k'], ख़: ['kh'], ग़: ['gh', 'g'], ज़: ['z', 'j'], फ़: ['f', 'ph'],
};
/**
 * Where the English spelling shows Hindi's silent inherent vowel (Sabarmati: साबरमती, no vowel
 * after र), so Tamil can write the pulli (சபர்மதி). Returns the indices of those consonants,
 * or null when the English cannot be followed.
 */
const silentA = (deva: string, en: string): Set<number> | null => {
  const ch = [...deva], e = en.toLowerCase().replace(/[^a-z]/g, '');
  let j = 0;
  const out = new Set<number>();
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    if (EN_C[c]) {
      const opt = EN_C[c].find((o) => e.startsWith(o, j));
      if (!opt) return null;
      j += opt.length;
      const nx = ch[i + 1];
      const bare = nx === undefined || EN_C[nx] !== undefined || /[\s]/.test(nx ?? '');
      if (bare && nx !== undefined) {
        if (/[aeiou]/.test(e[j] ?? '')) { while (/[a]/.test(e[j] ?? '') && j < e.length) j++; } else out.add(i);
      }
    } else if (/[\u093e-\u094c\u0902\u0901]/.test(c)) {
      while (/[aeiouy]/.test(e[j] ?? '')) j++;                  // a vowel sign: its English vowel(s)
      if ((c === '\u0902' || c === '\u0901') && /[nm]/.test(e[j] ?? '')) j++;
    } else if (c === '\u094d') { /* virama: no vowel */ }
    else if (/[\u0905-\u0914]/.test(c)) { while (/[aeiouy]/.test(e[j] ?? '')) j++; }
  }
  return out;
};

/**
 * Devanagari → Tamil, guided by the English name word for word: common English words
 * take Tamil signage's words, a consonant whose Hindi vowel is silent takes the pulli,
 * and स before a vowel is ச as in Tamil place names (சபர்மதி).
 */
export const devanagariToTamil = (s: string, en = ''): string => {
  const hw = s.split(/\s+/), ew = en.replace(/[()]/g, '').split(/\s+/);
  const aligned = hw.length === ew.length;
  return hw.map((w, i) => {
    const e = aligned ? ew[i] : '';
    if (TA_WORD[e]) return TA_WORD[e];
    let deva = w.normalize('NFD').replace(/\u093c/g, '').normalize('NFC');
    const silent = e ? silentA(deva, e) : null;
    if (silent && silent.size) {
      const ch = [...deva];
      deva = ch.map((c, k) => (silent.has(k) ? c + '\u094d' : c)).join('');
    }
    // स before a vowel (not in a cluster) reads ச in Tamil place names
    deva = deva.replace(/स(?!\u094d|$)/g, 'च');
    return toTamil(deva);
  }).join(' ');
};

/** Devanagari → a Brahmic script laid out like it (offset mapping plus each script's habits). */
const NASAL_CLASS: [RegExp, string][] = [[/[कखगघ]/, 'ङ'], [/[चछजझ]/, 'ञ'], [/[टठडढ]/, 'ण'], [/[तथदध]/, 'न'], [/[पफबभ]/, 'म']];
const brahmic = (s: string, to: 'bn' | 'as' | 'gu' | 'or' | 'te' | 'kn' | 'ml', en = '') => {
  // Bengali, Assamese and Malayalam write a nasal before a consonant as that consonant's own nasal.
  if (to === 'bn' || to === 'as' || to === 'ml') {
    s = s.replace(/[ंँ](?=([\u0915-\u0939]))/g, (_m, nx: string) => (NASAL_CLASS.find(([re]) => re.test(nx))?.[1] ?? 'न') + '्');
  }
  if (to === 'bn' || to === 'as' || to === 'kn') s = s.normalize('NFD').replace(/(?<![डढय])\u093c/g, '').normalize('NFC');
  const base = { bn: 0x0980, as: 0x0980, gu: 0x0a80, or: 0x0b00, te: 0x0c00, kn: 0x0c80, ml: 0x0d00 }[to];
  let out = '';
  const chars = [...s.normalize('NFC')];
  chars.forEach((ch, i) => {
    const prevLetter = i > 0 && !/\s|-|–/.test(chars[i - 1]);
    if (ch === 'ॉ') out += String.fromCodePoint(base + 0x3e);           // ā
    else if (ch === 'ॅ') out += String.fromCodePoint(base + 0x47);      // e
    else if (ch === 'ऑ') out += String.fromCodePoint(base + 0x06);      // Ā
    else if (ch === 'व' && (to === 'bn')) out += 'ব';
    else if (ch === 'व' && to === 'as') out += 'ৱ';
    else if (ch === 'र' && to === 'as') out += 'ৰ';
    else if (ch === 'व' && to === 'or') out += 'ୱ';
    else if (ch === 'य' && to === 'or' && prevLetter) out += 'ୟ';
    else if (ch === 'ड़' && (to === 'bn' || to === 'as')) out += 'ড়';
    else if (ch === 'ढ़' && (to === 'bn' || to === 'as')) out += 'ঢ়';
    else if (ch === 'ड़' && to === 'or') out += 'ଡ଼';
    else if (ch === 'ढ़' && to === 'or') out += 'ଢ଼';
    else if (ch === '़' && (to === 'te' || to === 'ml' || to === 'gu')) out += '';
    else {
      const c = ch.codePointAt(0)!;
      out += c >= 0x0900 && c < 0x0980 ? String.fromCodePoint(c - 0x0900 + base) : ch;
    }
  });
  out = out.normalize('NFC');
  if (to === 'ml') out = out.replace(/\u0d4c/g, '\u0d57');
  // Telugu and Malayalam write a final halant where the English name ends in a consonant.
  if (to === 'te' || to === 'ml') {
    const ew = en.split(/\s+/), ow = out.split(/(\s+)/);
    const words = ow.filter((w) => !/^\s+$/.test(w));
    if (words.length === ew.length) {
      let k = 0;
      out = ow.map((w) => {
        if (/^\s+$/.test(w)) return w;
        const e = ew[k++];
        return /([^aeiouy\d.)]|[^aeiou]e)$/i.test(e) && new RegExp(`[${String.fromCodePoint(base + 0x15)}-${String.fromCodePoint(base + 0x39)}]$`).test(w)
          ? w + String.fromCodePoint(base + 0x4d) : w;
      }).join('');
    }
  }
  return out;
};

/** A name in `to`, from its Devanagari spelling (`en` guides Kannada). */
export const fromDevanagari = (deva: string, to: string, en = ''): string | undefined => {
  switch (to) {
    case 'hi': case 'mr': return deva;
    case 'pa': return toGurmukhi(deva);
    case 'ur': return toUrdu(deva);
    case 'ta': return devanagariToTamil(deva, en);
    case 'kn': return devanagariToKannada(deva, en);
    case 'bn': case 'as': case 'gu': case 'or': case 'te': case 'ml': return brahmic(deva, to, en);
    default: return undefined;
  }
};
