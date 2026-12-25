import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { exploreVerse } from './exploreVerse';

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
