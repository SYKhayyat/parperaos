import http from 'node:http';
import https from 'node:https';
import {
  ARITHMETIC,
  arithmetic,
  gematria, stripNikud, foldFinal, hebrewLetters, dafForDate, METHODS, textForValue,
} from './gematria.mjs';

const BOOKS = {
  genesis: 50, exodus: 40, leviticus: 27, numbers: 36, deuteronomy: 34, joshua: 24, judges: 21,
  isaiah: 66, jeremiah: 52, ezekiel: 48, psalms: 150, proverbs: 31, job: 42, ruth: 4, esther: 10,
  daniel: 12, ezra: 10, nehemiah: 13,
};
const HEBREW_ONLY = /^[\u05d0-\u05ea\u0591-\u05bd\u05bf-\u05c7\s\u05be]+$/;

const ENGLISH = {
  'genesis 1:1': 'In the beginning God created the heaven and the earth.',
  'genesis 1:2': 'Now the earth was unformed and void, and darkness was upon the face of the deep; and the spirit of God hovered over the face of the waters.',
  'genesis 1:3': 'And God said: ‘Let there be light.’ And there was light.',
  'genesis 1:4': 'And God saw the light, that it was good; and God divided the light from the darkness.',
  'psalms 13:1': 'For the Leader. A Psalm of David.',
  'psalms 23:1': 'A Psalm of David. The LORD is my shepherd; I shall not want.',
};

const ENGLISH_TOOLS = new Set([
  'gematria_lookup',
  'solve_gematria_equation',
  'connect_names',
  'combine_names',
  'name_pasuk',
  'simcha_vort',
  'find_acrostic',
  'find_phrase',
  'explore_verse',
  'match_daf_yomi',
  'gematria_today',
  'search_baal_haturim',
]);

const ENGLISH_INPUT_TOOLS = new Set([
  'gematria_lookup',
  'gematria_breakdown',
  'check_gematria_claim',
  'connect_names',
  'combine_names',
  'name_pasuk',
  'simcha_vort',
  'find_acrostic',
  'find_phrase',
  'match_daf_yomi',
  'gematria_today',
]);

function englishFor(book, chapter, verse, lies) {
  if (lies.noEnglish) return undefined;
  const text = ENGLISH[`${book} ${chapter}:${verse}`];
  if (text === undefined) return undefined;
  return lies.wrongEnglish ? `${text} (wrong)` : text;
}

function addEnglish(obj, book, chapter, verse, lies) {
  const english = englishFor(book, chapter, verse, lies);
  return english === undefined ? obj : { ...obj, english };
}

const CHAPTER_LENGTHS = { 'genesis 1': 31, 'psalms 23': 6, 'psalms 119': 176 };

function sendPassage(res, [, name, chapterText, fromText, toText], lies) {
  const book = name.toLowerCase();
  const chapter = Number(chapterText);
  const error = (status, code, message, hint) => sendJson(res, status, { error: { code, message, hint } });
  if (!BOOKS[book] || chapter < 1 || chapter > BOOKS[book]) return error(400, 'not_found', 'No such chapter.', 'Check the book and chapter.');
  const length = CHAPTER_LENGTHS[`${book} ${chapter}`] ?? 20;
  const from = fromText === undefined ? 1 : Number(fromText);
  const to = toText === undefined ? length : Number(toText);
  if (to > length) return error(400, 'not_found', `The chapter ends at verse ${length}.`, 'Ask for a shorter range.');
  if (to - from + 1 > 90) return error(400, 'bad_reference', 'At most 90 verses can be read at once.', 'Ask for part of it.');
  const text = 'בראשית ברא אלהים';
  const verses = [];
  for (let verse = from; verse <= to; verse += 1) {
    const at = { book, chapter, verse, en: `${name} ${chapter}:${verse}`, he: `${book} ${chapter}:${verse}` };
    const english = lies.noEnglish ? undefined : (englishFor(book, chapter, verse, lies) ?? 'And it was so.');
    verses.push({ source: at, text, value: gematria(text), ...(english === undefined ? {} : { english }) });
  }
  const total = verses.reduce((sum, v) => sum + v.value, 0);
  return sendJson(res, 200, {
    source: { ...verses[0].source, en: toText === undefined ? `${name} ${chapter}` : `${name} ${chapter}:${from}-${to}` },
    verses,
    verseCount: verses.length,
    value: lies.wrongTotal ? total + 1 : total,
    letterCount: hebrewLetters(text).length * verses.length,
    wordCount: text.split(' ').length * verses.length,
  });
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

function source(book = 'genesis', chapter = 1, verse = 1) {
  return { book, chapter, verse, en: `Genesis ${chapter}:${verse}`, he: `בראשית ${chapter}:${verse}` };
}

function rarity() {
  return { distinctTexts: 120, percent: 2.5, label: 'rare', note: 'Rare among Tanach texts.' };
}

function matchesFor(value, hints = [], lies = {}) {
  const texts = [...hints];
  for (const c of ['אל שדי', 'נחש', 'משיח', 'בראשית', 'תורה', 'משה', 'ישראל']) {
    if (gematria(c) === value && !texts.includes(c)) texts.push(c);
  }
  if (!texts.length) texts.push(textForValue(value));
  else if (gematria(texts[0]) !== value) texts.unshift(textForValue(value));
  const matches = [...new Set(texts)].slice(0, value === 2701 ? 19 : 20).map((text) =>
    addEnglish(
      {
        text,
        value,
        kind: 'sequence',
        words: text.split(' ').length,
        occurrences: 1,
        source: source(),
        isUnit: true,
      },
      'genesis', 1, 1, lies,
    ),
  );
  if (value === 2701) {
    matches.unshift(
      addEnglish(
        {
          text: 'בראשית ברא אלהים את השמים ואת הארץ',
          value: 2701,
          kind: 'verse',
          words: 7,
          occurrences: 1,
          source: source('genesis', 1, 1),
          isUnit: true,
        },
        'genesis', 1, 1, lies,
      ),
    );
  }
  return matches;
}

function pageMatch(value, where = 'Temurah 4a', lies = {}) {
  const match = { text: textForValue(value), value, words: 1, isUnit: true, where };
  if (!where.includes(':')) return match;
  return addEnglish(match, 'genesis', 1, 1, lies);
}

function evalTerm(text) {
  const t = text.trim();
  if (/^\d+$/.test(t)) return Number(t);
  return gematria(t);
}

function evalExpression(expr) {
  const parts = expr.split(/([+-])/);
  let sign = 1;
  let total = 0;
  for (const raw of parts) {
    const t = raw.trim();
    if (!t) continue;
    if (t === '+') { sign = 1; continue; }
    if (t === '-') { sign = -1; continue; }
    const m = t.match(/^(\d+(?:\.\d+)?)\s*\*\s*(.+)$/);
    if (m) total += sign * Number(m[1]) * evalTerm(m[2]);
    else total += sign * evalTerm(t);
  }
  return total;
}

function parseTerms(side) {
  const parts = side.split(/([+-])/);
  const terms = [];
  let sign = 1;
  for (const raw of parts) {
    const t = raw.trim();
    if (!t) continue;
    if (t === '+') { sign = 1; continue; }
    if (t === '-') { sign = -1; continue; }
    const m = t.match(/^(\d+(?:\.\d+)?)\s*\*\s*(.+)$/);
    const factor = m ? sign * Number(m[1]) : sign;
    const text = m ? m[2].trim() : t;
    terms.push({ text, value: evalTerm(text), factor });
  }
  return terms;
}

function isHebrewText(v, { min = 1, max = 100 } = {}) {
  if (typeof v !== 'string') return false;
  if (!HEBREW_ONLY.test(v)) return false;
  const letters = hebrewLetters(v);
  return letters.length >= min && letters.length <= max;
}

function isInt(v, min, max) {
  if (typeof v !== 'string' || !/^\d+$/.test(v)) return false;
  const n = Number(v);
  return n >= min && n <= max;
}

function validRef(v) {
  if (typeof v !== 'string') return false;
  const m = v.match(/^([A-Za-z]+) (\d+):(\d+)$/);
  if (!m) return false;
  const book = m[1].toLowerCase();
  const ch = Number(m[2]);
  const vv = Number(m[3]);
  if (!BOOKS[book]) return false;
  return ch >= 1 && ch <= BOOKS[book] && vv >= 1 && vv <= 176;
}

function validDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return false;
  return Date.UTC(y, m - 1, d) >= Date.UTC(1975, 5, 24);
}

