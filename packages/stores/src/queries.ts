import { BOOKS, PARSHIYOS, letters } from '@parperaos/core';
import type { LookupFilter } from '@parperaos/core';
import type { Query, SqlValue } from './driver';

const ENTRY_COLS =
  'value, rank, text, kind, words, book, chapter, verse, word_start, is_unit, occurrences, is_repeat, reading';
const VERSE_COLS = 'id, book, chapter, verse, parsha, text, text_marked, value, first_letters, last_letters';
const METHOD_COLS = 'method, value, rank, text, kind, words, book, chapter, verse';

function placeholders(n: number): string {
  return Array.from({ length: n }, () => '?').join(',');
}

export function lookupQuery(value: number, f: LookupFilter): Query | null {
  const where: string[] = ['value = ?'];
  const params: SqlValue[] = [value];

  if (!f.includeRepeats) where.push('is_repeat = 0');
  if (f.words !== undefined) {
    where.push('words = ?');
    params.push(f.words);
  }
  if (f.book !== undefined) {
    where.push('book = ?');
    params.push(f.book);
  }
  if (f.section !== undefined) {
    const books = BOOKS.filter((b) => b.section === f.section).map((b) => b.slug);
    if (books.length === 0) return null;
    where.push(`book IN (${placeholders(books.length)})`);
    params.push(...books);
  }
  if (f.parsha !== undefined) {
    const parsha = PARSHIYOS.find((p) => p.slug === f.parsha);
    if (!parsha) return null;
    where.push('book = ?');
    params.push(parsha.book);
    where.push('(chapter > ? OR (chapter = ? AND verse >= ?))');
    params.push(parsha.from[0], parsha.from[0], parsha.from[1]);
    where.push('(chapter < ? OR (chapter = ? AND verse <= ?))');
    params.push(parsha.to[0], parsha.to[0], parsha.to[1]);
  }
  params.push(f.limit);
  return { sql: `SELECT ${ENTRY_COLS} FROM entries WHERE ${where.join(' AND ')} ORDER BY rank LIMIT ?`, params };
}

export function lookupMethodQuery(method: string, value: number, limit: number): Query {
  return {
    sql: `SELECT ${METHOD_COLS} FROM method_values WHERE method = ? AND value = ? ORDER BY rank LIMIT ?`,
    params: [method, value, limit],
  };
}

export function findTextQuery(text: string): Query {
  return {
    sql: `SELECT ${ENTRY_COLS.split(', ').map((c) => `e.${c}`).join(', ')}
          FROM texts t JOIN entries e ON e.value = t.value AND e.rank = t.rank
          WHERE t.text = ?`,
    params: [text],
  };
}

export function verseQuery(book: string, chapter: number, verse: number): Query {
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses WHERE book = ? AND chapter = ? AND verse = ?`,
    params: [book, chapter, verse],
  };
}

export function chapterQuery(book: string, chapter: number): Query {
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses WHERE book = ? AND chapter = ? ORDER BY verse`,
    params: [book, chapter],
  };
}

export function parshaQuery(slug: string): Query {
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses WHERE parsha = ? ORDER BY chapter, verse`,
    params: [slug],
  };
}

export function versesByEndsQuery(first: string, last: string, limit: number): Query | null {
  const f = letters(first).slice(0, 1);
  const l = letters(last).slice(-1);
  if (!f || !l) return null;
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses
          WHERE substr(first_letters, 1, 1) = ? AND substr(last_letters, -1, 1) = ?
          ORDER BY id LIMIT ?`,
    params: [f, l, limit],
  };
}

export function acrosticQuery(needle: string, end: 'first' | 'last', limit: number): Query | null {
  const folded = letters(needle);
  if (!folded) return null;
  const col = end === 'first' ? 'first_letters' : 'last_letters';
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses WHERE instr(${col}, ?) > 0 ORDER BY id LIMIT ?`,
    params: [folded, limit],
  };
}

export function bookLettersQuery(book: string): Query {
  return {
    sql: 'SELECT letters, verse_starts_json FROM book_letters WHERE book = ?',
    params: [book],
  };
}

export function baalHaturimQuery(f: {
  verseId?: number;
  text?: string;
  onlyGematria?: boolean;
  limit: number;
}): Query {
  const where: string[] = [];
  const params: SqlValue[] = [];
  if (f.verseId !== undefined) {
    where.push('verse_id = ?');
    params.push(f.verseId);
  }
  if (f.text !== undefined && f.text !== '') {
    where.push('instr(text, ?) > 0');
    params.push(f.text);
  }
  if (f.onlyGematria) where.push('mentions_gematria = 1');
  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  params.push(f.limit);
  return {
    sql: `SELECT id, verse_id, text, mentions_gematria FROM baal_haturim${clause} ORDER BY id LIMIT ?`,
    params,
  };
}

export function dafQuery(tractate: string, daf: number): Query {
  return {
    sql: 'SELECT ref, tractate, daf, amud, text, approximate FROM dapim WHERE tractate = ? AND daf = ? ORDER BY amud',
    params: [tractate, daf],
  };
}

export function metaQuery(): Query {
  return { sql: 'SELECT key, value FROM meta ORDER BY key', params: [] };
}

export function valueStatsQuery(value: number): Query {
  return {
    sql: 'SELECT value, distinct_texts, total_rows FROM value_stats WHERE value = ?',
    params: [value],
  };
}
