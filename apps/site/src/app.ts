import type { ApiError, Breakdown, Combine, CombineResult, ExplorePassage, ExploreVerse, Lookup, Match, NumberProfile, PageMatch, Phrase, Simcha, Today } from '@parperaos/engines';
import { readShared, shareUrl, vortText, type SearchKind, type SharedSearch } from './share.js';

export const API_BASE = 'https://gematria-api.siachshai.online';
export const KEY_STORAGE = 'parperaos.key';
export const ENGLISH_STORAGE = 'parperaos.english';
export const REQUEST_TIMEOUT_MS = 12000;

export function buildUrl(path: string, params: Record<string, string | number | undefined> = {}): string {
  const url = new URL(path, API_BASE);
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    url.searchParams.set(name, String(value));
  }
  return url.toString();
}

export function englishParams(show: boolean): { english?: 'false' } {
  return show ? {} : { english: 'false' };
}

export const lookupUrl = (q: string, english = true): string => buildUrl('/v1/lookup', { q, ...englishParams(english) });
export const breakdownUrl = (q: string): string => buildUrl('/v1/breakdown', { q });
export const todayUrl = (english = true): string => buildUrl('/v1/today', englishParams(english));

export function combineParams(names: string, parsha: string, book: string, chapter: string): Record<string, string> {
  return { names: names.trim(), parsha: parsha.trim(), book: book.trim(), chapter: chapter.trim() };
}

export interface Problem {
  code: string;
  message: string;
  hint: string;
  retryable: boolean;
}

function errorBody(body: unknown): ApiError['error'] | null {
  if (typeof body !== 'object' || body === null) return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return null;
  const { code, message, hint } = error as Record<string, unknown>;
  if (typeof code !== 'string' || typeof message !== 'string' || typeof hint !== 'string') return null;
  return { code, message, hint };
}

export function problemFromResponse(status: number, body: unknown): Problem {
  const fromApi = errorBody(body);
  if (status === 401) {
    return {
      code: fromApi?.code ?? 'unauthorized',
      message: 'המפתח חסר או שגוי.',
      hint: 'הזינו מפתח API תקין בתיבת המפתח ונסו שוב.',
      retryable: false,
    };
  }
  if (fromApi) {
    return { code: fromApi.code, message: fromApi.message, hint: fromApi.hint, retryable: status >= 500 };
  }
  if (status >= 500) {
    return { code: 'server', message: 'השרת לא ענה כמצופה.', hint: 'נסו שוב בעוד רגע.', retryable: true };
  }
  if (status === 404) {
    return { code: 'not_found', message: 'הכתובת לא נמצאה.', hint: 'בדקו את הכתובת ונסו שוב.', retryable: false };
  }
  return { code: `http_${status}`, message: 'הבקשה נכשלה.', hint: 'נסו שוב.', retryable: status === 429 };
}

export function problemFromNetwork(timedOut: boolean): Problem {
  return timedOut
    ? { code: 'timeout', message: 'הרשת איטית מדי והבקשה לא הסתיימה.', hint: 'נסו שוב בעוד רגע.', retryable: true }
    : { code: 'network', message: 'אין חיבור אל ה-API.', hint: 'בדקו את החיבור ונסו שוב.', retryable: true };
}

export type JsonResult<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export interface RequestOptions {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export async function requestJson<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  key: string,
  options: RequestOptions = {},
): Promise<JsonResult<T>> {
  const doFetch = options.fetch ?? globalThis.fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const response = await doFetch(buildUrl(path, params), {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, problem: problemFromResponse(response.status, body) };
    if (typeof body !== 'object' || body === null) {
      return { ok: false, problem: problemFromResponse(502, null) };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, problem: problemFromNetwork(timedOut) };
  } finally {
    clearTimeout(timer);
  }
}

export function readStoredKey(storage: Pick<Storage, 'getItem'>): string {
  return storage.getItem(KEY_STORAGE) ?? '';
}

export function writeStoredKey(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string): void {
  if (key) storage.setItem(KEY_STORAGE, key);
  else storage.removeItem(KEY_STORAGE);
}

export function readShowEnglish(storage: Pick<Storage, 'getItem'>): boolean {
  return storage.getItem(ENGLISH_STORAGE) !== 'false';
}

export function writeShowEnglish(storage: Pick<Storage, 'setItem'>, show: boolean): void {
  storage.setItem(ENGLISH_STORAGE, String(show));
}

export function formatNumber(n: number): string {
  const negative = n < 0;
  const digits = Math.abs(Math.trunc(n)).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return negative ? `-${grouped}` : grouped;
}

export interface AssumedItem {
  typed: string;
  used: string;
  value: number;
  from: 'name_list' | 'transliteration';
  others: { hebrew: string; value: number }[];
}

export interface AssumedView {
  typed: string;
  line: string;
  others: { hebrew: string; label: string }[];
}

export function assumedView(assumed: readonly AssumedItem[] | undefined): AssumedView[] {
  if (!assumed) return [];
  return assumed.map((item) => ({
    typed: item.typed,
    line: `${assumed.length > 1 ? `Read ${item.typed} as ` : 'Read as '}${item.used} (${formatNumber(item.value)})`,
    others: item.others.map((other) => ({
      hebrew: other.hebrew,
      label: `${other.hebrew} (${formatNumber(other.value)})`,
    })),
  }));
}

