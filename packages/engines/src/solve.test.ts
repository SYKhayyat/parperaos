import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { solve } from './solve';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('solve', () => {
  it('finds the value of the unknown and its matches', async () => {
    const result = await solve(store, { equation: 'משה + ? = תורה' }, ctx);
    expect(result.unknownValue).toBe(266);
    expect(result.matches.every((m) => m.value === 266)).toBe(true);
  });

  it('works with the unknown on either side and with a factor', async () => {
    expect((await solve(store, { equation: 'תורה = משה + ?' }, ctx)).unknownValue).toBe(266);
    expect((await solve(store, { equation: '2 * ? = 690' }, ctx)).unknownValue).toBe(345);
    expect((await solve(store, { equation: '? = 345' }, ctx)).unknownValue).toBe(345);
  });

  it('rejects an unknown that comes out zero or negative, saying the value', async () => {
    await expect(solve(store, { equation: 'משה + ? = משה' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    try {
      await solve(store, { equation: 'משה + ? = אחד' }, ctx);
      expect.unreachable();
    } catch (error) {
      expect((error as { message: string }).message).toContain('-332');
    }
  });

  it('rejects a factor that does not divide evenly', async () => {
    await expect(solve(store, { equation: '2 * ? = 5' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
  });

  it('rejects an equation with no question mark or more than one', async () => {
    await expect(solve(store, { equation: 'משה = 345' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(solve(store, { equation: '? + ? = 10' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(solve(store, { equation: '? = ?' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
  });
});
