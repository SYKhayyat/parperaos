import { describe, expect, it } from 'vitest';
import type { IndexStore } from '@parperaos/core';
import { memoryStore } from './testing';
import { namePasuk } from './namePasuk';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('namePasuk', () => {
  it('finds pesukim that begin and end with the letters of a name', async () => {
    const result = await namePasuk(store, { name: 'משה' }, ctx);
    expect(result.first).toBe('מ');
    expect(result.last).toBe('ה');
    expect(result.verses.some((v) => v.source.en === 'Exodus 22:17')).toBe(true);
    expect(result.verses.find((v) => v.source.en === 'Exodus 22:17')!.containsName).toBe(false);
    expect(result.count).toBeGreaterThan(0);
  });

  it('puts a pasuk that contains the name first', async () => {
    const result = await namePasuk(store, { name: 'ויאמר' }, ctx);
    expect(result.verses[0].source.en).toBe('Genesis 1:3');
    expect(result.verses[0].containsName).toBe(true);
  });

  it('folds final letters for the ends', async () => {
    const result = await namePasuk(store, { name: 'הבל' }, ctx);
    expect(result.verses.some((v) => v.source.en === 'Ecclesiastes 1:2' && v.containsName)).toBe(true);
  });

  it('searches each word of a multi-word name and the name as a whole', async () => {
    const result = await namePasuk(store, { name: 'אני לדודי' }, ctx);
    expect(result.notes.some((n) => n.includes('Each word'))).toBe(true);
  });

  it('says plainly when there is no pasuk', async () => {
    const result = await namePasuk(store, { name: 'אבגדהוז' }, ctx);
    expect(result.verses).toEqual([]);
    expect(result.notes.some((n) => n.includes('No pasuk'))).toBe(true);
  });

  it('asks for every verse with the letter pair, not a capped page of 100', async () => {
    const base = memoryStore();
    const limits: number[] = [];
    const synthetic: IndexStore = {
      ...base,
      async versesByEnds(first: string, last: string, limit: number) {
        limits.push(limit);
        return base.versesByEnds(first, last, limit);
      },
    };
    await namePasuk(synthetic, { name: 'משה' }, ctx);
    expect(limits.length).toBeGreaterThan(0);
    expect(limits.every((n) => n === 25000)).toBe(true);
  });

  it('rejects a number', async () => {
    await expect(namePasuk(store, { name: '345' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
  });
});
