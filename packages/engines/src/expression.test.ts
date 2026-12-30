import { describe, expect, it } from 'vitest';
import { check } from './check';
import { lookup } from './lookup';
import { solve } from './solve';
import { memoryStore } from './testing';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };
const ask = (q: string, method?: string) => lookup(store, { q, method }, ctx);

describe('arithmetic in lookup', () => {
  it('answers as a lookup of the result and reports each term', async () => {
    const result = await ask('ראובן + שמעון - חנה');
    expect(result.expression).toEqual({
      text: 'ראובן + שמעון - חנה',
      terms: [
        { text: 'ראובן', value: 259 },
        { text: 'שמעון', value: 466 },
        { text: 'חנה', value: 63 },
      ],
      result: 662,
    });
    const plain = await ask('662');
    expect(result).toEqual({ ...plain, query: result.query, expression: result.expression });
  });

  it('follows ordinary precedence, parentheses and both multiplication signs', async () => {
    expect((await ask('1 + 2 * 3')).value).toBe(7);
    expect((await ask('(1 + 2) × 3')).value).toBe(9);
    expect((await ask('משה − 3 × (אב + 2)')).value).toBe(330);
    expect((await ask('חי * 2 / 4')).value).toBe(9);
    expect((await ask('100 - 200 + 101')).value).toBe(1);
    expect((await ask('משה-1')).value).toBe(344);
    expect((await ask('1,000 / 2')).value).toBe(500);
  });

  it('values the words under the chosen method and takes integers literally', async () => {
    const result = await ask('ששך + 1', 'atbash');
    expect(result.value).toBe(35);
  });

  it('reads input without arithmetic as before', async () => {
    for (const q of ['משה-אהרן', 'משה־אהרן', 'משה אהרן', '(משה)', 'משה -', '- משה', '1,000', '+5']) {
      const result = await ask(q).catch((error: { code: string }) => error.code);
      expect(typeof result === 'string' ? result : result.expression).toBeUndefined();
    }
    expect((await ask('משה-אהרן')).text).toBe('משה אהרן');
    expect((await ask('(משה)')).value).toBe(345);
  });

  it.each([
    ['משה / 2', 'bad_expression', 'not a whole number'],
    ['משה / (1 - 1)', 'bad_expression', 'divides by zero'],
    ['חנה - משה', 'number_out_of_range', '-282'],
    ['משה - משה', 'number_out_of_range', 'works out to 0'],
    ['1000000 + 1', 'number_out_of_range', '1000001'],
    ['משה + * 2', 'bad_expression', 'missing'],
    ['(משה + 2', 'bad_expression', 'not closed'],
    ['משה + 2)', 'bad_expression', 'extra parenthesis'],
    ['משה (אב) + 2', 'bad_expression', 'operator is missing'],
    ['משה 2 + 1', 'mixed_query', 'mixes'],
    ['משה moshe + 1', 'not_hebrew', 'not in Hebrew'],
    ['משה + ?', 'bad_expression', 'question mark'],
    [`${'('.repeat(21)}1 + 1${')'.repeat(21)}`, 'bad_expression', 'nested'],
    [Array(51).fill('1').join('+'), 'bad_expression', 'more than 50 terms'],
    [`${'א'.repeat(100)} + ${'1 + '.repeat(240)}1`, 'too_long', '1000 characters'],
  ])('refuses %s', async (q, code, message) => {
    await expect(ask(q)).rejects.toMatchObject({ code, message: expect.stringContaining(message) });
  });
});

describe('arithmetic in check and solve', () => {
  it('uses the same evaluator for ×, / and parentheses', async () => {
    const claim = await check(store, { claim: '(משה + אב) × 2 = 1392 / 2' }, ctx);
    expect(claim.sides.map((s) => s.value)).toEqual([696, 696]);
    expect(claim.correct).toBe(true);
    expect(claim.sides[0].terms).toEqual([
      { text: 'משה', value: 345, factor: 1 },
      { text: 'אב', value: 3, factor: 1 },
      { text: '2', value: 2, factor: 1 },
    ]);
    expect((await solve(store, { equation: '(? + 1) / 2 = 5' }, ctx)).unknownValue).toBe(9);
    expect((await solve(store, { equation: '? * חי = 36' }, ctx)).unknownValue).toBe(2);
  });

  it('skips a method under which a division is not exact', async () => {
    const result = await check(store, { claim: 'חי / 2 = 8' }, ctx);
    expect(result.correct).toBe(false);
    expect(result.methodsTried).toBeGreaterThan(10);
  });

  it('never rounds and never divides by the unknown', async () => {
    await expect(check(store, { claim: 'משה / 2 = 172' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(solve(store, { equation: '(? / 2) * 2 = 5' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(solve(store, { equation: '690 / ? = 2' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(solve(store, { equation: '? * ? = 4' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
  });
});
