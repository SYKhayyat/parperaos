import {
  BOOKS,
  PARSHIYOS,
  letters,
  normalize,
  plainText,
  sequences,
  tokenize,
  tropRanker,
  valueOf,
  type BaalHaturimRow,
  type Candidate,
  type DafRow,
  type Entry,
  type IndexStore,
  type LookupFilter,
  type MethodId,
  type MethodRow,
  type PhrasePlace,
  type Token,
  type ValueStats,
  type VerseRow,
} from '@parperaos/core';
import { TEST_BAAL_HATURIM, TEST_DAF, TEST_ENGLISH, TEST_VERSES } from './testdata';

interface RawRow {
  value: number;
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  book: string;
  chapter: number;
  verse: number;
  wordStart: number;
  isUnit: boolean;
  order: number;
  occurrences: number;
  isRepeat: boolean;
  entry?: Entry;
}

function bookOrder(book: string): number {
  const i = BOOKS.findIndex((b) => b.slug === book);
  return i < 0 ? BOOKS.length : i;
}

function parshaOf(book: string, chapter: number, verse: number): string | null {
  const p = PARSHIYOS.find((x) => x.book === book && compareRef(x.from, chapter, verse) <= 0 && compareRef(x.to, chapter, verse) >= 0);
  return p ? p.slug : null;
}

function compareRef(a: [number, number], chapter: number, verse: number): number {
  if (a[0] !== chapter) return a[0] - chapter;
  return a[1] - verse;
}

function firstLetter(word: string): string {
  return letters(word)[0] ?? '';
}

function lastLetter(word: string): string {
  return letters(word).slice(-1);
}

