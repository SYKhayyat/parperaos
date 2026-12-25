import { InputError } from '@parperaos/core';

export type ParamType = 'string' | 'integer' | 'boolean' | 'date';

export interface ParamSpec {
  name: string;
  type: ParamType;
  required?: boolean;
  values?: readonly string[];
  min?: number;
  max?: number;
  description: string;
}

export const MAX_QUERY_CHARS = 2000;

function allowedHint(specs: readonly ParamSpec[]): string {
  const names = specs.map((s) => s.name);
  if (names.length === 0) return 'This route takes no query parameters.';
  return `Allowed parameters: ${names.join(', ')}.`;
}

function checkValue(spec: ParamSpec, raw: string): string {
  if (spec.values && !spec.values.includes(raw)) {
    throw new InputError(
      'bad_parameter',
      `The parameter "${spec.name}" has an unexpected value.`,
      `Send ${spec.name} as one of: ${spec.values.join(', ')}.`,
    );
  }
  if (spec.type === 'integer') {
    if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${spec.name}" is not a whole number.`,
        `Send ${spec.name} as a whole number${rangeHint(spec)}.`,
      );
    }
    const n = Number(raw);
    if ((spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max)) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${spec.name}" is out of range.`,
        `Send ${spec.name} as a whole number${rangeHint(spec)}.`,
      );
    }
  }
  if (spec.type === 'boolean' && raw !== 'true' && raw !== 'false') {
    throw new InputError(
      'bad_parameter',
      `The parameter "${spec.name}" is not true or false.`,
      `Send ${spec.name}=true or ${spec.name}=false.`,
    );
  }
  if (spec.type === 'date' && !isCivilDate(raw)) {
    throw new InputError(
      'bad_date',
      `The parameter "${spec.name}" is not a date.`,
      `Send ${spec.name} as a civil date, for example ${spec.name}=2026-12-24.`,
    );
  }
  return raw;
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

function rangeHint(spec: ParamSpec): string {
  if (spec.min !== undefined && spec.max !== undefined) return ` from ${spec.min} to ${spec.max}`;
  if (spec.min !== undefined) return ` of at least ${spec.min}`;
  if (spec.max !== undefined) return ` of at most ${spec.max}`;
  return '';
}

// Reads the query string, rejects repeats and unknown names, and returns the
// parameters that are present. An empty value counts as the parameter missing.
export function readParams(url: URL, specs: readonly ParamSpec[]): Record<string, string> {
  const raw = url.search.startsWith('?') ? url.search.slice(1) : url.search;
  if (raw.length > MAX_QUERY_CHARS) {
    throw new InputError(
      'bad_parameter',
      'The query string is too long.',
      `Keep the whole query under ${MAX_QUERY_CHARS} characters.`,
    );
  }
  const seen = new Set<string>();
  const found: Record<string, string> = {};
  for (const [key, value] of url.searchParams) {
    if (seen.has(key)) {
      throw new InputError(
        'bad_parameter',
        `The parameter "${key}" was given more than once.`,
        'Send each parameter once.',
      );
    }
    seen.add(key);
    const spec = specs.find((s) => s.name === key);
    if (!spec) {
      throw new InputError('bad_parameter', `Unknown parameter "${key}".`, allowedHint(specs));
    }
    if (value === '') continue;
    found[key] = checkValue(spec, value);
  }
  for (const spec of specs) {
    if (spec.required && found[spec.name] === undefined) {
      throw new InputError(
        'missing_parameter',
        `The parameter "${spec.name}" is required.`,
        specs.length === 1
          ? `Add ${spec.name}= to the query string. ${allowedHint(specs)}`
          : `Add ${spec.name}= to the query string. ${allowedHint(specs)}`,
      );
    }
  }
  return found;
}

export function intParam(params: Record<string, string>, name: string): number | undefined {
  const raw = params[name];
  return raw === undefined ? undefined : Number(raw);
}

export function boolParam(params: Record<string, string>, name: string): boolean | undefined {
  const raw = params[name];
  return raw === undefined ? undefined : raw === 'true';
}
