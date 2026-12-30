import { InputError, valueOf, type MethodId } from '@parperaos/core';
import { parseArithmetic, parseSingle, type Node, type ParseOptions } from './expression';

export interface Term {
  text: string | null;
  number: number | null;
  unknown: boolean;
  factor: number;
}

export function splitEquation(claim: string, code: string): [string, string] {
  const parts = claim.split('=');
  if (parts.length !== 2 || parts[0].trim() === '' || parts[1].trim() === '') {
    throw new InputError(code, 'The claim must have two sides joined by one equals sign.', 'Send it like משה = 345 or אברהם + 1 = 249.');
  }
  return [parts[0].trim(), parts[1].trim()];
}

export function parseSide(side: string, allowUnknown: boolean, code: string, english?: ParseOptions['english']): Node {
  const options: ParseOptions = { code, allowUnknown, lookup: false, english };
  return parseArithmetic(side, options) ?? parseSingle(side, options);
}

/** The words and numbers of a side in order; "2 * word" is one term with factor 2. */
export function termsOf(node: Node): Term[] {
  if (node.kind === 'leaf') return [{ text: node.text, number: node.number, unknown: node.unknown, factor: 1 }];
  if (node.kind === 'negate') return termsOf(node.node);
  const { op, left, right } = node;
  if (op === '*' && left.kind === 'leaf' && left.number !== null && left.number >= 1 && right.kind === 'leaf') {
    return [{ text: right.text, number: right.number, unknown: right.unknown, factor: left.number }];
  }
  return [...termsOf(left), ...termsOf(right)];
}

export function unitValue(term: Term, method: MethodId): number {
  if (term.unknown) throw new Error('unknown term has no value');
  return term.number ?? valueOf(term.text!, method);
}

export function sideLetters(terms: Term[]): number {
  let n = 0;
  for (const term of terms) {
    if (term.text !== null) n += term.factor * term.text.replace(/ /g, '').length;
  }
  return n;
}

export function sideWords(terms: Term[]): number {
  let n = 0;
  for (const term of terms) {
    if (term.text !== null) n += term.factor * term.text.split(' ').length;
  }
  return n;
}
