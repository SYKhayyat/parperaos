import { BOOKS, normalize, tokenize, type Token } from '@parperaos/core';
import { FOOTNOTE_CORRECTIONS } from './corrections';
import { WORKS_ROOT, readSegments } from './corpus';
import { FOOTNOTE_SENTINEL, KRI_CLOSE, KRI_OPEN, parseMarkup, replaceFootnoteWord } from './markup';

export interface TanachVerse {
  book: string;
  chapter: number;
  verse: number;
  /** Normalized ksiv text. */
  text: string;
  /** Marked ksiv text, tags removed, footnotes applied. */
  textMarked: string;
  tokens: Token[];
  /** Kri tokens when a kri changes the letters; its own word count. */
  kriTokens: Token[] | null;
  /** Word indexes (0-based) of the kri tokens that come from a kri span. */
  kriPositions: number[];
}

export const TORAH_LETTER_COUNTS: Record<string, number> = {
  genesis: 78064,
  exodus: 63529,
  leviticus: 44790,
  numbers: 63530,
  deuteronomy: 54892,
};

export const TORAH_LETTER_TOTAL = 304805;

export interface TanachLoad {
  verses: TanachVerse[];
  skipped: { ref: string; reason: string }[];
  letterCounts: Record<string, number>;
  correctionsApplied: string[];
}

const SEGMENT_ID = /^girsa:([^/]+)\/(\d+):(\d+)#(\d+)$/;

function countLetters(text: string): number {
  let n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0x05D0 && cp <= 0x05EA) n++;
  }
  return n;
}

export interface ParsedVerse {
  textMarked: string;
  text: string;
  tokens: Token[];
  kriTokens: Token[] | null;
  kriPositions: number[];
}

function kriWordIndexes(kriSource: string): number[] {
  const indexes: number[] = [];
  let from = 0;
  for (;;) {
    const open = kriSource.indexOf(KRI_OPEN, from);
    if (open < 0) break;
    const close = kriSource.indexOf(KRI_CLOSE, open + 1);
    if (close < 0) throw new Error('kri marker without an end');
    const startIdx = tokenize(kriSource.slice(0, open)).length;
    const endIdx = tokenize(kriSource.slice(0, close)).length;
    for (let i = startIdx; i < endIdx; i++) indexes.push(i);
    from = close + 1;
  }
  return indexes;
}

export function parseVerse(raw: string, key: string): ParsedVerse {
  const parsed = parseMarkup(raw);
  const correction = FOOTNOTE_CORRECTIONS[key];
  let ksivMarked: string;
  let kriMarked: string;

  if (correction) {
    const from = normalize(correction.from);
    const to = normalize(correction.to);
    if (parsed.footnote === null) throw new Error(`${key}: correction without a footnote in the source`);
    const noteLetters = normalize(parsed.footnote).replace(/ /g, '');
    if (!noteLetters.includes(to.replace(/ /g, ''))) {
      throw new Error(`${key}: footnote does not read ${correction.to}: ${parsed.footnote}`);
    }
    const sentinel = parsed.ksiv.indexOf(FOOTNOTE_SENTINEL);
    if (sentinel < 0) throw new Error(`${key}: correction but no footnote marker`);
    const wordIndex = tokenize(parsed.ksiv.slice(0, sentinel)).length - 1;
    if (tokenize(parsed.ksiv.replace(FOOTNOTE_SENTINEL, ''))[wordIndex]?.text !== from) {
      throw new Error(`${key}: correction word is not ${correction.from}`);
    }
    ksivMarked = replaceFootnoteWord(parsed.ksiv, correction.to);
    kriMarked = replaceFootnoteWord(parsed.kri, correction.to);
  } else {
    ksivMarked = replaceFootnoteWord(parsed.ksiv, null);
    kriMarked = replaceFootnoteWord(parsed.kri, null);
  }
  if (ksivMarked.includes(FOOTNOTE_SENTINEL) || kriMarked.includes(FOOTNOTE_SENTINEL)) {
    throw new Error(`${key}: footnote sentinel left after the correction`);
  }

  const tokens = tokenize(ksivMarked);
  const kriPositionsRaw = kriWordIndexes(kriMarked);
  const kriTokensAll = tokenize(kriMarked);  const kriPositions = [...new Set(kriPositionsRaw)].sort((a, b) => a - b);
  const kriDiffers = kriPositions.length > 0;
  const kriTokens = kriDiffers ? kriTokensAll : null;
  if (kriTokens && kriPositions[kriPositions.length - 1] >= kriTokens.length) {
    throw new Error(`${key}: kri word index outside the kri tokens`);
  }
  return {
    textMarked: ksivMarked.replace(/\s+/g, ' ').trim(),
    text: normalize(ksivMarked),
    tokens,
    kriTokens,
    kriPositions: kriDiffers ? kriPositions : [],
  };
}

export function loadTanach(filter?: (book: string, chapter: number, verse: number) => boolean): TanachLoad {
  const verses: TanachVerse[] = [];
  const skipped: { ref: string; reason: string }[] = [];
  const letterCounts: Record<string, number> = {};
  const correctionsApplied: string[] = [];

  for (const book of BOOKS) {
    const slug = book.slug;
    const segments = readSegments(`${WORKS_ROOT}/${slug}/segments.jsonl`);
    const rows: { chapter: number; verse: number; text: string }[] = [];
    for (const seg of segments) {
      const m = SEGMENT_ID.exec(seg.id);
      if (!m) throw new Error(`Unexpected Tanach segment id: ${seg.id}`);
      rows.push({ chapter: Number(m[2]), verse: Number(m[3]), text: seg.text });
    }
    rows.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
    let previous = '';
    for (const row of rows) {
      const key = `${slug} ${row.chapter}:${row.verse}`;
      if (key === previous) throw new Error(`Duplicate Tanach verse: ${key}`);
      previous = key;
      if (filter && !filter(slug, row.chapter, row.verse)) continue;
      const parsed = parseVerse(row.text, key);
      if (FOOTNOTE_CORRECTIONS[key]) correctionsApplied.push(key);
      if (parsed.tokens.length === 0) {
        skipped.push({ ref: key, reason: 'no words' });
        continue;
      }
      if (parsed.text !== parsed.tokens.map((t) => t.text).join(' ')) {
        throw new Error(`${key}: normalized verse text does not match its tokens`);
      }
      verses.push({ book: slug, chapter: row.chapter, verse: row.verse, ...parsed });
      if (TORAH_LETTER_COUNTS[slug] !== undefined) {
        letterCounts[slug] = (letterCounts[slug] ?? 0) + countLetters(parsed.text);
      }
    }
  }

  return { verses, skipped, letterCounts, correctionsApplied };
}

export function checkTorahGate(letterCounts: Record<string, number>): string | null {
  const problems: string[] = [];
  let total = 0;
  for (const [book, expected] of Object.entries(TORAH_LETTER_COUNTS)) {
    const got = letterCounts[book] ?? 0;
    total += got;
    if (got !== expected) problems.push(`${book}: ${got} (expected ${expected}, gap ${got - expected})`);
  }
  if (total !== TORAH_LETTER_TOTAL) problems.push(`total: ${total} (expected ${TORAH_LETTER_TOTAL}, gap ${total - TORAH_LETTER_TOTAL})`);
  return problems.length ? problems.join('; ') : null;
}

