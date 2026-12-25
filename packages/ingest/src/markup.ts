export const FOOTNOTE_SENTINEL = '\u0001';
export const KRI_OPEN = '\u0002';
export const KRI_CLOSE = '\u0003';

const DROPPED_CLASSES = new Set(['mam-spi-pe', 'mam-spi-samekh', 'mam-spi-invnun']);

export interface ParsedMarkup {
  /** Ksiv marked text; carries FOOTNOTE_SENTINEL where a footnote hangs. */
  ksiv: string;
  /** Kri marked text: each kri span is wrapped in KRI_OPEN..KRI_CLOSE. */
  kri: string;
  footnote: string | null;
}

const TOKEN_RE = /<[^>]+>|&[a-zA-Z]+;|[^<&]+|&/g;

function tokenizeMarkup(raw: string): string[] {
  return raw.match(TOKEN_RE) ?? [];
}

function classOf(tag: string): string {
  const m = /class="([^"]*)"/.exec(tag);
  return m ? m[1] : '';
}

function tagName(tag: string): string {
  const m = /^<\/?\s*([a-zA-Z0-9]+)/.exec(tag);
  return m ? m[1].toLowerCase() : '';
}

const SEPARATOR_MARKS = new Set(['\u05BE', '\u05C0', '\u05C3', '\u05C6']);

function isMarkChar(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  if (SEPARATOR_MARKS.has(ch)) return false;
  return cp >= 0x0591 && cp <= 0x05C7;
}

function stripBrackets(s: string): string {
  return s.replace(/[()[\]{}]/g, '');
}

/** Read the two halves of a mam-kq block starting at the opening span. */
function readKq(tokens: string[], start: number): { ksiv: string; kri: string; next: number } {
  const stack: string[] = [];
  const ksivParts: string[] = [];
  const kriParts: string[] = [];
  let i = start;
  let closed = false;
  for (; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith('<')) {
      if (tok.startsWith('</')) {
        stack.pop();
        if (stack.length === 0) {
          closed = true;
          break;
        }
        continue;
      }
      const name = tagName(tok);
      if (name === 'br') continue;
      stack.push(classOf(tok) || name);
      continue;
    }
    const innermost = [...stack].reverse().find((c) => c.startsWith('mam-kq'));
    if (innermost === 'mam-kq-k') ksivParts.push(tok.startsWith('&') ? ' ' : tok);
    else if (innermost === 'mam-kq-q') kriParts.push(tok.startsWith('&') ? ' ' : tok);
  }
  if (!closed) throw new Error('Unbalanced mam-kq span');
  const ksivWord = stripBrackets(ksivParts.join(''));
  const kriWord = stripBrackets(kriParts.join(''));
  if (!ksivWord || !kriWord) throw new Error('mam-kq without ksiv or kri part');
  const kriMarks = [...kriWord].filter(isMarkChar).join('');
  return { ksiv: ksivWord + kriMarks, kri: kriWord, next: i + 1 };
}

/**
 * Turn one Girsa Tanach segment into marked text. Tags, parsha marks, footnotes
 * and the kri/ksiv brackets go; letters, teamim and maqaf stay.
 */
export function parseMarkup(raw: string): ParsedMarkup {
  const tokens = tokenizeMarkup(raw);
  const ksiv: string[] = [];
  const kri: string[] = [];
  const note: string[] = [];
  const stack: string[] = [];

  const inFootnote = () => stack.includes('footnote');
  const inDrop = () => stack.some((c) => DROPPED_CLASSES.has(c) || c === 'footnote-marker');

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startsWith('<')) {
      if (tok.startsWith('</')) {
        stack.pop();
        continue;
      }
      const name = tagName(tok);
      const cls = classOf(tok);
      if (name === 'br') continue;
      if (name === 'sup' && cls === 'footnote-marker') {
        stack.push('footnote-marker');
        ksiv.push(FOOTNOTE_SENTINEL);
        kri.push(FOOTNOTE_SENTINEL);
        continue;
      }
      if (name === 'i' && cls === 'footnote') {
        stack.push('footnote');
        continue;
      }
      if (cls === 'mam-kq') {
        const inner = readKq(tokens, i);
        ksiv.push(inner.ksiv);
        kri.push(KRI_OPEN + inner.kri + KRI_CLOSE);
        i = inner.next - 1;
        continue;
      }
      stack.push(cls || name);
      continue;
    }
    if (tok === '&nbsp;' || tok === '&thinsp;') {
      if (inFootnote()) note.push(' ');
      else if (!inDrop()) {
        ksiv.push(' ');
        kri.push(' ');
      }
      continue;
    }
    if (tok.startsWith('&')) {
      if (inFootnote()) note.push(tok);
      else if (!inDrop()) {
        ksiv.push(tok);
        kri.push(tok);
      }
      continue;
    }
    if (inFootnote()) {
      note.push(tok);
      continue;
    }
    if (inDrop()) continue;
    ksiv.push(tok);
    kri.push(tok);
  }
  const footnote = note.length ? note.join('').trim() : null;
  return { ksiv: ksiv.join(''), kri: kri.join(''), footnote };
}

/** Replace the word that carries the footnote sentinel and drop the sentinel. */
export function replaceFootnoteWord(marked: string, replacement: string | null): string {
  const at = marked.indexOf(FOOTNOTE_SENTINEL);
  if (at < 0) return marked;
  if (replacement === null) return marked.slice(0, at) + marked.slice(at + 1);
  let start = at;
  while (start > 0) {
    const ch = marked[start - 1];
    const cp = ch.codePointAt(0)!;
    const isLetter = cp >= 0x05D0 && cp <= 0x05EA;
    if (!isLetter && !isMarkChar(ch)) break;
    start--;
  }
  return marked.slice(0, start) + replacement + marked.slice(at + 1);
}
