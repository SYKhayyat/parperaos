import {
  formatRef,
  punctuationTokens,
  rankOnPage,
  sequences,
  tokenize,
  valueOf,
  type Candidate,
  type IndexStore,
  type VerseRow,
} from '@parperaos/core';
import type { PageMatch } from './types';
import { refKey, type EnglishBatch, type EnglishRef } from './shared';

export interface PageSeq {
  text: string;
  value: number;
  words: number;
  isUnit: boolean;
  where: string;
  order: number;
  source?: EnglishRef;
  english?: string;
}

export async function dafTextSource(store: IndexStore): Promise<string> {
  const meta = await store.meta();
  return meta.daf_text_source ?? meta.daf_source ?? 'Girsa Bavli';
}

export function verseWhere(book: string, chapter: number, verse: number): string {
  return formatRef(book, chapter, verse).en;
}

export function candidatesFromSeqs(seqs: PageSeq[]): Candidate[] {
  return seqs.map((s) => ({
    text: s.text,
    kind: 'sequence',
    words: s.words,
    isUnit: s.isUnit,
    occurrences: 1,
    isRepeat: false,
    order: s.order,
  }));
}

export function pickOnPage(seqs: PageSeq[], limit: number, onlyUnits: boolean, minWords = 1): PageMatch[] {
  const filtered = seqs.filter((s) => (!onlyUnits || s.isUnit) && s.words >= minWords);
  const rankedTexts = rankOnPage(candidatesFromSeqs(filtered)).map((c) => c.text);
  const byText = new Map<string, PageSeq>();
  for (const s of filtered) if (!byText.has(s.text)) byText.set(s.text, s);
  const out: PageMatch[] = [];
  const seen = new Set<string>();
  for (const text of rankedTexts) {
    if (seen.has(text)) continue;
    seen.add(text);
    const s = byText.get(text)!;
    const match: PageMatch = { text: s.text, value: s.value, words: s.words, isUnit: s.isUnit, where: s.where };
    if (s.english !== undefined) match.english = s.english;
    out.push(match);
    if (out.length >= limit) break;
  }
  return out;
}

export function pageValueMatches(seqs: PageSeq[], value: number, limit: number, minWords = 1): PageMatch[] {
  const matching = seqs.filter((s) => s.value === value && s.words >= minWords);
  return pickOnPage(matching, limit, false);
}

export function unitsByValue(seqs: PageSeq[], minWords = 2): Map<number, PageMatch> {
  const map = new Map<number, PageSeq>();
  for (const s of seqs) {
    if (s.words < minWords || !s.isUnit) continue;
    const existing = map.get(s.value);
    if (!existing) {
      map.set(s.value, s);
    } else if (s.words > existing.words || (s.words === existing.words && s.order < existing.order)) {
      map.set(s.value, s);
    }
  }
  const out = new Map<number, PageMatch>();
  for (const [value, s] of map) {
    const match: PageMatch = { text: s.text, value, words: s.words, isUnit: s.isUnit, where: s.where };
    if (s.english !== undefined) match.english = s.english;
    out.set(value, match);
  }
  return out;
}

export function dafPageSeqs(rows: { ref: string; tractate: string; daf: number; amud: 'a' | 'b' | null; text: string; approximate: boolean }[], en: string, daf: number): PageSeq[] {
  const seqs: PageSeq[] = [];
  let order = 0;
  for (const row of rows) {
    const where = `${en} ${daf}${row.amud ?? ''}`;
    const tokens = punctuationTokens(row.text);
    for (const seq of sequences(tokens, 5)) {
      seqs.push({
        text: seq.text,
        value: valueOf(seq.text, 'standard'),
        words: seq.words,
        isUnit: seq.isUnit,
        where,
        order: order++,
      });
    }
  }
  return seqs;
}

export function parshaPageSeqs(rows: VerseRow[]): PageSeq[] {
  const seqs: PageSeq[] = [];
  let order = 0;
  for (const row of rows) {
    const where = verseWhere(row.book, row.chapter, row.verse);
    const tokens = tokenize(row.textMarked);
    for (const seq of sequences(tokens, 5)) {
      seqs.push({
        text: seq.text,
        value: valueOf(seq.text, 'standard'),
        words: seq.words,
        isUnit: seq.isUnit,
        where,
        order: order++,
      });
    }
  }
  const byWhere = new Map(rows.map((row) => [verseWhere(row.book, row.chapter, row.verse), row]));
  for (const seq of seqs) {
    const row = byWhere.get(seq.where)!;
    seq.source = { book: row.book, chapter: row.chapter, verse: row.verse };
  }
  return seqs;
}

export async function parshaSeqsForSlugs(store: IndexStore, slugs: string[]): Promise<PageSeq[]> {
  const rows: VerseRow[] = [];
  for (const slug of slugs) {
    const part = await store.versesInParsha(slug);
    rows.push(...part);
  }
  return parshaPageSeqs(rows);
}

export async function buildBridges(store: IndexStore, dafInfos: PageSeq[], parshaSeqs: PageSeq[]): Promise<{ value: number; onDaf: PageMatch; inParsha: PageMatch }[]> {
  const dafMap = unitsByValue(dafInfos, 2);
  const parshaMap = unitsByValue(parshaSeqs, 2);
  const shared: number[] = [];
  for (const value of dafMap.keys()) if (parshaMap.has(value)) shared.push(value);
  if (shared.length === 0) return [];
  const answers = await store.valueStatsMany(shared);
  const stats = new Map<number, number>();
  shared.forEach((value, i) => stats.set(value, answers[i].distinctTexts));
  shared.sort((a, b) => {
    const sa = stats.get(a)!;
    const sb = stats.get(b)!;
    if (sa !== sb) return sa - sb;
    return a - b;
  });
  return shared.slice(0, 10).map((value) => ({
    value,
    onDaf: dafMap.get(value)!,
    inParsha: parshaMap.get(value)!,
  }));
}

export function addSeqRefs(batch: EnglishBatch, seqs: PageSeq[]): void {
  for (const seq of seqs) if (seq.source) batch.add(seq.source);
}

export function applySeqEnglish(seqs: PageSeq[], english: Map<string, string>): void {
  for (const seq of seqs) {
    if (!seq.source) continue;
    const text = english.get(refKey(seq.source));
    if (text !== undefined) seq.english = text;
  }
}
