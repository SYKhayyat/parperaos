import { InputError, letters, parseRef, valueOf, type IndexStore } from '@parperaos/core';
import type { ExploreVerse } from './types';
import { EnglishBatch, applyEnglishAll, entryMatch, rarityOf, refKey, sourceOf, type Ctx } from './shared';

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
