import type {
  BaalHaturimRow,
  DafRow,
  Entry,
  IndexStore,
  LookupFilter,
  MethodId,
  MethodRow,
  ValueStats,
  VerseRow,
} from '@parperaos/core';
import type { Query, SqlDriver, SqlRow } from './driver';
import {
  acrosticQuery,
  baalHaturimQuery,
  bookLettersQuery,
  chapterQuery,
  dafQuery,
  findTextQuery,
  lookupMethodQuery,
  lookupQuery,
  metaQuery,
  parshaQuery,
  valueStatsQuery,
  verseQuery,
  versesByEndsQuery,
} from './queries';

function str(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

function num(v: unknown): number {
  return Number(v ?? 0);
}

function toEntry(r: SqlRow): Entry {
  return {
    value: num(r.value),
    rank: num(r.rank),
    text: str(r.text),
    kind: r.kind === 'verse' ? 'verse' : 'sequence',
    words: num(r.words),
    book: str(r.book),
    chapter: num(r.chapter),
    verse: num(r.verse),
    wordStart: num(r.word_start),
    isUnit: Boolean(r.is_unit),
    occurrences: num(r.occurrences),
    isRepeat: Boolean(r.is_repeat),
    reading: r.reading === 'kri' ? 'kri' : 'ksiv',
  };
}

function toVerse(r: SqlRow): VerseRow {
  return {
    id: num(r.id),
    book: str(r.book),
    chapter: num(r.chapter),
    verse: num(r.verse),
    parsha: r.parsha === null || r.parsha === undefined ? null : String(r.parsha),
    text: str(r.text),
    textMarked: str(r.text_marked),
    value: num(r.value),
    firstLetters: str(r.first_letters),
    lastLetters: str(r.last_letters),
  };
}

function toMethodRow(r: SqlRow): MethodRow {
  return {
    method: str(r.method) as MethodId,
    value: num(r.value),
    text: str(r.text),
    kind: r.kind === 'verse' ? 'verse' : 'sequence',
    words: num(r.words),
    book: str(r.book),
    chapter: num(r.chapter),
    verse: num(r.verse),
  };
}

function toBaalHaturim(r: SqlRow): BaalHaturimRow {
  return {
    id: num(r.id),
    verseId: num(r.verse_id),
    text: str(r.text),
    mentionsGematria: Boolean(r.mentions_gematria),
  };
}

function toDaf(r: SqlRow): DafRow {
  const amud = r.amud === 'a' || r.amud === 'b' ? r.amud : null;
  return {
    ref: str(r.ref),
    tractate: str(r.tractate),
    daf: num(r.daf),
    amud,
    text: str(r.text),
    approximate: Boolean(r.approximate),
  };
}

export function createSqlStore(driver: SqlDriver): IndexStore {
  async function rows(q: Query | null): Promise<SqlRow[]> {
    return q ? driver.all(q.sql, q.params) : [];
  }
  async function one(q: Query | null): Promise<SqlRow | null> {
    return q ? driver.first(q.sql, q.params) : null;
  }

  return {
    async lookup(value: number, f: LookupFilter): Promise<Entry[]> {
      return (await rows(lookupQuery(value, f))).map(toEntry);
    },

    async lookupMethod(method: MethodId, value: number, limit: number): Promise<MethodRow[]> {
      return (await rows(lookupMethodQuery(method, value, limit))).map(toMethodRow);
    },

    async valueStats(value: number): Promise<ValueStats> {
      const row = await one(valueStatsQuery(value));
      const total = await one({ sql: 'SELECT COUNT(*) AS n FROM texts', params: [] });
      return {
        value,
        distinctTexts: num(row?.distinct_texts),
        totalRows: num(row?.total_rows),
        allDistinctTexts: num(total?.n),
      };
    },

    async findText(text: string): Promise<Entry | null> {
      const row = await one(findTextQuery(text));
      return row ? toEntry(row) : null;
    },

    async verse(book: string, chapter: number, verse: number): Promise<VerseRow | null> {
      const row = await one(verseQuery(book, chapter, verse));
      return row ? toVerse(row) : null;
    },

    async versesInParsha(slug: string): Promise<VerseRow[]> {
      return (await rows(parshaQuery(slug))).map(toVerse);
    },

    async chapter(book: string, chapter: number): Promise<VerseRow[]> {
      return (await rows(chapterQuery(book, chapter))).map(toVerse);
    },

    async versesByEnds(first: string, last: string, limit: number): Promise<VerseRow[]> {
      return (await rows(versesByEndsQuery(first, last, limit))).map(toVerse);
    },

    async acrostic(needle: string, end: 'first' | 'last', limit: number): Promise<VerseRow[]> {
      return (await rows(acrosticQuery(needle, end, limit))).map(toVerse);
    },

    async bookLetters(book: string): Promise<{ letters: string; verseStarts: { chapter: number; verse: number; at: number }[] }> {
      const row = await one(bookLettersQuery(book));
      if (!row) return { letters: '', verseStarts: [] };
      const parsed: unknown = JSON.parse(str(row.verse_starts_json) || '[]');
      const verseStarts = Array.isArray(parsed)
        ? parsed.map((s) => ({
            chapter: num((s as Record<string, unknown>).chapter),
            verse: num((s as Record<string, unknown>).verse),
            at: num((s as Record<string, unknown>).at),
          }))
        : [];
      return { letters: str(row.letters), verseStarts };
    },

    async baalHaturim(f: {
      verseId?: number;
      text?: string;
      onlyGematria?: boolean;
      limit: number;
    }): Promise<BaalHaturimRow[]> {
      return (await rows(baalHaturimQuery(f))).map(toBaalHaturim);
    },

    async daf(tractate: string, daf: number): Promise<DafRow[]> {
      return (await rows(dafQuery(tractate, daf))).map(toDaf);
    },

    async meta(): Promise<Record<string, string>> {
      const out: Record<string, string> = {};
      for (const r of await rows(metaQuery())) out[str(r.key)] = str(r.value);
      return out;
    },
  };
}
