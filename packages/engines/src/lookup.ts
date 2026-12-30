import { InputError, METHODS, valueOf, type IndexStore, type LookupFilter, type MethodId } from '@parperaos/core';
import type { Assumed, ExpressionReport, Lookup, Match } from './types';
import { evaluate, leaves, parseArithmetic } from './expression';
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
import { assumedField, assumedList, assumedNote, englishReader, readQuery } from './assumed';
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

function workOut(q: string, method: MethodId): { expression: ExpressionReport; assumed: Assumed[] } | null {
  const { english, assumed } = englishReader();
  const node = parseArithmetic(q, { code: 'bad_expression', allowUnknown: false, lookup: true, english });
  if (node === null) return null;
  const terms = leaves(node).map((leaf) => ({
    text: leaf.text ?? String(leaf.number),
    value: leaf.number ?? valueOf(leaf.text!, method),
  }));
  const result = evaluate(node, method, 'bad_expression');
  if (result < 1 || result > 1_000_000) {
    throw new InputError('number_out_of_range', `The expression works out to ${result}, outside 1 to 1000000.`, 'Gematria values are positive; change the expression so it comes out from 1 to 1000000.');
  }
  return { expression: { text: q.trim(), terms, result }, assumed };
}

export async function lookup(store: IndexStore, input: LookupInput, ctx: Ctx): Promise<Lookup> {
  void ctx;
  const method = input.method === undefined ? 'standard' : checkMethodId(input.method);
  const worked = workOut(input.q, method);
  const expression = worked?.expression;
  const reading = worked ? null : readQuery(input.q);
  const parsed = reading?.parsed ?? { kind: 'number' as const, value: worked!.expression.result };
  const assumed = worked?.assumed ?? assumedList([reading?.assumed]);
  const limit = checkLimit(input.limit);
  const filters = checkFilters(input);
  const within = checkWithin(input.within);

  let value: number;
  let text: string | null;
  let appearsInTanach: Match | null = null;
  let rarity: Lookup['rarity'] = null;
  const notes: string[] = assumed.map(assumedNote);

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
    ...(expression ? { expression } : {}),
    ...assumedField(assumed),
  };
}
