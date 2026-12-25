import { describe, expect, it } from 'vitest';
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

  it('notes when no verse spells the letters', async () => {
    const result = await acrostic(store, { letters: 'אאאאאא' }, ctx);
    expect(result.verses).toEqual([]);
    expect(result.notes.length).toBeGreaterThan(0);
  });
});
