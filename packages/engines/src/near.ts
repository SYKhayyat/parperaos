import type { IndexStore, LookupFilter, MethodId } from '@parperaos/core';
import type { Match } from './types';
import { entryMatch, methodRowMatch } from './shared';

async function exact(store: IndexStore, method: MethodId, value: number, f: LookupFilter): Promise<Match[]> {
  return method === 'standard'
    ? (await store.lookup(value, f)).map(entryMatch)
    : (await store.lookupMethod(method, value, f)).map(methodRowMatch);
}

// Concatenates the values in the order given, which keeps paging deterministic.
async function labelled(
  store: IndexStore,
  method: MethodId,
  asked: number,
  values: number[],
  f: LookupFilter,
): Promise<Match[]> {
  const found = await Promise.all(values.map((value) => exact(store, method, value, f)));
  return found
    .flat()
    .slice(0, f.limit)
    .map((match) => ({ ...match, difference: match.value - asked }));
}

/** Exact matches first, then those 1 away, 2 away and so on; the lower value first at each distance. */
export async function matchesWithin(
  store: IndexStore,
  method: MethodId,
  value: number,
  within: number,
  f: LookupFilter,
): Promise<Match[]> {
  if (within === 0) return exact(store, method, value, f);
  const values = [value];
  for (let distance = 1; distance <= within; distance++) {
    if (value - distance > 0) values.push(value - distance);
    values.push(value + distance);
  }
  return labelled(store, method, value, values, f);
}

/** The matches of the closest value that has any, or of both when two are equally close. */
export async function nearestMatches(
  store: IndexStore,
  method: MethodId,
  value: number,
  f: LookupFilter,
): Promise<Match[]> {
  const values = await store.nearestValues(method, value, f);
  const closest = Math.min(...values.map((v) => Math.abs(v - value)));
  return labelled(store, method, value, values.filter((v) => Math.abs(v - value) === closest), f);
}

/** What to say about an answer that goes beyond the exact value, or has nothing at it. */
export function nearNotes(value: number, matches: Match[], nearest: Match[]): string[] {
  const notes: string[] = [];
  if (matches.some((m) => m.difference !== undefined && m.difference !== 0)) {
    if (!matches.some((m) => m.difference === 0)) notes.push(`No phrase has exactly ${value}.`);
    notes.push(`Near matches follow the exact ones; each shows its difference from ${value}.`);
  }
  if (nearest.length > 0) {
    const values = [...new Set(nearest.map((m) => m.value))].join(' and ');
    notes.push(`The closest value${values.includes(' ') ? 's' : ''} with matches: ${values}, listed under nearest.`);
  }
  return notes;
}
