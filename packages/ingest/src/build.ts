import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { METHODS, PARSHIYOS, SCHEMA_SQL, letters, tropRanker, valueOf, type Candidate, type MethodId } from '@parperaos/core';
import type { BaalSource } from './baal';
import type { DafText } from './dapim';
import { buildEntryRows, collectPlaces, type EntryRow } from './entries';
import type { EnglishRow } from './english';
import type { TanachVerse } from './tanach';

export interface BuildCounts {
  verses: number;
  words: number;
  entries: number;
  plainKsivEntries: number;
  distinctTexts: number;
  methodValues: number;
  texts: number;
  baalHaturim: number;
  dapim: number;
  valueStats: number;
  english: number;
}

export interface BuildInput {
  verses: TanachVerse[];
  dapim: DafText[];
  baal: BaalSource[];
  english: EnglishRow[];
  meta: Record<string, string>;
  dbPath: string;
  log?: (line: string) => void;
}

const METHOD_LIMIT = 40;
export const MAX_METHOD_ROWS = 2_000_000;

type Row = Record<string, string | number | null>;

function columnsOf(db: Database.Database, table: string): string[] {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return rows.map((r) => r.name);
}

function insertRows(db: Database.Database, table: string, rows: Row[], log?: (line: string) => void): number {
  if (rows.length === 0) return 0;
  const columns = columnsOf(db, table);
  if (columns.length === 0) throw new Error(`Table ${table} is not in SCHEMA_SQL`);
  const known = new Set(columns);
  const cols = Object.keys(rows[0]).filter((c) => known.has(c));
  if (cols.length === 0) throw new Error(`No column of ${table} matches insert keys`);
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => '@' + c).join(', ')})`;
  const stmt = db.prepare(sql);
  let inserted = 0;
  for (const row of rows) {
    const params: Record<string, string | number | null> = {};
    for (const c of cols) params[c] = row[c] ?? null;
    stmt.run(params);
    inserted++;
  }
  if (log && inserted > 0) log(`  ${table}: ${inserted} rows`);
  return inserted;
}

function parshaLookup(): (book: string, chapter: number, verse: number) => string | null {
  const byBook = new Map<string, { slug: string; from: [number, number]; to: [number, number] }[]>();
  for (const p of PARSHIYOS) {
    const list = byBook.get(p.book);
    if (list) list.push({ slug: p.slug, from: p.from, to: p.to });
    else byBook.set(p.book, [{ slug: p.slug, from: p.from, to: p.to }]);
  }
  const pos = (c: number, v: number) => c * 1000 + v;
  return (book, chapter, verse) => {
    const list = byBook.get(book);
    if (!list) return null;
    const at = pos(chapter, verse);
    for (const p of list) {
      if (at >= pos(p.from[0], p.from[1]) && at <= pos(p.to[0], p.to[1])) return p.slug;
    }
    return null;
  };
}

export function buildDatabase(input: BuildInput): BuildCounts {
  const log = input.log ?? (() => {});
  const dbPath = input.dbPath;
  mkdirSync(dirname(dbPath), { recursive: true });
  for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(dbPath + suffix, { force: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = OFF');
  db.pragma('synchronous = OFF');
  db.pragma('temp_store = MEMORY');
  db.exec(SCHEMA_SQL);

  log('collecting sequences');
  const places = collectPlaces(input.verses);
  const { rows: entryRows, distinctTexts } = buildEntryRows(places);
  let plainKsiv = 0;
  let words = 0;
  for (const v of input.verses) words += v.tokens.length;
  for (const row of entryRows) {
    if (row.reading === 'ksiv' && (row.kind === 'verse' || row.words <= 3)) plainKsiv++;
  }

  const verseIdByKey = new Map<string, number>();
  const verseRows: Row[] = [];
  const parshaOf = parshaLookup();
  const bookLetterParts = new Map<string, string[]>();
  const bookVerseStarts = new Map<string, { chapter: number; verse: number; at: number }[]>();
  const bookLetterLengths = new Map<string, number>();
  for (const verse of input.verses) {
    if (!bookLetterParts.has(verse.book)) {
      bookLetterParts.set(verse.book, []);
      bookVerseStarts.set(verse.book, []);
      bookLetterLengths.set(verse.book, 0);
    }
  }

  log('writing verses');
  input.verses.forEach((verse, i) => {
    const id = i + 1;
    verseIdByKey.set(`${verse.book} ${verse.chapter}:${verse.verse}`, id);
    const firstLetters: string[] = [];
    const lastLetters: string[] = [];
    for (const tok of verse.tokens) {
      const ls = letters(tok.text);
      if (ls.length === 0) continue;
      firstLetters.push(ls[0]);
      lastLetters.push(ls[ls.length - 1]);
    }
    const verseLetters = letters(verse.text);
    const parts = bookLetterParts.get(verse.book)!;
    const starts = bookVerseStarts.get(verse.book)!;
    starts.push({ chapter: verse.chapter, verse: verse.verse, at: bookLetterLengths.get(verse.book)! });
    parts.push(verseLetters);
    bookLetterLengths.set(verse.book, bookLetterLengths.get(verse.book)! + verseLetters.length);
    verseRows.push({
      id,
      book: verse.book,
      chapter: verse.chapter,
      verse: verse.verse,
      parsha: parshaOf(verse.book, verse.chapter, verse.verse),
      text: verse.text,
      text_marked: verse.textMarked,
      value: valueOf(verse.text, 'standard'),
      first_letters: firstLetters.join(''),
      last_letters: lastLetters.join(''),
    });
  });
  const methodRows = buildMethodRows(entryRows);

  const valueStats = new Map<number, { distinct: number; total: number }>();
  for (const row of entryRows) {
    let s = valueStats.get(row.value);
    if (!s) {
      s = { distinct: 0, total: 0 };
      valueStats.set(row.value, s);
    }
    s.total++;
    if (!row.isRepeat) s.distinct++;
  }

  const texts: Row[] = [];
  const textSeen = new Set<string>();
  for (const row of entryRows) {
    if (row.isRepeat) continue;
    if (textSeen.has(row.text)) continue;
    textSeen.add(row.text);
    texts.push({ text: row.text, value: row.value, rank: row.rank });
  }

  const baalRows: Row[] = [];
  let baalId = 0;
  for (const b of input.baal) {
    const verseId = verseIdByKey.get(`${b.book} ${b.chapter}:${b.verse}`);
    if (verseId === undefined) continue;
    baalRows.push({
      id: ++baalId,
      verse_id: verseId,
      text: b.text,
      text_plain: b.textPlain,
      mentions_gematria: b.mentionsGematria ? 1 : 0,
    });
  }

  const bookLetters: Row[] = [];
  for (const [book, parts] of bookLetterParts) {
    bookLetters.push({
      book,
      letters: parts.join(''),
      verse_starts_json: JSON.stringify(bookVerseStarts.get(book) ?? []),
    });
  }

  let count = 0;
  const tx = db.transaction(() => {
    log('inserting verses');
    insertRows(db, 'verses', verseRows, log);
    log('inserting entries');
    count = insertRows(db, 'entries', entryRows.map(entryInsertRow), log);
    log('inserting texts');
    insertRows(db, 'texts', texts, log);
    log('inserting method_values');
    insertRows(db, 'method_values', methodRows, log);
    log('inserting value_stats');
    const statsRows: Row[] = [...valueStats.entries()].map(([value, s]) => ({
      value,
      distinct_texts: s.distinct,
      total_rows: s.total,
    }));
    insertRows(db, 'value_stats', statsRows, log);
    log('inserting book_letters');
    insertRows(db, 'book_letters', bookLetters, log);
    log('inserting baal_haturim');
    insertRows(db, 'baal_haturim', baalRows, log);
    log('inserting dapim');
    insertRows(
      db,
      'dapim',
      input.dapim.map((d) => ({
        ref: d.ref,
        tractate: d.tractate,
        daf: d.daf,
        amud: d.amud,
        text: d.text,
        approximate: d.approximate ? 1 : 0,
      })),
      log,
    );
    log('inserting english');
    insertRows(
      db,
      'english',
      input.english.map((e) => ({ book: e.book, chapter: e.chapter, verse: e.verse, text: e.text })),
      log,
    );
    log('inserting meta');
    const meta: Record<string, string> = {
      ...input.meta,
      verses: String(verseRows.length),
      rows_verses: String(verseRows.length),
      words: String(words),
      entries: String(count),
      rows_entries: String(count),
      texts: String(texts.length),
      method_values: String(methodRows.length),
      distinct_texts: String(texts.length),
      baal_haturim: String(baalRows.length),
      dapim: String(input.dapim.length),
      english: String(input.english.length),
    };
    insertRows(
      db,
      'meta',
      Object.entries(meta).map(([key, value]) => ({ key, value })),
      log,
    );
  });
  tx();
  db.close();

  return {
    verses: verseRows.length,
    words,
    entries: count,
    plainKsivEntries: plainKsiv,
    distinctTexts,
    methodValues: methodRows.length,
    texts: texts.length,
    baalHaturim: baalRows.length,
    dapim: input.dapim.length,
    valueStats: valueStats.size,
    english: input.english.length,
  };
}

function entryInsertRow(row: EntryRow): Row {
  return {
    value: row.value,
    rank: row.rank,
    text: row.text,
    kind: row.kind,
    words: row.words,
    book: row.book,
    chapter: row.chapter,
    verse: row.verse,
    word_start: row.wordStart,
    is_unit: row.isUnit ? 1 : 0,
    occurrences: row.occurrences,
    is_repeat: row.isRepeat ? 1 : 0,
    reading: row.reading,
  };
}

export function buildMethodRows(entryRows: EntryRow[], maxRows: number = MAX_METHOD_ROWS): Row[] {
  const methodIds = Object.keys(METHODS).filter((m) => m !== 'standard') as MethodId[];
  const base = entryRows.filter((r) => !r.isRepeat && (r.kind === 'verse' || r.words <= 3));
  const out: Row[] = [];
  for (const method of methodIds) {
    const byValue = new Map<number, EntryRow[]>();
    for (const row of base) {
      const value = valueOf(row.text, method);
      const list = byValue.get(value);
      if (list) list.push(row);
      else byValue.set(value, [row]);
    }
    for (const value of [...byValue.keys()].sort((a, b) => a - b)) {
      const rows = byValue.get(value)!;
      const byOrder = new Map<number, EntryRow>();
      const candidates: Candidate[] = rows.map((row) => {
        byOrder.set(row.order, row);
        return {
          text: row.text,
          kind: row.kind,
          words: row.words,
          isUnit: row.isUnit,
          occurrences: row.occurrences,
          isRepeat: false,
          order: row.order,
        };
      });
      const ranked = tropRanker(candidates).slice(0, METHOD_LIMIT);
      for (let i = 0; i < ranked.length; i++) {
        const row = byOrder.get(ranked[i].order)!;
        out.push({
          method,
          value,
          rank: i + 1,
          text: row.text,
          kind: row.kind,
          words: row.words,
          book: row.book,
          chapter: row.chapter,
          verse: row.verse,
          first_ref: `${row.book} ${row.chapter}:${row.verse}`,
        });
      }
    }
  }
  if (out.length > maxRows) {
    const perRank: number[] = new Array(METHOD_LIMIT + 1).fill(0);
    for (const row of out) perRank[row.rank as number]++;
    let cumulative = 0;
    let cut = 0;
    for (let rank = 1; rank <= METHOD_LIMIT; rank++) {
      if (cumulative + perRank[rank] > maxRows) break;
      cumulative += perRank[rank];
      cut = rank;
    }
    return out.filter((row) => (row.rank as number) <= cut);
  }
  return out;
}
