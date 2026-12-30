import { describe, expect, it } from 'vitest';
import { InputError, valueOf } from '@parperaos/core';
import { combine, type CombineInput } from './combine';
import { formatExpr, searchValues, type Expr } from './combineSearch';
import { memoryStore } from './testing';

const store = memoryStore();
const ctx = { now: new Date('2026-12-29T12:00:00Z') };
const run = (input: CombineInput) => combine(store, input, ctx);

function compute(arithmetic: string): number {
  expect(arithmetic).toMatch(/^[\d+\-*/() ]+$/);
  return Function(`return ${arithmetic}`)() as number;
}

describe('searchValues', () => {
  it('finds every value of two names with one operation', () => {
    const { found, cut } = searchValues([12, 4], true);
    expect([...found.keys()].sort((a, b) => a - b)).toEqual([3, 8, 16, 48]);
    expect(cut).toBe(false);
  });

  it('drops zero, negatives and fractions', () => {
    expect([...searchValues([5, 5], true).found.keys()].sort((a, b) => a - b)).toEqual([1, 10, 25]);
    expect([...searchValues([5, 3], true).found.keys()].sort((a, b) => a - b)).toEqual([2, 8, 15]);
  });

  it('keeps the simplest expression for a value', () => {
    const reached = searchValues([2, 2], true).found.get(4)!;
    expect(formatExpr(reached.expr, String)).toBe('0 + 1');
    expect(reached.mulDiv).toBe(0);
  });

  it('uses fewer names only when allowed', () => {
    expect(searchValues([10, 3], true).found.has(10)).toBe(false);
    expect(searchValues([10, 3], false).found.get(10)!.used).toBe(1);
  });

  it('writes expressions that evaluate to their value', () => {
    const values = [7, 3, 2, 5];
    for (const [value, reached] of searchValues(values, true).found) {
      expect(compute(formatExpr(reached.expr, (i) => String(values[i])))).toBe(value);
    }
  });

  it('parenthesizes only where precedence needs it', () => {
    const leaf = (name: number): Expr => ({ name });
    const sum: Expr = { op: '+', left: leaf(1), right: leaf(2) };
    expect(formatExpr({ op: '-', left: leaf(0), right: sum }, String)).toBe('0 - (1 + 2)');
    expect(formatExpr({ op: '+', left: leaf(0), right: sum }, String)).toBe('0 + 1 + 2');
    expect(formatExpr({ op: '*', left: sum, right: leaf(0) }, String)).toBe('(1 + 2) * 0');
  });

  it('says when the work limit cut it off', () => {
    expect(searchValues([2, 3, 5, 7], true, 3).cut).toBe(true);
  });

  it('stays inside the work limit for six names', () => {
    expect(searchValues([345, 256, 290, 208, 182, 611], true).cut).toBe(false);
  });
});

describe('combine', () => {
  it('matches a whole pasuk by adding names', async () => {
    const out = await run({ names: ['בראשית ברא אלהים', 'את השמים ואת הארץ'], parsha: 'bereshit' });
    const first = out.results[0];
    expect(first.expression).toBe('בראשית ברא אלהים + את השמים ואת הארץ');
    expect(first.value).toBe(valueOf('בראשית ברא אלהים את השמים ואת הארץ', 'standard'));
    expect(first.kind).toBe('verse');
    expect(first.source.en).toBe('Genesis 1:1');
    expect(first.english).toBeTruthy();
    expect(out.place).toEqual({ kind: 'parsha', en: 'Bereshit' });
    expect(out.cut).toBe(false);
    expect(out.notes[0]).toContain('almost any');
  });

  it('combines in the parsha of a week and says which one that was', async () => {
    const names = ['בראשית ברא אלהים', 'את השמים ואת הארץ'];
    const out = await combine(store, { names, parsha: 'this week' }, { now: new Date('2026-10-07T12:00:00Z') });
    expect(out.place).toEqual({ kind: 'parsha', en: 'Bereshit' });
    expect(out.results[0].source.en).toBe('Genesis 1:1');
    expect(out.notes).toContain("This week's parsha is Bereshit, read on Shabbos 2026-10-10.");
  });

  it('gives results whose arithmetic equals the text value, simplest first', async () => {
    const out = await run({ names: ['משה', 'אהרן', 'מרים'], book: 'genesis', useAll: false, limit: 30 });
    expect(out.results.length).toBeGreaterThan(0);
    expect(out.totalFound).toBeGreaterThanOrEqual(out.results.length);
    let last = 0;
    for (const r of out.results) {
      expect(compute(r.arithmetic)).toBe(r.value);
      expect(valueOf(r.text, 'standard')).toBe(r.value);
      expect(r.pasuk).toContain(r.text);
      expect(r.source.book).toBe('genesis');
      const heavy = (r.arithmetic.match(/[*/]/g) ?? []).length;
      expect(heavy).toBeGreaterThanOrEqual(last);
      last = heavy;
    }
    expect(new Set(out.results.map((r) => r.value)).size).toBe(out.results.length);
  });

  it('keeps to one chapter and to the limit', async () => {
    const out = await run({ names: ['אל', 'אל'], book: 'Genesis', chapter: 1, limit: 1, useAll: false });
    expect(out.results).toHaveLength(1);
    expect(out.results[0].source.chapter).toBe(1);
    expect(out.place).toEqual({ kind: 'chapter', en: 'Genesis 1' });
  });

  it('says when nothing matches', async () => {
    const out = await run({ names: ['א', 'א'], book: 'psalms', chapter: 23 });
    expect(out.results).toEqual([]);
    expect(out.notes[1]).toContain('use_all=false');
  });

  it('reads English spellings and says which Hebrew it used', async () => {
    const got = await run({ names: ['Moshe', 'אהרן'], parsha: 'bereshit' });
    const hebrew = await run({ names: ['משה', 'אהרן'], parsha: 'bereshit' });
    expect(got.names).toEqual(hebrew.names);
    expect(got.results).toEqual(hebrew.results);
    expect(got.assumed).toHaveLength(1);
    expect(got.assumed?.[0]).toMatchObject({ typed: 'Moshe', used: 'משה', value: 345 });
    expect(got.notes[0]).toContain('Read "Moshe" as משה');
    expect(got.notes.slice(1)).toEqual(hebrew.notes);
    expect('assumed' in hebrew).toBe(false);
  });

  it.each<[CombineInput, string]>([
    [{ names: ['משה'], parsha: 'bereshit' }, 'bad_parameter'],
    [{ names: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז'], parsha: 'bereshit' }, 'bad_parameter'],
    [{ names: ['משה', '345'], parsha: 'bereshit' }, 'not_hebrew'],
    [{ names: ['משה', 'אהרן'] }, 'bad_parameter'],
    [{ names: ['משה', 'אהרן'], parsha: 'bereshit', book: 'genesis' }, 'bad_parameter'],
    [{ names: ['משה', 'אהרן'], parsha: 'bereshit', chapter: 1 }, 'bad_parameter'],
    [{ names: ['משה', 'אהרן'], book: 'genesis', chapter: 0 }, 'bad_parameter'],
    [{ names: ['משה', 'אהרן'], book: 'genesis', chapter: 99 }, 'bad_reference'],
    [{ names: ['משה', 'אהרן'], parsha: 'bereshit', limit: 0 }, 'bad_parameter'],
  ])('refuses %o', async (input, code) => {
    const error = await run(input).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InputError);
    expect((error as InputError).code).toBe(code);
  });
});
