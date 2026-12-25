import { describe, expect, it } from 'vitest';
import { letters, type IndexStore } from '@parperaos/core';
import { memoryStore } from './testing';
import { skips } from './skips';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

function bruteForce(text: string, word: string, maxSkip: number): number {
  const n = text.length;
  const L = word.length;
  let total = 0;
  for (let s = 2; s <= maxSkip; s++) {
    for (let start = 0; start + (L - 1) * s < n; start++) {
      let fwd = true;
      let back = true;
      for (let j = 0; j < L; j++) {
        if (text[start + j * s] !== word[j]) fwd = false;
        if (text[start + (L - 1 - j) * s] !== word[j]) back = false;
      }
      if (fwd) total++;
      if (back && word !== [...word].reverse().join('')) total++;
    }
  }
  return total;
}

describe('skips', () => {
  it('matches a brute force count in both directions', async () => {
    const info = await store.bookLetters('genesis');
    const result = await skips(store, { word: 'אלהים', book: 'genesis', max_skip: 20 }, ctx);
    expect(result.totalFound).toBe(bruteForce(info.letters, 'אלהים', 20));
    expect(result.found.length).toBeLessThanOrEqual(20);
    expect(result.book).toBe('genesis');
  });

  it('counts the expected number from the real letter frequencies', async () => {
    const info = await store.bookLetters('genesis');
    const n = info.letters.length;
    const freq = new Map<string, number>();
    for (const ch of info.letters) freq.set(ch, (freq.get(ch) ?? 0) + 1);
    const word = letters('אלהים');
    let product = 1;
    for (const ch of word) product *= (freq.get(ch) ?? 0) / n;
    let expected = 0;
    for (let s = 2; s <= 20; s++) expected += 2 * Math.max(0, n - (word.length - 1) * s) * product;
    const result = await skips(store, { word, book: 'genesis', max_skip: 20 }, ctx);
    expect(result.expectedByChance).toBeCloseTo(expected, 4);
    expect(result.note).toContain('expected by chance');
    expect(result.note).toMatch(/nothing follows|does not prove|proves nothing/i);
  });

  it('caps the returned list at 20 and reports the total found', async () => {
    const letters = 'א'.repeat(2000);
    const synthetic: IndexStore = {
      ...store,
      async bookLetters() {
        return { letters, verseStarts: [{ chapter: 1, verse: 1, at: 0 }] };
      },
    };
    const result = await skips(synthetic, { word: 'אאא', book: 'genesis', max_skip: 6 }, ctx);
    expect(result.found.length).toBeLessThanOrEqual(20);
    expect(result.totalFound).toBeGreaterThan(20);
  });

  it('stays under a second for 80,000 letters and max_skip 500', async () => {
    const alphabet = [...'אבגדהוזחטיכלמנסעפצקרשת'];
    let seed = 12345;
    let text = '';
    for (let i = 0; i < 80000; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      text += alphabet[seed % alphabet.length];
    }
    const synthetic: IndexStore = {
      ...store,
      async bookLetters() {
        return { letters: text, verseStarts: [{ chapter: 1, verse: 1, at: 0 }] };
      },
    };
    const started = Date.now();
    const result = await skips(synthetic, { word: 'אברהם', book: 'genesis', max_skip: 500 }, ctx);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(1000);
    expect(result.totalFound).toBeGreaterThanOrEqual(0);
  });

  it('rejects a request that would cost more than the budget, naming a max_skip that fits', async () => {
    const synthetic: IndexStore = {
      ...store,
      async bookLetters() {
        return { letters: 'א'.repeat(80000), verseStarts: [{ chapter: 1, verse: 1, at: 0 }] };
      },
    };
    await expect(skips(synthetic, { word: 'אאא', book: 'genesis', max_skip: 500 }, ctx)).rejects.toMatchObject({
      code: 'bad_parameter',
    });
    try {
      await skips(synthetic, { word: 'אאא', book: 'genesis', max_skip: 500 }, ctx);
    } catch (error) {
      expect((error as { hint: string }).hint).toContain('max_skip');
    }
  });

  it('accepts a book by English name, alias or Hebrew name', async () => {
    const byName = await skips(store, { word: 'אלהים', book: 'Genesis', max_skip: 5 }, ctx);
    expect(byName.book).toBe('genesis');
    const byHebrew = await skips(store, { word: 'אלהים', book: 'בראשית', max_skip: 5 }, ctx);
    expect(byHebrew.book).toBe('genesis');
    const byAlias = await skips(store, { word: 'אלהים', book: 'Bereshit', max_skip: 5 }, ctx);
    expect(byAlias.book).toBe('genesis');
  });

  it('rejects bad words, books and skip ranges', async () => {
    await expect(skips(store, { word: 'אב', book: 'genesis' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(skips(store, { word: 'אבגד', book: 'nowhere' }, ctx)).rejects.toMatchObject({ code: 'bad_reference' });
    await expect(skips(store, { word: 'אבגד', book: 'genesis', max_skip: 1 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(skips(store, { word: 'אבגד', book: 'genesis', max_skip: 501 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
