import { describe, expect, it } from 'vitest';
import { rankOnPage, tropRanker, type Candidate } from './rank';

function c(partial: Partial<Candidate> & { text: string }): Candidate {
  return {
    kind: 'sequence', words: 1, isUnit: true, occurrences: 1, isRepeat: false, order: 0,
    ...partial,
  };
}

describe('tropRanker', () => {
  it('puts up to five verses first, then units in turns 5-4-3-2-1', () => {
    const candidates: Candidate[] = [
      c({ text: 'v3', kind: 'verse', words: 4, order: 30 }),
      c({ text: 'v1', kind: 'verse', words: 4, order: 10 }),
      c({ text: 'v2', kind: 'verse', words: 4, order: 20 }),
      c({ text: 'v4', kind: 'verse', words: 4, order: 40 }),
      c({ text: 'v5', kind: 'verse', words: 4, order: 50 }),
      c({ text: 'v6', kind: 'verse', words: 4, order: 60 }),
      c({ text: 'u1', words: 1, order: 1 }),
      c({ text: 'u2', words: 2, order: 2 }),
      c({ text: 'u3', words: 3, order: 3 }),
      c({ text: 'u4', words: 4, order: 4 }),
      c({ text: 'u5', words: 5, order: 5 }),
      c({ text: 'n2', words: 2, isUnit: false, order: 6 }),
      c({ text: 'n3', words: 3, isUnit: false, order: 7 }),
      c({ text: 'r1', isRepeat: true, order: 8 }),
    ];
    const ranked = tropRanker(candidates).map((x) => x.text);
    expect(ranked.slice(0, 5)).toEqual(['v1', 'v2', 'v3', 'v4', 'v5']);
    expect(ranked.slice(5, 10)).toEqual(['u5', 'u4', 'u3', 'u2', 'u1']);
    expect(ranked.slice(10, 12)).toEqual(['n3', 'n2']);
    expect(ranked[12]).toBe('v6');
    expect(ranked[13]).toBe('r1');
  });

  it('orders by occurrences then Tanach order inside a group', () => {
    const ranked = tropRanker([
      c({ text: 'b', words: 2, order: 20, occurrences: 1 }),
      c({ text: 'a', words: 2, order: 10, occurrences: 1 }),
      c({ text: 'many', words: 2, order: 30, occurrences: 3 }),
    ]);
    expect(ranked.map((x) => x.text)).toEqual(['many', 'a', 'b']);
  });

  it('never drops or duplicates a candidate and is deterministic', () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let round = 0; round < 50; round++) {
      const n = Math.floor(rand() * 40);
      const arr: Candidate[] = [];
      for (let i = 0; i < n; i++) {
        arr.push(c({
          text: `t${i}`,
          kind: rand() < 0.3 ? 'verse' : 'sequence',
          words: 1 + Math.floor(rand() * 5),
          isUnit: rand() < 0.6,
          occurrences: 1 + Math.floor(rand() * 5),
          isRepeat: rand() < 0.15,
          order: Math.floor(rand() * 1000),
        }));
      }
      const first = tropRanker(arr).map((x) => x.text);
      const second = tropRanker(arr).map((x) => x.text);
      expect(second).toEqual(first);
      expect(first.length).toBe(arr.length);
      expect(new Set(first).size).toBe(arr.length);
      expect([...first].sort()).toEqual(arr.map((x) => x.text).sort());
    }
  });
});

describe('rankOnPage', () => {
  it('puts units first, longer first, then order', () => {
    const ranked = rankOnPage([
      c({ text: 'b', isUnit: false, words: 3, order: 1 }),
      c({ text: 'a', isUnit: true, words: 2, order: 2 }),
      c({ text: 'c', isUnit: true, words: 3, order: 3 }),
      c({ text: 'd', isUnit: true, words: 3, order: 1 }),
    ]);
    expect(ranked.map((x) => x.text)).toEqual(['d', 'c', 'a', 'b']);
  });
});
