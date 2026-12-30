import { InputError, letters, normalize, type IndexStore, type VerseRow } from '@parperaos/core';
import type { Acrostic } from './types';
import { applyEnglishAll, loadEnglishFor, sourceOf, type Ctx } from './shared';
import { assumedField, assumedList, assumedNote, readEnglish } from './assumed';

export interface AcrosticInput {
  letters: string;
  end?: 'first' | 'last';
  english?: boolean;
}

function patternOf(verseWords: string[], end: 'first' | 'last'): string {
  return verseWords
    .map((w) => {
      const ls = letters(w);
      return end === 'first' ? ls[0] ?? '' : ls.slice(-1);
    })
    .join('');
}

function phraseAt(verse: VerseRow, lettersText: string, end: 'first' | 'last'): string {
  const verseWords = normalize(verse.text).split(' ').filter(Boolean);
  const pattern = patternOf(verseWords, end);
  const at = pattern.indexOf(lettersText);
  if (at < 0) return '';
  return verseWords.slice(at, at + lettersText.length).join(' ');
}

export async function acrostic(store: IndexStore, input: AcrosticInput, ctx: Ctx): Promise<Acrostic> {
  void ctx;
  const end = input.end ?? 'first';
  if (end !== 'first' && end !== 'last') {
    throw new InputError('bad_parameter', `end must be first or last, not ${String(input.end)}.`, 'Send end=first for roshei teivos or end=last for sofei teivos.');
  }
  const assumed = readEnglish(input.letters) ?? undefined;
  const read = assumedList([assumed]);
  const raw = normalize(assumed?.used ?? input.letters);
  if (!assumed && raw !== '' && /[A-Za-z]/.test(input.letters)) {
    throw new InputError('not_hebrew', 'Acrostic letters mix Hebrew and English.', 'Send Hebrew letters or an English spelling, not both.');
  }
  if (raw === '') {
    throw new InputError('empty_query', 'No Hebrew letters were given.', 'Send 2 to 20 Hebrew letters, for example אלול.');
  }
  if (raw.includes(' ')) {
    throw new InputError('bad_parameter', 'Acrostic letters must be one run of Hebrew letters.', 'Send letters without spaces, for example אלול.');
  }
  const letterText = letters(raw);
  if (letterText.length < 2 || letterText.length > 20) {
    throw new InputError('bad_parameter', `Acrostic letters must be 2 to 20 letters, and got ${letterText.length}.`, 'Send between 2 and 20 Hebrew letters.');
  }

  const CAP = 50;
  const rows = await store.acrostic(letterText, end, CAP);
  const verses = rows
    .map((row) => ({
      text: row.text,
      phrase: phraseAt(row, letterText, end),
      source: sourceOf(row.book, row.chapter, row.verse),
    }))
    .filter((v) => v.phrase !== '');
  const english = await loadEnglishFor(store, verses.map((v) => v.source), input.english);
  applyEnglishAll(verses, english);

  const notes: string[] = read.map(assumedNote);
  if (verses.length === 0) {
    notes.push(`No pasuk spells ${letterText} with its ${end} letters.`);
  }
  if (rows.length >= CAP) {
    notes.push(`Only the first ${CAP} matches are shown; there may be more.`);
  }

  return {
    letters: letterText,
    end,
    verses,
    notes,
    ...assumedField(read),
  };
}