function validTz(v) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: v });
    return true;
  } catch {
    return false;
  }
}

const LATIN_LETTER = /[A-Za-z]/;
const HEBREW_LETTER = /[\u05d0-\u05ea]/;

const NAMES = {
  moshe: { used: 'משה', name_list: true, others: ['מושה'] },
  moses: { used: 'משה', name_list: true, others: ['מושה'] },
  sarah: { used: 'שרה', name_list: true, others: ['שרי'] },
  sara: { used: 'שרה', name_list: true, others: ['שרי'] },
  avraham: { used: 'אברהם', name_list: true, others: [] },
  abraham: { used: 'אברהם', name_list: true, others: [] },
  chaim: { used: 'חיים', name_list: true, others: [] },
  elul: { used: 'אלול', name_list: false, others: [] },
};

const TRANSLIT = [
  ['sh', 'ש'], ['ch', 'ח'], ['tz', 'צ'], ['ts', 'צ'], ['th', 'ת'], ['ph', 'פ'], ['kh', 'ח'],
  ['oo', 'ו'], ['ee', 'י'], ['ou', 'ו'],
  ['a', 'א'], ['b', 'ב'], ['c', 'כ'], ['d', 'ד'], ['e', 'ה'], ['f', 'פ'], ['g', 'ג'], ['h', 'ה'],
  ['i', 'י'], ['j', 'ג'], ['k', 'ק'], ['l', 'ל'], ['m', 'מ'], ['n', 'נ'], ['o', 'ו'], ['p', 'פ'],
  ['q', 'ק'], ['r', 'ר'], ['s', 'ס'], ['t', 'ט'], ['u', 'ו'], ['v', 'ו'], ['w', 'ו'], ['x', 'קס'],
  ['y', 'י'], ['z', 'ז'],
];

