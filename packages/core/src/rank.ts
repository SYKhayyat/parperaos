export interface Candidate {
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  isUnit: boolean;
  occurrences: number;
  isRepeat: boolean;
  order: number;
}

export type Ranker = (candidates: Candidate[]) => Candidate[];

function byTie(a: Candidate, b: Candidate): number {
  if (a.occurrences !== b.occurrences) return b.occurrences - a.occurrences;
  if (a.order !== b.order) return a.order - b.order;
  return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
}

function interleave(buckets: Candidate[][]): Candidate[] {
  const out: Candidate[] = [];
  let moved = true;
  let i = 0;
  while (moved) {
    moved = false;
    for (const bucket of buckets) {
      if (i < bucket.length) {
        out.push(bucket[i]);
        moved = true;
      }
    }
    i++;
  }
  return out;
}

function groupByLength(items: Candidate[], preferred: number[]): Candidate[][] {
  const map = new Map<number, Candidate[]>();
  for (const item of items) {
    const list = map.get(item.words);
    if (list) list.push(item);
    else map.set(item.words, [item]);
  }
  for (const list of map.values()) list.sort(byTie);
  const keys: number[] = [];
  for (const k of preferred) if (map.has(k)) keys.push(k);
  const extra = [...map.keys()].filter((k) => !preferred.includes(k)).sort((a, b) => b - a);
  keys.push(...extra);
  return keys.map((k) => map.get(k)!);
}

export const tropRanker: Ranker = (candidates) => {
  const verses = candidates.filter((c) => c.kind === 'verse' && !c.isRepeat).sort(byTie);
  const firstVerses = verses.slice(0, 5);
  const restVerses = verses.slice(5);

  const sequences = candidates.filter((c) => c.kind === 'sequence' && !c.isRepeat);
  const unitBuckets = groupByLength(sequences.filter((c) => c.isUnit), [5, 4, 3, 2, 1]);
  const nonUnitBuckets = groupByLength(sequences.filter((c) => !c.isUnit), [3, 2]);

  const repeats = candidates.filter((c) => c.isRepeat).sort(byTie);

  return [
    ...firstVerses,
    ...interleave(unitBuckets),
    ...interleave(nonUnitBuckets),
    ...restVerses,
    ...repeats,
  ];
};

export function rankOnPage(candidates: Candidate[]): Candidate[] {
  return [...candidates].sort((a, b) => {
    if (a.isUnit !== b.isUnit) return a.isUnit ? -1 : 1;
    if (a.words !== b.words) return b.words - a.words;
    if (a.order !== b.order) return a.order - b.order;
    return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
  });
}
