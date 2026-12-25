import { existsSync } from 'node:fs';
import { plainText } from '@parperaos/core';
import { WORKS_ROOT, readSegments } from './corpus';

export interface BaalSource {
  book: string;
  chapter: number;
  verse: number;
  text: string;
  textPlain: string;
  mentionsGematria: boolean;
}

export const BAAL_BOOKS = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy'] as const;

const GEMATRIA_WORD = /גימטר|גימט(?:רי)?['׳]|גימ['׳]|גי['׳]|ג["״]י/;

const QUOTED_VALUE = /^(?=[\u05d0-\u05ea"׳״']*["׳״'])[\u05d0-\u05ea]{1,5}(?:["״'][\u05d0-\u05ea]{1,3})?['׳]?$/;
const COUNTING_WORD = /^(?:ו|ה|ב|ל|כ|ש|מ)?(?:עולה|חשבון)$/;
const VALUE_WORDS = new Set(['עשרה', 'שלשים', 'ששים', 'שבעים', 'שמונים', 'תשעים', 'מאה', 'אלף']);
const COUNT_MARKERS = /^(?:ו|ה|ב|ל|כ)?(?:מנין|חשבון)$/;

function isQuotedValue(token: string): boolean {
  return QUOTED_VALUE.test(token) || VALUE_WORDS.has(token.replace(/^ו/, ''));
}

function countsAValue(tokens: string[], at: number): boolean {
  for (let i = at + 1; i < Math.min(tokens.length, at + 4); i++) {
    const token = tokens[i];
    if (COUNT_MARKERS.test(token)) continue;
    if (isQuotedValue(token)) return true;
    if (COUNTING_WORD.test(token)) return false;
    return false;
  }
  return false;
}

/** A comment mentions gematria when it names it or counts a word's value. */
export function mentionsGematria(text: string): boolean {
  if (GEMATRIA_WORD.test(text)) return true;
  const tokens = text
    .split(/\s+/)
    .map((t) => t.replace(/^[()[\]{},;:.!?]+|[()[\]{},;:.!?]+$/g, ''))
    .filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (COUNTING_WORD.test(tokens[i]) && countsAValue(tokens, i)) return true;
  }
  return false;
}

const TAG = /<[^>]+>/g;
const ENTITY = /&(nbsp|thinsp|amp|quot|lt|gt|#\d+|#x[0-9a-fA-F]+);/g;
const NAMED: Record<string, string> = {
  nbsp: ' ',
  thinsp: ' ',
  amp: '&',
  quot: '"',
  lt: '<',
  gt: '>',
};

export function stripMarkup(raw: string): string {
  return raw
    .replace(TAG, '')
    .replace(ENTITY, (whole, name: string) => {
      if (name in NAMED) return NAMED[name];
      const code = name.startsWith('#x') ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const HEADING = /^(?:פרק|סימן)\s+[\u05d0-\u05ea"׳״']+(?:\s*[,;]\s*[\u05d0-\u05ea"׳״']+)?$/;

export function isHeading(text: string): boolean {
  return HEADING.test(text.trim());
}

const SEGMENT_ID = /^girsa:kitzur-baal-haturim-on-[^/]+\/(\d+):(\d+):(\d+)#(\d+)$/;

export function loadBaalHaturim(
  filter?: (book: string, chapter: number, verse: number) => boolean,
  worksRoot: string = WORKS_ROOT,
): { rows: BaalSource[] } {
  const rows: BaalSource[] = [];
  for (const book of BAAL_BOOKS) {
    const slug = `kitzur-baal-haturim-on-${book}`;
    const path = `${worksRoot}/${slug}/segments.jsonl`;
    if (!existsSync(path)) throw new Error(`Baal HaTurim is missing from the corpus: ${slug}`);
    const segments = readSegments(path);
    for (const seg of segments) {
      const m = SEGMENT_ID.exec(seg.id);
      if (!m) throw new Error(`Unexpected Baal HaTurim segment id: ${seg.id}`);
      const chapter = Number(m[1]);
      const verse = Number(m[2]);
      if (filter && !filter(book, chapter, verse)) continue;
      const text = stripMarkup(seg.text);
      if (!text) continue;
      if (isHeading(text)) continue;
      rows.push({
        book,
        chapter,
        verse,
        text,
        textPlain: plainText(text),
        mentionsGematria: mentionsGematria(text),
      });
    }
  }
  return { rows };
}
