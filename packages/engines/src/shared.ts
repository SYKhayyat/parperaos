import { InputError, METHODS, formatRef, plainText, type Entry, type IndexStore, type MethodId, type ValueStats } from '@parperaos/core';
import type { Match, Rarity } from './types';

export interface Ctx {
  now: Date;
}

/** Two Hebrew texts are the same word or phrase, ignoring nikud, quotes and final letters. */
export function sameText(a: string, b: string): boolean {
  return plainText(a) === plainText(b);
}

/** Drops matches whose text is one of the words asked about: a word never equals itself. */
export function dropSelfMatches<T extends { text: string }>(matches: T[], words: readonly string[]): T[] {
  const excluded = new Set(words.map(plainText));
  return matches.filter((match) => !excluded.has(plainText(match.text)));
}

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;
export const MAX_WITHIN = 10;

export function thousands(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function rarityFromStats(stats: ValueStats): Rarity {
  const { distinctTexts, allDistinctTexts } = stats;
  const percent = allDistinctTexts > 0 ? (distinctTexts / allDistinctTexts) * 100 : 0;
  let label: Rarity['label'];
  let tail: string;
  if (percent < 0.005) {
    label = 'very rare';
    tail = 'so a match is very rare.';
  } else if (percent < 0.02) {
    label = 'rare';
    tail = 'so a match is rare.';
  } else if (percent < 0.1) {
    label = 'uncommon';
    tail = 'so a match is uncommon.';
  } else {
    label = 'common';
    tail = 'so a match is easy to find.';
  }
  const note = `${thousands(distinctTexts)} of ${thousands(allDistinctTexts)} different phrases in Tanach have this value, ${tail}`;
  return { distinctTexts, percent: Number(percent.toFixed(6)), label, note };
}

export async function rarityOf(store: IndexStore, value: number): Promise<Rarity> {
  const stats = await store.valueStats(value);
  return rarityFromStats(stats);
}

export function sourceOf(book: string, chapter: number, verse: number): Match['source'] {
  const ref = formatRef(book, chapter, verse);
  return { book, chapter, verse, en: ref.en, he: ref.he };
}

export function entryMatch(entry: Entry): Match {
  const match: Match = {
    text: entry.text,
    value: entry.value,
    kind: entry.kind,
    words: entry.words,
    occurrences: entry.occurrences,
    source: sourceOf(entry.book, entry.chapter, entry.verse),
    isUnit: entry.isUnit,
  };
  if (entry.reading === 'kri') match.reading = 'kri';
  return match;
}

export function methodRowMatch(row: {
  text: string;
  value: number;
  kind: 'verse' | 'sequence';
  words: number;
  book: string;
  chapter: number;
  verse: number;
  occurrences: number;
  isUnit: boolean;
}): Match {
  return {
    text: row.text,
    value: row.value,
    kind: row.kind,
    words: row.words,
    occurrences: row.occurrences,
    source: sourceOf(row.book, row.chapter, row.verse),
    isUnit: row.isUnit,
  };
}

export function checkMethodId(method: string): MethodId {
  if (!Object.prototype.hasOwnProperty.call(METHODS, method)) {
    const allowed = Object.keys(METHODS).join(', ');
    throw new InputError('unknown_method', `There is no method called ${method}.`, `Use one of: ${allowed}.`);
  }
  return method as MethodId;
}

export function checkLimit(limit: number | undefined, fallback = DEFAULT_LIMIT): number {
  const value = limit === undefined ? fallback : limit;
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) {
    throw new InputError('bad_parameter', `limit must be a whole number from 1 to ${MAX_LIMIT}.`, `Send limit between 1 and ${MAX_LIMIT}.`);
  }
  return value;
}

export function checkOffset(offset: number | undefined): number {
  const value = offset ?? 0;
  if (!Number.isInteger(value) || value < 0) {
    throw new InputError('bad_parameter', 'offset must be a whole number of at least 0.', 'Send offset=0 for the first page.');
  }
  return value;
}

export function checkWithin(within: number | undefined): number {
  if (within === undefined) return 0;
  if (!Number.isInteger(within) || within < 0 || within > MAX_WITHIN) {
    throw new InputError('bad_parameter', `within must be a whole number from 0 to ${MAX_WITHIN}.`, `Send within between 0 and ${MAX_WITHIN}.`);
  }
  return within;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function checkDate(date: string): string {
  const m = DATE_RE.exec(date);
  if (!m) throw new InputError('bad_date', `The date ${date} is not a civil date.`, 'Send the date as YYYY-MM-DD, for example 2026-12-24.');
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) {
    throw new InputError('bad_date', `The date ${date} does not exist.`, 'Send the date as YYYY-MM-DD, for example 2026-12-24.');
  }
  return date;
}

export function checkTimezone(tz: string | undefined): string {
  const zone = tz ?? 'America/New_York';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(0);
  } catch {
    throw new InputError('bad_parameter', `The timezone ${zone} is not known.`, 'Send an IANA timezone such as America/New_York or Asia/Jerusalem.');
  }
  return zone;
}

export function civilDateAt(now: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export interface EnglishRef {
  book: string;
  chapter: number;
  verse: number;
}

export function refKey(ref: EnglishRef): string {
  return `${ref.book}:${ref.chapter}:${ref.verse}`;
}

export class EnglishBatch {
  private readonly refs = new Map<string, EnglishRef>();

  constructor(private readonly enabled = true) {}

  add(ref: EnglishRef): void {
    const key = refKey(ref);
    if (!this.refs.has(key)) this.refs.set(key, { book: ref.book, chapter: ref.chapter, verse: ref.verse });
  }

  async load(store: IndexStore): Promise<Map<string, string>> {
    const list = [...this.refs.values()];
    const map = new Map<string, string>();
    if (!this.enabled || list.length === 0) return map;
    let texts: (string | null)[];
    try {
      texts = await store.english(list);
    } catch {
      return map;
    }
    list.forEach((ref, i) => {
      const text = texts[i];
      if (typeof text === 'string' && text !== '') map.set(refKey(ref), text);
    });
    return map;
  }
}

type WithSource = { source: { book: string; chapter: number; verse: number }; english?: string };

export function applyEnglish<T extends WithSource>(item: T, english: Map<string, string>): T {
  const text = english.get(refKey(item.source));
  if (text !== undefined) item.english = text;
  return item;
}

export function applyEnglishAll<T extends WithSource>(items: T[], english: Map<string, string>): void {
  for (const item of items) applyEnglish(item, english);
}

export async function loadEnglishFor(store: IndexStore, refs: EnglishRef[], enabled?: boolean): Promise<Map<string, string>> {
  const batch = new EnglishBatch(enabled);
  for (const ref of refs) batch.add(ref);
  return batch.load(store);
}
