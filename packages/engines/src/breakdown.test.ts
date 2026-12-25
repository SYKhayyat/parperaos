import { describe, expect, it } from 'vitest';
import { InputError } from '@parperaos/core';
import { memoryStore } from './testing';
import { breakdown } from './breakdown';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('breakdown', () => {
  it('gives the standard values that are checked by hand', () => {
    const values: Record<string, number> = {
      בראשית: 913,
      תורה: 611,
      משה: 345,
      משיח: 358,
      נחש: 358,
      ישראל: 541,
      אחד: 13,
      אהבה: 13,
    };
    return Promise.all(
      Object.entries(values).map(async ([text, value]) => {
        const result = await breakdown(store, { q: text }, ctx);
        expect(result.standard.total).toBe(value);
      }),
    );
  });

  it('keeps finals equal to regulars in standard, and lifts them in gadol', async () => {
    const regular = await breakdown(store, { q: 'מלכ' }, ctx);
    const final = await breakdown(store, { q: 'מלך' }, ctx);
    expect(final.standard.total).toBe(regular.standard.total);
    const gadol = final.methods.find((m) => m.id === 'gadol')!;
    expect(gadol.value).toBe(regular.standard.total + 480);
  });

  it('lists every method and the letter by letter arithmetic', async () => {
    const result = await breakdown(store, { q: 'אב' }, ctx);
    expect(result.letterCount).toBe(2);
    expect(result.wordCount).toBe(1);
    expect(result.standard.letters).toEqual([
      { letter: 'א', value: 1 },
      { letter: 'ב', value: 2 },
    ]);
    expect(result.standard.words).toEqual([{ word: 'אב', value: 3 }]);
    const ids = result.methods.map((m) => m.id);
    expect(ids).toEqual([
      'standard',
      'gadol',
      'katan',
      'siduri',
      'kolel',
      'im_haosiyos',
      'milui',
      'atbash',
      'albam',
      'boneh',
      'perati',
    ]);
    expect(result.methods.find((m) => m.id === 'boneh')!.value).toBe(4);
  });

  it('computes atbash ששך as ב+ב+ל = 34', async () => {
    const result = await breakdown(store, { q: 'ששך' }, ctx);
    expect(result.methods.find((m) => m.id === 'atbash')!.value).toBe(34);
  });

  it('folds final letters for siduri and counts letters for im haosiyos', async () => {
    const result = await breakdown(store, { q: 'תורה' }, ctx);
    expect(result.methods.find((m) => m.id === 'im_haosiyos')!.value).toBe(611 + 4);
    const siduri = result.methods.find((m) => m.id === 'siduri')!.value;
    expect(siduri).toBe(22 + 6 + 20 + 5);
  });

  it('says in the milui description that הי and וו have other spellings', async () => {
    const result = await breakdown(store, { q: 'ה' }, ctx);
    expect(result.methods.find((m) => m.id === 'milui')!.describe).toContain('הי');
    expect(result.methods.find((m) => m.id === 'milui')!.describe).toContain('וו');
  });

  it('rejects a number and Latin letters with a hint', async () => {
    await expect(breakdown(store, { q: '345' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    try {
      await breakdown(store, { q: 'Torah' }, ctx);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(InputError);
      expect((error as InputError).hint).toContain('משה');
    }
  });
});
