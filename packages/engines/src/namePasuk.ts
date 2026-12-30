import { BOOKS, InputError, letters, parseQuery, words as splitWords, type IndexStore, type VerseRow } from '@parperaos/core';
import type { NamePasuk } from './types';
import { applyEnglishAll, loadEnglishFor, sourceOf, type Ctx } from './shared';
import { assumedField, assumedList, assumedNote, readEnglish } from './assumed';

export interface NamePasukInput {
  name: string;
  english?: boolean;
}

function foldedLetters(text: string): string {
  return letters(text);
}

function containsPhrase(verseText: string, phrase: string): boolean {
  const verseWords = verseText.split(' ');
  const target = phrase.split(' ');
  if (target.length === 0) return false;
  for (let i = 0; i + target.length <= verseWords.length; i++) {
    let ok = true;
    for (let j = 0; j < target.length; j++) {
      if (verseWords[i + j] !== target[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function bookOrder(book: string): number {
  const i = BOOKS.findIndex((b) => b.slug === book);
  return i < 0 ? BOOKS.length : i;
}

export async function namePasukVerses(store: IndexStore, input: NamePasukInput): Promise<NamePasuk> {
  const parsed = parseQuery(input.name);
  if (parsed.kind !== 'text') {
    throw new InputError('not_hebrew', 'A name-pasuk needs a name, not a number.', 'Send the name in Hebrew letters, for example משה for Moshe.');
  }
  const name = parsed.text;
  const MAX_VERSES = 25000;
  const nameWords = splitWords(name);
  const folded = foldedLetters(name);
  const first = folded[0];
  const last = folded[folded.length - 1];

  const variants: string[] = nameWords.length > 1 ? [...nameWords, name] : [name];
  const seen = new Map<string, VerseRow>();
  for (const variant of variants) {
    const variantWords = variant.split(' ');
    const firstLetter = foldedLetters(variantWords[0])[0];
    const lastLetter = foldedLetters(variantWords[variantWords.length - 1]).slice(-1);
    const pair = [firstLetter, lastLetter];
    const rows = await store.versesByEnds(pair[0], pair[1], MAX_VERSES);
    for (const row of rows) {
      const key = `${row.book}:${row.chapter}:${row.verse}`;
      if (!seen.has(key)) seen.set(key, row);
    }
  }

  const all = [...seen.values()].map((row) => ({
    row,
    containsName: containsPhrase(row.text, name),
    wordCount: row.text.split(' ').length,
  }));
  all.sort((a, b) => {
    if (a.containsName !== b.containsName) return a.containsName ? -1 : 1;
    if (a.wordCount !== b.wordCount) return a.wordCount - b.wordCount;
    const bo = bookOrder(a.row.book) - bookOrder(b.row.book);
    if (bo !== 0) return bo;
    if (a.row.chapter !== b.row.chapter) return a.row.chapter - b.row.chapter;
    return a.row.verse - b.row.verse;
  });

  const verses = all.slice(0, 20).map(({ row, containsName }) => ({
    text: row.text,
    textMarked: row.textMarked,
    source: sourceOf(row.book, row.chapter, row.verse),
    containsName,
  }));

  const notes: string[] = [];
  if (verses.length === 0) {
    notes.push(`No pasuk begins with ${first} and ends with ${last}.`);
  }
  if (nameWords.length > 1) {
    notes.push('Each word of the name was searched, and the name as a whole.');
  }

  return {
    name,
    first,
    last,
    count: all.length,
    verses,
    notes,
  };
}

export async function namePasuk(store: IndexStore, input: NamePasukInput, ctx: Ctx): Promise<NamePasuk> {
  void ctx;
  const assumed = readEnglish(input.name) ?? undefined;
  const read = assumedList([assumed]);
  const result = await namePasukVerses(store, { name: assumed?.used ?? input.name });
  const english = await loadEnglishFor(store, result.verses.map((v) => v.source), input.english);
  applyEnglishAll(result.verses, english);
  return { ...result, notes: [...read.map(assumedNote), ...result.notes], ...assumedField(read) };
}
