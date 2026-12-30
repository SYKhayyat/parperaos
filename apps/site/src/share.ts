// A share link reopens one search. It carries only the fields listed here, so the API key can never be in it.
const FIELDS = {
  lookup: ['q', 'parsha', 'within'],
  simcha: ['names', 'date', 'occasion', 'age'],
  verse: ['ref'],
  phrase: ['q', 'offset'],
  combine: ['names', 'parsha', 'book', 'chapter'],
} as const;

export type SearchKind = keyof typeof FIELDS;

export interface SharedSearch {
  kind: SearchKind;
  params: Record<string, string>;
}

export function shareUrl(page: string, kind: SearchKind, params: Record<string, string | number | undefined>): string {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  url.searchParams.set('search', kind);
  for (const name of FIELDS[kind]) {
    const value = String(params[name] ?? '').trim();
    if (value !== '' && value !== '0') url.searchParams.set(name, value);
  }
  return url.toString();
}

export function readShared(query: string): SharedSearch | null {
  const given = new URLSearchParams(query);
  const kind = given.get('search') ?? '';
  if (!Object.hasOwn(FIELDS, kind)) return null;
  const fields: readonly string[] = FIELDS[kind as SearchKind];
  const params: Record<string, string> = {};
  for (const name of fields) {
    const value = given.get(name)?.trim();
    if (value) params[name] = value;
  }
  // The first field is the search itself; without it there is nothing to reopen.
  return params[fields[0]] ? { kind: kind as SearchKind, params } : null;
}

export interface Vort {
  /** What was searched, such as a name or a sum of names; null when only a number was. */
  searched: { text: string; value: string } | null;
  phrase: string;
  value: string;
  /** Said beside the value, such as a difference of one or a kri reading. */
  remarks: string[];
  source: string;
  english: string | null;
}

export function vortText(v: Vort): string {
  const remarks = v.remarks.length > 0 ? ` (${v.remarks.join(', ')})` : '';
  const lines = [`${v.phrase} = ${v.value}${remarks}`, v.source];
  if (v.searched) lines.unshift(`${v.searched.text} = ${v.searched.value}`);
  if (v.english) lines.push(`${v.english} (JPS 1917)`);
  return lines.join('\n');
}
