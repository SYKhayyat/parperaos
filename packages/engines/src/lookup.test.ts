import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { lookup } from './lookup';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('lookup', () => {
  it('finds the value of a name and its Tanach row', async () => {
    const result = await lookup(store, { q: 'משה' }, ctx);
    expect(result.kind).toBe('text');
    expect(result.text).toBe('משה');
    expect(result.value).toBe(345);
    expect(result.method).toBe('standard');
    expect(result.matches.every((m) => m.value === 345)).toBe(true);
    expect(result.count).toBe(result.matches.length);
    expect(result.rarity.note).toMatch(/of .* different phrases in Tanach have this value/);
  });

  it('takes a number and reports the rarity of that value', async () => {
    const result = await lookup(store, { q: '358' }, ctx);
    expect(result.kind).toBe('number');
    expect(result.text).toBeNull();
    expect(result.value).toBe(358);
    expect(result.appearsInTanach).toBeNull();
    expect(result.matches.every((m) => m.value === 358)).toBe(true);
  });

  it('finds a phrase that appears in Tanach', async () => {
    const result = await lookup(store, { q: 'בראשית ברא אלהים' }, ctx);
    expect(result.value).toBe(913 + 203 + 86);
    expect(result.appearsInTanach).not.toBeNull();
    expect(result.appearsInTanach!.text).toBe('בראשית ברא אלהים');
    expect(result.appearsInTanach!.source.en).toBe('Genesis 1:1');
  });

  it('applies the book and words filters and reports them', async () => {
    const result = await lookup(store, { q: '358', book: 'genesis', words: 1 }, ctx);
    expect(result.filters).toMatchObject({ book: 'genesis', words: 1, method: 'standard' });
    expect(result.matches.every((m) => m.source.book === 'genesis' && m.words === 1)).toBe(true);
  });

  it('uses another method and says so', async () => {
    const result = await lookup(store, { q: 'ששך', method: 'atbash' }, ctx);
    expect(result.value).toBe(34);
    expect(result.method).toBe('atbash');
    expect(result.notes.some((n) => n.includes('Atbash'))).toBe(true);
    expect(result.matches.every((m) => m.value === 34)).toBe(true);
  });

  it('gives an empty list and a note when nothing matches', async () => {
    const result = await lookup(store, { q: '999999' }, ctx);
    expect(result.count).toBe(0);
    expect(result.matches).toEqual([]);
    expect(result.notes.some((n) => n.includes('999999'))).toBe(true);
  });

  it('rejects bad input with a code and a hint', async () => {
    await expect(lookup(store, { q: '' }, ctx)).rejects.toMatchObject({ code: 'empty_query' });
    await expect(lookup(store, { q: 'Moshe' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(lookup(store, { q: '345', method: 'nope' }, ctx)).rejects.toMatchObject({ code: 'unknown_method' });
    await expect(lookup(store, { q: '345', limit: 0 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(lookup(store, { q: '345', section: 'gospels' as 'torah' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(lookup(store, { q: '345', words: 6 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
