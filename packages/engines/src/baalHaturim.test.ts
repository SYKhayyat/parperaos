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

  it('looks up the words worth a number and searches the comments for them', async () => {
    // בראשית = 2+200+1+300+10+400 = 913
    const result = await baalHaturim(store, { q: '913' }, ctx);
    expect(result.items).toHaveLength(2);
    expect(result.items.every((i) => i.text.includes('בראשית'))).toBe(true);
    const note = result.notes.find((n) => n.includes('913'));
    expect(note?.split(': ').pop()).toBe('בראשית.');
  });

  it('searches every word worth the number and names them, without repeats', async () => {
    // בני = 2+50+10 = 62, and so are בימי and בין
    const result = await baalHaturim(store, { q: '62' }, ctx);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].source.en).toBe('Genesis 1:4');
    const note = result.notes.find((n) => n.includes('62'));
    expect(note?.split(': ').pop()).toBe('בין, בני, בימי.');

    const repeated = { ...store, baalHaturim: (f: { text?: string; limit: number }) => store.baalHaturim({ ...f, text: 'בני' }) };
    const once = await baalHaturim(repeated, { q: '62' }, ctx);
    expect(once.items).toHaveLength(1);
  });

  it('keeps the comments within the limit when the number has several words', async () => {
    // אלהים = 1+30+5+10+40 = 86, worth two comments
    const result = await baalHaturim(store, { q: '86', limit: 1 }, ctx);
    expect(result.items).toHaveLength(1);
  });

  it('skips a one-letter word worth the number', async () => {
    // פ = 80, ועד = 6+70+4 = 80
    const result = await baalHaturim(store, { q: '80' }, ctx);
    const note = result.notes.find((n) => n.includes('80'));
    expect(note?.split(': ').pop()).toBe('ועד.');
    expect(result.items).toEqual([]);
    expect(result.notes.some((n) => n.includes('No Kitzur Baal HaTurim'))).toBe(true);
  });

  it('falls back to a phrase worth the number, and says when no comment mentions it', async () => {
    // ויהי בחדש = 6+10+5+10 + 2+8+4+300 = 345
    const result = await baalHaturim(store, { q: '345' }, ctx);
    expect(result.items).toEqual([]);
    const note = result.notes.find((n) => n.includes('345'));
    expect(note?.split(': ').pop()).toBe('ויהי בחדש.');
    expect(result.notes.some((n) => n.includes('No Kitzur Baal HaTurim'))).toBe(true);
  });

  it('says when the index has no word worth the number', async () => {
    const result = await baalHaturim(store, { q: '999999' }, ctx);
    expect(result.items).toEqual([]);
    expect(result.notes.some((n) => n.includes('No word in Tanach has the value 999999'))).toBe(true);
  });

  it('rejects a call with neither ref nor q', async () => {
    await expect(baalHaturim(store, {}, ctx)).rejects.toMatchObject({ code: 'missing_parameter' });
  });
});
