import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { check } from './check';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('check', () => {
  it('calls a true claim correct in standard gematria', async () => {
    const result = await check(store, { claim: 'משיח = נחש' }, ctx);
    expect(result.correct).toBe(true);
    expect(result.difference).toBe(0);
    expect(result.sides.map((s) => s.value)).toEqual([358, 358]);
    expect(result.worksWith.map((w) => w.method)).toContain('standard');
    expect(result.methodsTried).toBe(1);
  });

  it('adds and subtracts terms, and multiplies by a factor', async () => {
    const added = await check(store, { claim: 'משה + 1 = 346' }, ctx);
    expect(added.correct).toBe(true);
    expect(added.sides[0].terms.map((t) => t.factor)).toEqual([1, 1]);
    const multiplied = await check(store, { claim: '2 * אב = 6' }, ctx);
    expect(multiplied.correct).toBe(true);
    expect(multiplied.sides[0].value).toBe(6);
    const subtracted = await check(store, { claim: 'תורה - משה = 266' }, ctx);
    expect(subtracted.correct).toBe(true);
  });

  it('never calls a claim that fails in standard gematria correct, and lists what works', async () => {
    const result = await check(store, { claim: 'אב = 4' }, ctx);
    expect(result.correct).toBe(false);
    expect(result.difference).toBe(1);
    expect(result.worksWith.length).toBeGreaterThan(0);
    expect(result.worksWith.some((w) => w.method === 'kolel' || w.method === 'im_hakolel')).toBe(true);
    expect(result.worksWith.some((w) => w.method === 'im_hateivos')).toBe(true);
    expect(result.worksWith.some((w) => w.method === 'im_haosiyos')).toBe(false);
    expect(result.methodsTried).toBe(14);
    expect(result.verdict.toLowerCase()).toContain('the more methods one tries, the less a match means');
    expect(result.verdict).toContain('not correct in standard gematria');
  });

  it('mentions the im hakolel allowance when the sides are off by exactly one', async () => {
    const result = await check(store, { claim: 'משה = 346' }, ctx);
    expect(result.correct).toBe(false);
    expect(result.difference).toBe(1);
    expect(result.worksWith.some((w) => w.en.includes('Im hakolel') || w.method === 'kolel')).toBe(true);
  });

  it('counts the letters when the gap is the number of letters', async () => {
    const result = await check(store, { claim: 'אב = 5' }, ctx);
    expect(result.correct).toBe(false);
    expect(result.worksWith.some((w) => w.method === 'im_haosiyos')).toBe(true);
  });

  it('reports a gap equal to the number of words as im hateivos, and both when both are true', async () => {
    const byWords = await check(store, { claim: 'אב גד = 12' }, ctx);
    expect(byWords.worksWith.some((w) => w.method === 'im_hateivos')).toBe(true);
    expect(byWords.worksWith.some((w) => w.method === 'im_haosiyos')).toBe(false);
    const byLetters = await check(store, { claim: 'אב גד = 14' }, ctx);
    expect(byLetters.worksWith.some((w) => w.method === 'im_haosiyos')).toBe(true);
    expect(byLetters.worksWith.some((w) => w.method === 'im_hateivos')).toBe(false);
    const both = await check(store, { claim: 'א = 2' }, ctx);
    expect(both.worksWith.some((w) => w.method === 'im_haosiyos')).toBe(true);
    expect(both.worksWith.some((w) => w.method === 'im_hateivos')).toBe(true);
  });

  it('keeps the spaces inside a phrase on one side', async () => {
    const result = await check(store, { claim: 'בראשית ברא = 1116' }, ctx);
    expect(result.correct).toBe(true);
    expect(result.sides[0].terms).toEqual([{ text: 'בראשית ברא', value: 1116, factor: 1 }]);
  });

  it('reports a wrong claim with no method', async () => {
    const result = await check(store, { claim: 'משה = 100000' }, ctx);
    expect(result.correct).toBe(false);
    expect(result.worksWith).toEqual([]);
    expect(result.methodsTried).toBe(13);
    expect(result.verdict).toContain('not correct under any');
    expect(result.verdict.toLowerCase()).toContain('the more methods one tries, the less a match means');
  });

  it('rejects a bad claim', async () => {
    await expect(check(store, { claim: 'משה 345' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(check(store, { claim: 'משה = 345 = תורה' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(check(store, { claim: 'משה = ?' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
    await expect(check(store, { claim: '2x * משה = 6' }, ctx)).rejects.toMatchObject({ code: 'bad_claim' });
  });
});
