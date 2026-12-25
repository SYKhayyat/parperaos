import { normalize } from './text';

export interface Token {
  text: string;
  marked: string;
  strength: number;
}

const CANTILLATION: Record<string, number> = {
  '\u0591': 4, // etnachta
  '\u0592': 3, // segol
  '\u0593': 3, // shalsheles
  '\u0594': 3, // zakef katan
  '\u0595': 3, // zakef gadol
  '\u0596': 3, // tipcha
  '\u0597': 2, // revia
  '\u0598': 2, // zarka
  '\u05AE': 2, // zinor, with zarka
  '\u0599': 2, // pashta
  '\u059A': 2, // yesiv
  '\u059B': 2, // tevir
  '\u05AD': 2, // dechi
  '\u059C': 1, // geresh
  '\u059D': 1, // geresh mukdam
  '\u059E': 1, // gershayim
  '\u059F': 1, // karnei para
  '\u05A0': 1, // telisha gedola
  '\u05A1': 1, // pazer
};

const LEGARMEH_MARKS = new Set(['\u05A3', '\u05A4', '\u05A8']);
const OLE = '\u05AB';
const MERCHA = '\u05A5';
const MAQAF = '\u05BE';
const PASEQ = '\u05C0';
const SOF_PASUK = '\u05C3';

function codePoints(s: string): string[] {
  return [...s];
}

export function tokenize(marked: string): Token[] {
  const chars = codePoints(marked);
  const raw: { chars: string[]; beforeMaqaf: boolean; paseqAfter: boolean; sofPasuk: boolean }[] = [];
  let current: string[] = [];
  const flush = (opts: { beforeMaqaf?: boolean; paseqAfter?: boolean; sofPasuk?: boolean } = {}) => {
    if (current.length) {
      raw.push({
        chars: current,
        beforeMaqaf: !!opts.beforeMaqaf,
        paseqAfter: !!opts.paseqAfter,
        sofPasuk: !!opts.sofPasuk,
      });
      current = [];
    } else if (opts.paseqAfter && raw.length) {
      raw[raw.length - 1].paseqAfter = true;
    } else if (opts.sofPasuk && raw.length) {
      raw[raw.length - 1].sofPasuk = true;
    }
  };
  for (const ch of chars) {
    const cp = ch.codePointAt(0)!;
    const isHebrewLetter = cp >= 0x05D0 && cp <= 0x05EA;
    const isMark = (cp >= 0x0591 && cp <= 0x05C7) || cp === 0x05C0 || cp === 0x034F || cp === 0x200C || cp === 0x200D;
    if (ch === MAQAF) {
      flush({ beforeMaqaf: true });
    } else if (ch === PASEQ) {
      flush({ paseqAfter: true });
    } else if (ch === SOF_PASUK) {
      flush({ sofPasuk: true });
    } else if (isHebrewLetter || isMark) {
      if (isHebrewLetter || current.length) current.push(ch);
    } else {
      flush();
    }
  }
  flush();

  const words: Token[] = [];
  const meta: { beforeMaqaf: boolean; paseqAfter: boolean; sofPasuk: boolean; marks: Set<string>; strength: number }[] = [];
  for (const w of raw) {
    const markedWord = w.chars.join('');
    const text = normalize(markedWord);
    if (!text) continue;
    const marks = new Set<string>();
    let strength = 0;
    for (const ch of w.chars) {
      const v = CANTILLATION[ch];
      if (v !== undefined) strength = Math.max(strength, v);
      marks.add(ch);
    }
    words.push({ text, marked: markedWord, strength });
    meta.push({ beforeMaqaf: w.beforeMaqaf, paseqAfter: w.paseqAfter, sofPasuk: w.sofPasuk, marks, strength });
  }

  for (let i = 0; i < words.length; i++) {
    const m = meta[i];
    let s = m.strength;
    if (m.sofPasuk) s = 5;
    if (m.paseqAfter && [...LEGARMEH_MARKS].some((mk) => m.marks.has(mk))) s = Math.max(s, 1);
    if (m.marks.has(OLE)) {
      const hasMercha = (j: number) => j >= 0 && j < meta.length && meta[j].marks.has(MERCHA);
      if (hasMercha(i) || hasMercha(i - 1) || hasMercha(i + 1)) s = Math.max(s, 4);
    }
    if (m.beforeMaqaf) s = 0;
    words[i].strength = s;
  }
  if (words.length) words[words.length - 1].strength = 5;
  return words;
}

export function isUnit(tokens: Token[], start: number, len: number): boolean {
  if (len <= 0 || start < 0 || start + len > tokens.length) return false;
  if (len === 1) return true;
  if (!(start === 0 || tokens[start - 1].strength > 0)) return false;
  const last = tokens[start + len - 1].strength;
  if (last <= 0) return false;
  for (let i = start; i < start + len - 1; i++) {
    if (tokens[i].strength >= last) return false;
  }
  return true;
}

export interface Sequence {
  start: number;
  words: number;
  text: string;
  isUnit: boolean;
}

export function sequences(tokens: Token[], maxLen: number): Sequence[] {
  const out: Sequence[] = [];
  for (let len = 1; len <= maxLen; len++) {
    for (let start = 0; start + len <= tokens.length; start++) {
      const slice = tokens.slice(start, start + len);
      out.push({
        start,
        words: len,
        text: slice.map((t) => t.text).join(' '),
        isUnit: isUnit(tokens, start, len),
      });
    }
  }
  return out;
}

const PUNCT_STRENGTH: Record<string, number> = {
  '.': 5, '?': 5, '!': 5, ':': 5,
  ';': 4, '—': 4,
  ',': 2,
};

export function punctuationTokens(plain: string): Token[] {
  const chars = codePoints(plain);
  const tokens: Token[] = [];
  let current = '';
  let currentStrength = 0;
  const flush = () => {
    if (current) {
      const text = normalize(current);
      if (text) tokens.push({ text, marked: current, strength: currentStrength });
      current = '';
    }
    currentStrength = 0;
  };
  for (const ch of chars) {
    const ps = PUNCT_STRENGTH[ch];
    if (ps !== undefined) {
      if (current) {
        current += ch;
        currentStrength = Math.max(currentStrength, ps);
      } else if (tokens.length) {
        tokens[tokens.length - 1].strength = Math.max(tokens[tokens.length - 1].strength, ps);
      }
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      flush();
      continue;
    }
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x05D0 && cp <= 0x05EA) || (cp >= 0x0591 && cp <= 0x05C7) || ch === '"' || ch === "'") {
      current += ch;
      continue;
    }
    flush();
  }
  flush();
  if (tokens.length) tokens[tokens.length - 1].strength = 5;
  return tokens;
}
