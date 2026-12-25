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

/** A half that ends in a maqaf or a space closes its word. */
function endsWord(s: string): boolean {
  const last = s.at(-1);
  return last === '\u05BE' || last === ' ';
}

/**
 * Read the two halves of a mam-kq block starting at the opening span.
 * A maqaf or space closing one half closes the other half too, so the two
 * readings split into the same number of words (DESIGN 3).
 */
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
  if (!ksivWord && !kriWord) throw new Error('mam-kq without ksiv or kri part');
  const ksivText = ksivWord || kriWord;
  const kriText = kriWord || ksivWord;
  let ksivEnd = '';
  let kriEnd = '';
  if (endsWord(kriText) && !endsWord(ksivText)) ksivEnd = kriText.at(-1)!;
  else if (endsWord(ksivText) && !endsWord(kriText)) kriEnd = ksivText.at(-1)!;
  const kriMarks = [...kriText].filter(isMarkChar).join('');
  return { ksiv: ksivText + kriMarks + ksivEnd, kri: kriText + kriEnd, next: i + 1 };
}

export interface KqHalves {
  /** Ksiv half with the kri's marks and the pair's closing maqaf or space. */
  ksiv: string;
  /** Kri half with the pair's closing maqaf or space. */
  kri: string;
}

/** The two halves of every mam-kq block in a segment, in order. */
export function kqHalves(raw: string): KqHalves[] {
  const tokens = tokenizeMarkup(raw);
  const out: KqHalves[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!tokens[i].startsWith('<') || classOf(tokens[i]) !== 'mam-kq') continue;
    const inner = readKq(tokens, i);
    out.push({ ksiv: inner.ksiv, kri: inner.kri });
    i = inner.next - 1;
  }
  return out;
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
