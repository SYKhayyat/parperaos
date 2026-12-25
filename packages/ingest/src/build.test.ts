import { describe, expect, it } from 'vitest';
import { MAX_METHOD_ROWS, buildMethodRows } from './build';
import type { EntryRow } from './entries';

function row(text: string, order: number): EntryRow {
  return {
    order,
    text,
    kind: 'sequence',
    words: text.split(' ').length,
    book: 'genesis',
    chapter: 1,
    verse: 1,
    wordStart: 1,
    isUnit: true,
    reading: 'ksiv',
    value: 0,
    rank: 1,
    occurrences: 1,
    isRepeat: false,
  };
}

describe('buildMethodRows', () => {
  const letters = 'אבגדהוזחטיכלמנסעפצקרשת';
  const rows: EntryRow[] = [];
  let order = 0;
  for (let i = 0; i < letters.length; i++) {
    for (const second of letters.slice(0, 4)) rows.push(row(letters[i] + second, order++));
  }

  it('raises the method row limit so values keep their 40 phrases', () => {
    expect(MAX_METHOD_ROWS).toBeGreaterThanOrEqual(2_000_000);
  });

  it('never returns more rows than the limit and cuts whole ranks', () => {
    const all = buildMethodRows(rows, 10_000_000);
    expect(all.length).toBeGreaterThan(20);
    const rankOne = all.filter((r) => r.rank === 1).length;
    expect(rankOne).toBeGreaterThan(0);
    const cut = buildMethodRows(rows, rankOne);
    expect(cut).toHaveLength(rankOne);
    expect(cut.every((r) => r.rank === 1)).toBe(true);
    const below = buildMethodRows(rows, rankOne - 1);
    expect(below.length).toBeLessThanOrEqual(rankOne - 1);
  });
});
