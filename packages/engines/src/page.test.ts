import { describe, expect, it } from 'vitest';
import type { IndexStore } from '@parperaos/core';
import { memoryStore } from './testing';
import { buildBridges, type PageSeq } from './page';

function seq(text: string, value: number, order: number): PageSeq {
  return { text, value, words: 2, isUnit: true, where: 'where', order };
}

describe('buildBridges', () => {
  it('asks valueStatsMany once for all shared values, not valueStats per value', async () => {
    const base = memoryStore();
    let batched: number[] | null = null;
    let single = 0;
    const synthetic: IndexStore = {
      ...base,
      async valueStats() {
        single++;
        throw new Error('valueStats should not be called one value at a time');
      },
      async valueStatsMany(values: number[]) {
        batched = values;
        return values.map((value) => ({
          value,
          distinctTexts: value === 50 ? 1 : 2,
          totalRows: 0,
          allDistinctTexts: 100,
        }));
      },
    };
    const dafSeqs = [seq('א ב', 10, 0), seq('ג ד', 50, 1), seq('ה ו', 20, 2)];
    const parshaSeqs = [seq('ז ח', 10, 0), seq('ט י', 50, 1), seq('כ ל', 20, 2)];
    const bridges = await buildBridges(synthetic, dafSeqs, parshaSeqs);
    expect(single).toBe(0);
    expect(batched).toEqual([50, 10, 20]);
    expect(bridges.map((b) => b.value)).toEqual([50, 10, 20]);
  });
});
