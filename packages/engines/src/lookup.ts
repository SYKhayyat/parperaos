import { InputError, METHODS, parseQuery, valueOf, type IndexStore, type LookupFilter, type MethodId } from '@parperaos/core';
import type { ExpressionReport, Lookup, Match } from './types';
import { evaluate, leaves, parseArithmetic } from './expression';
import {
  EnglishBatch,
  applyEnglish,
  applyEnglishAll,
  checkLimit,
  checkMethodId,
  entryMatch,
  methodRowMatch,
  rarityOf,
  resolveBook,
  resolveParsha,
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

function workOut(q: string, method: MethodId): ExpressionReport | null {
  const node = parseArithmetic(q, { code: 'bad_expression', allowUnknown: false, lookup: true });
  if (node === null) return null;
  const terms = leaves(node).map((leaf) => ({
    text: leaf.text ?? String(leaf.number),
    value: leaf.number ?? valueOf(leaf.text!, method),
  }));
  const result = evaluate(node, method, 'bad_expression');
  if (result < 1 || result > 1_000_000) {
    throw new InputError('number_out_of_range', `The expression works out to ${result}, outside 1 to 1000000.`, 'Gematria values are positive; change the expression so it comes out from 1 to 1000000.');
  }
  return { text: q.trim(), terms, result };
}

export async function lookup(store: IndexStore, input: LookupInput, ctx: Ctx): Promise<Lookup> {
  void ctx;
  const method = input.method === undefined ? 'standard' : checkMethodId(input.method);
  const expression = workOut(input.q, method);
  const parsed = expression ? ({ kind: 'number', value: expression.result } as const) : parseQuery(input.q);
  const limit = checkLimit(input.limit);
  const filters = checkFilters(input);

  let value: number;
  let text: string | null;
  let matches: Match[];
  let appearsInTanach: Match | null = null;
  let rarity: Lookup['rarity'] = null;
  const notes: string[] = [];

  if (parsed.kind === 'number') {
    text = null;
    value = parsed.value;
  } else {
    text = parsed.text;
    value = valueOf(parsed.text, method);
  }

  const filter: LookupFilter = { ...filters, limit };
  if (method === 'standard') {
    const rows = await store.lookup(value, filter);
    matches = rows.map(entryMatch);
    rarity = await rarityOf(store, value);
  } else {
    const rows = await store.lookupMethod(method, value, filter);
    matches = rows.map(methodRowMatch);
    notes.push(`These matches use the ${METHODS[method].en} method, not standard gematria.`);
    notes.push('Only the first 40 phrases for each value are indexed for this method, so there may be more.');
  }

  if (parsed.kind === 'text') {
    const found = await store.findText(parsed.text);
    appearsInTanach = found ? entryMatch(found) : null;
  }

  const englishBatch = new EnglishBatch();
  for (const match of matches) englishBatch.add(match.source);
  if (appearsInTanach) englishBatch.add(appearsInTanach.source);
  const english = await englishBatch.load(store);
  applyEnglishAll(matches, english);
  if (appearsInTanach) applyEnglish(appearsInTanach, english);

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
    rarity,
    appearsInTanach,
    filters: applied,
    notes,
    ...(expression ? { expression } : {}),
  };
}
