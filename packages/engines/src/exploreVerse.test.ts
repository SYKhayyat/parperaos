import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { exploreRef, exploreVerse, MAX_PASSAGE_VERSES } from './exploreVerse';
import type { ExplorePassage } from './types';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('exploreVerse', () => {
  it('breaks the verse into words and values', async () => {
    const result = await exploreVerse(store, { ref: 'Genesis 1:1' }, ctx);
    expect(result.source.en).toBe('Genesis 1:1');
    expect(result.parsha).toBe('bereshit');
    expect(result.value).toBe(2701);
    expect(result.letterCount).toBe(28);
    expect(result.wordCount).toBe(7);
    expect(result.words[0]).toEqual({ word: 'בראשית', value: 913 });
    expect(result.words.reduce((s, w) => s + w.value, 0)).toBe(2701);
  });

  it('brings the best matches, the rarity and the Baal HaTurim on it', async () => {
    const result = await exploreVerse(store, { ref: 'בראשית א:א' }, ctx);
    expect(result.source.en).toBe('Genesis 1:1');
    expect(result.sameValue.every((m) => m.value === 2701)).toBe(true);
    expect(result.rarity.note).toContain('different phrases in Tanach have this value');
    expect(result.baalHaturim.length).toBe(2);
    expect(result.baalHaturim[0]).toContain('בגימטריא');
  });

  it('rejects a missing verse and a bad reference', async () => {
    await expect(exploreVerse(store, { ref: 'Genesis 1:999' }, ctx)).rejects.toMatchObject({ code: 'not_found' });
    await expect(exploreVerse(store, { ref: 'Nowhere 1:1' }, ctx)).rejects.toMatchObject({ code: 'bad_reference' });
  });
});

describe('exploreRef passages', () => {
  const passage = async (ref: string) => (await exploreRef(store, { ref }, ctx)) as ExplorePassage;

  it('gives each pasuk of a range with its value and the total', async () => {
    const result = await passage('Genesis 1:1-3');
    const rows = (await store.chapter('genesis', 1)).filter((r) => r.verse <= 3);
    expect(result.source.en).toBe('Genesis 1:1-3');
    expect(result.verseCount).toBe(rows.length);
    expect(result.verses.map((v) => v.value)).toEqual(rows.map((r) => r.value));
    expect(result.value).toBe(rows.reduce((s, r) => s + r.value, 0));
    expect(result.verses[0].value).toBe(2701);
    expect(result.verses[0].english).toBeTruthy();
  });

  it('leaves the English out when asked', async () => {
    const result = (await exploreRef(store, { ref: 'Genesis 1:1-3', english: false }, ctx)) as ExplorePassage;
    expect(result.verseCount).toBeGreaterThan(0);
    expect(result.verses.every((v) => !('english' in v))).toBe(true);
  });

  it('reads a whole chapter', async () => {
    const result = await passage('Genesis 1');
    expect(result.source.en).toBe('Genesis 1');
    expect(result.verseCount).toBe((await store.chapter('genesis', 1)).length);
  });

  it('answers a single verse exactly as exploreVerse does', async () => {
    expect(await exploreRef(store, { ref: 'Genesis 1:1' }, ctx)).toEqual(await exploreVerse(store, { ref: 'Genesis 1:1' }, ctx));
  });

  it('refuses a missing chapter and a range past the end', async () => {
    await expect(passage('Genesis 40')).rejects.toMatchObject({ code: 'not_found' });
    await expect(passage('Genesis 1:1-999')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('caps the length', async () => {
    const [first] = await store.chapter('genesis', 1);
    const long = Array.from({ length: MAX_PASSAGE_VERSES + 1 }, (_, i) => ({ ...first, verse: i + 1 }));
    const big = memoryStore();
    big.chapter = async () => long;
    await expect(exploreRef(big, { ref: 'Psalms 119' }, ctx)).rejects.toMatchObject({ code: 'bad_reference' });
  });
});
