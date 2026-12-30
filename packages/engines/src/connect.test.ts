import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { connect } from './connect';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('connect', () => {
  it('adds the names, the sum and the gap between neighbours', async () => {
    const result = await connect(store, { names: ['משה', 'תורה'] }, ctx);
    expect(result.names).toEqual([
      { text: 'משה', value: 345 },
      { text: 'תורה', value: 611 },
    ]);
    expect(result.sum).toBe(956);
    expect(result.difference).toBe(266);
    expect(result.sameValue).toBe(false);
    expect(result.sumMatches.every((m) => m.value === 956)).toBe(true);
    expect(result.bridges).toHaveLength(1);
    expect(result.bridges[0].gap).toBe(266);
    expect(result.bridges[0].matches.every((m) => m.value === 266)).toBe(true);
  });

  it('reports names with the same value and the method they meet in', async () => {
    const result = await connect(store, { names: ['משיח', 'נחש'] }, ctx);
    expect(result.sameValue).toBe(true);
    expect(result.difference).toBe(0);
    expect(result.bridges[0].gap).toBe(0);
    expect(result.bridges[0].matches).toEqual([]);
    expect(result.sharedByMethod.some((s) => s.method === 'standard' && s.value === 358)).toBe(true);
  });

  it('bridges each neighbouring pair of three names', async () => {
    const result = await connect(store, { names: ['משה', 'תורה', 'משיח'] }, ctx);
    expect(result.difference).toBeNull();
    expect(result.bridges.map((b) => b.gap)).toEqual([266, 253]);
    expect(result.bridges[1].matches.every((m) => m.value === 253)).toBe(true);
  });

  it('rejects the wrong number of names and non-Hebrew', async () => {
    await expect(connect(store, { names: ['משה'] }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(connect(store, { names: ['א', 'ב', 'ג', 'ד', 'ה', 'ו'] }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(connect(store, { names: ['Mosesמ', 'אהרן'] }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
  });
});
