import type { IndexStore, LookupFilter, MethodId } from '@parperaos/core';
import type { Match } from './types';
import { entryMatch, methodRowMatch } from './shared';

async function exact(store: IndexStore, method: MethodId, value: number, f: LookupFilter): Promise<Match[]> {
  return method === 'standard'
    ? (await store.lookup(value, f)).map(entryMatch)
    : (await store.lookupMethod(method, value, f)).map(methodRowMatch);
}

/** One page of the matches of several values, listed one value after the other. */
async function inOrder(
  store: IndexStore,
  method: MethodId,
  values: number[],
  f: LookupFilter,
): Promise<{ matches: Match[]; counts: number[] }> {
  const { limit, offset = 0, ...where } = f;
  const counts = await store.countByValue(method, values, where);
  const pages: Promise<Match[]>[] = [];
  let start = 0;
  values.forEach((value, i) => {
    const from = Math.max(offset - start, 0);
    const to = Math.min(offset + limit - start, counts[i]);
    if (to > from) pages.push(exact(store, method, value, { ...where, limit: to - from, offset: from }));
    start += counts[i];
  });
  return { matches: (await Promise.all(pages)).flat(), counts };
}

async function labelled(
  store: IndexStore,
  method: MethodId,
  asked: number,
  values: number[],
  f: LookupFilter,
): Promise<Match[]> {
  return (await inOrder(store, method, values, f)).matches.map((match) => ({ ...match, difference: match.value - asked }));
}

/** One page of matches, with how many there are in all and how many of those are exact. */
export interface Found {
  matches: Match[];
  total: number;
  exact: number;
}

/** Exact matches first, then those 1 away, 2 away and so on; the lower value first at each distance. */
export async function matchesWithin(
  store: IndexStore,
  method: MethodId,
  value: number,
  within: number,
  f: LookupFilter,
): Promise<Found> {
  const values = [value];
  for (let distance = 1; distance <= within; distance++) {
    if (value - distance > 0) values.push(value - distance);
    values.push(value + distance);
  }
  const { matches, counts } = await inOrder(store, method, values, f);
  return {
    matches: within === 0 ? matches : matches.map((match) => ({ ...match, difference: match.value - value })),
    total: counts.reduce((sum, n) => sum + n, 0),
    exact: counts[0],
  };
}

/** The matches of the closest value that has any, or of both when two are equally close. */
export async function nearestMatches(
  store: IndexStore,
  method: MethodId,
  value: number,
  f: LookupFilter,
): Promise<Match[]> {
  const values = await store.nearestValues(method, value, f);
  if (values.length === 0) return [];
  const closest = Math.min(...values.map((v) => Math.abs(v - value)));
  return labelled(store, method, value, values.filter((v) => Math.abs(v - value) === closest), { ...f, offset: 0 });
}

/** What to say about an answer that goes beyond the exact value, or has nothing at it. */
export function nearNotes(value: number, { matches, total, exact }: Found, nearest: Match[], offset: number): string[] {
  const notes: string[] = [];
  if (matches.length === 0 && total > 0) notes.push(`offset ${offset} is past the last of the ${total} matches.`);
  if (matches.some((m) => m.difference !== undefined && m.difference !== 0)) {
    if (exact === 0) notes.push(`No phrase has exactly ${value}.`);
    notes.push(`Near matches follow the exact ones; each shows its difference from ${value}.`);
  }
  if (nearest.length > 0) {
    const values = [...new Set(nearest.map((m) => m.value))].join(' and ');
    notes.push(`The closest value${values.includes(' ') ? 's' : ''} with matches: ${values}, listed under nearest.`);
  }
  return notes;
}
