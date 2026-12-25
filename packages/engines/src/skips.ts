import { BOOKS, InputError, letters, normalize, type IndexStore } from '@parperaos/core';
import type { Skips } from './types';
import { sourceOf, type Ctx } from './shared';

export interface SkipsInput {
  word: string;
  book: string;
  max_skip?: number;
}

const MAX_WORK = 30_000_000;

function resolveBook(input: string): { slug: string; en: string } {
  const lower = input.trim().toLowerCase();
  const book = BOOKS.find(
    (b) =>
      b.slug === input.trim() ||
      b.slug === lower ||
      b.en.toLowerCase() === lower ||
      b.aliases.some((a) => a.toLowerCase() === lower),
  );
  if (!book) {
    throw new InputError('bad_reference', `There is no book called ${input}.`, 'Send a book name such as genesis or Genesis.');
  }
  return { slug: book.slug, en: book.en };
}

function verseAt(starts: { chapter: number; verse: number; at: number }[], pos: number): { chapter: number; verse: number } {
  let lo = 0;
  let hi = starts.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid].at <= pos) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return starts[best];
}

export async function skips(store: IndexStore, input: SkipsInput, ctx: Ctx): Promise<Skips> {
  void ctx;
  if (input.book === undefined || input.book.trim() === '') {
    throw new InputError('missing_parameter', 'skips needs a book.', 'Send book=genesis, or another Tanach book.');
  }
  const book = resolveBook(input.book);

  const raw = normalize(input.word);
  if (raw === '') {
    throw new InputError('empty_query', 'No Hebrew letters were given.', 'Send a word of 3 to 12 Hebrew letters.');
  }
  if (raw.includes(' ')) {
    throw new InputError('bad_parameter', 'The skip word must be one word.', 'Send a single Hebrew word of 3 to 12 letters.');
  }
  const word = letters(raw);
  if (word.length < 3 || word.length > 12) {
    throw new InputError('bad_parameter', `The skip word must be 3 to 12 letters, and got ${word.length}.`, 'Send a single Hebrew word of 3 to 12 letters.');
  }

  const maxSkip = input.max_skip === undefined ? 50 : input.max_skip;
  if (!Number.isInteger(maxSkip) || maxSkip < 2 || maxSkip > 500) {
    throw new InputError('bad_parameter', `max_skip must be a whole number from 2 to 500, and got ${String(maxSkip)}.`, 'Send max_skip between 2 and 500.');
  }

  const info = await store.bookLetters(book.slug);
  const text = info.letters;
  const n = text.length;
  if (n === 0) {
    const note = `${book.en} has no text in the index.`;
    return { word, book: book.slug, found: [], totalFound: 0, expectedByChance: 0, note };
  }

  const freq = new Map<string, number>();
  for (const ch of text) freq.set(ch, (freq.get(ch) ?? 0) + 1);

  let rareIndex = 0;
  let rareCount = Infinity;
  for (let i = 0; i < word.length; i++) {
    const c = freq.get(word[i]) ?? 0;
    if (c < rareCount) {
      rareCount = c;
      rareIndex = i;
    }
  }
  const positions: number[] = [];
  for (let i = 0; i < n; i++) if (text[i] === word[rareIndex]) positions.push(i);

  const estimated = positions.length * (maxSkip - 1) * word.length;
  if (estimated > MAX_WORK) {
    const fits = Math.floor(MAX_WORK / Math.max(1, positions.length * word.length)) + 1;
    if (fits < 2) {
      throw new InputError('bad_parameter', 'That skip search is too large to run.', `Choose a shorter word or a book with fewer letters; max_skip 2 also exceeds the budget.`);
    }
    throw new InputError(
      'bad_parameter',
      `A skip search to ${maxSkip} on ${book.en} is too large.`,
      `Use max_skip ${Math.min(fits, 500)} or less for this word and book.`,
    );
  }

  const found: { skip: number; startPos: number; endPos: number }[] = [];
  const L = word.length;
  const patterns: { pattern: string; rare: number }[] = [{ pattern: word, rare: rareIndex }];
  const reversed = [...word].reverse().join('');
  if (reversed !== word) patterns.push({ pattern: reversed, rare: L - 1 - rareIndex });

  for (const { pattern, rare } of patterns) {
    for (let s = 2; s <= maxSkip; s++) {
      const span = (L - 1) * s;
      for (const pos of positions) {
        const start = pos - rare * s;
        if (start < 0 || start + span >= n) continue;
        let ok = true;
        for (let j = 0; j < L; j++) {
          if (text[start + j * s] !== pattern[j]) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        if (pattern === word) {
          found.push({ skip: s, startPos: start, endPos: start + span });
        } else {
          found.push({ skip: s, startPos: start + span, endPos: start });
        }
      }
    }
  }

  found.sort((a, b) => (a.skip !== b.skip ? a.skip - b.skip : a.startPos - b.startPos));

  let expected = 0;
  let product = 1;
  for (const ch of word) product *= (freq.get(ch) ?? 0) / n;
  for (let s = 2; s <= maxSkip; s++) {
    const fits = Math.max(0, n - (L - 1) * s);
    expected += 2 * fits * product;
  }
  expected = Number(expected.toPrecision(4));

  const items = found.slice(0, 20).map((f) => {
    const startVerse = verseAt(info.verseStarts, f.startPos);
    const endVerse = verseAt(info.verseStarts, f.endPos);
    return {
      skip: f.skip,
      start: sourceOf(book.slug, startVerse.chapter, startVerse.verse),
      end: sourceOf(book.slug, endVerse.chapter, endVerse.verse),
    };
  });

  const totalFound = found.length;
  const expectedText = expected < 0.01 && expected > 0 ? 'less than 0.01' : String(expected);
  const note =
    totalFound === 0
      ? `No match for ${word} in ${book.en} at skips 2 to ${maxSkip}; ${expected < 0.01 ? 'less than 0.01' : `about ${expectedText}`} were expected by chance. Nothing follows from a find or from the lack of one.`
      : `Found ${totalFound} matches for ${word} in ${book.en} at skips 2 to ${maxSkip}; ${expected < 0.01 ? 'less than 0.01' : `about ${expectedText}`} were expected by chance. Nothing follows from a find: with so many letters and skips, matches happen by chance.`;

  return {
    word,
    book: book.slug,
    found: items,
    totalFound,
    expectedByChance: expected,
    note,
  };
}
