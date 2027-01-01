import { BOOKS, PARSHIYOS, letters, plainText } from '@parperaos/core';
import type { LookupFilter } from '@parperaos/core';
import type { Query, SqlValue } from './driver';

const ENTRY_COLS =
  'value, rank, text, kind, words, book, chapter, verse, word_start, is_unit, occurrences, is_repeat, reading';
const VERSE_COLS = 'id, book, chapter, verse, parsha, text, text_marked, value, first_letters, last_letters';

function placeholders(n: number): string {
  return Array.from({ length: n }, () => '?').join(',');
}

// Shared by lookup and lookupMethod so both honour every filter in SQL.
// Returns null when a filter names something that cannot exist.
function filterWhere(f: Omit<LookupFilter, 'limit' | 'offset'>, p: string, params: SqlValue[]): string[] | null {
  const where: string[] = [];
  if (!f.includeRepeats) where.push(`${p}is_repeat = 0`);
  if (f.excludeText !== undefined) {
    where.push(`${p}text != ?`);
    params.push(f.excludeText);
  }
  if (f.words !== undefined) {
    where.push(`${p}words = ?`);
    params.push(f.words);
  }
  if (f.book !== undefined) {
    where.push(`${p}book = ?`);
    params.push(f.book);
  }
  if (f.section !== undefined) {
    const books = BOOKS.filter((b) => b.section === f.section).map((b) => b.slug);
    if (books.length === 0) return null;
    where.push(`${p}book IN (${placeholders(books.length)})`);
    params.push(...books);
  }
  if (f.parshiyos !== undefined) {
    const parshiyos = f.parshiyos.map((slug) => PARSHIYOS.find((x) => x.slug === slug));
    if (parshiyos.length === 0) return null;
    const spans: string[] = [];
    for (const parsha of parshiyos) {
      if (!parsha) return null;
      const { book, from, to } = parsha;
      spans.push(
        `${p}book = ? AND (${p}chapter > ? OR (${p}chapter = ? AND ${p}verse >= ?)) AND (${p}chapter < ? OR (${p}chapter = ? AND ${p}verse <= ?))`,
      );
      params.push(book, from[0], from[0], from[1], to[0], to[0], to[1]);
    }
    where.push(spans.length === 1 ? spans[0] : `(${spans.map((span) => `(${span})`).join(' OR ')})`);
  }
  return where;
}

export function lookupQuery(value: number, f: LookupFilter): Query | null {
  const params: SqlValue[] = [value];
  const filters = filterWhere(f, 'e.', params);
  if (!filters) return null;
  const where = ['e.value = ?', ...filters];
  params.push(f.limit, f.offset ?? 0);
  return {
    sql: `SELECT ${ENTRY_COLS.split(', ').map((c) => `e.${c}`).join(', ')} FROM entries e WHERE ${where.join(' AND ')} ORDER BY e.rank LIMIT ? OFFSET ?`,
    params,
  };
}

export function lookupMethodQuery(method: string, value: number, f: LookupFilter): Query | null {
  const params: SqlValue[] = [method, value];
  const filters = filterWhere(f, 'e.', params);
  if (!filters) return null;
  const where = ['mv.method = ?', 'mv.value = ?', ...filters];
  params.push(f.limit, f.offset ?? 0);
  return {
    sql: `SELECT mv.method, mv.value, mv.rank, mv.text, mv.kind, mv.words, mv.book, mv.chapter, mv.verse,
                 e.is_unit, e.occurrences
          FROM method_values mv
          JOIN texts t ON t.text = mv.text
          JOIN entries e ON e.value = t.value AND e.rank = t.rank
          WHERE ${where.join(' AND ')}
          ORDER BY mv.rank LIMIT ? OFFSET ?`,
    params,
  };
}

export function countByValueQuery(method: string, values: number[], f: Omit<LookupFilter, 'limit' | 'offset'>): Query | null {
  const standard = method === 'standard';
  const params: SqlValue[] = standard ? [...values] : [method, ...values];
  const filters = filterWhere(f, 'e.', params);
  if (!filters) return null;
  const from = standard
    ? 'entries e'
    : 'method_values mv JOIN texts t ON t.text = mv.text JOIN entries e ON e.value = t.value AND e.rank = t.rank';
  const column = standard ? 'e.value' : 'mv.value';
  const where = [...(standard ? [] : ['mv.method = ?']), `${column} IN (${placeholders(values.length)})`, ...filters];
  return { sql: `SELECT ${column} AS value, COUNT(*) AS n FROM ${from} WHERE ${where.join(' AND ')} GROUP BY ${column}`, params };
}

