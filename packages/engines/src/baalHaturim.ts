import { InputError, letters, parseQuery, parseRef, type IndexStore, type BaalHaturimRow, type Entry } from '@parperaos/core';
import type { BaalHaturim } from './types';
import { applyEnglishAll, loadEnglishFor, sourceOf, type Ctx } from './shared';

export interface BaalHaturimInput {
  ref?: string;
  q?: string;
  limit?: number;
  english?: boolean;
}

const WORDS_PER_NUMBER = 4;
const WORD_CANDIDATES = 20;

async function wordsOfValue(store: IndexStore, value: number): Promise<string[]> {
  const words: string[] = [];
  const take = (rows: Entry[]) => {
    for (const row of rows) {
      if (words.length >= WORDS_PER_NUMBER) return;
      const text = row.text.trim();
      if (letters(text).length < 2 || words.includes(text)) continue;
      words.push(text);
    }
  };
  take(await store.lookup(value, { limit: WORD_CANDIDATES, words: 1 }));
  if (words.length === 0) take(await store.lookup(value, { limit: WORD_CANDIDATES }));
  return words;
}

async function commentsForWords(store: IndexStore, words: string[], verseId: number | undefined, limit: number): Promise<BaalHaturimRow[]> {
  const seen = new Set<number>();
  const rows: BaalHaturimRow[] = [];
  for (const word of words) {
    for (const row of await store.baalHaturim({ verseId, text: word, limit })) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      rows.push(row);
    }
  }
  return rows;
}

export async function baalHaturim(store: IndexStore, input: BaalHaturimInput, ctx: Ctx): Promise<BaalHaturim> {
  void ctx;
  if (input.ref === undefined && input.q === undefined) {
    throw new InputError('missing_parameter', 'Kitzur Baal HaTurim needs a ref or a query.', 'Send ref=Genesis 1:1 or q=בראשית.');
  }
  const limit = input.limit ?? 20;
  let verseId: number | undefined;

  if (input.ref !== undefined) {
    const ref = parseRef(input.ref);
    const verse = await store.verse(ref.book, ref.chapter, ref.verse);
    if (!verse) {
      throw new InputError('not_found', `There is no verse at ${input.ref}.`, 'Check the chapter and verse, for example Genesis 1:1.');
    }
    verseId = verse.id;
  }

  let text: string | undefined;
  let value: number | undefined;
  if (input.q !== undefined && input.q !== '') {
    const parsed = parseQuery(input.q);
    if (parsed.kind === 'text') text = parsed.text;
    else value = parsed.value;
  }

  const notes: string[] = ['The comments are from the Kitzur Baal HaTurim.'];
  let rows: BaalHaturimRow[];

  if (value === undefined) {
    rows = await store.baalHaturim({ verseId, text, limit });
  } else {
    const words = await wordsOfValue(store, value);
    if (words.length === 0) {
      notes.push(`No word in Tanach has the value ${value}, so there was nothing to search for in the comments.`);
      rows = [];
    } else {
      notes.push(`A number query searches the comments for the words and names worth ${value}: ${words.join(', ')}.`);
      rows = await commentsForWords(store, words, verseId, limit);
    }
  }

  const items: BaalHaturim['items'] = rows.slice(0, limit).map((row) => ({
    source: sourceOf(row.book, row.chapter, row.verse),
    text: row.text,
    mentionsGematria: row.mentionsGematria,
  }));
  const english = await loadEnglishFor(store, items.map((item) => item.source), input.english);
  applyEnglishAll(items, english);

  if (items.length === 0) notes.push('No Kitzur Baal HaTurim comment was found.');

  return { items, notes };
}
