import { describe, expect, it } from 'vitest';
import type { IndexStore, VerseRow } from '@parperaos/core';
import { memoryStore } from './testing';
import { acrostic } from './acrostic';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('acrostic', () => {
  it('finds אלול in Song of Songs 6:3 by roshei teivos', async () => {
    const result = await acrostic(store, { letters: 'אלול' }, ctx);
    expect(result.end).toBe('first');
    expect(result.letters).toBe('אלול');
    const verse = result.verses.find((v) => v.source.en === 'Song of Songs 6:3');
    expect(verse).toBeDefined();
    expect(verse!.phrase).toBe('אני לדודי ודודי לי');
  });

  it('finds sofei teivos with end=last', async () => {
    const result = await acrostic(store, { letters: 'תא', end: 'last' }, ctx);
    const verse = result.verses.find((v) => v.source.en === 'Genesis 1:1');
    expect(verse).toBeDefined();
    expect(verse!.phrase).toBe('בראשית ברא');
  });

  it('rejects letters outside the range and unknown ends', async () => {
    await expect(acrostic(store, { letters: 'א' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(acrostic(store, { letters: 'אבגד', end: 'middle' as 'first' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(acrostic(store, { letters: 'abc' }, ctx)).rejects.toMatchObject({ code: 'empty_query' });
  });

  it('says there may be more when the cap of 50 is reached', async () => {
    const base = memoryStore();
    const rows: VerseRow[] = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1, book: 'genesis', chapter: 1, verse: i + 1, parsha: 'bereshit',
      text: 'אני לדודי', textMarked: 'אני לדודי', value: 0, firstLetters: 'אל', lastLetters: 'יה',
    }));
    const synthetic: IndexStore = { ...base, async acrostic() { return rows; } };
    const result = await acrostic(synthetic, { letters: 'אל' }, ctx);
    expect(result.verses).toHaveLength(50);
    expect(result.notes.some((n) => n.includes('may be more'))).toBe(true);
  });

  it('notes when no verse spells the letters', async () => {
    const result = await acrostic(store, { letters: 'אאאאאא' }, ctx);
    expect(result.verses).toEqual([]);
    expect(result.notes.length).toBeGreaterThan(0);
  });
});