/** Swaps one English name in a query for a Hebrew spelling, never touching a longer name that contains it. */
export function replaceName(query: string, typed: string, hebrew: string): string {
  for (let at = query.indexOf(typed); at >= 0; at = query.indexOf(typed, at + 1)) {
    const end = at + typed.length;
    if (!/[A-Za-z]/.test(query[at - 1] ?? '') && !/[A-Za-z]/.test(query[end] ?? '')) {
      return query.slice(0, at) + hebrew + query.slice(end);
    }
  }
  return query;
}

export interface MatchView {
  phrase: string;
  value: number;
  valueText: string;
  sourceHe: string;
  sourceEn: string;
  detail: string;
  reading: 'kri' | null;
  english: string | null;
}

export function wordCountLabel(words: number): string {
  if (words === 1) return 'מילה אחת';
  if (words === 2) return 'שתי מילים';
  if (words >= 3) return `${words} מילים`;
  return '';
}

export function differenceLabel(difference: number): string {
  if (difference === 0) return 'ערך מדויק';
  // The left-to-right mark keeps the sign on the correct side in a right-to-left line.
  return `הפרש \u200e${difference > 0 ? '+' : '-'}${formatNumber(Math.abs(difference))}`;
}

export function viewMatch(m: Match): MatchView {
  const kind = m.kind === 'verse' ? 'פסוק' : wordCountLabel(m.words);
  const counted = m.occurrences > 1 ? `${kind} · ${formatNumber(m.occurrences)} פעמים` : kind;
  const detail = m.difference === undefined ? counted : `${counted} · ${differenceLabel(m.difference)}`;
  return {
    phrase: m.text,
    value: m.value,
    valueText: formatNumber(m.value),
    sourceHe: m.source.he,
    sourceEn: m.source.en,
    detail,
    reading: m.reading ?? null,
    english: m.english ?? null,
  };
}

export function vortFromMatch(lookup: Pick<Lookup, 'text' | 'value' | 'expression'>, m: Match): string {
  const view = viewMatch(m);
  const searched = lookup.expression?.text ?? lookup.text;
  const remarks = m.difference ? [differenceLabel(m.difference)] : [];
  if (view.reading === 'kri') remarks.push('קרי');
  return vortText({
    phrase: view.phrase,
    english: view.english,
    source: `${view.sourceHe} · ${view.sourceEn}`,
    searched: searched ? { text: searched, value: formatNumber(lookup.value) } : null,
    value: view.valueText,
    remarks,
  });
}

export function vortFromCombine(found: CombineResult): string {
  const value = formatNumber(found.value);
  return vortText({
    searched: { text: found.expression, value },
    phrase: found.text,
    value,
    remarks: [],
    source: `${found.source.he} · ${found.source.en}`,
    english: found.english ?? null,
  });
}

/** A vort for a name from the parsha or the daf, which say where they stand in one line. */
export function vortFromPage(name: string, m: PageMatch): string {
  const value = formatNumber(m.value);
  return vortText({ searched: { text: name, value }, phrase: m.text, value, remarks: [], source: m.where, english: m.english ?? null });
}

/** What the number is besides its matches: its letters, the year it can stand for and its factors. */
export function numberLine(value: number, { hebrew, year, factors }: NumberProfile): string {
  const parts = [`באותיות: ${hebrew}`];
  if (year) parts.push(`כשנה: ${year.hebrew} (\u2066${year.civil}\u2069)`);
  if (factors.length > 0) parts.push(`כפולות: ${factors.map(([a, b]) => `\u2066${a} × ${formatNumber(b)}\u2069`).join(', ')}`);
  else if (value > 1) parts.push('מספר ראשוני');
  return parts.join(' · ');
}

export function shownLine(shown: number, total: number): string {
  if (total === 0) return 'אין תוצאות להצגה.';
  return shown < total ? `מוצגות ${formatNumber(shown)} מתוך ${formatNumber(total)} תוצאות.` : `נמצאו ${formatNumber(total)} תוצאות.`;
}

/** "This week" would open another parsha next week, so a link names the parsha that was found. */
export function combineToShare(params: Record<string, string>, place: Combine['place']): Record<string, string> {
  return place.kind === 'parsha' ? { ...params, parsha: place.en } : params;
}

export function formatLetterPairs(letters: { letter: string; value: number }[]): string {
  return letters.map((l) => `${l.letter} ${formatNumber(l.value)}`).join(' · ');
}

export const PHRASE_PAGE = 20;

export function phraseSummary(p: Phrase): string {
  if (p.total === 0) return 'הביטוי אינו כתוב בתנ״ך.';
  const found = `${formatNumber(p.occurrences)} מופעים, ${formatNumber(p.total)} פסוקים.`;
  if (p.verses.length === 0 || p.verses.length === p.total) return found;
  return `${found} מוצגים ${formatNumber(p.offset + 1)}–${formatNumber(p.offset + p.verses.length)}.`;
}

export const TODAY_FIND_TERM = 'המציאה של היום';

export function findLine(find: NonNullable<Today['find']>): string {
  const half = (label: string, p: PageMatch) => `${label}: ${p.text} (${p.where})`;
  return `${half('על הדף', find.onDaf)} = ${formatNumber(find.value)} = ${half('בפרשה', find.inParsha)}`;
}

