import { InputError, METHODS, valueOf, type IndexStore, type LookupFilter, type MethodId } from '@parperaos/core';
import type { Assumed, ExpressionReport, Lookup, Match } from './types';
import { evaluate, leaves, parseArithmetic } from './expression';
import {
  EnglishBatch,
  applyEnglish,
  applyEnglishAll,
  checkLimit,
  checkOffset,
  checkWithin,
  checkMethodId,
  entryMatch,
  rarityOf,
  type Ctx,
} from './shared';
import { assumedField, assumedList, assumedNote, englishReader, readQuery } from './assumed';
import { placeFilter, readPlace, type PlaceInput } from './place';
import { numberProfile } from './profile';
import { matchesWithin, nearNotes, nearestMatches } from './near';

export interface LookupInput extends Omit<PlaceInput, 'chapter'> {
  q: string;
  words?: number;
  method?: string;
  limit?: number;
  offset?: number;
  within?: number;
  english?: boolean;
}

function checkWords(words: number | undefined): number | undefined {
  if (words !== undefined && (!Number.isInteger(words) || words < 1 || words > 5)) {
    throw new InputError('bad_parameter', 'words must be a whole number from 1 to 5.', 'Send words=1, 2, 3, 4 or 5.');
  }
  return words;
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
  const method = input.method === undefined ? 'standard' : checkMethodId(input.method);
  const worked = workOut(input.q, method);
  const expression = worked?.expression;
  const reading = worked ? null : readQuery(input.q);
  const parsed = reading?.parsed ?? { kind: 'number' as const, value: worked!.expression.result };
  const assumed = worked?.assumed ?? assumedList([reading?.assumed]);
  const limit = checkLimit(input.limit);
  const offset = checkOffset(input.offset);
  const { book, section, parsha } = readPlace({ book: input.book, section: input.section, parsha: input.parsha, il: input.il }, ctx);
  const words = checkWords(input.words);
  const within = checkWithin(input.within);

  let value: number;
  let text: string | null;
  let appearsInTanach: Match | null = null;
  let rarity: Lookup['rarity'] = null;
  const notes: string[] = assumed.map(assumedNote);
  if (parsha?.note) notes.push(parsha.note);

  if (parsed.kind === 'number') {
    text = null;
    value = parsed.value;
  } else {
    text = parsed.text;
    value = valueOf(parsed.text, method);
  }

  const filter: LookupFilter = {
    ...placeFilter({ book, section, parsha }),
    words,
    limit,
    offset,
    ...(parsed.kind === 'text' ? { excludeText: parsed.text } : {}),
  };
  const found = await matchesWithin(store, method, value, within, filter);
  const { matches, total } = found;
  const nearest = total === 0 ? await nearestMatches(store, method, value, filter) : [];
  if (method === 'standard') {
    rarity = await rarityOf(store, value);
  } else {
    notes.push(`These matches use the ${METHODS[method].en} method, not standard gematria.`);
    notes.push('Only the first 40 phrases for each value are indexed for this method, so there may be more.');
  }

  if (parsed.kind === 'text') {
    const entry = await store.findText(parsed.text);
    appearsInTanach = entry ? entryMatch(entry) : null;
  }

  const englishBatch = new EnglishBatch(input.english);
  for (const match of [...matches, ...nearest]) englishBatch.add(match.source);
  if (appearsInTanach) englishBatch.add(appearsInTanach.source);
  const english = await englishBatch.load(store);
  applyEnglishAll([...matches, ...nearest], english);
  if (appearsInTanach) applyEnglish(appearsInTanach, english);

  if (total === 0) {
    const narrowed = book || section || parsha || words !== undefined;
    notes.push(`No phrase in ${narrowed ? 'the part of Tanach searched' : 'Tanach'} has the value ${value}${text ? ` (${text})` : ''}.`);
  }
  notes.push(...nearNotes(value, found, nearest, offset));
  if ([...matches, ...nearest].some((m) => m.reading === 'kri')) {
    notes.push('Matches marked kri give the read tradition; the written text is ksiv.');
  }

  const applied: Record<string, string | number> = { method, limit };
  if (book) applied.book = book.slug;
  if (section) applied.section = section;
  if (parsha) applied.parsha = parsha.slugs.join('-');
  if (words !== undefined) applied.words = words;
  if (within > 0) applied.within = within;

  return {
    query: input.q,
    kind: parsed.kind,
    text,
    value,
    number: numberProfile(value),
    method,
    count: matches.length,
    total,
    limit,
    offset,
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
