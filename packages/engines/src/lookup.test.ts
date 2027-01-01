import { describe, expect, it } from 'vitest';
import type { IndexStore, LookupFilter, MethodId, MethodRow } from '@parperaos/core';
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
    expect(result.rarity!.note).toMatch(/of .* different phrases in Tanach have this value/);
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

  it('uses another method and says so, with no rarity and a note about the 40-phrase index', async () => {
    const result = await lookup(store, { q: 'ששך', method: 'atbash' }, ctx);
    expect(result.value).toBe(34);
    expect(result.method).toBe('atbash');
    expect(result.notes.some((n) => n.includes('Atbash'))).toBe(true);
    expect(result.notes.some((n) => n.includes('first 40'))).toBe(true);
    expect(result.rarity).toBeNull();
    expect(result.matches.every((m) => m.value === 34)).toBe(true);
  });

  it('passes every filter to the method lookup and takes occurrences and isUnit from the row', async () => {
    let seen: unknown = null;
    const base = memoryStore();
    let counted: unknown = null;
    const synthetic: IndexStore = {
      ...base,
      async countByValue(method, values, f) {
        counted = { method, values, f };
        return [7];
      },
      async lookupMethod(method: MethodId, value: number, f: LookupFilter): Promise<MethodRow[]> {
        seen = { method, value, f };
        return [{
          method: 'atbash', value, text: 'ששך', kind: 'sequence', words: 1,
          book: 'genesis', chapter: 1, verse: 1, isUnit: false, occurrences: 7,
        }];
      },
    };
    const result = await lookup(synthetic, { q: '345', method: 'atbash', book: 'Genesis', parsha: 'Bereishis', words: 1, limit: 3, offset: 2 }, ctx);
    expect(seen).toEqual({
      method: 'atbash',
      value: 345,
      f: { limit: 3, offset: 2, book: 'genesis', parshiyos: ['bereshit'], words: 1 },
    });
    expect(counted).toEqual({ method: 'atbash', values: [345], f: { book: 'genesis', parshiyos: ['bereshit'], words: 1 } });
    expect(result).toMatchObject({ total: 7, limit: 3, offset: 2 });
    expect(result.matches[0].occurrences).toBe(7);
    expect(result.matches[0].isUnit).toBe(false);
    expect(result.rarity).toBeNull();
  });

  it('accepts a book and parsha by English name, alias or Hebrew name', async () => {
    const byEnglish = await lookup(store, { q: '358', book: 'Genesis' }, ctx);
    expect(byEnglish.filters.book).toBe('genesis');
    expect(byEnglish.matches.every((m) => m.source.book === 'genesis')).toBe(true);
    const byHebrew = await lookup(store, { q: '358', book: 'בראשית' }, ctx);
    expect(byHebrew.filters.book).toBe('genesis');
    const byAlias = await lookup(store, { q: '358', parsha: 'Bereishis' }, ctx);
    expect(byAlias.filters.parsha).toBe('bereshit');
    const byParshaHebrew = await lookup(store, { q: '358', parsha: 'בראשית' }, ctx);
    expect(byParshaHebrew.filters.parsha).toBe('bereshit');
  });

  it('searches the parsha of a week and says which one that was', async () => {
    const inBereshitWeek = { now: new Date('2026-10-07T12:00:00Z') };
    const result = await lookup(store, { q: '913', parsha: 'this week' }, inBereshitWeek);
    expect(result.filters.parsha).toBe('bereshit');
    expect(result.count).toBeGreaterThan(0);
    expect(result.notes[0]).toBe("This week's parsha is Bereshit, read on Shabbos 2026-10-10.");
  });

  it('rejects an unknown book or parsha with a hint that is true', async () => {
    await expect(lookup(store, { q: '345', book: 'nowhere' }, ctx)).rejects.toMatchObject({ code: 'bad_reference' });
    try {
      await lookup(store, { q: '345', book: 'nowhere' }, ctx);
      expect.unreachable();
    } catch (error) {
      expect((error as { hint: string }).hint).toContain('genesis');
      expect((error as { hint: string }).hint).toContain('Bereshit');
    }
    await expect(lookup(store, { q: '345', parsha: 'nowhere' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });

  it('never lists the word asked about as its own match', async () => {
    const result = await lookup(store, { q: 'בראשית' }, ctx);
    expect(result.value).toBe(913);
    expect(result.matches.some((m) => m.text === 'בראשית')).toBe(false);
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.appearsInTanach!.text).toBe('בראשית');
  });

  it('gives an empty list and a note when nothing matches', async () => {
    const result = await lookup(store, { q: '999999' }, ctx);
    expect(result.count).toBe(0);
    expect(result.matches).toEqual([]);
    expect(result.notes.some((n) => n.includes('999999'))).toBe(true);
  });

  it('rejects bad input with a code and a hint', async () => {
    await expect(lookup(store, { q: '' }, ctx)).rejects.toMatchObject({ code: 'empty_query' });
    await expect(lookup(store, { q: 'משהa' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(lookup(store, { q: '345', method: 'nope' }, ctx)).rejects.toMatchObject({ code: 'unknown_method' });
    await expect(lookup(store, { q: '345', limit: 0 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(lookup(store, { q: '345', section: 'gospels' as 'torah' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(lookup(store, { q: '345', words: 6 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
