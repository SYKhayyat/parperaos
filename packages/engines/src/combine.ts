import { InputError, tokenize, isUnit, valueOf, type IndexStore, type VerseRow } from '@parperaos/core';
import { compareReached, formatExpr, searchValues, type Reached } from './combineSearch';
import type { Assumed, Combine, CombineResult } from './types';
import { applyEnglishAll, checkLimit, loadEnglishFor, sameText, sourceOf, thousands, type Ctx } from './shared';
import { parshaVerses, readPlace, type PlaceInput } from './place';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';

export interface CombineInput extends Omit<PlaceInput, 'section'> {
  names: string[];
  limit?: number;
  useAll?: boolean;
  english?: boolean;
}

const MAX_PHRASE_WORDS = 5;

interface Span {
  at: number;
  start: number;
  words: number;
  whole: boolean;
  value: number;
}

function readNames(input: CombineInput): { names: Combine['names']; read: Assumed[] } {
  const raw: unknown = input.names;
  const list = (Array.isArray(raw) ? raw.map(String) : String(raw ?? '').split(/[,+]/)).map((s) => s.trim()).filter(Boolean);
  if (list.length < 2 || list.length > 6) {
    throw new InputError('bad_parameter', `Combine needs 2 to 6 names, and got ${list.length}.`, 'Send 2 to 6 names separated by commas, for example משה,אהרן,מרים.');
  }
  const readings = list.map(readQuery);
  const names = readings.map(({ parsed }, i) => {
    if (parsed.kind !== 'text') {
      throw new InputError('not_hebrew', `The name ${list[i]} is a number, not a name.`, 'Send the name in Hebrew letters, for example משה for Moshe.');
    }
    return { text: parsed.text, value: valueOf(parsed.text, 'standard') };
  });
  return { names, read: assumedList(readings.map((r) => r.assumed)) };
}

async function placeToSearch(
  store: IndexStore,
  input: CombineInput,
  ctx: Ctx,
): Promise<{ place: Combine['place']; verses: VerseRow[]; note?: string }> {
  const typedParsha = input.parsha?.trim() || undefined;
  const typedBook = input.book?.trim() || undefined;
  if (!typedParsha === !typedBook || (input.chapter !== undefined && !typedBook)) {
    throw new InputError('bad_parameter', 'Combine needs one place: a parsha, or a book with an optional chapter.', 'Send parsha=bereshit, or book=psalms, or book=psalms with chapter=23.');
  }
  const { book, chapter, parsha } = readPlace({ parsha: typedParsha, book: typedBook, chapter: input.chapter, il: input.il }, ctx);
  let place: Combine['place'];
  let verses: VerseRow[];
  if (parsha) {
    place = { kind: 'parsha', en: parsha.en };
    verses = await parshaVerses(store, parsha.slugs);
  } else if (chapter === undefined) {
    place = { kind: 'book', en: book!.en };
    verses = await store.versesInBook(book!.slug);
  } else {
    place = { kind: 'chapter', en: `${book!.en} ${chapter}` };
    verses = await store.chapter(book!.slug, chapter);
  }
  if (verses.length === 0) {
    throw new InputError('bad_reference', `There are no pesukim for ${place.en}.`, 'Check the chapter number, or name a parsha or a whole book.');
  }
  return { place, verses, note: parsha?.note };
}

/** Calls back for every word, every phrase of up to five words and every whole pasuk. */
function eachSpan(verses: VerseRow[], visit: (span: Span) => void): void {
  const cache = new Map<string, number>();
  verses.forEach((verse, at) => {
    const values = verse.text.split(' ').map((word) => {
      let value = cache.get(word);
      if (value === undefined) cache.set(word, (value = valueOf(word, 'standard')));
      return value;
    });
    for (let start = 0; start < values.length; start++) {
      let value = 0;
      for (let words = 1; words <= MAX_PHRASE_WORDS && start + words <= values.length; words++) {
        value += values[start + words - 1];
        if (words < values.length) visit({ at, start, words, whole: false, value });
      }
    }
    visit({ at, start: 0, words: values.length, whole: true, value: values.reduce((s, v) => s + v, 0) });
  });
}

