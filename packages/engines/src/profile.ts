import { hebrewNumeral, jdnToCivil, roshHashanahJdn } from '@parperaos/core';
import type { NumberProfile } from './types';

/** The Hebrew year a number is read as: 5787 itself, or 787 (תשפ״ז), which leaves the 5000 out. */
function yearOf(value: number): NumberProfile['year'] {
  const hebrew = value >= 100 && value <= 999 ? value + 5000 : value;
  if (hebrew < 5000 || hebrew > 6000) return undefined;
  const from = Number(jdnToCivil(roshHashanahJdn(hebrew)).slice(0, 4));
  return { hebrew, civil: `${from}-${from + 1}` };
}

function factorPairs(value: number): [number, number][] {
  const pairs: [number, number][] = [];
  for (let small = 2; small * small <= value; small++) {
    if (value % small === 0) pairs.push([small, value / small]);
  }
  return pairs;
}

/** What a number is apart from its matches. The answer's rarity says how common it is. */
export function numberProfile(value: number): NumberProfile {
  const year = yearOf(value);
  return { hebrew: hebrewNumeral(value), ...(year ? { year } : {}), factors: factorPairs(value) };
}
