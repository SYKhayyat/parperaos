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

  it('finds comments by a word in the comment, with each comment\'s own verse', async () => {
    const result = await baalHaturim(store, { q: 'בגימטריא' }, ctx);
    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items.every((i) => i.text.includes('בגימטריא'))).toBe(true);
    const other = await baalHaturim(store, { q: 'שמות' }, ctx);
    expect(other.items).toHaveLength(1);
    expect(other.items[0].source.en).toBe('Genesis 1:4');
  });

  it('with both a ref and q returns only that verse\'s comments that contain q', async () => {
    const result = await baalHaturim(store, { ref: 'Genesis 1:1', q: 'שמות' }, ctx);
    expect(result.items).toEqual([]);
    const same = await baalHaturim(store, { ref: 'Genesis 1:1', q: 'בגימטריא' }, ctx);
    expect(same.items).toHaveLength(1);
    expect(same.items[0].source.en).toBe('Genesis 1:1');
  });

  it('names the Kitzur Baal HaTurim and does not ask for a ref', async () => {
    const result = await baalHaturim(store, { q: 'בגימטריא' }, ctx);
    expect(result.notes.some((n) => n.includes('Kitzur Baal HaTurim'))).toBe(true);
    expect(result.notes.some((n) => n.includes('Pass a ref'))).toBe(false);
  });

  it('says so when nothing is found', async () => {
    const result = await baalHaturim(store, { ref: 'Genesis 1:3' }, ctx);
    expect(result.items).toEqual([]);
    expect(result.notes.some((n) => n.includes('No Kitzur Baal HaTurim'))).toBe(true);
  });

  it('rejects a call with neither ref nor q', async () => {
    await expect(baalHaturim(store, {}, ctx)).rejects.toMatchObject({ code: 'missing_parameter' });
  });
});
