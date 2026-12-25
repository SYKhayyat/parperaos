import { sequences, tropRanker, valueOf, type Candidate, type Token } from '@parperaos/core';
import type { TanachVerse } from './tanach';

export interface PlaceRow {
  order: number;
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  book: string;
  chapter: number;
  verse: number;
  wordStart: number;
  isUnit: boolean;
  reading: 'ksiv' | 'kri';
}

export interface EntryRow extends PlaceRow {
  value: number;
  rank: number;
  occurrences: number;
  isRepeat: boolean;
}

const MAX_WORDS = 5;
const PLAIN_MAX_WORDS = 3;

interface Places {
  places: PlaceRow[];
  ksivTextsOfVerse: Set<string>;
}

function sequenceText(tokens: Token[], start: number, len: number): string {
  const parts: string[] = [];
  for (let i = start; i < start + len; i++) parts.push(tokens[i].text);
  return parts.join(' ');
}

function addPlaces(
  out: Places,
  nextOrder: () => number,
  verse: TanachVerse,
  tokens: Token[],
  reading: 'ksiv' | 'kri',
  kriPositions: number[],
): void {
  const n = tokens.length;
  const kriSet = new Set(kriPositions);
  const touchesKri = (start: number, len: number): boolean => {
    if (reading === 'ksiv') return true;
    for (let i = start; i < start + len; i++) if (kriSet.has(i)) return true;
    return false;
  };
  const skipTexts = reading === 'kri' ? out.ksivTextsOfVerse : null;
  const push = (text: string, kind: 'verse' | 'sequence', words: number, wordStart: number, isUnit: boolean) => {
    if (skipTexts && skipTexts.has(text)) return;
    if (reading === 'ksiv') out.ksivTextsOfVerse.add(text);
    out.places.push({
      order: nextOrder(),
      text,
      kind,
      words,
      book: verse.book,
      chapter: verse.chapter,
      verse: verse.verse,
      wordStart,
      isUnit,
      reading,
    });
  };

  if (touchesKri(0, n)) push(sequenceText(tokens, 0, n), 'verse', n, 1, true);
  for (const seq of sequences(tokens, MAX_WORDS)) {
    if (seq.start === 0 && seq.words === n) continue;
    if (seq.words > PLAIN_MAX_WORDS && !seq.isUnit) continue;
    if (!touchesKri(seq.start, seq.words)) continue;
    push(seq.text, 'sequence', seq.words, seq.start + 1, seq.isUnit);
  }
}

export function collectPlaces(verses: TanachVerse[]): PlaceRow[] {
  const out: Places = { places: [], ksivTextsOfVerse: new Set() };
  let order = 0;
  const nextOrder = () => order++;
  for (const verse of verses) {
    out.ksivTextsOfVerse = new Set();
    addPlaces(out, nextOrder, verse, verse.tokens, 'ksiv', []);
    if (verse.kriTokens) addPlaces(out, nextOrder, verse, verse.kriTokens, 'kri', verse.kriPositions);
  }
  return out.places;
}

interface Group {
  text: string;
  value: number;
  rows: EntryRow[];
}

export function buildEntryRows(places: PlaceRow[]): { rows: EntryRow[]; distinctTexts: number } {
  const groups = new Map<string, Group>();
  for (const place of places) {
    let group = groups.get(place.text);
    if (!group) {
      group = { text: place.text, value: valueOf(place.text, 'standard'), rows: [] };
      groups.set(place.text, group);
    }
    group.rows.push({
      ...place,
      value: group.value,
      rank: 0,
      occurrences: 0,
      isRepeat: group.rows.length > 0,
    });
  }

  const byValue = new Map<number, Group[]>();
  for (const group of groups.values()) {
    const count = group.rows.length;
    let anyUnit = false;
    for (const row of group.rows) if (row.isUnit) anyUnit = true;
    for (let i = 0; i < group.rows.length; i++) {
      group.rows[i].occurrences = count;
      if (i === 0) group.rows[i].isUnit = anyUnit;
    }
    const list = byValue.get(group.value);
    if (list) list.push(group);
    else byValue.set(group.value, [group]);
  }

  const rows: EntryRow[] = [];
  const values = [...byValue.keys()].sort((a, b) => a - b);
  for (const value of values) {
    const groupsOfValue = byValue.get(value)!;
    const byOrder = new Map<number, EntryRow>();
    const candidates: Candidate[] = [];
    for (const group of groupsOfValue) {
      for (const row of group.rows) {
        byOrder.set(row.order, row);
        candidates.push({
          text: row.text,
          kind: row.kind,
          words: row.words,
          isUnit: row.isUnit,
          occurrences: row.occurrences,
          isRepeat: row.isRepeat,
          order: row.order,
        });
      }
    }
    const ranked = tropRanker(candidates);
    for (let i = 0; i < ranked.length; i++) {
      const row = byOrder.get(ranked[i].order)!;
      row.rank = i + 1;
      rows.push(row);
    }
  }
  return { rows, distinctTexts: groups.size };
}
