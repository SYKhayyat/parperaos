import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR } from './corpus';

export const JPS1917_DIR = `${DATA_DIR}jps1917/`;

export interface VerseRef {
  book: string;
  chapter: number;
  verse: number;
}

export interface EnglishRow {
  book: string;
  chapter: number;
  verse: number;
  text: string;
}

interface JpsBook {
  book: string;
  text: string[][];
}

/** JPS 1917 as stored: `<small>` footnotes and HTML tags dropped, whitespace collapsed. */
export function plainEnglish(raw: string): string {
  return raw
    .replace(/<small>[\s\S]*?<\/small>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** English for exactly these refs, in their order; throws when any ref has no English. */
export function loadEnglish(refs: Iterable<VerseRef>): EnglishRow[] {
  const wanted = [...refs];
  const books = new Map<string, string[][]>();
  for (const ref of wanted) {
    if (books.has(ref.book)) continue;
    const path = join(JPS1917_DIR, `${ref.book}.json`);
    if (!existsSync(path)) throw new Error(`No JPS 1917 file for book ${ref.book}: ${path}`);
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<JpsBook>;
    if (parsed.book !== ref.book || !Array.isArray(parsed.text)) {
      throw new Error(`Bad JPS 1917 file for book ${ref.book}: ${path}`);
    }
    books.set(ref.book, parsed.text);
  }

  const rows: EnglishRow[] = [];
  const missing: string[] = [];
  for (const ref of wanted) {
    const chapter = books.get(ref.book)![ref.chapter - 1];
    const raw: unknown = Array.isArray(chapter) ? chapter[ref.verse - 1] : undefined;
    const text = typeof raw === 'string' ? plainEnglish(raw) : '';
    if (text === '') {
      missing.push(`${ref.book} ${ref.chapter}:${ref.verse}`);
      continue;
    }
    rows.push({ book: ref.book, chapter: ref.chapter, verse: ref.verse, text });
  }
  if (missing.length) {
    throw new Error(`No JPS 1917 English for ${missing.length} verses: ${missing.slice(0, 10).join(', ')}`);
  }
  return rows;
}
