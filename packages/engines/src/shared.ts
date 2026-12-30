import { BOOKS, InputError, METHODS, PARSHIYOS, formatRef, normalize, type Entry, type IndexStore, type MethodId, type ValueStats } from '@parperaos/core';
import type { Match, Rarity } from './types';

export interface Ctx {
  now: Date;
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

export function checkWithin(within: number | undefined): number {
  if (within === undefined) return 0;
  if (!Number.isInteger(within) || within < 0 || within > MAX_WITHIN) {
    throw new InputError('bad_parameter', `within must be a whole number from 0 to ${MAX_WITHIN}.`, `Send within between 0 and ${MAX_WITHIN}.`);
  }
  return within;
}

function foldName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u05F3\u05F4'"`׳״.\-_\s]/g, '')
    .trim();
}

export function resolveBook(input: string): { slug: string; en: string } {
  const raw = input.trim();
  const lower = raw.toLowerCase();
  const folded = foldName(raw);
  const book = BOOKS.find(
    (b) =>
      b.slug === raw ||
      b.slug === lower ||
      b.en.toLowerCase() === lower ||
      foldName(b.en) === folded ||
      foldName(b.he) === folded ||
      b.aliases.some((a) => a.toLowerCase() === lower || foldName(a) === folded),
  );
  if (!book) {
    throw new InputError('bad_reference', `There is no book called ${input}.`, 'Send a book name, alias or slug, for example genesis, Genesis or Bereshit.');
  }
  return { slug: book.slug, en: book.en };
}

const PARSHA_ALIASES: Record<string, string[]> = {
  bereshit: ['bereishit', 'bereshis', 'bereishis', 'beraishit'],
  noach: ['noah'],
  'lech-lecha': ['lech lecha', 'lech lechah'],
  vayera: ['vayeira', 'vayaira'],
  'chayei-sara': ['chayei sara', 'chaye sara', 'chaye sarah', 'chayei sarah'],
  toldot: ['toldos'],
  vayetzei: ['vayetze', 'vayaitzei'],
  vayishlach: ['vayishlah'],
  vayeshev: ['vayaishev'],
  miketz: ['mikeitz'],
  shemot: ['shemos', 'shemoth'],
  vaera: ["va'eira"],
  beshalach: ['beshalah'],
  yitro: ['yisro', 'yithro'],
  terumah: ['trumah'],
  tetzaveh: ['titzaveh'],
  'ki-tisa': ['ki tissa'],
  vayakhel: ['vayakheil'],
  pekudei: ['pkudei'],
  tzav: ['tsav'],
  shmini: ['shemini'],
  tazria: ['tazriah'],
  metzora: ['metzorah'],
  'achrei-mot': ['acharei mot', 'achrei mos', 'acharei mos'],
  bechukotai: ['bechukosai', 'bchukosai'],
  nasso: ['naso'],
  behaalotcha: ["beha'alotcha", 'behaaloscha', "beha'aloscha"],
  shlach: ['shelach'],
  korach: ['korah'],
  chukat: ['chukas', 'hukat'],
  pinchas: ['pinhas'],
  matot: ['mattot', 'matos'],
  masei: ['masey'],
  devarim: ['dvarim'],
  vaetchanan: ["va'eschanan"],
  eikev: ['ekev', 'aikev'],
  reeh: ["re'eh"],
  'ki-teitzei': ['ki seitzei', 'ki tetzei', 'ki taitzei'],
  'ki-tavo': ['ki savo'],
  vayeilech: ['vayelech'],
  haazinu: ["ha'azinu"],
  'vzot-haberachah': ['vzos habracha', 'vzot habracha', "v'zot haberachah", 'vzot haberachah'],
};

export function resolveParsha(input: string): { slug: string; en: string; he: string } {
  const raw = input.trim();
  const folded = foldName(raw);
  const parsha = PARSHIYOS.find(
    (p) =>
      p.slug === raw.toLowerCase() ||
      foldName(p.slug) === folded ||
      foldName(p.en) === folded ||
      foldName(p.he) === folded ||
      foldName(normalize(raw)) === foldName(p.he) ||
      (PARSHA_ALIASES[p.slug] ?? []).some((a) => foldName(a) === folded),
  );
  if (!parsha) {
    throw new InputError('bad_parameter', `There is no parsha called ${input}.`, 'Send a parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית.');
  }
  return { slug: parsha.slug, en: parsha.en, he: parsha.he };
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
