import { BOOKS, InputError, valueOf, type IndexStore, type PhrasePlace } from '@parperaos/core';
import type { Phrase, PhraseVerse } from './types';
import { applyEnglishAll, checkLimit, loadEnglishFor, refKey, sourceOf, type Ctx, type EnglishRef } from './shared';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';

export interface PhraseInput {
  q: string;
  limit?: number;
  offset?: number;
  english?: boolean;
}

/** The index holds every run of up to this many words; longer phrases are checked against the pasuk. */
const INDEXED_WORDS = 3;

interface Hit extends EnglishRef {
  times: number;
  kri: boolean;
}

function tanachOrder(a: EnglishRef, b: EnglishRef): number {
  const book = (slug: string) => BOOKS.findIndex((x) => x.slug === slug);
  return book(a.book) - book(b.book) || a.chapter - b.chapter || a.verse - b.verse;
}

function byVerse(places: PhrasePlace[]): Hit[] {
  const hits = new Map<string, Hit>();
  for (const { book, chapter, verse, reading } of places) {
    const key = refKey({ book, chapter, verse });
    const hit = hits.get(key) ?? { book, chapter, verse, times: 0, kri: true };
    hit.times++;
    if (reading === 'ksiv') hit.kri = false;
    hits.set(key, hit);
  }
  return [...hits.values()];
}

function timesIn(verseText: string, phraseText: string): number {
  const haystack = ` ${verseText} `;
  const needle = ` ${phraseText} `;
  let times = 0;
  for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) times++;
  return times;
}

async function longPhraseHits(store: IndexStore, words: string[]): Promise<Hit[]> {
  const windows = words.slice(INDEXED_WORDS - 1).map((_, i) => {
    const text = words.slice(i, i + INDEXED_WORDS).join(' ');
    return { text, value: valueOf(text, 'standard') };
  });
  const stats = await store.valueStatsMany(windows.map((w) => w.value));
  let rarest = 0;
  for (let i = 1; i < windows.length; i++) {
    if (stats[i].totalRows < stats[rarest].totalRows) rarest = i;
  }
  const places = await store.phrasePlaces(windows[rarest].value, windows[rarest].text);
  const candidates = await store.versesAt(byVerse(places));
  return candidates
    .map((v) => ({ book: v.book, chapter: v.chapter, verse: v.verse, times: timesIn(v.text, words.join(' ')), kri: false }))
    .filter((hit) => hit.times > 0);
}

export async function phrase(store: IndexStore, input: PhraseInput, ctx: Ctx): Promise<Phrase> {
  void ctx;
  const limit = checkLimit(input.limit);
  const offset = input.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0) {
    throw new InputError('bad_parameter', 'offset must be a whole number of at least 0.', 'Send offset=0 for the first page.');
  }
  const { parsed, assumed } = readQuery(input.q);
  const read = assumedList([assumed]);
  if (parsed.kind !== 'text') {
    throw new InputError('bad_parameter', 'q must be a Hebrew word or phrase, not a number.', 'To list what is worth a number use the lookup (gematria_lookup, /v1/lookup).');
  }
  const hits =
    parsed.words.length <= INDEXED_WORDS
      ? byVerse(await store.phrasePlaces(valueOf(parsed.text, 'standard'), parsed.text))
      : await longPhraseHits(store, parsed.words);
  hits.sort(tanachOrder);

  const page = hits.slice(offset, offset + limit);
  const rows = new Map((await store.versesAt(page)).map((v) => [refKey(v), v.text]));
  const verses: PhraseVerse[] = page.map((hit) => {
    const verse: PhraseVerse = {
      text: rows.get(refKey(hit)) ?? '',
      times: hit.times,
      source: sourceOf(hit.book, hit.chapter, hit.verse),
    };
    if (hit.kri) verse.reading = 'kri';
    return verse;
  });
  applyEnglishAll(verses, await loadEnglishFor(store, page, input.english));

  const notes: string[] = read.map(assumedNote);
  if (hits.length === 0) {
    notes.push(
      `${parsed.text} does not occur in Tanach. Only whole words within one pasuk are matched, as spelled: an attached ו, ה, ב or ל makes a different word, and so does a fuller or shorter spelling.`,
    );
  } else if (page.length === 0) {
    notes.push(`offset ${offset} is past the last of the ${hits.length} pesukim.`);
  }
  if (parsed.words.length > INDEXED_WORDS) {
    notes.push('Phrases of four words or more are matched against the written text (ksiv) only.');
  }
  if (verses.some((v) => v.reading === 'kri')) {
    notes.push('kri: the phrase is how that pasuk is read; the text shown is how it is written.');
  }

  return {
    phrase: parsed.text,
    words: parsed.words.length,
    total: hits.length,
    occurrences: hits.reduce((sum, hit) => sum + hit.times, 0),
    limit,
    offset,
    verses,
    notes,
    ...assumedField(read),
  };
}