function transliterate(word) {
  const key = word.toLowerCase().replace(/['`’\-]/g, '');
  if (!key) return null;
  const known = NAMES[key];
  if (known) return known;
  let out = '';
  for (let i = 0; i < key.length; ) {
    const pair = TRANSLIT.find(([latin]) => latin.length === 2 && key.startsWith(latin, i));
    if (pair) {
      out += pair[1];
      i += 2;
      continue;
    }
    const single = TRANSLIT.find(([latin]) => latin.length === 1 && key.startsWith(latin, i));
    if (!single) return null;
    out += single[1];
    i += 1;
  }
  return { used: out, name_list: false, others: [] };
}

function assumedItemFor(text, resolved) {
  const used = resolved.map((r) => r.used).join(' ');
  const others = [];
  for (let i = 0; i < resolved.length; i++) {
    for (const other of resolved[i].others) {
      const words = resolved.map((r) => r.used);
      words[i] = other;
      const hebrew = words.join(' ');
      others.push({ hebrew, value: gematria(hebrew) });
    }
  }
  return {
    typed: text.trim(),
    used,
    value: gematria(used),
    from: resolved.every((r) => r.name_list) ? 'name_list' : 'transliteration',
    others: others.slice(0, 3),
  };
}

function readText(raw, { max = 100 } = {}) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const hasDigit = /[0-9]/.test(trimmed);
  const hasLatin = LATIN_LETTER.test(trimmed);
  const hasHebrew = HEBREW_LETTER.test(trimmed);
  if (hasDigit && (hasLatin || hasHebrew)) return null;
  if (hasLatin && hasHebrew) return null;
  if (!hasLatin) {
    return isHebrewText(trimmed, { max }) ? { hebrew: trimmed, assumed: null } : null;
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const resolved = parts.map(transliterate);
  if (resolved.some((r) => r === null)) return null;
  const used = resolved.map((r) => r.used).join(' ');
  const count = hebrewLetters(used).length;
  if (count < 1 || count > max) return null;
  return { hebrew: used, assumed: assumedItemFor(trimmed, resolved) };
}

function assumedNote(a) {
  const guess = a.from === 'transliteration' ? ' It is a guess by transliteration: check it.' : '';
  return `Read "${a.typed}" as ${a.used} (${a.value}).${guess}`;
}

function withAssumed(body, assumed, lies = {}) {
  if (!assumed || lies.noAssumed) return body;
  const list = (Array.isArray(assumed) ? assumed : [assumed]).filter(Boolean);
  if (list.length === 0) return body;
  const next = { ...body, assumed: list };
  if (Array.isArray(body.notes)) next.notes = [...body.notes, ...list.map(assumedNote)];
  return next;
}

/** Reads every English name in a text as Hebrew; null when one cannot be read. */
function hebraize(text) {
  const assumed = [];
  let bad = false;
  const read = text.replace(/[A-Za-z][A-Za-z'’`\-]*/g, (word) => {
    const r = transliterate(word);
    if (r === null) {
      bad = true;
      return '';
    }
    assumed.push({
      typed: word,
      used: r.used,
      value: gematria(r.used),
      from: r.name_list ? 'name_list' : 'transliteration',
      others: r.others.map((h) => ({ hebrew: h, value: gematria(h) })),
    });
    return r.used;
  });
  return bad ? null : { text: read, assumed };
}

function readQ(v) {
  if (typeof v !== 'string' || v === '') return null;
  if (/^\d+$/.test(v)) {
    const n = Number(v);
    return n >= 1 && n <= 1000000 ? { kind: 'number', value: n, assumed: null } : null;
  }
  const read = readText(v, { max: 100 });
  return read === null ? null : { kind: 'text', hebrew: read.hebrew, assumed: read.assumed };
}

function numberOf(value, lies) {
  let hebrew = '';
  let rest = value;
  for (const [letter, worth] of [['ת', 400], ['ש', 300], ['ר', 200], ['ק', 100], ['צ', 90], ['פ', 80], ['ע', 70], ['ס', 60], ['נ', 50], ['מ', 40], ['ל', 30], ['כ', 20], ['י', 10], ['ט', 9], ['ח', 8], ['ז', 7], ['ו', 6], ['ה', 5], ['ד', 4], ['ג', 3], ['ב', 2], ['א', 1]]) {
    while (rest >= worth) { hebrew += letter; rest -= worth; }
  }
  const factors = [];
  for (let a = 2; a * a <= value; a++) if (value % a === 0) factors.push([a, value / a]);
  if (lies.factorMissing) factors.pop();
  const year = value >= 100 && value <= 999 ? value + 5000 : value;
  return { hebrew, factors, ...(year >= 5000 && year <= 6000 ? { year: { hebrew: year, civil: `${year - 3761}-${year - 3760}` } } : {}) };
}

function pageOf(matches, params, lies) {
  const limit = Number(params.get('limit') ?? 20);
  const offset = Number(params.get('offset') ?? 0);
  const from = lies.offsetIgnored ? 0 : offset;
  return { matches: matches.slice(from, from + limit), limit, offset };
}

const ALLOWED = {
  '/v1/lookup': ['q', 'book', 'section', 'parsha', 'il', 'words', 'method', 'limit', 'offset', 'within', 'english'],
  '/v1/breakdown': ['q'],
  '/v1/check': ['claim'],
  '/v1/solve': ['equation', 'limit', 'offset', 'within', 'english'],
  '/v1/connect': ['names', 'english'],
  '/v1/combine': ['names', 'parsha', 'il', 'book', 'chapter', 'limit', 'use_all', 'english'],
  '/v1/name-pasuk': ['name', 'english'],
  '/v1/simcha': ['names', 'date', 'parsha', 'occasion', 'age', 'il', 'english'],
  '/v1/acrostic': ['letters', 'end', 'english'],
  '/v1/phrase': ['q', 'limit', 'offset', 'english'],
  '/v1/skips': ['word', 'book', 'max_skip'],
  '/v1/verse': ['ref', 'english'],
  '/v1/baal-haturim': ['ref', 'q', 'english'],
  '/v1/daf': ['q', 'ref', 'date', 'tz', 'il', 'english'],
  '/v1/today': ['q', 'date', 'tz', 'il', 'english'],
  '/v1/health': [],
};

function makeServer(tls, handler) {
  return tls ? https.createServer(tls, handler) : http.createServer(handler);
}

function startApi(port, baseLies, tls, key) {
  return makeServer(tls, (req, res) => {
    let lies = baseLies;
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    if (!req.url.startsWith('http') && url.rawQuery) {
      // parsed below
    }
    if (!lies.authBypass && !authorized(req, key)) {
      return sendJson(res, 401, { error: { code: 'unauthorized', message: 'A key is required.', hint: 'Send Authorization: Bearer <key>.' } }, { 'WWW-Authenticate': 'Bearer' });
    }
    if (req.method !== 'GET') {
      return sendJson(res, 405, { error: { code: 'method_not_allowed', message: 'Only GET is allowed.', hint: 'Use GET.' } }, { Allow: 'GET, HEAD' });
    }
    if (path === '/') return sendJson(res, 200, { routes: ['/v1/lookup', '/v1/health'] });
    if (path === '/v1/openapi.json') return sendJson(res, 200, { openapi: '3.1.0', paths: {} });
    if (path === '/v1/health') {
      if (url.searchParams.has('zzz_unknown')) return sendApiError(res, path, lies, 400, 'bad_parameter', 'Unknown parameter.', 'Allowed parameters: none.');
      return sendJson(res, 200, { ok: true, corpus: 'Tanach', counts: { verses: 23202 } });
    }
    const allowed = ALLOWED[path];
    if (!allowed) {
      return sendJson(res, 404, { error: { code: 'not_found', message: 'No such route.', hint: 'Try /v1/health.' } });
    }
    const rawPairs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1).split('&') : [];
    const params = new Map();
    for (const pair of rawPairs) {
      const rawKey = pair.split('=')[0];
      let k;
      try { k = decodeURIComponent(rawKey); } catch { return sendApiError(res, path, lies, 400, 'bad_parameter', 'Bad percent-encoding.', 'Percent-encode the parameter name properly.'); }
      if (!allowed.includes(k)) {
        return sendApiError(res, path, lies, 400, 'bad_parameter', `Unknown parameter ${k}.`, `Allowed parameters: ${allowed.join(', ') || 'none'}.`);
      }
      if (params.has(k)) {
        return sendApiError(res, path, lies, 400, 'bad_parameter', `Repeated parameter ${k}.`, 'Send each parameter once.');
      }
      let v;
      try { v = decodeURIComponent(pair.slice(rawKey.length + 1)); } catch { return sendApiError(res, path, lies, 400, 'bad_parameter', 'Bad percent-encoding.', 'Percent-encode the value properly.'); }
      if (v.includes('\u0000')) return sendApiError(res, path, lies, 400, 'bad_parameter', 'Null byte in parameter.', 'Send plain Hebrew text or a number.');
      params.set(k, v);
    }

    const fail = (status, code, message, hint) => sendApiError(res, path, lies, status, code, message, hint);
    const flag = params.get('english');
    if (flag !== undefined && !['true', 'false'].includes(flag)) return fail(400, 'bad_parameter', 'english must be true or false.', 'Send english=true or english=false.');
    if (flag === 'false' && !lies.ignoreEnglishFlag) lies = { ...lies, noEnglish: true };

    if (path === '/v1/lookup') {
      const q = params.get('q');
      if (q === undefined || q === '') return fail(400, 'missing_parameter', 'q is required.', 'Send q= a number, a Hebrew word or a name.');
      const he = ARITHMETIC.test(q) ? hebraize(q) : undefined;
      const worked = he && arithmetic(he.text);
      if (he === null || worked === null || worked < 1) return fail(400, 'bad_expression', 'The expression does not come out to a positive whole number.', 'Change the expression.');
      const read = he ? { kind: 'number', value: worked, assumed: he.assumed } : readQ(q);
      if (read === null) return fail(400, 'bad_parameter', 'q is not a number, Hebrew text or an English name.', 'Send a number, Hebrew letters or an English spelling such as Moshe.');
      if (params.has('book') && !BOOKS[params.get('book')]) return fail(400, 'bad_parameter', 'Unknown book.', 'Send a Tanach book slug.');
      if (params.has('section') && !['torah', 'neviim', 'ksuvim'].includes(params.get('section'))) return fail(400, 'bad_parameter', 'Unknown section.', 'Use torah, neviim or ktsuvim.');
      const thisWeek = params.get('parsha') === 'this week';
      if (params.has('parsha') && !thisWeek && !/^[a-z-]{2,30}$/.test(params.get('parsha'))) return fail(400, 'bad_parameter', 'Unknown parsha.', 'Send a parsha slug.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      if (params.has('words') && !isInt(params.get('words'), 1, 5)) return fail(400, 'bad_parameter', 'words must be 1..5.', 'Use a whole number from 1 to 5.');
      if (params.has('method') && !METHODS.includes(params.get('method'))) return fail(400, 'unknown_method', 'Unknown method.', `Use one of: ${METHODS.join(', ')}.`);
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      if (params.has('offset') && !isInt(params.get('offset'), 0, Number.MAX_SAFE_INTEGER)) return fail(400, 'bad_parameter', 'offset must be 0 or more.', 'Use a whole number.');
      if (params.has('within') && !isInt(params.get('within'), 0, 10)) return fail(400, 'bad_parameter', 'within must be 0..10.', 'Use a whole number from 0 to 10.');
      const isNumber = read.kind === 'number';
      const hebrew = isNumber ? '' : read.hebrew;
      let value = isNumber ? read.value : gematria(hebrew);
      if (lies.wrongValue) value += 1;
      const matches = matchesFor(value, isNumber ? [] : [hebrew], lies);
      const expression = he && {
        text: q,
        terms: he.text.split(/[+*/×−()-]/).map((t) => t.trim()).filter(Boolean).map((text) => ({ text, value: evalTerm(text) })),
        result: value,
      };
      const method = params.get('method') ?? 'standard';
      if (Number(params.get('within') ?? 0) > 0) {
        for (const m of matches) m.difference = m.value - value + (lies.wrongDifference ? 1 : 0);
      }
      const { matches: page, limit, offset } = pageOf(matches, params, lies);
      return sendJson(res, 200, withAssumed({
        query: q, kind: isNumber ? 'number' : 'text', text: isNumber ? null : hebrew, value, expression,
        number: numberOf(value, lies), method, count: page.length, total: matches.length, limit, offset, matches: page,
        rarity: method === 'standard' && !lies.rarityNullOnStandard ? rarity() : null,
        appearsInTanach: matches[0] ?? null,
        filters: thisWeek ? { parsha: 'vayechi' } : {},
        notes: thisWeek && !lies.weekUnsaid ? ["This week's parsha is Vayechi, read on Shabbos 2026-12-26."] : [],
      }, read.assumed, lies));
    }
    if (path === '/v1/breakdown') {
      const q = params.get('q');
      if (q === undefined || q === '') return fail(400, 'missing_parameter', 'q is required.', 'Send text to break down.');
      const read = readText(q, { max: 100 });
      if (read === null) return fail(400, 'bad_parameter', 'q must be Hebrew text or an English spelling.', 'Send Hebrew letters or an English spelling such as Moshe.');
      const text = read.hebrew;
      const letters = [...stripNikud(text)].filter((ch) => /[\u05d0-\u05ea]/.test(ch));
      const words = text.split(/\s+/).filter(Boolean);
      const total = gematria(text);
      return sendJson(res, 200, withAssumed({
        text, letterCount: letters.length, wordCount: words.length,
        standard: {
          letters: letters.map((letter) => ({ letter, value: gematria(letter) })),
          words: words.map((word) => ({ word, value: gematria(word) })),
          total,
        },
        methods: METHODS.map((id) => ({ id, he: id, en: id, value: total, describe: `The ${id} method gives ${total}.` })),
      }, read.assumed, lies));
    }
    if (path === '/v1/check') {
      const claim = params.get('claim');
      if (claim === undefined || claim === '') return fail(400, 'missing_parameter', 'claim is required.', 'Send a claim like משיח = נחש.');
      const he = hebraize(claim);
      if (he === null || !claim.includes('=') || !/^[\u05d0-\u05ea\u0591-\u05bd\u05bf-\u05c7\s\u05be\d+\-+*.=()/×−]+$/.test(he.text)) {
        return fail(400, 'bad_claim', 'The claim is not a gematria equation.', 'Send A = B, terms joined with + or -.');
      }
      const parts = he.text.split('=');
      if (parts.length !== 2) return fail(400, 'bad_claim', 'The claim needs one =.', 'Send A = B.');
      const [left, right] = parts.map((s) => s.trim());
      const lv = ARITHMETIC.test(left) && /[()/×]/.test(left) ? arithmetic(left) : evalExpression(left);
      const rv = ARITHMETIC.test(right) && /[()/×]/.test(right) ? arithmetic(right) : evalExpression(right);
      const correct = lv === rv;
      return sendJson(res, 200, withAssumed({
        claim,
        sides: [
          { expression: left, value: lv, terms: parseTerms(left) },
          { expression: right, value: rv, terms: parseTerms(right) },
        ],
        correct,
        difference: Math.abs(lv - rv),
        worksWith: [{ method: 'standard', en: 'Standard', note: 'Standard gematria.' }],
        methodsTried: 1,
        rarity: rarity(),
        verdict: correct ? 'The sums agree.' : 'The sums do not agree.',
      }, he.assumed, lies));
    }
    if (path === '/v1/solve') {
      const equation = params.get('equation');
      if (equation === undefined || equation === '') return fail(400, 'missing_parameter', 'equation is required.', 'Send משה + ? = תורה.');
      if (!equation.includes('=') || !equation.includes('?')) {
        return fail(400, 'bad_parameter', 'The equation needs = and exactly one ?.', 'Send משה + ? = תורה.');
      }
      if (LATIN_LETTER.test(equation)) {
        return fail(400, 'bad_parameter', 'The equation must be in Hebrew letters.', 'Send the words in Hebrew, e.g. משה + ? = תורה.');
      }
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      if (params.has('offset') && !isInt(params.get('offset'), 0, Number.MAX_SAFE_INTEGER)) return fail(400, 'bad_parameter', 'offset must be 0 or more.', 'Use a whole number.');
      if (params.has('within') && !isInt(params.get('within'), 0, 10)) return fail(400, 'bad_parameter', 'within must be 0..10.', 'Use a whole number from 0 to 10.');
      const [left, right] = equation.split('=').map((s) => s.trim());
      const inLeft = left.includes('?');
      const unknownValue = evalExpression(inLeft ? right : left) - evalExpression((inLeft ? left : right).replace('?', '0'));
      const matches = matchesFor(unknownValue, [], lies);
      return sendJson(res, 200, { equation, unknownValue, total: matches.length, ...pageOf(matches, params, lies), notes: [] });
    }
    if (path === '/v1/connect') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send two names separated by a comma.');
      const rawNames = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (rawNames.length < 2 || rawNames.length > 5) return fail(400, 'bad_parameter', 'names needs 2..5 names.', 'Send two to five names.');
      const reads = rawNames.map((n) => readText(n));
      if (reads.some((r) => r === null)) return fail(400, 'bad_parameter', 'A name is not Hebrew or an English name.', 'Send Hebrew names or English spellings such as Moshe.');
      const names = reads.map((r) => r.hebrew);
      const assumed = reads.map((r) => r.assumed).filter(Boolean);
      const named = names.map((text) => ({ text, value: gematria(text) }));
      const sum = named.reduce((a, n) => a + n.value, 0);
      return sendJson(res, 200, withAssumed({
        names: named, sum, difference: named.length === 2 ? Math.abs(named[0].value - named[1].value) : null,
        sameValue: new Set(named.map((n) => n.value)).size === 1,
        sumMatches: matchesFor(sum, [], lies),
        bridges: named.length >= 2 ? [{ from: named[0].text, to: named[1].text, gap: Math.abs(named[0].value - named[1].value), matches: matchesFor(Math.abs(named[0].value - named[1].value), [], lies) }] : [],
        sharedByMethod: [], notes: [],
      }, assumed, lies));
    }
    if (path === '/v1/combine') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send two to six names separated by commas.');
      const rawNames = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (rawNames.length < 2 || rawNames.length > 6) return fail(400, 'bad_parameter', 'names needs 2..6 names.', 'Send two to six names.');
      const reads = rawNames.map((n) => readText(n));
      if (reads.some((r) => r === null)) return fail(400, 'bad_parameter', 'A name is not Hebrew or an English name.', 'Send Hebrew names or English spellings such as Moshe.');
      const names = reads.map((r) => r.hebrew);
      const assumed = reads.map((r) => r.assumed).filter(Boolean);
      const parsha = params.get('parsha');
      const book = params.get('book');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      if ((parsha === undefined) === (book === undefined)) return fail(400, 'bad_parameter', 'Give one of parsha or book.', 'Send parsha= or book=, not both.');
      if (parsha !== undefined && !/^[a-z-]{2,30}$/.test(parsha)) return fail(400, 'bad_parameter', 'Unknown parsha.', 'Send a parsha slug.');
      if (book !== undefined && !BOOKS[book]) return fail(400, 'bad_parameter', 'Unknown book.', 'Send a Tanach book slug.');
      if (params.has('chapter') && (book === undefined || !isInt(params.get('chapter'), 1, 150))) return fail(400, 'bad_parameter', 'chapter needs a book and 1..150.', 'Send book= with chapter=.');
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      if (params.has('use_all') && !['true', 'false'].includes(params.get('use_all'))) return fail(400, 'bad_parameter', 'use_all must be true or false.', 'Send use_all=true or use_all=false.');
      const named = names.map((text) => ({ text, value: gematria(text) }));
      const value = named.reduce((a, n) => a + n.value, 0);
      const result = addEnglish({
        expression: names.join(' + '), arithmetic: named.map((n) => n.value).join(' + '), value,
        text: textForValue(value), kind: 'sequence', words: 1, isUnit: true,
        source: source(), pasuk: 'בראשית ברא אלהים',
      }, 'genesis', 1, 1, lies);
      return sendJson(res, 200, withAssumed({
        names: named, place: parsha === undefined ? { kind: 'book', en: book } : { kind: 'parsha', en: parsha },
        useAll: params.get('use_all') !== 'false', totalFound: 1, results: [result], cut: false, notes: [],
      }, assumed, lies));
    }
    if (path === '/v1/name-pasuk') {
      const name = params.get('name');
      if (name === undefined || name === '') return fail(400, 'missing_parameter', 'name is required.', 'Send a name.');
      const read = readText(name);
      if (read === null) return fail(400, 'bad_parameter', 'name must be Hebrew or an English name.', 'Send a Hebrew name or an English spelling such as Sarah.');
      return sendJson(res, 200, withAssumed(namePasuk(read.hebrew, lies), read.assumed, lies));
    }
    if (path === '/v1/simcha') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send one to five Hebrew names.');
      const rawNames = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (rawNames.length < 1 || rawNames.length > 5) return fail(400, 'bad_parameter', 'names must be 1..5 names.', 'Send one to five names.');
      const reads = rawNames.map((n) => readText(n));
      if (reads.some((r) => r === null)) return fail(400, 'bad_parameter', 'names must be Hebrew or English names.', 'Send Hebrew names or English spellings such as Moshe.');
      const names = reads.map((r) => r.hebrew);
      const simchaAssumed = reads.map((r) => r.assumed).filter(Boolean);
      if (params.has('date') && !validDate(params.get('date'))) return fail(400, 'bad_date', 'The date is not YYYY-MM-DD.', 'Send a real date like 2026-12-24.');
      if (params.has('parsha') && !/^[a-z-]{2,30}$/.test(params.get('parsha'))) return fail(400, 'bad_parameter', 'Unknown parsha.', 'Send a parsha slug.');
      if (params.has('occasion') && !['bar-mitzvah', 'bas-mitzvah', 'wedding', 'bris', 'birthday', 'kiddush', 'other'].includes(params.get('occasion'))) return fail(400, 'bad_parameter', 'Unknown occasion.', 'Use a documented occasion.');
      if (params.has('age') && !isInt(params.get('age'), 1, 130)) return fail(400, 'bad_parameter', 'age must be 1..130.', 'Use a whole number.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      const named = names.map((text) => ({ text, value: gematria(text) }));
      const date = params.get('date') ?? '2026-12-24';
      const parshaMatch = addEnglish(
        { text: named[0].text, value: named[0].value, words: 1, isUnit: true, where: 'Genesis 1:1' },
        'genesis', 1, 1, lies,
      );
      const occasion = params.get('occasion') ?? 'other';
      const age = Number(params.get('age') ?? (occasion === 'bas-mitzvah' ? 12 : 13));
      const kapitel = occasion === 'birthday' || occasion === 'bar-mitzvah' || occasion === 'bas-mitzvah' ? age + 1 : null;
      const tehillimEnglish = kapitel === 13 ? englishFor('psalms', 13, 1, lies) : undefined;
      const tehillim = kapitel === null ? null : {
        kapitel,
        firstVerse: 'אשרי האיש',
        ...(tehillimEnglish === undefined ? {} : { firstVerseEnglish: tehillimEnglish }),
      };
      const vortText = textForValue(named[0].value);
      const vortLink = addEnglish({
        for: named[0].text, text: vortText, value: named[0].value, kind: 'tanach',
        where: 'Genesis 1:1', source: source('genesis', 1, 1), pasuk: 'בראשית ברא אלהים',
      }, 'genesis', 1, 1, lies);
      const vort = {
        idea: `The name ${named[0].text} adds up to ${named[0].value}, and so does a phrase in Genesis 1:1.`,
        link: vortLink,
        connection: `${named[0].text} is worth ${named[0].value}. The same number belongs to ${vortText} (${named[0].value}), in Genesis 1:1: “בראשית ברא אלהים”.`,
        takeaway: `A thought to carry: ${named[0].text} and ${vortText} share ${named[0].value}.`,
        followUps: ['Show the other matches'],
      };
      return sendJson(res, 200, withAssumed({
        names: named, sum: named.reduce((a, n) => a + n.value, 0), date, hebrewDate: 'י״ד כסלו תשפ״ז',
        parsha: { en: 'Bereshis', he: 'בראשית' }, year: { he: 'תשפ״ז', value: gematria('תשפו') },
        parshaMatches: [{ for: named[0].text, matches: [parshaMatch] }],
        tanachMatches: matchesFor(named.reduce((a, n) => a + n.value, 0), [], lies),
        pesukim: [namePasuk(names[0], lies)], daf: dafObj(date, lies),
        dafMatches: [], tehillim, vort, notes: [],
      }, simchaAssumed, lies));
    }
    if (path === '/v1/acrostic') {
      const rawLetters = params.get('letters');
      if (rawLetters === undefined || rawLetters === '') return fail(400, 'missing_parameter', 'letters is required.', 'Send 2..20 letters.');
      const read = readText(rawLetters, { max: 20 });
      if (read === null) return fail(400, 'bad_parameter', 'letters must be 2..20 Hebrew letters or an English spelling.', 'Send Hebrew letters or an English spelling such as Elul.');
      const letters = read.hebrew;
      const stripped = [...stripNikud(letters)];
      if (stripped.length < 2 || stripped.length > 20 || !stripped.every((c) => /[\u05d0-\u05ea]/.test(c))) {
        return fail(400, 'bad_parameter', 'letters must be 2..20 Hebrew letters.', 'Send Hebrew letters.');
      }
      const end = params.get('end') ?? 'first';
      if (!['first', 'last'].includes(end)) return fail(400, 'bad_parameter', 'end must be first or last.', 'Use end=first or end=last.');
      const words = stripped.map((l) => (end === 'first' ? `${l}א` : `א${l}`));
      const phrase = words.join(' ');
      const verses = stripped.map((l, i) => addEnglish({
        text: phrase, phrase, source: source('genesis', 1, i + 1),
      }, 'genesis', 1, i + 1, lies));
      return sendJson(res, 200, withAssumed({ letters, end, verses, notes: [] }, read.assumed, lies));
    }
    if (path === '/v1/phrase') {
      const q = params.get('q');
      if (q === undefined || q === '') return fail(400, 'missing_parameter', 'q is required.', 'Send a Hebrew word or phrase.');
      const read = readText(q);
      if (read === null) return fail(400, 'not_hebrew', 'q must be Hebrew.', 'Send Hebrew letters.');
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      if (params.has('offset') && !isInt(params.get('offset'), 0, Number.MAX_SAFE_INTEGER)) return fail(400, 'bad_parameter', 'offset must be 0 or more.', 'Use a whole number.');
      const phrase = stripNikud(read.hebrew).trim();
      const limit = Number(params.get('limit') ?? 20);
      const offset = Number(params.get('offset') ?? 0);
      const verses = [addEnglish({ text: `${phrase} א`, times: 1, source: source('genesis', 1, 1) }, 'genesis', 1, 1, lies)];
      return sendJson(res, 200, withAssumed({
        phrase, words: phrase.split(/\s+/).length, total: 1, occurrences: 1, limit, offset,
        verses: verses.slice(offset, offset + limit), notes: [],
      }, read.assumed, lies));
    }
    if (path === '/v1/skips') {
      const word = params.get('word');
      const book = params.get('book');
      if (word === undefined || word === '') return fail(400, 'missing_parameter', 'word is required.', 'Send 3..12 Hebrew letters.');
      if (book === undefined || book === '') return fail(400, 'missing_parameter', 'book is required.', 'Send a Tanach book slug.');
      if (!isHebrewText(word, { min: 3, max: 12 }) || word.includes(' ')) return fail(400, 'bad_parameter', 'word must be 3..12 Hebrew letters.', 'Send one Hebrew word.');
      if (!BOOKS[book]) return fail(400, 'bad_parameter', 'Unknown book.', 'Send a Tanach book slug.');
      if (params.has('max_skip') && !isInt(params.get('max_skip'), 2, 500)) return fail(400, 'bad_parameter', 'max_skip must be 2..500.', 'Use a whole number from 2 to 500.');
      return sendJson(res, 200, {
        word, book,
        found: [
          { skip: 50, start: source(book, 1, 1), end: source(book, 1, 2) },
          { skip: 100, start: source(book, 1, 3), end: source(book, 1, 4) },
        ],
        totalFound: 2, expectedByChance: 0.4, note: 'Two skips were found.', notes: [],
      });
    }
    if (path === '/v1/verse') {
      const ref = params.get('ref');
      if (ref === undefined || ref === '') return fail(400, 'missing_parameter', 'ref is required.', 'Send a ref like Genesis 1:1.');
      if (!/^[\x20-\x7e]+$/.test(ref)) return fail(400, 'bad_parameter', 'ref contains bad characters.', 'Send a ref like Genesis 1:1.');
      const passage = /^([A-Za-z]+) (\d+)(?::(\d+)-(\d+))?$/.exec(ref);
      if (passage) return sendPassage(res, passage, lies);
      if (!validRef(ref)) return fail(400, 'not_found', 'No such verse.', 'Check the book, chapter and verse.');
      const text = 'בראשית ברא אלהים';
      const words = text.split(' ');
      const m = /^([A-Za-z]+) (\d+):(\d+)$/.exec(ref);
      const refBook = m ? m[1].toLowerCase() : 'genesis';
      const refChapter = m ? Number(m[2]) : 1;
      const refVerse = m ? Number(m[3]) : 1;
      const english = englishFor(refBook, refChapter, refVerse, lies);
      return sendJson(res, 200, {
        source: source(refBook, refChapter, refVerse), parsha: null, text, textMarked: text,
        ...(english === undefined ? {} : { english }),
        value: gematria(text), letterCount: hebrewLetters(text).length, wordCount: words.length,
        words: words.map((word) => ({ word, value: gematria(word) })),
        sameValue: matchesFor(gematria(text), [], lies), rarity: rarity(), baalHaturim: [],
      });
    }
    if (path === '/v1/baal-haturim') {
      const ref = params.get('ref');
      const q = params.get('q');
      if (ref === undefined && q === undefined) return fail(400, 'missing_parameter', 'ref or q is required.', 'Send ref=Genesis 1:1 or q= a word.');
      if (ref !== undefined && !validRef(ref)) return fail(400, 'not_found', 'No such verse.', 'Check the book, chapter and verse.');
      if (q !== undefined && /[A-Za-z]/.test(q)) return fail(400, 'bad_parameter', 'q must be a Hebrew word or a number.', 'Send a number or Hebrew letters.');
      const read = q === undefined ? null : readQ(q);
      if (q !== undefined && read === null) return fail(400, 'bad_parameter', 'q must be a word or a number.', 'Send a number or Hebrew letters.');
      return sendJson(res, 200, {
        items: [addEnglish(
          { source: source(), text: 'בראשית בגימטריא תרי״ג.', mentionsGematria: true },
          'genesis', 1, 1, lies,
        )],
        notes: [],
      });
    }
    if (path === '/v1/daf') {
      let date = params.get('date');
      if (refOrQInvalid(params)) return fail(400, 'bad_parameter', 'q or ref is not valid.', 'Send a Hebrew word, a number, or a ref.');
      if (params.has('ref') && !validRef(params.get('ref'))) return fail(400, 'not_found', 'No such verse.', 'Check the book, chapter and verse.');
      const read = params.has('q') ? readQ(params.get('q')) : null;
      if (params.has('q') && read === null) return fail(400, 'bad_parameter', 'q must be a word or a number.', 'Send a number, Hebrew letters or an English spelling.');
      if (date === undefined) date = '2026-12-24';
      if (!validDate(date)) return fail(400, 'bad_date', 'The date is not YYYY-MM-DD.', 'Send a real date like 2026-12-24.');
      if (params.has('tz') && !validTz(params.get('tz'))) return fail(400, 'bad_parameter', 'Unknown timezone.', 'Use an IANA timezone like UTC.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      return sendJson(res, 200, withAssumed({
        daf: dafObj(date, lies), date,
        query: read === null ? null : { text: read.kind === 'number' ? null : read.hebrew, value: read.kind === 'number' ? read.value : gematria(read.hebrew) },
        matches: [pageMatch(345, 'Temurah 4a', lies)],
        bridges: [{ value: 345, onDaf: pageMatch(345, 'Temurah 4a', lies), inParsha: pageMatch(345, 'Genesis 1:1', lies) }],
        parsha: 'Bereshis', notes: [],
      }, read?.assumed ?? null, lies));
    }
    if (path === '/v1/today') {
      let date = params.get('date') ?? new Date().toISOString().slice(0, 10);
      const tz = params.get('tz') ?? 'America/New_York';
      if (!validDate(date)) return fail(400, 'bad_date', 'The date is not YYYY-MM-DD.', 'Send a real date.');
      if (!validTz(tz)) return fail(400, 'bad_parameter', 'Unknown timezone.', 'Use an IANA timezone like UTC.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      const todayRead = params.has('q') ? readQ(params.get('q')) : null;
      if (params.has('q') && todayRead === null) return fail(400, 'bad_parameter', 'q must be a word or a number.', 'Send a number, Hebrew letters or an English spelling.');
      const todayValue = todayRead === null ? null : todayRead.kind === 'number' ? todayRead.value : gematria(todayRead.hebrew);
      const personal = todayRead === null ? null : {
        text: todayRead.kind === 'number' ? params.get('q') : todayRead.hebrew,
        value: todayValue,
        inParsha: [pageMatch(todayValue, 'Genesis 1:1', lies)],
        onDaf: [pageMatch(todayValue, 'Temurah 4a', lies)],
        inTanach: matchesFor(todayValue, [], lies),
      };
      return sendJson(res, 200, withAssumed({
        date, timezone: tz,
        hebrew: { he: 'י״ד כסלו תשפ״ז', year: 5787, yearValue: 700, yearMatches: matchesFor(700, [], lies) },
        parsha: { en: 'Bereshis', he: 'בראשית', shabbos: date },
        daf: dafObj(date, lies), find: null, personal, notes: [],
      }, todayRead?.assumed ?? null, lies));
    }
    return sendJson(res, 404, { error: { code: 'not_found', message: 'No such route.', hint: 'Try /v1/health.' } });
  });
}

