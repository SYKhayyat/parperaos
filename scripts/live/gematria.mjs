const VALUES = {
  'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9,
  'י': 10, 'כ': 20, 'ל': 30, 'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'צ': 90,
  'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400,
  'ך': 20, 'ם': 40, 'ן': 50, 'ף': 80, 'ץ': 90,
};

export const NIKUD = /[\u0591-\u05bd\u05bf\u05c0\u05c1\u05c2\u05c4\u05c5\u05c7]/g;

export function stripNikud(text) {
  return text.replace(NIKUD, '');
}

export function foldFinal(ch) {
  return { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }[ch] ?? ch;
}

export function gematria(text) {
  let sum = 0;
  for (const ch of stripNikud(text)) sum += VALUES[ch] ?? 0;
  return sum;
}

export function hebrewLetters(text) {
  return [...stripNikud(text)].filter((ch) => VALUES[ch] !== undefined);
}

const UNITS = [400, 300, 200, 100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const UNIT_LETTER = {
  400: 'ת', 300: 'ש', 200: 'ר', 100: 'ק', 90: 'צ', 80: 'פ', 70: 'ע', 60: 'ס', 50: 'נ',
  40: 'מ', 30: 'ל', 20: 'כ', 10: 'י', 9: 'ט', 8: 'ח', 7: 'ז', 6: 'ו', 5: 'ה', 4: 'ד', 3: 'ג', 2: 'ב', 1: 'א',
};

export function textForValue(value) {
  let left = Math.max(0, Math.round(value));
  let out = '';
  for (const unit of UNITS) {
    while (left >= unit) {
      out += UNIT_LETTER[unit];
      left -= unit;
    }
  }
  return out || 'א';
}

export const METHODS = ['standard', 'gadol', 'katan', 'siduri', 'kolel', 'im-haosiyos', 'milui', 'atbash', 'albam', 'boneh', 'perati'];

export const DAF_CYCLE = [
  ['berakhot', 'Berachos', 64],
  ['shabbat', 'Shabbos', 157],
  ['eruvin', 'Eruvin', 105],
  ['pesachim', 'Pesachim', 121],
  ['shekalim', 'Shekalim', 22],
  ['yoma', 'Yoma', 88],
  ['sukkah', 'Sukkah', 56],
  ['beitzah', 'Beitzah', 40],
  ['rosh-hashanah', 'Rosh Hashanah', 35],
  ['taanit', 'Taanis', 31],
  ['megillah', 'Megillah', 32],
  ['moed-katan', 'Moed Katan', 29],
  ['chagigah', 'Chagigah', 27],
  ['yevamot', 'Yevamos', 122],
  ['ketubot', 'Kesubos', 112],
  ['nedarim', 'Nedarim', 91],
  ['nazir', 'Nazir', 66],
  ['sotah', 'Sotah', 49],
  ['gittin', 'Gittin', 90],
  ['kiddushin', 'Kiddushin', 82],
  ['bava-kamma', 'Bava Kamma', 119],
  ['bava-metzia', 'Bava Metzia', 119],
  ['bava-batra', 'Bava Basra', 176],
  ['sanhedrin', 'Sanhedrin', 113],
  ['makkot', 'Makkos', 24],
  ['shevuot', 'Shevuos', 49],
  ['avodah-zarah', 'Avodah Zarah', 76],
  ['horayot', 'Horayos', 14],
  ['zevachim', 'Zevachim', 120],
  ['menachot', 'Menachos', 110],
  ['chullin', 'Chullin', 142],
  ['bekhorot', 'Bechoros', 61],
  ['arakhin', 'Arachin', 34],
  ['temurah', 'Temurah', 34],
  ['keritot', 'Kerisos', 28],
  ['meilah', 'Meilah', 37],
  ['niddah', 'Niddah', 73],
];

export const CYCLE_DAYS = 2711;
export const CYCLE_START = Date.UTC(2020, 0, 5);

function meilahVolume(daf) {
  if (daf <= 22) return { tractate: 'meilah', en: 'Meilah', daf };
  if (daf <= 25) return { tractate: 'kinnim', en: 'Kinnim', daf };
  if (daf <= 33) return { tractate: 'tamid', en: 'Tamid', daf };
  return { tractate: 'middot', en: 'Middos', daf };
}

export function dafForDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  let day = Math.floor((ms - CYCLE_START) / 86400000) % CYCLE_DAYS;
  if (day < 0) day += CYCLE_DAYS;
  for (const [slug, en, last] of DAF_CYCLE) {
    const len = last - 1;
    if (day < len) {
      const daf = day + 2;
      return slug === 'meilah' ? meilahVolume(daf) : { tractate: slug, en, daf };
    }
    day -= len;
  }
  throw new Error('cycle table does not cover day');
}

export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d) + days * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export const ARITHMETIC = /[+*/×−()]|\s-\s/;

/** Exact value of an expression of words and integers; null if it is malformed or a division is not exact. */
export function arithmetic(text) {
  const tokens = text.replace(/×/g, '*').replace(/−/g, '-').match(/[+\-*/()]|[^+\-*/()]+/g)
    ?.map((t) => t.trim()).filter(Boolean) ?? [];
  let at = 0;
  const atom = () => {
    const token = tokens[at++];
    if (token === '(') {
      const inner = sum();
      return tokens[at++] === ')' ? inner : NaN;
    }
    if (token === undefined || /^[+\-*/)]$/.test(token)) return NaN;
    return /^\d+$/.test(token) ? Number(token) : gematria(token);
  };
  const product = () => {
    let value = atom();
    while (tokens[at] === '*' || tokens[at] === '/') {
      value = tokens[at++] === '*' ? value * atom() : value / atom();
      if (!Number.isInteger(value)) value = NaN;
    }
    return value;
  };
  const sum = () => {
    let value = product();
    while (tokens[at] === '+' || tokens[at] === '-') value = tokens[at++] === '+' ? value + product() : value - product();
    return value;
  };
  const value = sum();
  return at === tokens.length && Number.isInteger(value) ? value : null;
}
