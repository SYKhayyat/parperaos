import { WORKS_ROOT, hasWork, readSegments } from './corpus';

export interface BaalSource {
  book: string;
  chapter: number;
  verse: number;
  text: string;
  mentionsGematria: boolean;
}

export const BAAL_BOOKS = ['genesis', 'exodus', 'leviticus', 'numbers', 'deuteronomy'] as const;

const GEMATRIA_WORDS = /גימטריא|גימטריה|גימטרי|גימ['׳״]|בגי['׳]|עולה|חשבון|מניין|מנין/;

/** A comment mentions gematria when it names it or counts a word's value. */
export function mentionsGematria(text: string): boolean {
  return GEMATRIA_WORDS.test(text);
}

const PLAIN = /<[^>]+>/g;

export function loadBaalHaturim(filter?: (book: string, chapter: number, verse: number) => boolean): { rows: BaalSource[]; missingBooks: string[] } {
  const rows: BaalSource[] = [];
  const missingBooks: string[] = [];
  for (const book of BAAL_BOOKS) {
    const slug = `baal-haturim-on-${book}`;
    if (!hasWork(slug)) {
      missingBooks.push(book);
      continue;
    }
    const segments = readSegments(`${WORKS_ROOT}/${slug}/segments.jsonl`);
    for (const seg of segments) {
      const m = /^girsa:baal-haturim-on-[^/]+\/(\d+):(\d+):(\d+)#(\d+)$/.exec(seg.id);
      if (!m) throw new Error(`Unexpected Baal HaTurim segment id: ${seg.id}`);
      const chapter = Number(m[1]);
      const verse = Number(m[2]);
      if (filter && !filter(book, chapter, verse)) continue;
      const text = seg.text.replace(PLAIN, '').replace(/&nbsp;/g, ' ').replace(/&thinsp;/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      rows.push({ book, chapter, verse, text, mentionsGematria: mentionsGematria(text) });
    }
  }
  return { rows, missingBooks };
}