function authorized(req, key) {
  const h = req.headers.authorization;
  if (typeof h !== 'string') return false;
  const m = h.match(/^[Bb][Ee][Aa][Rr][Ee][Rr] (\S+)$/);
  return !!m && m[1] === key;
}

function sendApiError(res, path, lies, status, code, message, hint) {
  if (lies.leakStack && path === '/v1/breakdown') {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'internal', message: 'TypeError: bad', hint: 'Try again.', stack: 'TypeError: bad\n    at handler (/home/x/apps/api/src/index.ts:12:3)' } }));
    return;
  }
  sendJson(res, status, { error: { code, message, hint: lies.emptyHint ? '' : hint } });
}

function refOrQInvalid(params) {
  return false;
}

function dafObj(date, lies) {
  const d = dafForDate(date);
  const fixed = lies.dafWrong ? { tractate: 'temurah', en: 'Temurah', daf: d.daf + 1 } : d;
  return { tractate: fixed.tractate, en: fixed.en, he: 'מסכת', daf: fixed.daf, approximate: false, textSource: 'Bavli' };
}

function namePasuk(name, lies = {}) {
  const first = name[0];
  const last = name[name.length - 1];
  const texts = [`${first}אאא אאא${last}`, `${first}בבב בבב${last}`];
  const verses = texts.map((text, i) => addEnglish({
    text, textMarked: text, source: source('genesis', 1, i + 1), containsName: text.includes(name),
  }, 'genesis', 1, i + 1, lies));
  return { name, first, last, count: verses.length, verses, notes: [] };
}

