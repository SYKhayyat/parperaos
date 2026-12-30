export type Op = '+' | '-' | '*' | '/';

export type Expr = { name: number } | { op: Op; left: Expr; right: Expr };

export interface Reached {
  expr: Expr;
  mulDiv: number;
  minus: number;
  used: number;
}

export interface Search {
  found: Map<number, Reached>;
  cut: boolean;
}

export const MAX_VALUE = 1_000_000;
// Six names need at most about 350,000 pairs, so this only guards against a future higher name limit.
export const MAX_PAIRS = 500_000;

/** Orders by fewest × and ÷, then fewest −, then most names used. */
export function compareReached(a: Reached, b: Reached): number {
  return a.mulDiv - b.mulDiv || a.minus - b.minus || b.used - a.used;
}

function keep(map: Map<number, Reached>, value: number, next: Reached): void {
  const old = map.get(value);
  if (!old || compareReached(next, old) < 0) map.set(value, next);
}

function join(map: Map<number, Reached>, a: number, left: Reached, b: number, right: Reached): void {
  const used = left.used + right.used;
  const mulDiv = left.mulDiv + right.mulDiv;
  const minus = left.minus + right.minus;
  const make = (op: Op, x: Reached, y: Reached): Reached => ({
    expr: { op, left: x.expr, right: y.expr },
    mulDiv: mulDiv + (op === '*' || op === '/' ? 1 : 0),
    minus: minus + (op === '-' ? 1 : 0),
    used,
  });
  if (a + b <= MAX_VALUE) keep(map, a + b, make('+', left, right));
  if (a * b <= MAX_VALUE) keep(map, a * b, make('*', left, right));
  if (a > b) keep(map, a - b, make('-', left, right));
  if (b > a) keep(map, b - a, make('-', right, left));
  if (a % b === 0) keep(map, a / b, make('/', left, right));
  else if (b % a === 0) keep(map, b / a, make('/', right, left));
}

/** Every positive whole value the names can make, with the simplest expression for each. */
export function searchValues(values: number[], useAll: boolean, maxPairs = MAX_PAIRS): Search {
  const full = (1 << values.length) - 1;
  const bySubset: Map<number, Reached>[] = [new Map()];
  let pairs = 0;
  let cut = false;
  // Every proper subset of a mask is a smaller number, so ascending order is enough.
  for (let mask = 1; mask <= full; mask++) {
    const map = new Map<number, Reached>();
    bySubset[mask] = map;
    const low = mask & -mask;
    if (mask === low) {
      const name = Math.log2(low);
      map.set(values[name], { expr: { name }, mulDiv: 0, minus: 0, used: 1 });
      continue;
    }
    for (let part = (mask - 1) & mask; part > 0; part = (part - 1) & mask) {
      if (!(part & low)) continue;
      const rest = bySubset[mask ^ part];
      for (const [a, left] of bySubset[part]) {
        if (pairs + rest.size > maxPairs) {
          cut = true;
          break;
        }
        pairs += rest.size;
        for (const [b, right] of rest) join(map, a, left, b, right);
      }
    }
  }
  if (useAll) return { found: bySubset[full], cut };
  const found = new Map<number, Reached>();
  for (const map of bySubset) for (const [value, reached] of map) keep(found, value, reached);
  return { found, cut };
}

/** Writes an expression with only the parentheses ordinary precedence needs. */
export function formatExpr(expr: Expr, term: (name: number) => string): string {
  if ('name' in expr) return term(expr.name);
  const rank = (op: Op) => (op === '+' || op === '-' ? 1 : 2);
  const side = (child: Expr, isRight: boolean): string => {
    const text = formatExpr(child, term);
    if ('name' in child) return text;
    const looser = rank(child.op) < rank(expr.op);
    const regroups = isRight && rank(child.op) === rank(expr.op) && (expr.op === '-' || expr.op === '/');
    return looser || regroups ? `(${text})` : text;
  };
  return `${side(expr.left, false)} ${expr.op} ${side(expr.right, true)}`;
}
