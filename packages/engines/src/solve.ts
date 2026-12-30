import { InputError, type IndexStore } from '@parperaos/core';
import type { Solve } from './types';
import { parseSide, splitEquation } from './equation';
import { divide, evaluate, leaves, linear, subtract, toNumber } from './expression';
import { applyEnglishAll, checkLimit, checkWithin, loadEnglishFor, type Ctx } from './shared';
import { matchesWithin, nearNotes, nearestMatches } from './near';

export interface SolveInput {
  equation: string;
  limit?: number;
  within?: number;
  english?: boolean;
}

export async function solve(store: IndexStore, input: SolveInput, ctx: Ctx): Promise<Solve> {
  void ctx;
  const limit = checkLimit(input.limit);
  const within = checkWithin(input.within);
  const [leftExpr, rightExpr] = splitEquation(input.equation, 'bad_claim');
  const left = parseSide(leftExpr, true, 'bad_claim');
  const right = parseSide(rightExpr, true, 'bad_claim');

  const unknowns = [...leaves(left), ...leaves(right)].filter((t) => t.unknown).length;
  if (unknowns === 0) {
    throw new InputError('bad_claim', 'The equation has no question mark.', 'Mark the unknown with ?, for example משה + ? = תורה.');
  }
  if (unknowns > 1) {
    throw new InputError('bad_claim', 'The equation has more than one question mark.', 'Send an equation with exactly one ?.');
  }

  const l = linear(left, 'standard', 'bad_claim');
  const r = linear(right, 'standard', 'bad_claim');
  const denominator = subtract(l.a, r.a);
  if (denominator.n === BigInt(0)) {
    throw new InputError('bad_claim', 'The question mark cancels out of the equation.', 'Send an equation where the ? appears with a factor on one side only.');
  }
  const value = toNumber(divide(subtract(r.b, l.b), denominator), 'bad_claim');
  if (!Number.isInteger(value)) {
    throw new InputError('bad_claim', `The unknown works out to ${value}, which is not a whole number.`, 'The factor does not divide evenly; change the numbers so the unknown comes out whole.');
  }
  if (value <= 0) {
    throw new InputError('bad_claim', `The unknown works out to ${value}, which is not a positive number.`, 'Gematria values are positive; check the sides of the equation.');
  }
  if (value > 1000000) {
    throw new InputError('bad_claim', `The unknown works out to ${value}, which is above 1000000.`, 'Send an equation whose unknown is between 1 and 1000000.');
  }

  evaluate(left, 'standard', 'bad_claim', value);
  evaluate(right, 'standard', 'bad_claim', value);

  const matches = await matchesWithin(store, 'standard', value, within, { limit });
  const nearest = matches.length === 0 ? await nearestMatches(store, 'standard', value, { limit }) : [];
  const all = [...matches, ...nearest];
  const english = await loadEnglishFor(store, all.map((m) => m.source), input.english);
  applyEnglishAll(all, english);
  const notes: string[] = [];
  if (matches.length === 0) notes.push(`No phrase in Tanach has the value ${value}.`);
  notes.push(...nearNotes(value, matches, nearest));

  return {
    equation: input.equation,
    unknownValue: value,
    matches,
    ...(nearest.length > 0 ? { nearest } : {}),
    notes,
  };
}