export function memoryStore(): IndexStore {
  const verses: VerseRow[] = [];
  const tokensByVerse = new Map<string, Token[]>();
  const rawRows: RawRow[] = [];
  let order = 0;

  TEST_VERSES.forEach((tv, i) => {
    const text = normalize(tv.marked);
    const tokens = tokenize(tv.marked);
    const firstLetters = tokens.map((t) => firstLetter(t.text)).join('');
    const lastLetters = tokens.map((t) => lastLetter(t.text)).join('');
    const row: VerseRow = {
      id: i + 1,
      book: tv.book,
      chapter: tv.chapter,
      verse: tv.verse,
      parsha: parshaOf(tv.book, tv.chapter, tv.verse),
      text,
      textMarked: tv.marked,
      value: valueOf(text, 'standard'),
      firstLetters,
      lastLetters,
    };
    verses.push(row);
    tokensByVerse.set(`${tv.book}:${tv.chapter}:${tv.verse}`, tokens);

    for (const seq of sequences(tokens, 5)) {
      const kind: 'verse' | 'sequence' = seq.start === 0 && seq.words === tokens.length && tokens.length <= 5 ? 'verse' : 'sequence';
      rawRows.push({
        value: valueOf(seq.text, 'standard'),
        text: seq.text,
        kind,
        words: seq.words,
        book: tv.book,
        chapter: tv.chapter,
        verse: tv.verse,
        wordStart: seq.start,
        isUnit: seq.isUnit,
        order: order++,
        occurrences: 0,
        isRepeat: false,
      });
    }
  });

  const textInfo = new Map<string, { count: number; firstOrder: number }>();
  for (const row of rawRows) {
    const info = textInfo.get(row.text);
    if (info) info.count++;
    else textInfo.set(row.text, { count: 1, firstOrder: row.order });
  }
  for (const row of rawRows) {
    const info = textInfo.get(row.text)!;
    row.occurrences = info.count;
    row.isRepeat = row.order !== info.firstOrder;
  }

  const byValueRaw = new Map<number, RawRow[]>();
  for (const row of rawRows) {
    const group = byValueRaw.get(row.value);
    if (group) group.push(row);
    else byValueRaw.set(row.value, [row]);
  }

  const byValue = new Map<number, Entry[]>();
  for (const [value, group] of byValueRaw) {
    const candidates: Candidate[] = group.map((r) => ({
      text: r.text,
      kind: r.kind,
      words: r.words,
      isUnit: r.isUnit,
      occurrences: r.occurrences,
      isRepeat: r.isRepeat,
      order: r.order,
    }));
    const owner = new Map<Candidate, RawRow>();
    group.forEach((r, i) => owner.set(candidates[i], r));
    const ranked = tropRanker(candidates);
    const entries: Entry[] = [];
    ranked.forEach((candidate, rank) => {
      const row = owner.get(candidate)!;
      const entry: Entry = {
        value: row.value,
        rank,
        text: row.text,
        kind: row.kind,
        words: row.words,
        book: row.book,
        chapter: row.chapter,
        verse: row.verse,
        wordStart: row.wordStart,
        isUnit: row.isUnit,
        occurrences: row.occurrences,
        isRepeat: row.isRepeat,
        reading: 'ksiv',
      };
      row.entry = entry;
      entries.push(entry);
    });
    byValue.set(value, entries);
  }

  const verseByKey = new Map<string, VerseRow>();
  for (const v of verses) verseByKey.set(`${v.book}:${v.chapter}:${v.verse}`, v);

  const textFirst = new Map<string, Entry>();
  const distinctTexts: string[] = [];
  const seenTexts = new Set<string>();
  const orderedRows = [...rawRows].sort((a, b) => a.order - b.order);
  for (const row of orderedRows) {
    if (!seenTexts.has(row.text)) {
      seenTexts.add(row.text);
      distinctTexts.push(row.text);
      textFirst.set(row.text, row.entry!);
    }
  }

  const bookLetters = new Map<string, { letters: string; verseStarts: { chapter: number; verse: number; at: number }[] }>();
  const sortedVerses = [...verses].sort((a, b) => {
    const bo = bookOrder(a.book) - bookOrder(b.book);
    if (bo !== 0) return bo;
    if (a.chapter !== b.chapter) return a.chapter - b.chapter;
    return a.verse - b.verse;
  });
  for (const v of sortedVerses) {
    let entry = bookLetters.get(v.book);
    if (!entry) {
      entry = { letters: '', verseStarts: [] };
      bookLetters.set(v.book, entry);
    }
    entry.verseStarts.push({ chapter: v.chapter, verse: v.verse, at: entry.letters.length });
    entry.letters += letters(v.text);
  }

  const englishByRef = new Map(Object.entries(TEST_ENGLISH));
  const verseById = new Map(verses.map((v) => [v.id, v]));
  const baalRows: BaalHaturimRow[] = TEST_BAAL_HATURIM.map((b, i) => {
    const v = verseById.get(b.verseId)!;
    return {
      id: i + 1,
      verseId: b.verseId,
      text: b.text,
      mentionsGematria: b.mentionsGematria,
      book: v.book,
      chapter: v.chapter,
      verse: v.verse,
    };
  });

  const dafRows: DafRow[] = [
    {
      ref: 'Berakhot 2a',
      tractate: TEST_DAF.tractate,
      daf: TEST_DAF.daf,
      amud: TEST_DAF.amud,
      text: TEST_DAF.text,
      approximate: false,
    },
  ];

  const allDistinct = distinctTexts.length;
  const statsFor = (value: number): ValueStats => {
    const entries = byValue.get(value) ?? [];
    const distinct = new Set(entries.map((e) => e.text));
    return {
      value,
      distinctTexts: distinct.size,
      totalRows: entries.length,
      allDistinctTexts: allDistinct,
    };
  };
  const sections = new Map(BOOKS.map((b) => [b.slug, b.section]));

  return {
    async lookup(value: number, f: LookupFilter): Promise<Entry[]> {
      let entries = byValue.get(value) ?? [];
      if (!f.includeRepeats) entries = entries.filter((e) => !e.isRepeat);
      if (f.excludeText !== undefined) {
        const excluded = plainText(f.excludeText);
        entries = entries.filter((e) => plainText(e.text) !== excluded);
      }
      if (f.book !== undefined) entries = entries.filter((e) => e.book === f.book);
      if (f.section !== undefined) {
        const sections = new Map(BOOKS.map((b) => [b.slug, b.section]));
        entries = entries.filter((e) => sections.get(e.book) === f.section);
      }
      if (f.parshiyos !== undefined) {
        const { parshiyos } = f;
        entries = entries.filter((e) => parshiyos.includes(verseByKey.get(`${e.book}:${e.chapter}:${e.verse}`)?.parsha ?? ''));
      }
      if (f.words !== undefined) entries = entries.filter((e) => e.words === f.words);
      return entries.slice(f.offset ?? 0, (f.offset ?? 0) + f.limit).map((e) => ({ ...e }));
    },

    async lookupMethod(method: MethodId, value: number, f: LookupFilter): Promise<MethodRow[]> {
      const out: MethodRow[] = [];
      for (const text of distinctTexts) {
        if (valueOf(text, method) !== value) continue;
        if (f.excludeText !== undefined && plainText(text) === plainText(f.excludeText)) continue;
        const entry = textFirst.get(text)!;
        if (f.book !== undefined && entry.book !== f.book) continue;
        if (f.section !== undefined && sections.get(entry.book) !== f.section) continue;
        if (f.parshiyos !== undefined && !f.parshiyos.includes(verseByKey.get(`${entry.book}:${entry.chapter}:${entry.verse}`)?.parsha ?? '')) continue;
        if (f.words !== undefined && entry.words !== f.words) continue;
        out.push({
          method,
          value,
          text,
          kind: entry.kind,
          words: entry.words,
          book: entry.book,
          chapter: entry.chapter,
          verse: entry.verse,
          isUnit: entry.isUnit,
          occurrences: entry.occurrences,
        });
      }
      return out.slice(f.offset ?? 0, (f.offset ?? 0) + f.limit);
    },

    async countByValue(method, values, f) {
      const all = { ...f, limit: Infinity };
      const found = await Promise.all(
        values.map((value) => (method === 'standard' ? this.lookup(value, all) : this.lookupMethod(method, value, all))),
      );
      return found.map((rows) => rows.length);
    },

    async nearestValues(method: MethodId, value: number, f: LookupFilter): Promise<number[]> {
      const values = method === 'standard' ? [...byValue.keys()] : distinctTexts.map((t) => valueOf(t, method));
      const sorted = [...new Set(values)].sort((a, b) => a - b);
      const sides = [sorted.filter((v) => v < value).reverse(), sorted.filter((v) => v > value)];
      const found: number[] = [];
      for (const side of sides) {
        for (const candidate of side) {
          const rows =
            method === 'standard'
              ? await this.lookup(candidate, { ...f, limit: 1 })
              : await this.lookupMethod(method, candidate, { ...f, limit: 1 });
          if (rows.length > 0) {
            found.push(candidate);
            break;
          }
        }
      }
      return found;
    },

    async valueStats(value: number): Promise<ValueStats> {
      return statsFor(value);
    },

    async valueStatsMany(values: number[]): Promise<ValueStats[]> {
      return values.map((value) => statsFor(value));
    },

    async findText(text: string): Promise<Entry | null> {
      const found = textFirst.get(normalize(text));
      return found ? { ...found } : null;
    },

    async english(refs: { book: string; chapter: number; verse: number }[]): Promise<(string | null)[]> {
      return refs.map((ref) => englishByRef.get(`${ref.book}:${ref.chapter}:${ref.verse}`) ?? null);
    },

    async verse(book: string, chapter: number, verse: number): Promise<VerseRow | null> {
      const found = verseByKey.get(`${book}:${chapter}:${verse}`);
      return found ? { ...found } : null;
    },

    async phrasePlaces(value: number, text: string): Promise<PhrasePlace[]> {
      return (byValue.get(value) ?? [])
        .filter((e) => e.text === text)
        .map((e) => ({ book: e.book, chapter: e.chapter, verse: e.verse, reading: e.reading }));
    },

    async versesAt(refs: { book: string; chapter: number; verse: number }[]): Promise<VerseRow[]> {
      return refs.flatMap((r) => {
        const found = verseByKey.get(`${r.book}:${r.chapter}:${r.verse}`);
        return found ? [{ ...found }] : [];
      });
    },

    async versesInParsha(slug: string): Promise<VerseRow[]> {
      return verses.filter((v) => v.parsha === slug).map((v) => ({ ...v }));
    },

    async versesInBook(book: string): Promise<VerseRow[]> {
      return sortedVerses.filter((v) => v.book === book).map((v) => ({ ...v }));
    },

    async chapter(book: string, chapter: number): Promise<VerseRow[]> {
      return verses.filter((v) => v.book === book && v.chapter === chapter).map((v) => ({ ...v }));
    },

    async versesByEnds(first: string, last: string, limit: number): Promise<VerseRow[]> {
      const out: VerseRow[] = [];
      for (const v of sortedVerses) {
        const tokens = tokensByVerse.get(`${v.book}:${v.chapter}:${v.verse}`)!;
        if (tokens.length === 0) continue;
        if (firstLetter(tokens[0].text) !== first) continue;
        if (lastLetter(tokens[tokens.length - 1].text) !== last) continue;
        out.push({ ...v });
        if (out.length >= limit) break;
      }
      return out;
    },

    async acrostic(letterText: string, end: 'first' | 'last', limit: number): Promise<VerseRow[]> {
      const out: VerseRow[] = [];
      for (const v of sortedVerses) {
        const pattern = end === 'first' ? v.firstLetters : v.lastLetters;
        if (!pattern.includes(letterText)) continue;
        out.push({ ...v });
        if (out.length >= limit) break;
      }
      return out;
    },

    async bookLetters(book: string): Promise<{ letters: string; verseStarts: { chapter: number; verse: number; at: number }[] }> {
      const found = bookLetters.get(book);
      return found ? { letters: found.letters, verseStarts: [...found.verseStarts] } : { letters: '', verseStarts: [] };
    },

    async baalHaturim(f: { verseId?: number; text?: string; onlyGematria?: boolean; limit: number }): Promise<BaalHaturimRow[]> {
      let rows = baalRows;
      if (f.verseId !== undefined) rows = rows.filter((r) => r.verseId === f.verseId);
      if (f.onlyGematria) rows = rows.filter((r) => r.mentionsGematria);
      if (f.text !== undefined && f.text !== '') {
        const needle = plainText(f.text);
        rows = needle === ''
          ? []
          : rows.filter((r) => (` ${plainText(r.text)} `).includes(` ${needle} `));
      }
      return rows.slice(0, f.limit).map((r) => ({ ...r }));
    },

    async daf(tractate: string, daf: number): Promise<DafRow[]> {
      return dafRows.filter((r) => r.tractate === tractate && r.daf === daf).map((r) => ({ ...r }));
    },

    async meta(): Promise<Record<string, string>> {
      return {
        corpus: 'Girsa: Miqra according to the Masorah (test subset)',
        daf_text_source: 'Girsa Bavli (William Davidson)',
        build_date: '2026-12-24',
      };
    },
  };
}
