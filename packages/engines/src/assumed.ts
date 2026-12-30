import { normalize, parseQuery, spell, valueOf, InputError, type Query } from '@parperaos/core';
import type { Assumed } from './types';

export interface Reading {
  parsed: Query;
  assumed?: Assumed;
}

const MAX_ENGLISH_CHARS = 400;

function isEnglish(raw: string): boolean {
  return /[A-Za-z]/.test(raw) && !/[0-9]/.test(raw) && normalize(raw) === '';
}

export function readEnglish(raw: string): Assumed | null {
  const typed = raw.trim();
  if (!isEnglish(typed)) return null;
  if (typed.length > MAX_ENGLISH_CHARS) {
    throw new InputError('too_long', 'The text is too long.', 'Send at most 100 Hebrew letters.');
  }
  const { from, options } = spell(typed);
  if (options.length === 0) return null;
  const [used, ...others] = options;
  return {
    typed,
    used,
    value: valueOf(used, 'standard'),
    from,
    others: others.map((hebrew) => ({ hebrew, value: valueOf(hebrew, 'standard') })),
  };
}

// Like parseQuery, but English spellings are read as their first Hebrew option.
export function readQuery(raw: string): Reading {
  const assumed = readEnglish(raw);
  if (!assumed) return { parsed: parseQuery(raw) };
  return { parsed: parseQuery(assumed.used), assumed };
}

export function assumedNote(a: Assumed): string {
  const guess = a.from === 'transliteration' ? ' It is a guess by transliteration: check it.' : '';
  return `Read "${a.typed}" as ${a.used} (${a.value}).${guess}`;
}

export function assumedList(items: (Assumed | undefined)[]): Assumed[] {
  return items.filter((a): a is Assumed => a !== undefined);
}

export function assumedField(items: Assumed[]): { assumed?: Assumed[] } {
  return items.length > 0 ? { assumed: items } : {};
}