export function noteAttrs(note: string): { dir: 'rtl' | 'ltr'; lang: 'he' | 'en' } {
  return /[\u0590-\u05EA]/.test(note) ? { dir: 'rtl', lang: 'he' } : { dir: 'ltr', lang: 'en' };
}

export interface CardData {
  name: string;
  value: number;
  phrase: string;
  source: string;
}

export function cardFromLookup(lookup: Lookup, typed: string): CardData {
  const top = lookup.matches.find((m) => !m.difference) ?? lookup.appearsInTanach;
  return {
    name: lookup.text ?? typed.trim(),
    value: lookup.value,
    phrase: top ? top.text : '',
    source: top ? `${top.source.he} · ${top.source.en}` : '',
  };
}

export function wrapLines(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines < 1) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (current !== '' && measure(candidate) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current !== '') lines.push(current);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
    return kept;
  }
  return lines;
}

export interface CardPainter {
  fillStyle: string | object;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  direction: CanvasDirection;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
}

const PAPER = '#f6efdf';
const INK = '#241c14';
const MUTED = '#7a6a58';
const ACCENT = '#8d4a23';
const HEBREW_FONT = '"Frank Ruhl Libre", "David", "Times New Roman", Times, serif';
const NO_KEY_LINE = 'כדי לחפש צריך מפתח API — הזינו אותו בתיבת המפתח.';

