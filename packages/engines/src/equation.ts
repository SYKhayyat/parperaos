import { InputError, normalize, valueOf, type MethodId } from '@parperaos/core';

export interface Term {
  raw: string;
  text: string | null;
  number: number | null;
  unknown: boolean;
  factor: number;
  sign: 1 | -1;
}

export function splitEquation(claim: string, code: string): [string, string] {
  const parts = claim.split('=');
  if (parts.length !== 2 || parts[0].trim() === '' || parts[1].trim() === '') {
    throw new InputError(code, 'The claim must have two sides joined by one equals sign.', 'Send it like משה = 345 or אברהם + 1 = 249.');
  }
  return [parts[0].trim(), parts[1].trim()];
}

const HEBREW = /[\u05D0-\u05EA]/;
const LATIN = /[A-Za-z]/;

type ReadEnglish = (raw: string) => string | null;

function parseTerm(chunk: string, allowUnknown: boolean, code: string, english?: ReadEnglish): Term {
  let raw = chunk.trim();
  let sign: 1 | -1 = 1;
  if (raw.startsWith('+')) raw = raw.slice(1).trim();
  else if (raw.startsWith('-') || raw.startsWith('−')) {
    sign = -1;
    raw = raw.slice(1).trim();
  }
  let factor = 1;
  const star = raw.indexOf('*');
  if (star >= 0) {
    const left = raw.slice(0, star).trim();
    const right = raw.slice(star + 1).trim();
    if (!/^\d+$/.test(left) || right === '' || right.includes('*')) {
      throw new InputError(code, `The term ${chunk} is not a number times a word.`, 'Write a factor as 2*word, with a whole number before the star.');
    }
    factor = Number(left);
    if (factor < 1) {
      throw new InputError(code, `The factor in ${chunk} must be a whole number of at least 1.`, 'Write a factor as 2*word.');
    }
    raw = right;
  }
  if (raw === '?') {
    if (!allowUnknown) {
      throw new InputError(code, 'The claim contains a question mark, which is only for solve.', 'Send a claim with values on both sides, or use solve for an unknown.');
    }
    return { raw: chunk, text: null, number: null, unknown: true, factor, sign };
  }
  if (/^\d+$/.test(raw)) {
    const number = Number(raw);
    if (number > 1_000_000) {
      throw new InputError('number_out_of_range', `The number ${raw} is above 1000000.`, 'Send a number from 1 to 1000000.');
    }
    return { raw: chunk, text: null, number, unknown: false, factor, sign };
  }
  const read = LATIN.test(raw) ? english?.(raw) : null;
  if (LATIN.test(raw) && !read) {
    throw new InputError('not_hebrew', `The term ${raw} is not in Hebrew letters.`, 'Send the name in Hebrew letters, for example משה for Moshe.');
  }
  const text = normalize(read ?? raw);
  if (!HEBREW.test(text)) {
    throw new InputError(code, `The term ${chunk} is not Hebrew text or a number.`, 'Send each term as Hebrew text or a number, for example משה + 1.');
  }
  if (text.replace(/ /g, '').length > 100) {
    throw new InputError('too_long', 'A term is longer than 100 letters.', 'Send at most 100 Hebrew letters per term.');
  }
  return { raw: chunk, text, number: null, unknown: false, factor, sign };
}

export function parseSide(side: string, allowUnknown: boolean, code: string, english?: ReadEnglish): Term[] {
  const chunks: string[] = [];
  let current = '';
  const push = () => {
    const trimmed = current.trim();
    if (trimmed !== '') chunks.push(trimmed);
    current = '';
  };
  for (let i = 0; i < side.length; i++) {
    const ch = side[i];
    // Where English is read, a hyphen between two English letters belongs to the name.
    const hyphenated = !!english && ch === '-' && LATIN.test(side[i - 1] ?? '') && LATIN.test(side[i + 1] ?? '');
    if (!hyphenated && (ch === '+' || ch === '-' || ch === '−')) {
      if (current.trim() === '') {
        current = ch;
      } else {
        push();
        current = ch;
      }
    } else {
      current += ch;
    }
  }
  push();
  if (chunks.length === 0 || chunks.some((c) => c === '' || c === '+' || c === '-' || c === '−')) {
    throw new InputError(code, `The side ${side} is not a sum of terms.`, 'Join terms with + or -, for example משה + 1.');
  }
  return chunks.map((c) => parseTerm(c, allowUnknown, code, english));
}

export function termValue(term: Term, method: MethodId): number {
  if (term.unknown) throw new Error('unknown term has no value');
  const base = term.number !== null ? term.number : valueOf(term.text!, method);
  return base * term.factor;
}

export function sideValue(terms: Term[], method: MethodId): number {
  let total = 0;
  for (const term of terms) total += term.sign * termValue(term, method);
  return total;
}

export function sideLetters(terms: Term[]): number {
  let n = 0;
  for (const term of terms) {
    if (term.text !== null) n += term.factor * term.text.replace(/ /g, '').length;
  }
  return n;
}

export function sideWords(terms: Term[]): number {
  let n = 0;
  for (const term of terms) {
    if (term.text !== null) n += term.factor * term.text.split(' ').length;
  }
  return n;
}
