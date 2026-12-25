import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { baalHaturim } from './baalHaturim';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('baalHaturim', () => {
  it('returns the comments on a verse with their source', async () => {
    const result = await baalHaturim(store, { ref: 'Genesis 1:1' }, ctx);
    expect(result.items).toHaveLength(2);
    expect(result.items[0].source.en).toBe('Genesis 1:1');
    expect(result.items[0].mentionsGematria).toBe(true);
    expect(result.items[1].mentionsGematria).toBe(false);
  });

  it('finds comments by a word in the comment', async () => {
    const result = await baalHaturim(store, { q: 'בגימטריא' }, ctx);
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((i) => i.text.includes('בגימטריא'))).toBe(true);
  });

  it('says so when nothing is found', async () => {
    const result = await baalHaturim(store, { ref: 'Genesis 1:3' }, ctx);
    expect(result.items).toEqual([]);
    expect(result.notes.some((n) => n.includes('No Baal HaTurim'))).toBe(true);
  });

  it('rejects a call with neither ref nor q', async () => {
    await expect(baalHaturim(store, {}, ctx)).rejects.toMatchObject({ code: 'missing_parameter' });
  });
});
