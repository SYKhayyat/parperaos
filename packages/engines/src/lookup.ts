import {
  BOOKS,
  InputError,
  METHODS,
  PARSHIYOS,
  parseQuery,
  valueOf,
  type IndexStore,
  type LookupFilter,
} from '@parperaos/core';
import type { Lookup, Match } from './types';
import {
  checkLimit,
  checkMethodId,
  entryMatch,
  methodRowMatch,
  rarityOf,
  type Ctx,
} from './shared';

export interface LookupInput {
  q: string;
  book?: string;
  section?: 'torah' | 'neviim' | 'ksuvim';
  parsha?: string;
  words?: number;
  method?: string;
  limit?: number;
}

const SECTIONS = ['torah', 'neviim', 'ksuvim'];

function checkFilters(input: LookupInput): { book?: string; section?: 'torah' | 'neviim' | 'ksuvim'; parsha?: string; words?: number } {
  const out: { book?: string; section?: 'torah' | 'neviim' | 'ksuvim'; parsha?: string; words?: number } = {};
  if (input.book !== undefined) {
    if (!BOOKS.some((b) => b.slug === input.book)) {
      throw new InputError('bad_parameter', `There is no book called ${input.book}.`, 'Use the English name or the corpus slug, for example genesis or Genesis.');
    }
    out.book = input.book;
  }
  if (input.section !== undefined) {
    if (!SECTIONS.includes(input.section)) {
      throw new InputError('bad_parameter', `There is no section called ${input.section}.`, 'Use section=torah, neviim or ksuvim.');
    }
    out.section = input.section;
  }
  if (input.parsha !== undefined) {
    if (!PARSHIYOS.some((p) => p.slug === input.parsha)) {
      throw new InputError('bad_parameter', `There is no parsha called ${input.parsha}.`, 'Use the parsha slug, for example bereshit.');
    }
    out.parsha = input.parsha;
  }
  if (input.words !== undefined) {
    if (!Number.isInteger(input.words) || input.words < 1 || input.words > 5) {
      throw new InputError('bad_parameter', 'words must be a whole number from 1 to 5.', 'Send words=1, 2, 3, 4 or 5.');
    }
    out.words = input.words;
  }
  return out;
}

export async function lookup(store: IndexStore, input: LookupInput, ctx: Ctx): Promise<Lookup> {
  void ctx;
  const parsed = parseQuery(input.q);
  const method = input.method === undefined ? 'standard' : checkMethodId(input.method);
  const limit = checkLimit(input.limit);
  const filters = checkFilters(input);

  let value: number;
  let text: string | null;
  let matches: Match[];
  let appearsInTanach: Match | null = null;
  const notes: string[] = [];

  if (parsed.kind === 'number') {
    text = null;
    value = parsed.value;
  } else {
    text = parsed.text;
    value = valueOf(parsed.text, method);
  }

  if (method === 'standard') {
    const filter: LookupFilter = { ...filters, limit };
    const rows = await store.lookup(value, filter);
    matches = rows.map(entryMatch);
  } else {
    const hasFilter =
      filters.book !== undefined || filters.section !== undefined || filters.parsha !== undefined || filters.words !== undefined;
    const rows = await store.lookupMethod(method, value, hasFilter ? 100 : limit);
    let filtered = rows;
    if (filters.book !== undefined) filtered = filtered.filter((r) => r.book === filters.book);
    if (filters.section !== undefined) {
      const slugs = new Set(BOOKS.filter((b) => b.section === filters.section).map((b) => b.slug));
      filtered = filtered.filter((r) => slugs.has(r.book));
    }
    if (filters.words !== undefined) filtered = filtered.filter((r) => r.words === filters.words);
    if (filters.parsha !== undefined) {
      const keep: typeof filtered = [];
      for (const row of filtered) {
        const verse = await store.verse(row.book, row.chapter, row.verse);
        if (verse && verse.parsha === filters.parsha) keep.push(row);
      }
      filtered = keep;
    }
    matches = filtered.slice(0, limit).map(methodRowMatch);
    notes.push(`These matches use the ${METHODS[method].en} method, not standard gematria.`);
  }

  if (parsed.kind === 'text') {
    const found = await store.findText(parsed.text);
    appearsInTanach = found ? entryMatch(found) : null;
  }

  if (matches.length === 0) {
    notes.push(`No phrase in Tanach has the value ${value}${text ? ` (${text})` : ''}.`);
  }
  if (matches.some((m) => m.reading === 'kri')) {
    notes.push('Matches marked kri give the read tradition; the written text is ksiv.');
  }

  const applied: Record<string, string | number> = { method, limit };
  if (filters.book !== undefined) applied.book = filters.book;
  if (filters.section !== undefined) applied.section = filters.section;
  if (filters.parsha !== undefined) applied.parsha = filters.parsha;
  if (filters.words !== undefined) applied.words = filters.words;

  return {
    query: input.q,
    kind: parsed.kind,
    text,
    value,
    method,
    count: matches.length,
    matches,
    rarity: await rarityOf(store, value),
    appearsInTanach,
    filters: applied,
    notes,
  };
}