export function drawCard(ctx: CardPainter, width: number, height: number, data: CardData): void {
  const pad = Math.round(width * 0.085);
  ctx.direction = 'ltr';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = ACCENT;
  ctx.fillRect(width - pad - Math.round(width * 0.12), pad, Math.round(width * 0.12), Math.max(3, Math.round(width * 0.004)));

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  const nameSize = Math.round(width * 0.075);
  ctx.font = `${nameSize}px ${HEBREW_FONT}`;
  ctx.fillText(data.name, width - pad, pad + nameSize * 1.4);

  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  const valueSize = Math.round(width * 0.24);
  ctx.font = `bold ${valueSize}px ${HEBREW_FONT}`;
  ctx.fillText(formatNumber(data.value), width / 2, Math.round(height * 0.47));

  if (data.phrase) {
    const phraseSize = Math.round(width * 0.062);
    ctx.fillStyle = INK;
    ctx.font = `${phraseSize}px ${HEBREW_FONT}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    const lines = wrapLines(data.phrase, width - pad * 2, (line) => ctx.measureText(line).width, 3);
    const lineHeight = Math.round(phraseSize * 1.4);
    const startY = Math.round(height * 0.63);
    lines.forEach((line, i) => ctx.fillText(line, width / 2, startY + i * lineHeight));
  }

  if (data.source) {
    const sourceSize = Math.round(width * 0.033);
    ctx.fillStyle = MUTED;
    ctx.font = `${sourceSize}px ${HEBREW_FONT}`;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillText(data.source, width - pad, height - pad);
  }
}

type Attrs = Record<string, string>;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  if (text !== undefined) el.textContent = text;
  return el;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as T;
}

function copyButton(label: string, text: string): HTMLElement {
  const wrap = node('span', { class: 'copy' });
  const button = node('button', { type: 'button', class: 'small' }, label);
  const said = node('span', { class: 'copy-said', role: 'status' });
  wrap.append(button, said);
  button.addEventListener('click', () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(text);
        said.textContent = 'הועתק';
        setTimeout(() => (said.textContent = ''), 2000);
      } catch {
        // The browser can refuse the clipboard; the text is then shown, selected, to copy by hand.
        said.textContent = 'הדפדפן לא אפשר להעתיק. אפשר להעתיק מכאן:';
        const box = node('textarea', { readonly: '', rows: '4', dir: 'auto', 'aria-label': label });
        box.value = text;
        wrap.querySelector('textarea')?.remove();
        wrap.append(box);
        box.select();
      }
    })();
  });
  return wrap;
}

function shareButton(kind: SearchKind, params: Record<string, string | number | undefined>): HTMLElement {
  const wrap = node('p', { class: 'share' });
  wrap.append(copyButton('העתקת קישור לחיפוש', shareUrl(location.href, kind, params)));
  return wrap;
}

const vortButton = (text: string): HTMLElement => copyButton('העתקה כווארט', text);

function renderMatch(m: Match, vort?: string): HTMLLIElement {
  const view = viewMatch(m);
  const item = node('li', { class: 'match' });
  item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, view.phrase));
  if (view.english) item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, view.english));
  const meta = node('p', { class: 'match-meta' });
  meta.append(
    node('bdi', { dir: 'ltr', class: 'match-value' }, view.valueText),
    document.createTextNode(' · '),
    node('bdi', { dir: 'rtl', lang: 'he' }, view.sourceHe),
    document.createTextNode(' · '),
    node('bdi', { dir: 'ltr', lang: 'en' }, view.sourceEn),
    document.createTextNode(` · ${view.detail}`),
  );
  if (view.reading === 'kri') meta.append(document.createTextNode(' · קרי'));
  item.append(meta);
  if (vort) item.append(vortButton(vort));
  return item;
}

function renderBreakdown(b: Breakdown): HTMLElement {
  const wrap = node('div', { class: 'breakdown' });
  wrap.append(node('p', { class: 'letters', dir: 'rtl', lang: 'he' }, formatLetterPairs(b.standard.letters)));
  const details = node('details', { class: 'methods' });
  details.append(node('summary', {}, 'שיטות נוספות'));
  const list = node('ul');
  for (const method of b.methods) {
    const item = node('li', { title: method.describe });
    item.append(
      node('bdi', { lang: 'he', dir: 'rtl' }, method.he),
      document.createTextNode(' · '),
      node('bdi', { dir: 'ltr' }, method.en),
      document.createTextNode(' — '),
      node('bdi', { dir: 'ltr' }, formatNumber(method.value)),
    );
    list.append(item);
  }
  details.append(list);
  wrap.append(details);
  return wrap;
}

function renderProblem(target: HTMLElement, problem: Problem, retry?: () => void): void {
  target.replaceChildren();
  target.append(node('span', { class: 'problem-title' }, problem.message));
  if (problem.hint) {
    target.append(document.createTextNode(' '), node('bdi', { class: 'problem-hint', dir: 'auto' }, problem.hint));
  }
  if (problem.retryable && retry) {
    const button = node('button', { type: 'button', class: 'retry' }, 'נסו שוב');
    button.addEventListener('click', retry);
    target.append(document.createTextNode(' '), button);
  }
}

function renderAssumed(
  result: HTMLElement,
  items: readonly AssumedItem[] | undefined,
  onSpelling: (typed: string, hebrew: string) => void,
): void {
  for (const assumed of assumedView(items)) {
    result.append(node('p', { class: 'assumed-line', dir: 'ltr', lang: 'en' }, assumed.line));
    if (assumed.others.length > 0) {
      const others = node('p', { class: 'assumed-others' });
      others.append(node('span', {}, 'צורות נוספות: '));
      for (const other of assumed.others) {
        const button = node('button', { type: 'button', class: 'spelling', 'aria-label': `חיפוש ${other.hebrew}` }, other.label);
        button.addEventListener('click', () => onSpelling(assumed.typed, other.hebrew));
        others.append(button);
      }
      result.append(others);
    }
  }
}

/** Adds the next page of matches to the list, until all of them are shown. */
function moreButton(list: HTMLElement, lookup: Lookup, load: (offset: number) => Promise<JsonResult<Lookup>>, onShown: (shown: number) => void): HTMLElement {
  let shown = lookup.offset + lookup.matches.length;
  const wrap = node('p', { class: 'share' });
  const button = node('button', { type: 'button', class: 'small' }, 'עוד תוצאות');
  const said = node('span', { class: 'copy-said', role: 'status' });
  wrap.append(button, said);
  button.addEventListener('click', () => {
    void (async () => {
      button.disabled = true;
      said.textContent = 'מחשב…';
      const response = await load(shown);
      button.disabled = false;
      if (!list.isConnected) return;
      if (!response.ok) {
        renderProblem(said, response.problem);
        return;
      }
      said.textContent = '';
      for (const match of response.data.matches) list.append(renderMatch(match, vortFromMatch(lookup, match)));
      shown += response.data.matches.length;
      onShown(shown);
      if (shown >= lookup.total || response.data.matches.length === 0) wrap.remove();
    })();
  });
  return wrap;
}

function renderLookup(
  lookup: Lookup,
  breakdown: Breakdown | null,
  onSpelling: (typed: string, hebrew: string) => void,
  load: (offset: number) => Promise<JsonResult<Lookup>>,
  onShown: (shown: number) => void,
): void {
  const result = byId('lookup-result');
  result.replaceChildren();
  renderAssumed(result, lookup.assumed, onSpelling);
  const head = node('p', { class: 'result-head' });
  head.append(document.createTextNode('הערך: '), node('strong', { class: 'value', dir: 'ltr' }, formatNumber(lookup.value)));
  result.append(head);
  if (lookup.text) result.append(node('p', { class: 'result-text', dir: 'rtl', lang: 'he' }, lookup.text));
  if (lookup.expression) {
    const terms = lookup.expression.terms.map((t) => `${t.text} = ${formatNumber(t.value)}`).join(' · ');
    result.append(
      node('p', { class: 'result-text', dir: 'rtl', lang: 'he' }, lookup.expression.text),
      node('p', { class: 'note', dir: 'rtl', lang: 'he' }, terms),
    );
  }
  result.append(node('p', { class: 'note', dir: 'rtl', lang: 'he' }, numberLine(lookup.value, lookup.number)));
  if (breakdown) result.append(renderBreakdown(breakdown));
  const matchList = (matches: Match[]): HTMLOListElement => {
    const list = node('ol', { class: 'matches' });
    for (const match of matches) list.append(renderMatch(match, vortFromMatch(lookup, match)));
    return list;
  };
  if (lookup.matches.length === 0) {
    result.append(node('p', { class: 'empty' }, lookup.filters.parsha ? 'לא נמצא ביטוי בעל ערך זה בפרשה.' : 'לא נמצא ביטוי בעל ערך זה בתנ״ך.'));
  } else {
    const list = matchList(lookup.matches);
    result.append(list);
    if (lookup.offset + lookup.matches.length < lookup.total) result.append(moreButton(list, lookup, load, onShown));
  }
  if (lookup.nearest) {
    result.append(node('p', { class: 'result-text' }, 'הערכים הקרובים ביותר שיש להם התאמות:'), matchList(lookup.nearest));
  }
  const notes = lookup.rarity?.note ? [lookup.rarity.note, ...lookup.notes] : lookup.notes;
  for (const note of notes) {
    const attrs = noteAttrs(note);
    result.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
  }
  result.hidden = false;
}

export function passageLine(p: ExplorePassage): string {
  return `סך הכול ${formatNumber(p.value)} · ${formatNumber(p.verseCount)} פסוקים`;
}

function renderExplored(explored: ExploreVerse | ExplorePassage): void {
  const result = byId('passage-result');
  result.replaceChildren();
  const source = node('p', { class: 'result-head' });
  source.append(
    node('bdi', { lang: 'he', dir: 'rtl' }, explored.source.he),
    document.createTextNode(' · '),
    node('bdi', { lang: 'en', dir: 'ltr' }, explored.source.en),
  );
  result.append(source);
  const list = node('ol', { class: 'matches' });
  if ('verses' in explored) {
    result.append(node('p', { class: 'result-head' }, passageLine(explored)));
    for (const verse of explored.verses) list.append(renderPasuk(verse.text, verse.english, verse.value, verse.source.he));
  } else {
    list.append(renderPasuk(explored.text, explored.english, explored.value, explored.source.he));
    for (const match of explored.sameValue) list.append(renderMatch(match));
  }
  result.append(list);
  result.hidden = false;
}

function renderPasuk(text: string, english: string | undefined, value: number, where: string): HTMLLIElement {
  const item = node('li', { class: 'match' });
  item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, text));
  if (english) item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, english));
  const meta = node('p', { class: 'match-meta' });
  meta.append(
    node('bdi', { dir: 'ltr', class: 'match-value' }, formatNumber(value)),
    document.createTextNode(' · '),
    node('bdi', { dir: 'rtl', lang: 'he' }, where),
  );
  item.append(meta);
  return item;
}

function renderPhrase(phrase: Phrase, turn: (offset: number) => void, onSpelling: (hebrew: string) => void): void {
  const result = byId('phrase-result');
  result.replaceChildren();
  renderAssumed(result, phrase.assumed, (_typed, hebrew) => onSpelling(hebrew));
  const list = node('ol', { class: 'matches' });
  for (const verse of phrase.verses) {
    const item = node('li', { class: 'match' });
    item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, verse.text));
    if (verse.english) item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, verse.english));
    const meta = node('p', { class: 'match-meta' });
    meta.append(
      node('bdi', { dir: 'rtl', lang: 'he' }, verse.source.he),
      document.createTextNode(' · '),
      node('bdi', { dir: 'ltr', lang: 'en' }, verse.source.en),
    );
    if (verse.times > 1) meta.append(document.createTextNode(` · ${formatNumber(verse.times)} פעמים`));
    if (verse.reading === 'kri') meta.append(document.createTextNode(' · קרי'));
    item.append(meta);
    list.append(item);
  }
  result.append(list);
  for (const note of phrase.notes) {
    const attrs = noteAttrs(note);
    result.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
  }
  const pages: [string, number, boolean][] = [
    ['הקודם', Math.max(0, phrase.offset - phrase.limit), phrase.offset > 0],
    ['הבא', phrase.offset + phrase.limit, phrase.offset + phrase.limit < phrase.total],
  ];
  for (const [label, offset, shown] of pages) {
    if (!shown) continue;
    const button = node('button', { type: 'button', class: 'retry' }, label);
    button.addEventListener('click', () => turn(offset));
    result.append(button);
  }
  result.hidden = false;
}

function renderCombine(data: Combine, onSpelling: (typed: string, hebrew: string) => void): void {
  const box = byId('combine-result');
  box.replaceChildren();
  renderAssumed(box, data.assumed, onSpelling);
  const list = node('ol', { class: 'matches' });
  for (const found of data.results) {
    const item = node('li', { class: 'match' });
    item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, found.expression));
    item.append(node('p', { class: 'match-meta', dir: 'ltr' }, `${found.arithmetic} = ${formatNumber(found.value)}`));
    item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, found.text));
    if (found.english) item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, found.english));
    const meta = node('p', { class: 'match-meta' });
    meta.append(
      node('bdi', { dir: 'rtl', lang: 'he' }, found.source.he),
      document.createTextNode(' · '),
      node('bdi', { dir: 'ltr', lang: 'en' }, found.source.en),
    );
    item.append(meta, vortButton(vortFromCombine(found)));
    list.append(item);
  }
  box.append(list);
  for (const note of data.notes) {
    const attrs = noteAttrs(note);
    box.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
  }
  box.hidden = false;
}

function renderSimcha(data: Simcha, onSpelling: (typed: string, hebrew: string) => void): void {
  const box = byId('simcha-result');
  box.replaceChildren();
  renderAssumed(box, data.assumed, onSpelling);
  const names = data.names.map((n) => `${n.text} = ${formatNumber(n.value)}`);
  if (names.length > 1) names.push(`יחד ${formatNumber(data.sum)}`);
  box.append(node('p', { class: 'result-text', dir: 'rtl', lang: 'he' }, names.join(' · ')));
  const when = [data.hebrewDate, data.parsha && `פרשת ${data.parsha.he}`].filter(Boolean).join(' · ');
  if (when) box.append(node('p', { class: 'result-head', dir: 'rtl', lang: 'he' }, when));
  const part = (title: string, items: HTMLElement[]): void => {
    if (items.length === 0) return;
    const list = node('ol', { class: 'matches' });
    list.append(...items);
    box.append(node('h3', {}, title), list);
  };
  const onPage = (name: string, m: PageMatch): HTMLElement => {
    const item = renderPasuk(m.text, m.english, m.value, m.where);
    item.append(vortButton(vortFromPage(name, m)));
    return item;
  };
  for (const { for: name, matches } of data.parshaMatches) part(`${name} בפרשה`, matches.map((m) => onPage(name, m)));
  const all = data.names.map((n) => n.text).join(' + ');
  const sum = { text: all, value: data.sum };
  part(`${all} בכל התנ״ך`, data.tanachMatches.map((m) => renderMatch(m, vortFromMatch(sum, m))));
  for (const pasuk of data.pesukim) {
    part(
      `פסוקים לשם ${pasuk.name}`,
      pasuk.verses.slice(0, 3).map((verse) => {
        const item = node('li', { class: 'match' });
        item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, verse.text));
        if (verse.english) item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, verse.english));
        item.append(node('p', { class: 'match-meta' }, `${verse.source.he} · ${verse.source.en}`));
        return item;
      }),
    );
  }
  if (data.daf) {
    const nameOf = (value: number): string => data.names.find((n) => n.value === value)?.text ?? all;
    part(`בדף היומי של אותו יום, ${data.daf.he} ${formatNumber(data.daf.daf)}`, data.dafMatches.map((m) => onPage(nameOf(m.value), m)));
  }
  if (data.tehillim) {
    box.append(node('h3', {}, `קאפיטל תהילים: ${formatNumber(data.tehillim.kapitel)}`));
    box.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, data.tehillim.firstVerse));
    if (data.tehillim.firstVerseEnglish) box.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, data.tehillim.firstVerseEnglish));
  }
  for (const note of data.notes) {
    const attrs = noteAttrs(note);
    box.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
  }
  box.hidden = false;
}

function renderToday(today: Today): void {
  const dl = byId<HTMLDListElement>('today-result');
  dl.replaceChildren();
  const add = (term: string, ...values: (Node | string)[]): void => {
    dl.append(node('dt', {}, term));
    const dd = node('dd');
    for (const value of values) dd.append(typeof value === 'string' ? document.createTextNode(value) : value);
    dl.append(dd);
  };
  add('תאריך עברי', node('bdi', { lang: 'he', dir: 'rtl' }, today.hebrew.he));
  const parsha = today.parsha.special ? `${today.parsha.he} — ${today.parsha.special}` : today.parsha.he;
  add(
    'פרשת השבוע',
    node('bdi', { lang: 'he', dir: 'rtl' }, parsha),
    ' · ',
    node('bdi', { dir: 'ltr', lang: 'en' }, today.parsha.en),
  );
  const daf = today.daf;
  add(
    'הדף היומי',
    node('bdi', { lang: 'he', dir: 'rtl' }, `${daf.he} ${formatNumber(daf.daf)}`),
    ' · ',
    node('bdi', { dir: 'ltr', lang: 'en' }, `${daf.en} ${daf.daf}${daf.approximate ? ' (approximate)' : ''}`),
  );
  if (today.find) {
    add(TODAY_FIND_TERM, node('bdi', { lang: 'he', dir: 'rtl' }, findLine(today.find)));
  }
  dl.hidden = false;
}

function renderCard(data: CardData): void {
  const canvas = byId<HTMLCanvasElement>('card-canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  drawCard(ctx, canvas.width, canvas.height, data);
  byId('card-body').hidden = false;
  byId('card-empty').hidden = true;
  canvas.setAttribute(
    'aria-label',
    `כרטיס: ${data.name}, ${formatNumber(data.value)}${data.phrase ? `, ${data.phrase}` : ''}`,
  );
}

function boot(): void {
  const form = byId<HTMLFormElement>('lookup-form');
  const qInput = byId<HTMLInputElement>('q');
  const withinInput = byId<HTMLSelectElement>('within');
  const keyInput = byId<HTMLInputElement>('key');
  const submit = byId<HTMLButtonElement>('lookup-submit');
  const status = byId('lookup-status');
  const result = byId('lookup-result');
  const todayStatus = byId('today-status');
  const todayResult = byId<HTMLDListElement>('today-result');

  const englishInput = byId<HTMLInputElement>('show-english');
  let shownQuery = '';
  let shownRef = '';
  let shownPhrase: { q: string; offset: number } | null = null;
  let shownCombine: Record<string, string> | null = null;
  let shownSimcha: Record<string, string> | null = null;
  let shared: SharedSearch | null = readShared(location.search);
  try {
    englishInput.checked = readShowEnglish(localStorage);
  } catch {
    englishInput.checked = true;
  }

  let key = '';
  try {
    key = readStoredKey(sessionStorage);
  } catch {
    key = '';
  }
  keyInput.value = key;
  if (!key) status.textContent = NO_KEY_LINE;

  function rememberKey(): void {
    const next = keyInput.value.trim();
    if (next === key) return;
    key = next;
    if (key && (shared || status.textContent === NO_KEY_LINE)) status.textContent = '';
    try {
      writeStoredKey(sessionStorage, key);
    } catch {
      return;
    }
  }

  async function loadToday(): Promise<void> {
    if (!key) {
      todayResult.hidden = true;
      todayStatus.textContent = 'הזינו מפתח API בתיבת המפתח שלמעלה כדי לראות את היום.';
      return;
    }
    todayStatus.textContent = 'טוען את היום…';
    const response = await requestJson<Today>('/v1/today', englishParams(englishInput.checked), key);
    if (!response.ok) {
      renderProblem(todayStatus, response.problem, () => void loadToday());
      return;
    }
    todayStatus.textContent = '';
    renderToday(response.data);
  }

  async function runLookup(raw: string): Promise<void> {
    const q = raw.trim();
    if (q === '') {
      result.hidden = true;
      status.textContent = 'הזינו מילה, שם או מספר.';
      return;
    }
    if (!key) {
      result.hidden = true;
      status.textContent = NO_KEY_LINE;
      return;
    }
    submit.disabled = true;
    status.textContent = 'מחשב…';
    result.hidden = true;
    const within = withinInput.value === '0' ? undefined : withinInput.value;
    const parsha = byId<HTMLInputElement>('lookup-parsha').value.trim();
    const page = (offset?: number) =>
      requestJson<Lookup>('/v1/lookup', { q, within, parsha, offset, ...englishParams(englishInput.checked) }, key);
    const [lookupResponse, breakdownResponse] = await Promise.all([
      page(),
      requestJson<Breakdown>('/v1/breakdown', { q }, key),
    ]);
    submit.disabled = false;
    if (!lookupResponse.ok) {
      renderProblem(status, lookupResponse.problem, () => void runLookup(q));
      return;
    }
    shownQuery = q;
    const lookup = lookupResponse.data;
    // A breakdown of arithmetic would add up every word and ignore the operators.
    const breakdown = breakdownResponse.ok && !lookup.expression ? breakdownResponse.data : null;
    const onShown = (shown: number): void => {
      status.textContent = shownLine(shown, lookup.total);
    };
    onShown(lookup.matches.length);
    const onSpelling = (typed: string, hebrew: string): void => {
      const next = lookup.expression ? replaceName(q, typed, hebrew) : hebrew;
      qInput.value = next;
      void runLookup(next);
    };
    renderLookup(lookup, breakdown, onSpelling, page, onShown);
    // The answer names the parsha it searched, so a link for "this week" does not move.
    result.append(shareButton('lookup', { q, parsha: lookup.filters.parsha, within }));
    renderCard(cardFromLookup(lookup, q));
  }

  async function runPassage(raw: string): Promise<void> {
    const ref = raw.trim();
    const passageStatus = byId('passage-status');
    byId('passage-result').hidden = true;
    if (ref === '') {
      passageStatus.textContent = 'הזינו פסוק או פרק.';
      return;
    }
    if (!key) {
      passageStatus.textContent = NO_KEY_LINE;
      return;
    }
    const button = byId<HTMLButtonElement>('passage-submit');
    button.disabled = true;
    passageStatus.textContent = 'מחשב…';
    const response = await requestJson<ExploreVerse | ExplorePassage>('/v1/verse', { ref, ...englishParams(englishInput.checked) }, key);
    button.disabled = false;
    if (!response.ok) {
      renderProblem(passageStatus, response.problem, () => void runPassage(ref));
      return;
    }
    shownRef = ref;
    passageStatus.textContent = '';
    renderExplored(response.data);
    byId('passage-result').append(shareButton('verse', { ref }));
  }

  byId<HTMLFormElement>('passage-form').addEventListener('submit', (event) => {
    event.preventDefault();
    rememberKey();
    void runPassage(byId<HTMLInputElement>('ref').value);
  });

  async function runPhrase(raw: string, offset: number): Promise<void> {
    const phraseStatus = byId('phrase-status');
    const phraseResult = byId('phrase-result');
    const q = raw.trim();
    phraseResult.hidden = true;
    if (q === '') {
      phraseStatus.textContent = 'הזינו מילה או ביטוי.';
      return;
    }
    if (!key) {
      phraseStatus.textContent = NO_KEY_LINE;
      return;
    }
    phraseStatus.textContent = 'מחפש…';
    const response = await requestJson<Phrase>('/v1/phrase', { q, limit: PHRASE_PAGE, offset, ...englishParams(englishInput.checked) }, key);
    if (!response.ok) {
      renderProblem(phraseStatus, response.problem, () => void runPhrase(q, offset));
      return;
    }
    shownPhrase = { q, offset };
    phraseStatus.textContent = phraseSummary(response.data);
    renderPhrase(
      response.data,
      (next) => void runPhrase(q, next),
      (hebrew) => {
        byId<HTMLInputElement>('phrase-q').value = hebrew;
        void runPhrase(hebrew, 0);
      },
    );
    phraseResult.append(shareButton('phrase', { q, offset }));
  }

  byId<HTMLFormElement>('phrase-form').addEventListener('submit', (event) => {
    event.preventDefault();
    rememberKey();
    void runPhrase(byId<HTMLInputElement>('phrase-q').value, 0);
  });

  function combineFromForm(): Record<string, string> {
    const value = (id: string): string => byId<HTMLInputElement>(id).value;
    return combineParams(value('combine-names'), value('combine-parsha'), value('combine-book'), value('combine-chapter'));
  }

  async function runCombine(params: Record<string, string>): Promise<void> {
    const status = byId('combine-status');
    const box = byId('combine-result');
    box.hidden = true;
    if (!key) {
      status.textContent = NO_KEY_LINE;
      return;
    }
    status.textContent = 'מחשב…';
    const response = await requestJson<Combine>('/v1/combine', { ...params, ...englishParams(englishInput.checked) }, key);
    if (!response.ok) {
      renderProblem(status, response.problem, () => void runCombine(params));
      return;
    }
    status.textContent = response.data.results.length === 0 ? 'אין תוצאות להצגה.' : '';
    shownCombine = params;
    renderCombine(response.data, (typed, hebrew) => {
      const names = replaceName(params.names, typed, hebrew);
      byId<HTMLInputElement>('combine-names').value = names;
      void runCombine({ ...params, names });
    });
    box.append(shareButton('combine', combineToShare(params, response.data.place)));
  }

  byId<HTMLFormElement>('combine-form').addEventListener('submit', (event) => {
    event.preventDefault();
    rememberKey();
    void runCombine(combineFromForm());
  });

  /** Fills in the search from the page's link and runs it, once there is a key to run it with. */
  function openShared(): void {
    if (!shared) return;
    const { kind, params } = shared;
    const fill = (id: string, value: string | undefined): void => {
      byId<HTMLInputElement>(id).value = value ?? '';
    };
    if (kind === 'lookup') {
      fill('q', params.q);
      fill('lookup-parsha', params.parsha);
      if ([...withinInput.options].some((o) => o.value === params.within)) withinInput.value = params.within;
    } else if (kind === 'verse') {
      fill('ref', params.ref);
    } else if (kind === 'phrase') {
      fill('phrase-q', params.q);
    } else if (kind === 'simcha') {
      for (const name of ['names', 'date', 'age']) fill(`simcha-${name}`, params[name]);
      const occasion = byId<HTMLSelectElement>('simcha-occasion');
      if ([...occasion.options].some((o) => o.value === params.occasion)) occasion.value = params.occasion;
    } else {
      for (const name of ['names', 'parsha', 'book', 'chapter']) fill(`combine-${name}`, params[name]);
    }
    if (!key) {
      status.textContent = 'הקישור פותח חיפוש. הזינו את מפתח ה-API בתיבת המפתח שלמעלה, והתוצאה תופיע.';
      return;
    }
    shared = null;
    if (kind === 'lookup') void runLookup(params.q);
    else if (kind === 'verse') void runPassage(params.ref);
    else if (kind === 'phrase') void runPhrase(params.q, /^\d+$/.test(params.offset ?? '') ? Number(params.offset) : 0);
    else if (kind === 'simcha') void runSimcha(simchaFromForm());
    else void runCombine(combineFromForm());
    byId({ lookup: 'lookup-status', simcha: 'simcha', verse: 'passage', phrase: 'phrase', combine: 'combine' }[kind]).scrollIntoView();
  }

  async function runSimcha(params: Record<string, string>): Promise<void> {
    const simchaStatus = byId('simcha-status');
    const box = byId('simcha-result');
    box.hidden = true;
    if (!params.names) {
      simchaStatus.textContent = 'הזינו שם אחד לפחות.';
      return;
    }
    if (!key) {
      simchaStatus.textContent = NO_KEY_LINE;
      return;
    }
    simchaStatus.textContent = 'מחשב…';
    const response = await requestJson<Simcha>('/v1/simcha', { ...params, ...englishParams(englishInput.checked) }, key);
    if (!response.ok) {
      renderProblem(simchaStatus, response.problem, () => void runSimcha(params));
      return;
    }
    simchaStatus.textContent = '';
    shownSimcha = params;
    renderSimcha(response.data, (typed, hebrew) => {
      const names = replaceName(params.names, typed, hebrew);
      byId<HTMLInputElement>('simcha-names').value = names;
      void runSimcha({ ...params, names });
    });
    box.append(shareButton('simcha', params));
  }

  function simchaFromForm(): Record<string, string> {
    const value = (name: string): string => byId<HTMLInputElement>(`simcha-${name}`).value.trim();
    return { names: value('names'), date: value('date'), occasion: value('occasion'), age: value('age') };
  }

  byId<HTMLFormElement>('simcha-form').addEventListener('submit', (event) => {
    event.preventDefault();
    rememberKey();
    void runSimcha(simchaFromForm());
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    rememberKey();
    void runLookup(qInput.value);
  });

  englishInput.addEventListener('change', () => {
    try {
      writeShowEnglish(localStorage, englishInput.checked);
    } catch {
      // Storage can be blocked; the switch still works for this visit.
    }
    void loadToday();
    if (shownQuery) void runLookup(shownQuery);
    if (shownRef) void runPassage(shownRef);
    if (shownPhrase) void runPhrase(shownPhrase.q, shownPhrase.offset);
    if (shownCombine) void runCombine(shownCombine);
    if (shownSimcha) void runSimcha(shownSimcha);
  });

  keyInput.addEventListener('input', rememberKey);
  keyInput.addEventListener('keydown', (event) => {
    // Enter would submit the empty lookup form; leaving the box runs the link's search instead.
    if (event.key !== 'Enter' || !shared) return;
    event.preventDefault();
    keyInput.blur();
  });
  keyInput.addEventListener('change', () => {
    rememberKey();
    if (key) openShared();
    void loadToday();
  });

  byId<HTMLButtonElement>('card-download').addEventListener('click', () => {
    const canvas = byId<HTMLCanvasElement>('card-canvas');
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = node('a', { href: url, download: 'parperaos-card.png' });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  });

  openShared();
  void loadToday();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