function startMcp(port, lies, tls, key) {
  const TOOLS = [
    ['gematria_lookup', ['q'], ['limit', 'offset', 'within']],
    ['gematria_breakdown', ['q'], []],
    ['check_gematria_claim', ['claim'], []],
    ['solve_gematria_equation', ['equation'], ['limit', 'offset', 'within']],
    ['connect_names', ['names'], []],
    ['combine_names', ['names'], ['parsha', 'il', 'book', 'chapter', 'limit', 'use_all']],
    ['name_pasuk', ['name'], []],
    ['simcha_vort', ['names'], ['date']],
    ['find_acrostic', ['letters'], ['end']],
    ['find_phrase', ['q'], ['limit', 'offset']],
    ['find_letter_skips', ['word', 'book'], ['max_skip']],
    ['explore_verse', ['ref'], []],
    ['match_daf_yomi', [], ['date']],
    ['gematria_today', [], ['q', 'date']],
    ['search_baal_haturim', ['ref'], ['q']],
  ];
  const hebrewOnlyParams = new Set(['equation', 'word']);
  const textParams = new Set(['q', 'claim', 'equation', 'names', 'name', 'letters', 'word']);
  const toolList = TOOLS.map(([name, required, optional]) => ({
    name,
    description:
      `The ${name} tool answers one kind of gematria question and returns the value, the matches and a note about rarity so a person can act on the answer without guessing.` +
      (ENGLISH_INPUT_TOOLS.has(name) && !lies.noAssumed
        ? ' English spelling is accepted; tell the user which spelling was assumed.'
        : '') +
      (!lies.noEnglish && ENGLISH_TOOLS.has(name)
        ? ' Every pasuk comes with its English translation (JPS 1917) beside the Hebrew.'
        : ''),
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries([
        ...[...required, ...optional].map((p) => [p, { type: 'string', description: `The ${p} for the ${name} tool.` }]),
        ...(ENGLISH_TOOLS.has(name) ? [['english', { type: 'boolean', description: 'False leaves out the English translation.' }]] : []),
      ]),
      required,
    },
  }));

  function badArgs(name, args) {
    const tool = TOOLS.find(([n]) => n === name);
    if (!tool) return 'unknown tool';
    for (const p of tool[1]) {
      if (args[p] === undefined || args[p] === '') return `missing ${p}`;
    }
    for (const [k, v] of Object.entries(args ?? {})) {
      if (k === 'english') {
        if (typeof v !== 'boolean' || !ENGLISH_TOOLS.has(name)) return 'bad english flag';
        continue;
      }
      if (typeof v !== 'string') return `${k} must be a string`;
      if (hebrewOnlyParams.has(k) && /[A-Za-z]/.test(v)) return `${k} must be Hebrew`;
      if (name === 'search_baal_haturim' && k === 'q' && /[A-Za-z]/.test(v)) return `${k} must be Hebrew`;
      if (textParams.has(k)) {
        const hasLatin = /[A-Za-z]/.test(v);
        const hasHebrew = /[\u05d0-\u05ea]/.test(v);
        const hasDigit = /[0-9]/.test(v);
        if (hasDigit && (hasLatin || hasHebrew)) return `${k} mixes letters with digits`;
        if (hasLatin && hasHebrew) return `${k} mixes Hebrew and English letters`;
        if (k === 'claim' && !v.includes('=')) return 'claim has no =';
        if (!hasLatin && !hasHebrew && !hasDigit) return `${k} has nothing to read`;
      }
      if (k === 'ref' && !validRef(v)) return 'bad ref';
      if (k === 'date' && !validDate(v)) return 'bad date';
      if (k === 'book' && !BOOKS[v]) return 'bad book';
    }
    return null;
  }

  function assumedFromArgs(args) {
    const list = [];
    const add = (raw) => {
      const read = readText(raw, { max: 500 });
      if (read !== null && read.assumed) list.push(read.assumed);
    };
    for (const key of ['q', 'name', 'letters']) {
      if (typeof args[key] === 'string') add(args[key]);
    }
    if (typeof args.names === 'string') {
      for (const part of args.names.split(/[,+]/).map((s) => s.trim()).filter(Boolean)) add(part);
    }
    if (typeof args.claim === 'string') {
      for (const m of args.claim.matchAll(/[A-Za-z][A-Za-z'’`\-]*/g)) {
        const r = transliterate(m[0]);
        if (r === null) continue;
        list.push({
          typed: m[0],
          used: r.used,
          value: gematria(r.used),
          from: r.name_list ? 'name_list' : 'transliteration',
          others: r.others.map((h) => ({ hebrew: h, value: gematria(h) })),
        });
      }
    }
    return list;
  }

  function handleRpc(item) {
    const { id, method, params } = item ?? {};
    if (method === 'initialize') {
      return { jsonrpc: '2.0', id, result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'fake-mcp', version: '1.0' } } };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: toolList } };
    }
    if (method === 'tools/call') {
      const name = params?.name;
      if (!TOOLS.some(([n]) => n === name)) {
        return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool ${name}.` } };
      }
      const why = badArgs(name, params?.arguments ?? {});
      if (why) {
        return { jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: `Bad input: ${why}. Send Hebrew letters or a valid value.` }] } };
      }
      const english = lies.noEnglish
        ? undefined
        : lies.wrongEnglish
          ? `${ENGLISH['genesis 1:1'].slice(0, -1)} and Mars.`
          : ENGLISH['genesis 1:1'];
      const wanted = params.arguments?.english !== false || lies.ignoreEnglishFlag;
      const body = ENGLISH_TOOLS.has(name) && english !== undefined && wanted ? `ok\n  ${english}` : 'ok';
      const assumed = lies.noAssumed ? [] : assumedFromArgs(params?.arguments ?? {});
      const head = assumed
        .map((a) => {
          const line = `Read "${a.typed}" as ${a.used} (${a.value}).`;
          if (a.others.length === 0) return line;
          return `${line}\nOther spellings of "${a.typed}": ${a.others.map((o) => `${o.hebrew} (${o.value})`).join(', ')}.`;
        })
        .join('\n');
      const text = head ? `${head}\n${body}` : body;
      const structuredContent = assumed.length ? { assumed } : { ok: true };
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], structuredContent } };
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found.' } };
  }

  return makeServer(tls, (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!lies.authBypass && !authorized(req, key)) {
      return sendJson(res, 401, { error: { code: 'unauthorized', message: 'A key is required.', hint: 'Send Authorization: Bearer <key>.' } }, { 'WWW-Authenticate': 'Bearer' });
    }
    if (url.pathname !== '/mcp') {
      return sendJson(res, 404, { error: { code: 'not_found', message: 'No such route.', hint: 'Use /mcp.' } });
    }
    if (req.method === 'GET') {
      return sendJson(res, 405, { error: { code: 'method_not_allowed', message: 'No server stream.', hint: 'Use POST /mcp.' } }, { Allow: 'POST' });
    }
    if (req.method !== 'POST') {
      return sendJson(res, 405, { error: { code: 'method_not_allowed', message: 'Use POST.', hint: 'Use POST /mcp.' } }, { Allow: 'POST' });
    }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      let parsed;
      try { parsed = JSON.parse(text); } catch {
        return sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error.' } });
      }
      if (Array.isArray(parsed)) {
        return sendJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Batch is not supported.' } });
      }
      sendJson(res, 200, handleRpc(parsed));
    });
  });
}

export async function startFake({ lies = {}, tls, key = 'TestKey_123' } = {}) {
  const apiServer = startApi(0, lies, tls, key);
  const mcpServer = startMcp(0, lies, tls, key);
  await new Promise((r) => apiServer.listen(0, '127.0.0.1', r));
  await new Promise((r) => mcpServer.listen(0, '127.0.0.1', r));
  const apiPort = apiServer.address().port;
  const mcpPort = mcpServer.address().port;
  const scheme = tls ? 'https' : 'http';
  return {
    apiUrl: `${scheme}://127.0.0.1:${apiPort}`,
    mcpUrl: `${scheme}://127.0.0.1:${mcpPort}`,
    close: async () => {
      await new Promise((r) => apiServer.close(r));
      await new Promise((r) => mcpServer.close(r));
    },
  };
}
