export const LETTER_VALUES: Record<string, number> = {
  א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10,
  כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70,
  פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400,
};

export const FINAL_TO_REGULAR: Record<string, string> = {
  ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ',
};

const PRESENTATION: Record<string, string> = {
  '\uFB1D': 'י', '\uFB1F': 'יי', '\uFB20': 'ע', '\uFB21': 'א', '\uFB22': 'ד',
  '\uFB23': 'ה', '\uFB24': 'כ', '\uFB25': 'ל', '\uFB26': 'ם', '\uFB27': 'ר',
  '\uFB28': 'ת', '\uFB2A': 'ש', '\uFB2B': 'ש', '\uFB2C': 'ש', '\uFB2D': 'ש',
  '\uFB2E': 'א', '\uFB2F': 'א', '\uFB30': 'א', '\uFB31': 'ב', '\uFB32': 'ג',
  '\uFB33': 'ד', '\uFB34': 'ה', '\uFB35': 'ו', '\uFB36': 'ז', '\uFB38': 'ט',
  '\uFB39': 'י', '\uFB3A': 'ך', '\uFB3B': 'כ', '\uFB3C': 'ל', '\uFB3E': 'מ',
  '\uFB40': 'נ', '\uFB41': 'ס', '\uFB43': 'ף', '\uFB44': 'פ', '\uFB46': 'צ',
  '\uFB47': 'ק', '\uFB48': 'ר', '\uFB49': 'ש', '\uFB4A': 'ת', '\uFB4B': 'ו',
  '\uFB4C': 'ב', '\uFB4D': 'כ', '\uFB4E': 'פ', '\uFB4F': 'אל',
  '\u05F0': 'וו', '\u05F1': 'וי', '\u05F2': 'יי',
};

const IGNORABLE = new Set([
  '\u034F', '\u200C', '\u200D', '\u200E', '\u200F',
  '\u202A', '\u202B', '\u202C', '\u202D', '\u202E',
  '\u2066', '\u2067', '\u2068', '\u2069',
]);

function isLetter(ch: string): boolean {
  return LETTER_VALUES[ch] !== undefined;
}

function isMark(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  if (IGNORABLE.has(ch)) return true;
  if (cp >= 0x0591 && cp <= 0x05BD) return true;
  if (cp === 0x05BF || cp === 0x05C1 || cp === 0x05C2 || cp === 0x05C4 || cp === 0x05C5 || cp === 0x05C7) return true;
  if (cp >= 0xFB1E && cp <= 0xFB1E) return true;
  return false;
}

function isQuoteMark(ch: string): boolean {
  return ch === '\u05F3' || ch === '\u05F4' || ch === "'" || ch === '"';
}

export function normalize(s: string): string {
  const chars = [...s];
  const words: string[] = [];
  let current = '';
  const flush = () => {
    if (current) {
      words.push(current);
      current = '';
    }
  };
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (PRESENTATION[ch] !== undefined) {
      current += PRESENTATION[ch];
      continue;
    }
    if (isLetter(ch)) {
      current += ch;
      continue;
    }
    if (isMark(ch)) continue;
    if (isQuoteMark(ch)) {
      if (current) {
        let j = i + 1;
        while (j < chars.length && (isMark(chars[j]) || isQuoteMark(chars[j]))) j++;
        if (j < chars.length && (isLetter(chars[j]) || PRESENTATION[chars[j]] !== undefined)) continue;
      }
      flush();
      continue;
    }
    flush();
  }
  flush();
  return words.join(' ');
}

export function words(s: string): string[] {
  const n = normalize(s);
  return n ? n.split(' ') : [];
}

export function letters(s: string): string {
  let out = '';
  for (const ch of normalize(s)) {
    if (ch === ' ') continue;
    out += FINAL_TO_REGULAR[ch] ?? ch;
  }
  return out;
}

// Hebrew letters with finals folded, words split by one space, quotes and geresh
// inside a word dropped, maqaf a word break. Shared by ingest and the stores.
export function plainText(s: string): string {
  const n = normalize(s);
  if (!n) return '';
  return n
    .split(' ')
    .map((word) => [...word].map((ch) => FINAL_TO_REGULAR[ch] ?? ch).join(''))
    .join(' ');
}

export class InputError extends Error {
  code: string;
  hint: string;
  status = 400 as const;
  constructor(code: string, message: string, hint: string) {
    super(message);
    this.name = 'InputError';
    this.code = code;
    this.hint = hint;
  }
}

export type Query = { kind: 'number'; value: number } | { kind: 'text'; text: string; words: string[] };

const HINT_NUMBER = 'Send a whole number from 1 to 1000000.';
const HINT_TEXT = 'Send the name in Hebrew letters, for example משה for Moshe.';

export function parseQuery(q: string): Query {
  const raw = q.trim();
  if (raw === '') throw new InputError('empty_query', 'The query is empty.', 'Send a number or Hebrew text, for example משה or 345.');
  const hasDigit = /[0-9]/.test(raw);
  const hasLatin = /[A-Za-z]/.test(raw);
  const hebrew = normalize(raw);
  const hasHebrew = hebrew.length > 0;

  if (/^[\s\-+]?[\d,]+(?:\.\d+)?\s*$/.test(raw)) {
    const clean = raw.replace(/,/g, '').trim();
    if (clean.includes('.')) throw new InputError('not_whole_number', 'The number is not a whole number.', 'Send a whole number, not a decimal.');
    const value = Number(clean);
    if (!Number.isFinite(value) || !Number.isInteger(value)) throw new InputError('not_whole_number', 'The number is not a whole number.', 'Send a whole number, not a decimal.');
    if (value < 1 || value > 1000000) throw new InputError('number_out_of_range', 'The number is outside 1 to 1000000.', HINT_NUMBER);
    return { kind: 'number', value };
  }
  if (hasDigit && (hasHebrew || hasLatin)) {
    throw new InputError('mixed_query', 'The query mixes text with digits.', 'Send either a number or Hebrew text, not both.');
  }
  if (hasLatin) throw new InputError('not_hebrew', 'The query is not in Hebrew letters.', HINT_TEXT);
  if (!hasHebrew) {
    if (!hasDigit) throw new InputError('empty_query', 'No Hebrew letters were found.', 'Send a number or Hebrew text, for example משה or 345.');
    throw new InputError('not_hebrew', 'The query is not in Hebrew letters.', HINT_TEXT);
  }
  const ls = letters(raw);
  if (ls.length > 100) throw new InputError('too_long', 'The text is longer than 100 letters.', 'Send at most 100 Hebrew letters.');
  return { kind: 'text', text: hebrew, words: hebrew.split(' ') };
}
