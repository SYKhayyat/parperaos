import type {
  BaalHaturimRow,
  DafRow,
  Entry,
  IndexStore,
  LookupFilter,
  MethodId,
  MethodRow,
  PhrasePlace,
  ValueStats,
  VerseRow,
} from '@parperaos/core';
import type { Query, SqlDriver, SqlRow } from './driver';
import {
  acrosticQuery,
  baalHaturimQuery,
  bookLettersQuery,
  bookQuery,
  chapterQuery,
  countByValueQuery,
  dafQuery,
  englishQuery,
  findTextQuery,
  lookupMethodQuery,
  lookupQuery,
  metaQuery,
  metaValueQuery,
  nearestValueQuery,
  parshaQuery,
  phrasePlacesQuery,
  REF_CHUNK,
  textCountQuery,
  valueStatsManyQuery,
  valueStatsQuery,
  verseQuery,
  versesAtQuery,
  versesByEndsQuery,
} from './queries';

function str(v: unknown): string {
  return v === null || v === undefined ? '' : String(v);
}

function num(v: unknown): number {
  return Number(v ?? 0);
}

function refKey(book: string, chapter: number, verse: number): string {
  return `${book}\u0000${chapter}\u0000${verse}`;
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
    isUnit: Boolean(r.is_unit),
    occurrences: num(r.occurrences),
  };
}

function toBaalHaturim(r: SqlRow): BaalHaturimRow {
  return {
    id: num(r.id),
    verseId: num(r.verse_id),
    text: str(r.text),
    mentionsGematria: Boolean(r.mentions_gematria),
    book: str(r.book),
    chapter: num(r.chapter),
    verse: num(r.verse),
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

  let allDistinct: number | null = null;
  async function allDistinctTexts(): Promise<number> {
    if (allDistinct !== null) return allDistinct;
    const meta = await one(metaValueQuery('distinct_texts'));
    const raw = meta ? str(meta.value).trim() : '';
    if (/^\d+$/.test(raw)) {
      allDistinct = Number(raw);
      return allDistinct;
    }
    const total = await one(textCountQuery());
    allDistinct = num(total?.n);
    return allDistinct;
  }

  return {
    async lookup(value: number, f: LookupFilter): Promise<Entry[]> {
      return (await rows(lookupQuery(value, f))).map(toEntry);
    },

    async lookupMethod(method: MethodId, value: number, f: LookupFilter): Promise<MethodRow[]> {
      return (await rows(lookupMethodQuery(method, value, f))).map(toMethodRow);
    },

    async countByValue(method, values, f) {
      const narrowed = f.includeRepeats || [f.book, f.section, f.parshiyos, f.words].some((x) => x !== undefined);
      // The index already holds this count, which saves reading every row of a common value.
      if (method === 'standard' && !narrowed) return (await this.valueStatsMany(values)).map((s) => s.distinctTexts);
      const found = new Map((await rows(countByValueQuery(method, values, f))).map((r) => [num(r.value), num(r.n)]));
      return values.map((value) => found.get(value) ?? 0);
    },

    async nearestValues(method, value, f) {
      const found: number[] = [];
      for (const side of ['below', 'above'] as const) {
        const row = await one(nearestValueQuery(method, value, side, f));
        if (row) found.push(num(row.value));
      }
      return found;
    },

    async valueStats(value: number): Promise<ValueStats> {
      const row = await one(valueStatsQuery(value));
      return {
        value,
        distinctTexts: num(row?.distinct_texts),
        totalRows: num(row?.total_rows),
        allDistinctTexts: await allDistinctTexts(),
      };
    },

    async valueStatsMany(values: number[]): Promise<ValueStats[]> {
      if (values.length === 0) return [];
      const unique = [...new Set(values)];
      const found = new Map<number, { distinctTexts: number; totalRows: number }>();
      for (let i = 0; i < unique.length; i += 100) {
        const chunk = unique.slice(i, i + 100);
        for (const r of await rows(valueStatsManyQuery(chunk))) {
          found.set(num(r.value), { distinctTexts: num(r.distinct_texts), totalRows: num(r.total_rows) });
        }
      }
      const all = await allDistinctTexts();
      return values.map((value) => {
        const hit = found.get(value);
        return {
          value,
          distinctTexts: hit?.distinctTexts ?? 0,
          totalRows: hit?.totalRows ?? 0,
          allDistinctTexts: all,
        };
      });
    },

    async findText(text: string): Promise<Entry | null> {
      const row = await one(findTextQuery(text));
      return row ? toEntry(row) : null;
    },

    async verse(book: string, chapter: number, verse: number): Promise<VerseRow | null> {
      const row = await one(verseQuery(book, chapter, verse));
      return row ? toVerse(row) : null;
    },

    async phrasePlaces(value: number, text: string): Promise<PhrasePlace[]> {
      return (await rows(phrasePlacesQuery(value, text))).map((r) => ({
        book: str(r.book),
        chapter: num(r.chapter),
        verse: num(r.verse),
        reading: r.reading === 'kri' ? 'kri' : 'ksiv',
      }));
    },

    async versesAt(refs: { book: string; chapter: number; verse: number }[]): Promise<VerseRow[]> {
      const out: VerseRow[] = [];
      for (let i = 0; i < refs.length; i += REF_CHUNK) {
        out.push(...(await rows(versesAtQuery(refs.slice(i, i + REF_CHUNK)))).map(toVerse));
      }
      return out;
    },

    async versesInParsha(slug: string): Promise<VerseRow[]> {
      return (await rows(parshaQuery(slug))).map(toVerse);
    },

    async versesInBook(book: string): Promise<VerseRow[]> {
      return (await rows(bookQuery(book))).map(toVerse);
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

    async english(refs: { book: string; chapter: number; verse: number }[]): Promise<(string | null)[]> {
      if (refs.length === 0) return [];
      const found = new Map<string, string>();
      for (let i = 0; i < refs.length; i += REF_CHUNK) {
        for (const r of await rows(englishQuery(refs.slice(i, i + REF_CHUNK)))) {
          found.set(refKey(str(r.book), num(r.chapter), num(r.verse)), str(r.text));
        }
      }
      return refs.map((ref) => {
        const text = found.get(refKey(ref.book, ref.chapter, ref.verse));
        return text === undefined ? null : text;
      });
    },

    async meta(): Promise<Record<string, string>> {
      const out: Record<string, string> = {};
      for (const r of await rows(metaQuery())) out[str(r.key)] = str(r.value);
      return out;
    },
  };
}