function longer(a: Span, b: Span): number {
  return Number(b.whole) - Number(a.whole) || b.words - a.words;
}

export async function combine(store: IndexStore, input: CombineInput, ctx: Ctx): Promise<Combine> {
  const { names, read } = readNames(input);
  const limit = checkLimit(input.limit, 10);
  const useAll = input.useAll ?? true;
  const { place, verses, note } = await placeToSearch(store, input, ctx);

  const texts = new Map<number, Span>();
  eachSpan(verses, (span) => {
    const old = texts.get(span.value);
    if (!old || longer(span, old) < 0) texts.set(span.value, span);
  });

  const search = searchValues(names.map((n) => n.value), useAll);
  const matched: { reached: Reached; span: Span }[] = [];
  for (const [value, reached] of search.found) {
    const span = texts.get(value);
    if (span) matched.push({ reached, span });
  }
  matched.sort((a, b) => compareReached(a.reached, b.reached) || longer(a.span, b.span) || a.span.at - b.span.at || a.span.value - b.span.value);
  const top = matched.slice(0, limit);

  // Among the phrases with a chosen value, prefer a whole pasuk, then a phrase the trop holds together.
  const tokens = new Map<number, ReturnType<typeof tokenize>>();
  const unit = (span: Span): boolean => {
    let list = tokens.get(span.at);
    if (!list) tokens.set(span.at, (list = tokenize(verses[span.at].textMarked)));
    return span.whole || isUnit(list, span.start, span.words);
  };
  const best = new Map<number, { span: Span; isUnit: boolean }>();
  const chosen = new Set(top.map((m) => m.span.value));
  eachSpan(verses, (span) => {
    if (!chosen.has(span.value)) return;
    const old = best.get(span.value);
    if (old?.span.whole) return;
    const next = { span, isUnit: unit(span) };
    if (!old || span.whole || Number(next.isUnit) - Number(old.isUnit) > 0 || (next.isUnit === old.isUnit && span.words > old.span.words)) {
      best.set(span.value, next);
    }
  });

  const nameTexts = names.map((n) => n.text);
  const results: CombineResult[] = top.flatMap(({ reached, span: first }) => {
    const { span, isUnit: held } = best.get(first.value)!;
    const verse = verses[span.at];
    const text = verse.text.split(' ').slice(span.start, span.start + span.words).join(' ');
    if (nameTexts.some((name) => sameText(name, text))) return [];
    return [{
      expression: formatExpr(reached.expr, (i) => names[i].text),
      arithmetic: formatExpr(reached.expr, (i) => String(names[i].value)),
      value: span.value,
      text,
      kind: span.whole ? 'verse' : 'sequence',
      words: span.words,
      isUnit: held,
      source: sourceOf(verse.book, verse.chapter, verse.verse),
      pasuk: verse.text,
    }];
  });
  applyEnglishAll(results, await loadEnglishFor(store, results.map((r) => r.source), input.english));

  const notes = [
    ...read.map(assumedNote),
    ...(note ? [note] : []),
    `With addition, subtraction, multiplication and division to choose from, almost any names can be matched to something: ${thousands(matched.length)} different values in ${place.en} can be made from these names. Treat a match as a curiosity for a vort, not as a proof; the plainer the arithmetic, the more it is worth.`,
  ];
  if (results.length === 0) notes.push(`No word, phrase or pasuk in ${place.en} has a value these names can make. Try a larger place${useAll ? ' or use_all=false' : ''}.`);
  if (search.cut) notes.push('The search was cut off at its work limit, so some combinations were not tried. Send fewer names to search them all.');

  return { names, place, useAll, totalFound: matched.length, results, cut: search.cut, notes, ...assumedField(read) };
}
