import { InputError, normalize, valueOf, type MethodId } from '@parperaos/core';

export const MAX_EXPRESSION_CHARS = 1000;
export const MAX_TERMS = 50;
export const MAX_DEPTH = 20;

export interface Leaf {
  kind: 'leaf';
  text: string | null;
  number: number | null;
  unknown: boolean;
}

export type Operator = '+' | '-' | '*' | '/';

export type Node =
  | Leaf
  | { kind: 'negate'; node: Node }
  | { kind: 'binary'; op: Operator; left: Node; right: Node };

export interface ParseOptions {
  code: string;
  allowUnknown: boolean;
  /** In a lookup an unspaced hyphen between two words belongs to the phrase, and digits mixed into a word are refused. */
  lookup: boolean;
  /** Reads an English name as Hebrew, null if it cannot. Without it English is refused. */
  english?: (raw: string) => string | null;
}

type Token = { type: Operator | '(' | ')' } | { type: 'term'; raw: string };

const HEBREW = /[\u05D0-\u05EA]/;
const LATIN = /[A-Za-z]/;
const OPERAND = /[\u05D0-\u05EA0-9A-Za-z?]/;
const HYPHEN_NEIGHBOUR = /[\s0-9()+\-*×/?−]/;

function operatorAt(input: string, i: number, { lookup, english }: ParseOptions): Operator | '(' | ')' | null {
  const ch = input[i];
  if (ch === '+' || ch === '*' || ch === '/' || ch === '(' || ch === ')') return ch;
  if (ch === '×') return '*';
  if (ch === '−') return '-';
  if (ch !== '-') return null;
  const before = input[i - 1] ?? ' ';
  const after = input[i + 1] ?? ' ';
  if (english && LATIN.test(before) && LATIN.test(after)) return null;
  if (!lookup) return '-';
  return HYPHEN_NEIGHBOUR.test(before) || HYPHEN_NEIGHBOUR.test(after) ? '-' : null;
}

function tokenize(input: string, options: ParseOptions): Token[] {
  const tokens: Token[] = [];
  let current = '';
  const flush = () => {
    if (OPERAND.test(current)) tokens.push({ type: 'term', raw: current.trim() });
    current = '';
  };
  for (let i = 0; i < input.length; i++) {
    const op = operatorAt(input, i, options);
    if (op === null) {
      current += input[i];
    } else {
      flush();
      tokens.push({ type: op });
    }
  }
  flush();
  return tokens;
}

function isOperator(token: Token): boolean {
  return token.type === '+' || token.type === '-' || token.type === '*' || token.type === '/';
}

function isArithmetic(tokens: Token[], lookupMode: boolean): boolean {
  const first = tokens.findIndex(isOperator);
  if (first < 0) return false;
  if (!lookupMode) return true;
  const operand = (t: Token) => t.type === 'term';
  return tokens.slice(0, first).some(operand) && tokens.slice(first + 1).some(operand);
}

function parseLeaf(raw: string, options: ParseOptions): Leaf {
  const leaf: Leaf = { kind: 'leaf', text: null, number: null, unknown: false };
  if (raw === '?') {
    if (!options.allowUnknown) {
      throw new InputError(options.code, 'A question mark marks an unknown, which only solve accepts.', 'Send values on both sides, or use solve for an unknown.');
    }
    return { ...leaf, unknown: true };
  }
  if (/^\d[\d,]*$/.test(raw)) {
    const number = Number(raw.replace(/,/g, ''));
    if (number > 1_000_000) {
      throw new InputError('number_out_of_range', `The number ${raw} is above 1000000.`, 'Send a number from 1 to 1000000.');
    }
    return { ...leaf, number };
  }
  if (/^\d[\d,]*\.\d+$/.test(raw)) {
    throw new InputError('not_whole_number', `${raw} is not a whole number.`, 'Gematria values are whole numbers.');
  }
  if (/^\d+[A-Za-z]+$/.test(raw)) {
    throw new InputError(options.code, `The term ${raw} is not a number.`, 'Write multiplication as 2*word, with a whole number before the star.');
  }
  const read = LATIN.test(raw) ? options.english?.(raw) : null;
  if (LATIN.test(raw) && !read) {
    throw new InputError('not_hebrew', `The term ${raw} is not in Hebrew letters.`, 'Send the name in Hebrew letters, for example משה for Moshe.');
  }
  const text = normalize(read ?? raw);
  if (!HEBREW.test(text)) {
    throw new InputError(options.code, `The term ${raw} is not Hebrew text or a number.`, 'Send each term as Hebrew text or a number, for example משה + 1.');
  }
  if (options.lookup && /\d/.test(raw)) {
    throw new InputError('mixed_query', `The term ${raw} mixes digits and letters.`, 'Put an operator between a number and a word, for example 2 * חי.');
  }
  if (text.replace(/ /g, '').length > 100) {
    throw new InputError('too_long', 'A term is longer than 100 letters.', 'Send at most 100 Hebrew letters per term.');
  }
  return { ...leaf, text };
}