// Bounds the rows read when a filter matches little or nothing near the value.
const NEAREST_SCAN = 5000;

export function nearestValueQuery(method: string, value: number, side: 'below' | 'above', f: LookupFilter): Query | null {
  const standard = method === 'standard';
  const params: SqlValue[] = standard ? [value] : [method, value];
  const range = `value ${side === 'below' ? '<' : '>'} ?`;
  const order = `value ${side === 'below' ? 'DESC' : 'ASC'}`;
  const scan = standard
    ? `SELECT * FROM entries WHERE ${range} ORDER BY ${order} LIMIT ${NEAREST_SCAN}`
    : `SELECT value, text FROM method_values WHERE method = ? AND ${range} ORDER BY ${order} LIMIT ${NEAREST_SCAN}`;
  const join = standard ? '' : ' JOIN texts t ON t.text = s.text JOIN entries e ON e.value = t.value AND e.rank = t.rank';
  const from = standard ? `(${scan}) e` : `(${scan}) s${join}`;
  const filters = filterWhere(f, 'e.', params);
  if (!filters) return null;
  const column = standard ? 'e.value' : 's.value';
  const where = filters.length > 0 ? ` WHERE ${filters.join(' AND ')}` : '';
  return { sql: `SELECT ${column} AS value FROM ${from}${where} LIMIT 1`, params };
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

export function bookQuery(book: string): Query {
  return {
    sql: `SELECT ${VERSE_COLS} FROM verses WHERE book = ? ORDER BY chapter, verse`,
    params: [book],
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
    where.push('b.verse_id = ?');
    params.push(f.verseId);
  }
  if (f.text !== undefined && f.text !== '') {
    const plain = plainText(f.text);
    if (plain === '') {
      where.push('1 = 0');
    } else {
      where.push(`instr(' ' || b.text_plain || ' ', ' ' || ? || ' ') > 0`);
      params.push(plain);
    }
  }
  if (f.onlyGematria) where.push('b.mentions_gematria = 1');
  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  params.push(f.limit);
  return {
    sql: `SELECT b.id, b.verse_id, b.text, b.mentions_gematria, v.book, v.chapter, v.verse
          FROM baal_haturim b JOIN verses v ON v.id = b.verse_id${clause}
          ORDER BY b.id LIMIT ?`,
    params,
  };
}

export const REF_CHUNK = 33;

type Ref = { book: string; chapter: number; verse: number };

function byRefsQuery(select: string, refs: Ref[]): Query | null {
  if (refs.length === 0) return null;
  const tuples = refs.map(() => '(?,?,?)').join(',');
  return {
    sql: `${select} WHERE (book, chapter, verse) IN (VALUES ${tuples})`,
    params: refs.flatMap((r) => [r.book, r.chapter, r.verse]),
  };
}

export function englishQuery(refs: Ref[]): Query | null {
  return byRefsQuery('SELECT book, chapter, verse, text FROM english', refs);
}

export function versesAtQuery(refs: Ref[]): Query | null {
  return byRefsQuery(`SELECT ${VERSE_COLS} FROM verses`, refs);
}

export function phrasePlacesQuery(value: number, text: string): Query {
  return {
    sql: 'SELECT book, chapter, verse, reading FROM entries WHERE value = ? AND text = ?',
    params: [value, text],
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

export function metaValueQuery(key: string): Query {
  return { sql: 'SELECT value FROM meta WHERE key = ?', params: [key] };
}

export function textCountQuery(): Query {
  return { sql: 'SELECT COUNT(*) AS n FROM texts', params: [] };
}

export function valueStatsQuery(value: number): Query {
  return {
    sql: 'SELECT value, distinct_texts, total_rows FROM value_stats WHERE value = ?',
    params: [value],
  };
}

export function valueStatsManyQuery(values: number[]): Query {
  return {
    sql: `SELECT value, distinct_texts, total_rows FROM value_stats WHERE value IN (${placeholders(values.length)})`,
    params: [...values],
  };
}
