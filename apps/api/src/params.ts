import { InputError } from '@parperaos/core';
import type { Param } from '@parperaos/operations';

type Params = Readonly<Record<string, Param>>;
type ArgValue = string | number | boolean;

export const MAX_QUERY_CHARS = 2000;

function allowedHint(specs: Params): string {
  const names = Object.keys(specs);
  if (names.length === 0) return 'This route takes no query parameters.';
  return `Allowed parameters: ${names.join(', ')}.`;
}

function readValue(name: string, spec: Param, raw: string): ArgValue {
  if (spec.values && !spec.values.includes(raw)) {
    throw new InputError(
      'bad_parameter',
      `The parameter "${name}" has an unexpected value.`,
      `Send ${name} as one of: ${spec.values.join(', ')}.`,
    );
  }
  if (spec.type === 'integer') {
    if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${name}" is not a whole number.`,
        `Send ${name} as a whole number${rangeHint(spec)}.`,
      );
    }
    const n = Number(raw);
    if ((spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max)) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${name}" is out of range.`,
        `Send ${name} as a whole number${rangeHint(spec)}.`,
      );
    }
    return n;
  }
  if (spec.type === 'boolean' && raw !== 'true' && raw !== 'false') {
    throw new InputError(
      'bad_parameter',
      `The parameter "${name}" is not true or false.`,
      `Send ${name}=true or ${name}=false.`,
    );
  }
  if (spec.type === 'date' && !isCivilDate(raw)) {
    throw new InputError(
      'bad_date',
      `The parameter "${name}" is not a date.`,
      `Send ${name} as a civil date, for example ${name}=2026-12-24.`,
    );
  }
  return spec.type === 'boolean' ? raw === 'true' : raw;
}

function isCivilDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function rangeHint(spec: Param): string {
  if (spec.min !== undefined && spec.max !== undefined) return ` from ${spec.min} to ${spec.max}`;
  if (spec.min !== undefined) return ` of at least ${spec.min}`;
  if (spec.max !== undefined) return ` of at most ${spec.max}`;
  return '';
}

// Reads the query string, rejects repeats and unknown names, and returns the
// parameters that are present, each in its own type. An empty value counts as the parameter missing.
export function readParams(url: URL, specs: Params): Record<string, ArgValue> {
  const raw = url.search.startsWith('?') ? url.search.slice(1) : url.search;
  if (raw.length > MAX_QUERY_CHARS) {
    throw new InputError(
      'bad_parameter',
      'The query string is too long.',
      `Keep the whole query under ${MAX_QUERY_CHARS} characters.`,
    );
  }
  const seen = new Set<string>();
  const found: Record<string, ArgValue> = {};
  for (const [key, value] of url.searchParams) {
    if (seen.has(key)) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${key}" was given more than once.`,
        'Send each parameter once.',
      );
    }
    seen.add(key);
    const spec = Object.hasOwn(specs, key) ? specs[key] : undefined;
    if (!spec) {
      throw new InputError('bad_parameter', `Unknown parameter "${key}".`, allowedHint(specs));
    }
    if (value === '') continue;
    found[key] = readValue(key, spec, value);
  }
  for (const [name, spec] of Object.entries(specs)) {
    if (spec.required && found[name] === undefined) {
      throw new InputError(
        'missing_parameter',
        `The parameter "${name}" is required.`,
        `Add ${name}= to the query string. ${allowedHint(specs)}`,
      );
    }
  }
  return found;
}