function parseTokens(tokens: Token[], source: string, options: ParseOptions): Node {
  let at = 0;
  let terms = 0;
  const fail = (message: string): never => {
    throw new InputError(options.code, message, 'Join words and numbers with + - * / and balanced parentheses, for example (משה + 1) * 2.');
  };
  const peek = () => tokens[at]?.type;

  function sum(depth: number): Node {
    let sign: Operator | null = null;
    const lead = peek();
    if (lead === '+' || lead === '-') {
      sign = lead;
      at++;
    }
    let node = product(depth);
    if (sign === '-') node = { kind: 'negate', node };
    for (;;) {
      const op = peek();
      if (op !== '+' && op !== '-') return node;
      at++;
      node = { kind: 'binary', op, left: node, right: product(depth) };
    }
  }

  function product(depth: number): Node {
    let node = atom(depth);
    for (;;) {
      const op = peek();
      if (op !== '*' && op !== '/') return node;
      at++;
      node = { kind: 'binary', op, left: node, right: atom(depth) };
    }
  }

  function atom(depth: number): Node {
    const token = tokens[at++];
    if (token?.type === 'term') {
      if (++terms > MAX_TERMS) fail(`The expression has more than ${MAX_TERMS} terms.`);
      return parseLeaf(token.raw, options);
    }
    if (token?.type === '(') {
      if (depth >= MAX_DEPTH) fail(`Parentheses are nested more than ${MAX_DEPTH} deep.`);
      const inner = sum(depth + 1);
      if (tokens[at++]?.type !== ')') fail(`A parenthesis in ${source} is not closed, or an operator is missing inside it.`);
      return inner;
    }
    return fail(`In ${source} a word or number is missing next to an operator or parenthesis.`);
  }

  const node = sum(0);
  if (at < tokens.length) fail(`In ${source} an operator is missing, or there is an extra parenthesis.`);
  return node;
}

/** Returns null when the input has no arithmetic in it and should be read as one word, phrase or number. */
export function parseArithmetic(input: string, options: ParseOptions): Node | null {
  const tokens = tokenize(input, options);
  if (!isArithmetic(tokens, options.lookup)) return null;
  if (input.length > MAX_EXPRESSION_CHARS) {
    throw new InputError('too_long', `The expression is longer than ${MAX_EXPRESSION_CHARS} characters.`, 'Send a shorter expression.');
  }
  return parseTokens(tokens, input.trim(), options);
}

export function parseSingle(input: string, options: ParseOptions): Leaf {
  return parseLeaf(input.trim(), options);
}

export function leaves(node: Node): Leaf[] {
  if (node.kind === 'leaf') return [node];
  if (node.kind === 'negate') return leaves(node.node);
  return [...leaves(node.left), ...leaves(node.right)];
}

export interface Ratio {
  n: bigint;
  d: bigint;
}

/** a times the unknown, plus b. */
export interface Linear {
  a: Ratio;
  b: Ratio;
}

const ZERO = BigInt(0);
const ONE = BigInt(1);

function gcd(x: bigint, y: bigint): bigint {
  let a = x < ZERO ? -x : x;
  let b = y;
  while (b !== ZERO) [a, b] = [b, a % b];
  return a;
}

export function ratio(n: bigint, d: bigint = ONE): Ratio {
  const g = gcd(n, d) * (d < ZERO ? -ONE : ONE);
  return { n: n / g, d: d / g };
}

export const add = (x: Ratio, y: Ratio): Ratio => ratio(x.n * y.d + y.n * x.d, x.d * y.d);
export const subtract = (x: Ratio, y: Ratio): Ratio => ratio(x.n * y.d - y.n * x.d, x.d * y.d);
export const multiply = (x: Ratio, y: Ratio): Ratio => ratio(x.n * y.n, x.d * y.d);
export const divide = (x: Ratio, y: Ratio): Ratio => ratio(x.n * y.d, x.d * y.n);

export function toNumber(x: Ratio, code: string): number {
  const value = Number(x.n) / Number(x.d);
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    throw new InputError(code, 'The arithmetic grows too large to work out exactly.', 'Use smaller numbers.');
  }
  return value;
}

export function linear(node: Node, method: MethodId, code: string, unknown?: number): Linear {
  const zero = ratio(ZERO);
  if (node.kind === 'leaf') {
    if (node.unknown && unknown === undefined) return { a: ratio(ONE), b: zero };
    const value = node.unknown ? unknown! : (node.number ?? valueOf(node.text!, method));
    return { a: zero, b: ratio(BigInt(value)) };
  }
  if (node.kind === 'negate') {
    const inner = linear(node.node, method, code, unknown);
    return { a: subtract(zero, inner.a), b: subtract(zero, inner.b) };
  }
  const l = linear(node.left, method, code, unknown);
  const r = linear(node.right, method, code, unknown);
  if (node.op === '+') return { a: add(l.a, r.a), b: add(l.b, r.b) };
  if (node.op === '-') return { a: subtract(l.a, r.a), b: subtract(l.b, r.b) };
  if (node.op === '*') {
    if (l.a.n !== ZERO && r.a.n !== ZERO) {
      throw new InputError(code, 'The unknown is multiplied by itself.', 'Use the ? once, on one side of a multiplication.');
    }
    return { a: add(multiply(l.a, r.b), multiply(r.a, l.b)), b: multiply(l.b, r.b) };
  }
  if (r.a.n !== ZERO) {
    throw new InputError(code, 'The unknown cannot be a divisor.', 'Rewrite the equation with multiplication, for example 2 * ? = 690.');
  }
  if (r.b.n === ZERO) {
    throw new InputError(code, 'The expression divides by zero.', 'Change the divisor so it is not zero.');
  }
  const b = divide(l.b, r.b);
  if (l.a.n === ZERO && b.d !== ONE) {
    throw new InputError(code, `${l.b.n} divided by ${r.b.n} is not a whole number.`, 'Division must come out exactly; nothing is rounded.');
  }
  return { a: divide(l.a, r.b), b };
}

export function evaluate(node: Node, method: MethodId, code: string, unknown?: number): number {
  return toNumber(linear(node, method, code, unknown).b, code);
}
