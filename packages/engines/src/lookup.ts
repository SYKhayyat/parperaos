import { InputError, METHODS, valueOf, type IndexStore, type LookupFilter } from '@parperaos/core';
import type { Lookup, Match } from './types';
import {
  EnglishBatch,
  applyEnglish,
  applyEnglishAll,
  checkLimit,
  checkWithin,
  checkMethodId,
  entryMatch,
  rarityOf,
  resolveBook,
  resolveParsha,
  type Ctx,
} from './shared';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';
import { matchesWithin, nearNotes, nearestMatches } from './near';

export interface LookupInput {
  q: string;
  book?: string;
  section?: 'torah' | 'neviim' | 'ksuvim';
  parsha?: string;
  words?: number;
  method?: string;
  limit?: number;
  within?: number;
  english?: boolean;
}

const SECTIONS = ['torah', 'neviim', 'ksuvim'];

function checkFilters(input: LookupInput): { book?: string; section?: 'torah' | 'neviim' | 'ksuvim'; parsha?: string; words?: number } {
  const out: { book?: string; section?: 'torah' | 'neviim' | 'ksuvim'; parsha?: string; words?: number } = {};
  if (input.book !== undefined) {
    out.book = resolveBook(input.book).slug;
  }
  if (input.section !== undefined) {
    if (!SECTIONS.includes(input.section)) {
      throw new InputError('bad_parameter', `There is no section called ${input.section}.`, 'Use section=torah, neviim or ksuvim.');
    }
    out.section = input.section;
  }
  if (input.parsha !== undefined) {
    out.parsha = resolveParsha(input.parsha).slug;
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
  const { parsed, assumed } = readQuery(input.q);
  const read = assumedList([assumed]);
  const method = input.method === undefined ? 'standard' : checkMethodId(input.method);
  const limit = checkLimit(input.limit);
  const filters = checkFilters(input);
  const within = checkWithin(input.within);

  let value: number;
  let text: string | null;
  let appearsInTanach: Match | null = null;
  let rarity: Lookup['rarity'] = null;
  const notes: string[] = read.map(assumedNote);

  if (parsed.kind === 'number') {
    text = null;
    value = parsed.value;
  } else {
    text = parsed.text;
    value = valueOf(parsed.text, method);
  }

  const filter: LookupFilter = { ...filters, limit };
  const matches = await matchesWithin(store, method, value, within, filter);
  const nearest = matches.length === 0 ? await nearestMatches(store, method, value, filter) : [];
  if (method === 'standard') {
    rarity = await rarityOf(store, value);
  } else {
    notes.push(`These matches use the ${METHODS[method].en} method, not standard gematria.`);
    notes.push('Only the first 40 phrases for each value are indexed for this method, so there may be more.');
  }

  if (parsed.kind === 'text') {
    const found = await store.findText(parsed.text);
    appearsInTanach = found ? entryMatch(found) : null;
  }

  const englishBatch = new EnglishBatch(input.english);
  for (const match of [...matches, ...nearest]) englishBatch.add(match.source);
  if (appearsInTanach) englishBatch.add(appearsInTanach.source);
  const english = await englishBatch.load(store);
  applyEnglishAll([...matches, ...nearest], english);
  if (appearsInTanach) applyEnglish(appearsInTanach, english);

  if (matches.length === 0) {
    notes.push(`No phrase in Tanach has the value ${value}${text ? ` (${text})` : ''}.`);
  }
  notes.push(...nearNotes(value, matches, nearest));
  if ([...matches, ...nearest].some((m) => m.reading === 'kri')) {
    notes.push('Matches marked kri give the read tradition; the written text is ksiv.');
  }

  const applied: Record<string, string | number> = { method, limit };
  if (filters.book !== undefined) applied.book = filters.book;
  if (filters.section !== undefined) applied.section = filters.section;
  if (filters.parsha !== undefined) applied.parsha = filters.parsha;
  if (filters.words !== undefined) applied.words = filters.words;

  if (within > 0) applied.within = within;

  return {
    query: input.q,
    kind: parsed.kind,
    text,
    value,
    method,
    count: matches.length,
    matches,
    rarity,
    appearsInTanach,
    filters: applied,
    ...(nearest.length > 0 ? { nearest } : {}),
    notes,
    ...assumedField(read),
  };
}
