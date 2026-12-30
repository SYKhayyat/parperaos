import { describe, expect, it } from 'vitest';
import { lookup } from './lookup';
import { solve } from './solve';
import { memoryStore } from './testing';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

async function has(value: number): Promise<boolean> {
  return (await store.lookup(value, { limit: 1 })).length > 0;
}

async function emptyValue(from: number): Promise<number> {
  let value = from;
  while (await has(value)) value++;
  return value;
}

async function distanceToMatch(value: number): Promise<number> {
  let distance = 1;
  while (!(await has(value - distance)) && !(await has(value + distance))) distance++;
  return distance;
}

describe('within', () => {
  it('leaves an answer without it unchanged', async () => {
    const result = await lookup(store, { q: '345' }, ctx);
    expect(result.matches.every((m) => m.difference === undefined)).toBe(true);
    expect(result).not.toHaveProperty('nearest');
    expect(result.filters).not.toHaveProperty('within');
  });

  it('lists exact matches first, then by distance with the lower value first', async () => {
    const exact = await lookup(store, { q: '345', limit: 100 }, ctx);
    const result = await lookup(store, { q: '345', within: 10, limit: 100 }, ctx);
    expect(result.matches.slice(0, exact.count).map((m) => m.text)).toEqual(exact.matches.map((m) => m.text));
    expect(result.matches.every((m) => m.difference === m.value - 345 && Math.abs(m.difference) <= 10)).toBe(true);
    const order = result.matches.map((m) => Math.abs(m.value - 345) * 2 + (m.value > 345 ? 1 : 0));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(result.filters.within).toBe(10);
  });

  it('keeps to the limit', async () => {
    const result = await lookup(store, { q: '345', within: 10, limit: 2 }, ctx);
    expect(result.count).toBe(2);
  });

  it.each([0, 10])('pages through the same list with within=%s', async (within) => {
    const all = await lookup(store, { q: '345', within, limit: 100 }, ctx);
    expect(all.total).toBe(all.count);
    const pages = [];
    for (let offset = 0; offset < all.total; offset += 2) {
      const page = await lookup(store, { q: '345', within, limit: 2, offset }, ctx);
      const solved = await solve(store, { equation: '? = 345', within, limit: 2, offset }, ctx);
      expect(page).toMatchObject({ total: all.total, limit: 2, offset, notes: all.notes });
      expect(solved).toMatchObject({ total: all.total, limit: 2, offset });
      expect(solved.matches.map((m) => m.text)).toEqual(page.matches.map((m) => m.text));
      pages.push(...page.matches);
    }
    expect(pages).toEqual(all.matches);
  });

  it('says a page is past the end instead of saying there is no match', async () => {
    const { total } = await lookup(store, { q: '345' }, ctx);
    for (const past of [
      await lookup(store, { q: '345', offset: total }, ctx),
      await solve(store, { equation: '? = 345', offset: total }, ctx),
    ]) {
      expect(past.matches).toEqual([]);
      expect(past.total).toBe(total);
      expect(past).not.toHaveProperty('nearest');
      expect(past.notes.join(' ')).toContain(`offset ${total} is past the last of the ${total} matches.`);
      expect(past.notes.join(' ')).not.toContain('No phrase');
    }
  });

  it.each([-1, 1.5])('rejects offset=%s', async (offset) => {
    await expect(lookup(store, { q: '345', offset }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(solve(store, { equation: '? = 345', offset }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });

  it('works on solve', async () => {
    const result = await solve(store, { equation: '? = 345', within: 3 }, ctx);
    expect(result.matches[0]?.difference).toBe(0);
    expect(result.matches.every((m) => m.difference === m.value - 345)).toBe(true);
  });

  it.each([-1, 11, 1.5])('rejects within=%s', async (within) => {
    await expect(lookup(store, { q: '345', within }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(solve(store, { equation: '? = 345', within }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});

describe('a value with no match', () => {
  it('gives the closest values that have one, labelled', async () => {
    const value = await emptyValue(1000);
    const distance = await distanceToMatch(value);
    const result = await lookup(store, { q: String(value), limit: 100 }, ctx);
    expect(result.matches).toEqual([]);
    expect(result.count).toBe(0);
    expect(result.nearest?.length).toBeGreaterThan(0);
    expect(result.nearest?.every((m) => Math.abs(m.difference ?? 0) === distance)).toBe(true);
    expect(result.notes.join(' ')).toContain('listed under nearest');
  });

  it('does the same on solve', async () => {
    const value = await emptyValue(1000);
    const result = await solve(store, { equation: `? = ${value}` }, ctx);
    expect(result.matches).toEqual([]);
    expect(result.nearest?.[0]?.difference).not.toBe(0);
  });

  it('honours the filters and the method when looking for the closest', async () => {
    const byBook = await lookup(store, { q: '999999', book: 'genesis' }, ctx);
    expect(byBook.nearest?.every((m) => m.source.book === 'genesis')).toBe(true);
    const gadol = await lookup(store, { q: '999999', method: 'gadol' }, ctx);
    expect(gadol.nearest?.length).toBeGreaterThan(0);
    expect(gadol.nearest?.every((m) => m.value < 999999)).toBe(true);
  });
});
