import { BOOKS, InputError, letters, parsePassage, parseRef, valueOf, type IndexStore, type PassageRef } from '@parperaos/core';
import type { ExplorePassage, ExploreVerse, PassageVerse } from './types';
import { EnglishBatch, applyEnglish, applyEnglishAll, entryMatch, rarityOf, refKey, sourceOf, type Ctx } from './shared';

export interface ExploreVerseInput {
  ref: string;
  english?: boolean;
}

export async function exploreVerse(store: IndexStore, input: ExploreVerseInput, ctx: Ctx): Promise<ExploreVerse> {
  void ctx;
  const ref = parseRef(input.ref);
  const row = await store.verse(ref.book, ref.chapter, ref.verse);
  if (!row) {
    throw new InputError('not_found', `There is no verse at ${input.ref}.`, 'Check the chapter and verse, for example Genesis 1:1.');
  }
  const verseWords = row.text.split(' ').filter(Boolean);
  const sameValue = (await store.lookup(row.value, { limit: 10 })).map(entryMatch);
  const baal = await store.baalHaturim({ verseId: row.id, limit: 20 });
  const source = sourceOf(row.book, row.chapter, row.verse);

  const englishBatch = new EnglishBatch(input.english);
  englishBatch.add(source);
  for (const match of sameValue) englishBatch.add(match.source);
  const english = await englishBatch.load(store);
  applyEnglishAll(sameValue, english);

  const result: ExploreVerse = {
    source,
    parsha: row.parsha,
    text: row.text,
    textMarked: row.textMarked,
    value: row.value,
    letterCount: letters(row.text).length,
    wordCount: verseWords.length,
    words: verseWords.map((word) => ({ word, value: valueOf(word, 'standard') })),
    sameValue,
    rarity: await rarityOf(store, row.value),
    baalHaturim: baal.map((b) => b.text),
  };
  const ownEnglish = english.get(refKey(source));
  if (ownEnglish !== undefined) result.english = ownEnglish;
  return result;
}

export const MAX_PASSAGE_VERSES = 90;

export async function exploreRef(store: IndexStore, input: ExploreVerseInput, ctx: Ctx): Promise<ExploreVerse | ExplorePassage> {
  const passage = parsePassage(input.ref);
  return passage ? explorePassage(store, passage, input.english) : exploreVerse(store, input, ctx);
}

async function explorePassage(store: IndexStore, passage: PassageRef, showEnglish?: boolean): Promise<ExplorePassage> {
  const { book, chapter } = passage;
  const name = BOOKS.find((b) => b.slug === book)?.en ?? book;
  const rows = await store.chapter(book, chapter);
  const last = rows.at(-1)?.verse;
  if (last === undefined) {
    throw new InputError('not_found', `${name} has no chapter ${chapter}.`, 'Check the chapter, for example Psalms 23.');
  }
  const from = passage.from ?? 1;
  const to = passage.to ?? last;
  if (to > last) {
    throw new InputError('not_found', `${name} ${chapter} ends at verse ${last}.`, `Ask for a range within 1-${last}.`);
  }
  if (to - from + 1 > MAX_PASSAGE_VERSES) {
    throw new InputError(
      'bad_reference',
      `That passage has ${to - from + 1} verses; at most ${MAX_PASSAGE_VERSES} can be read at once.`,
      `Ask for part of it, for example ${name} ${chapter}:${from}-${from + MAX_PASSAGE_VERSES - 1}.`,
    );
  }
  const selected = rows.filter((row) => row.verse >= from && row.verse <= to);
  const batch = new EnglishBatch(showEnglish);
  for (const row of selected) batch.add(row);
  const english = await batch.load(store);
  const verses = selected.map((row): PassageVerse => {
    const verse: PassageVerse = { source: sourceOf(book, chapter, row.verse), text: row.text, value: row.value };
    applyEnglish(verse, english);
    return verse;
  });
  const first = sourceOf(book, chapter, from);
  const end = sourceOf(book, chapter, to);
  const whole = passage.from === null;
  return {
    source: whole
      ? { ...first, en: `${name} ${chapter}`, he: first.he.slice(0, first.he.lastIndexOf(':')) }
      : { ...first, en: `${first.en}-${to}`, he: `${first.he}-${end.he.slice(end.he.lastIndexOf(':') + 1)}` },
    verses,
    verseCount: verses.length,
    value: verses.reduce((sum, v) => sum + v.value, 0),
    letterCount: selected.reduce((sum, row) => sum + letters(row.text).length, 0),
    wordCount: selected.reduce((sum, row) => sum + row.text.split(' ').filter(Boolean).length, 0),
  };
}
