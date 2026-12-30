import http from 'node:http';
import https from 'node:https';
import {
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
  'explore_verse',
  'match_daf_yomi',
  'gematria_today',
  'search_baal_haturim',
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

function validQ(v) {
  if (typeof v !== 'string') return false;
  if (/^\d+$/.test(v)) return Number(v) >= 1 && Number(v) <= 1000000;
  return isHebrewText(v, { max: 100 });
}

const ALLOWED = {
  '/v1/lookup': ['q', 'book', 'section', 'parsha', 'words', 'method', 'limit'],
  '/v1/breakdown': ['q'],
  '/v1/check': ['claim'],
  '/v1/solve': ['equation', 'limit'],
  '/v1/connect': ['names'],
  '/v1/combine': ['names', 'parsha', 'book', 'chapter', 'limit', 'use_all'],
  '/v1/name-pasuk': ['name'],
  '/v1/simcha': ['names', 'date', 'parsha', 'occasion', 'age', 'il'],
  '/v1/acrostic': ['letters', 'end'],
  '/v1/skips': ['word', 'book', 'max_skip'],
  '/v1/verse': ['ref'],
  '/v1/baal-haturim': ['ref', 'q'],
  '/v1/daf': ['q', 'ref', 'date', 'tz', 'il'],
  '/v1/today': ['q', 'date', 'tz', 'il'],
  '/v1/health': [],
};

function makeServer(tls, handler) {
  return tls ? https.createServer(tls, handler) : http.createServer(handler);
}

function startApi(port, lies, tls, key) {
  return makeServer(tls, (req, res) => {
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

    if (path === '/v1/lookup') {
      const q = params.get('q');
      if (q === undefined || q === '') return fail(400, 'missing_parameter', 'q is required.', 'Send q= a number, a Hebrew word or a name.');
      if (!validQ(q)) return fail(400, 'bad_parameter', 'q is not a number or Hebrew text.', 'Send a number or Hebrew letters.');
      if (params.has('book') && !BOOKS[params.get('book')]) return fail(400, 'bad_parameter', 'Unknown book.', 'Send a Tanach book slug.');
      if (params.has('section') && !['torah', 'neviim', 'ksuvim'].includes(params.get('section'))) return fail(400, 'bad_parameter', 'Unknown section.', 'Use torah, neviim or ktsuvim.');
      if (params.has('parsha') && !/^[a-z-]{2,30}$/.test(params.get('parsha'))) return fail(400, 'bad_parameter', 'Unknown parsha.', 'Send a parsha slug.');
      if (params.has('words') && !isInt(params.get('words'), 1, 5)) return fail(400, 'bad_parameter', 'words must be 1..5.', 'Use a whole number from 1 to 5.');
      if (params.has('method') && !METHODS.includes(params.get('method'))) return fail(400, 'unknown_method', 'Unknown method.', `Use one of: ${METHODS.join(', ')}.`);
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      const isNumber = /^\d+$/.test(q);
      let value = isNumber ? Number(q) : gematria(q);
      if (lies.wrongValue) value += 1;
      const matches = matchesFor(value, isNumber ? [] : [q], lies);
      const method = params.get('method') ?? 'standard';
      return sendJson(res, 200, {
        query: q, kind: isNumber ? 'number' : 'text', text: isNumber ? null : q, value,
        method, count: matches.length, matches,
        rarity: method === 'standard' && !lies.rarityNullOnStandard ? rarity() : null,
        appearsInTanach: matches[0] ?? null, filters: {}, notes: [],
      });
    }
    if (path === '/v1/breakdown') {
      const q = params.get('q');
      if (q === undefined || q === '') return fail(400, 'missing_parameter', 'q is required.', 'Send Hebrew text.');
      if (!isHebrewText(q, { max: 100 })) return fail(400, 'bad_parameter', 'q must be Hebrew text.', 'Send Hebrew letters.');
      const letters = [...stripNikud(q)].filter((ch) => /[\u05d0-\u05ea]/.test(ch));
      const words = q.split(/\s+/).filter(Boolean);
      const total = gematria(q);
      return sendJson(res, 200, {
        text: q, letterCount: letters.length, wordCount: words.length,
        standard: {
          letters: letters.map((letter) => ({ letter, value: gematria(letter) })),
          words: words.map((word) => ({ word, value: gematria(word) })),
          total,
        },
        methods: METHODS.map((id) => ({ id, he: id, en: id, value: total, describe: `The ${id} method gives ${total}.` })),
      });
    }
    if (path === '/v1/check') {
      const claim = params.get('claim');
      if (claim === undefined || claim === '') return fail(400, 'missing_parameter', 'claim is required.', 'Send a claim like משיח = נחש.');
      if (!claim.includes('=') || !/^[\u05d0-\u05ea\u0591-\u05bd\u05bf-\u05c7\s\u05be\d+\-+*.=]+$/.test(claim)) {
        return fail(400, 'bad_claim', 'The claim is not a gematria equation.', 'Send A = B, terms joined with + or -.');
      }
      const parts = claim.split('=');
      if (parts.length !== 2) return fail(400, 'bad_claim', 'The claim needs one =.', 'Send A = B.');
      const [left, right] = parts.map((s) => s.trim());
      const lv = evalExpression(left);
      const rv = evalExpression(right);
      const correct = lv === rv;
      return sendJson(res, 200, {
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
      });
    }
    if (path === '/v1/solve') {
      const equation = params.get('equation');
      if (equation === undefined || equation === '') return fail(400, 'missing_parameter', 'equation is required.', 'Send משה + ? = תורה.');
      if (!equation.includes('=') || !equation.includes('?')) {
        return fail(400, 'bad_parameter', 'The equation needs = and exactly one ?.', 'Send משה + ? = תורה.');
      }
      if (params.has('limit') && !isInt(params.get('limit'), 1, 100)) return fail(400, 'bad_parameter', 'limit must be 1..100.', 'Use a whole number from 1 to 100.');
      const [left, right] = equation.split('=').map((s) => s.trim());
      const inLeft = left.includes('?');
      const unknownValue = evalExpression(inLeft ? right : left) - evalExpression((inLeft ? left : right).replace('?', '0'));
      const matches = matchesFor(unknownValue, [], lies);
      return sendJson(res, 200, { equation, unknownValue, matches, notes: [] });
    }
    if (path === '/v1/connect') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send two names separated by a comma.');
      const names = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (names.length < 2 || names.length > 5) return fail(400, 'bad_parameter', 'names needs 2..5 names.', 'Send two to five Hebrew names.');
      if (!names.every((n) => isHebrewText(n))) return fail(400, 'bad_parameter', 'A name is not Hebrew.', 'Send Hebrew letters.');
      const named = names.map((text) => ({ text, value: gematria(text) }));
      const sum = named.reduce((a, n) => a + n.value, 0);
      return sendJson(res, 200, {
        names: named, sum, difference: named.length === 2 ? Math.abs(named[0].value - named[1].value) : null,
        sameValue: new Set(named.map((n) => n.value)).size === 1,
        sumMatches: matchesFor(sum, [], lies),
        bridges: named.length >= 2 ? [{ from: named[0].text, to: named[1].text, gap: Math.abs(named[0].value - named[1].value), matches: matchesFor(Math.abs(named[0].value - named[1].value), [], lies) }] : [],
        sharedByMethod: [], notes: [],
      });
    }
    if (path === '/v1/combine') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send two to six names separated by commas.');
      const names = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (names.length < 2 || names.length > 6 || !names.every((n) => isHebrewText(n))) return fail(400, 'bad_parameter', 'names needs 2..6 Hebrew names.', 'Send two to six Hebrew names.');
      const parsha = params.get('parsha');
      const book = params.get('book');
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
      return sendJson(res, 200, {
        names: named, place: parsha === undefined ? { kind: 'book', en: book } : { kind: 'parsha', en: parsha },
        useAll: params.get('use_all') !== 'false', totalFound: 1, results: [result], cut: false, notes: [],
      });
    }
    if (path === '/v1/name-pasuk') {
      const name = params.get('name');
      if (name === undefined || name === '') return fail(400, 'missing_parameter', 'name is required.', 'Send a Hebrew name.');
      if (!isHebrewText(name)) return fail(400, 'bad_parameter', 'name must be Hebrew.', 'Send Hebrew letters.');
      return sendJson(res, 200, namePasuk(name, lies));
    }
    if (path === '/v1/simcha') {
      const namesRaw = params.get('names');
      if (namesRaw === undefined || namesRaw === '') return fail(400, 'missing_parameter', 'names is required.', 'Send one to five Hebrew names.');
      const names = namesRaw.split(/[,+]/).map((n) => n.trim()).filter(Boolean);
      if (names.length < 1 || names.length > 5 || !names.every((n) => isHebrewText(n))) return fail(400, 'bad_parameter', 'names must be 1..5 Hebrew names.', 'Send Hebrew names.');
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
      return sendJson(res, 200, {
        names: named, sum: named.reduce((a, n) => a + n.value, 0), date, hebrewDate: 'י״ד כסלו תשפ״ז',
        parsha: { en: 'Bereshis', he: 'בראשית' }, year: { he: 'תשפ״ז', value: gematria('תשפו') },
        parshaMatches: [{ for: named[0].text, matches: [parshaMatch] }],
        tanachMatches: matchesFor(named.reduce((a, n) => a + n.value, 0), [], lies),
        pesukim: [namePasuk(names[0], lies)], daf: dafObj(date, lies),
        dafMatches: [], tehillim, notes: [],
      });
    }
    if (path === '/v1/acrostic') {
      const letters = params.get('letters');
      if (letters === undefined || letters === '') return fail(400, 'missing_parameter', 'letters is required.', 'Send 2..20 Hebrew letters.');
      const stripped = [...stripNikud(letters)];
      if (stripped.length < 2 || stripped.length > 20 || !stripped.every((c) => /[\u05d0-\u05ea]/.test(c))) {
        return fail(400, 'bad_parameter', 'letters must be 2..20 Hebrew letters.', 'Send Hebrew letters only.');
      }
      const end = params.get('end') ?? 'first';
      if (!['first', 'last'].includes(end)) return fail(400, 'bad_parameter', 'end must be first or last.', 'Use end=first or end=last.');
      const words = stripped.map((l) => (end === 'first' ? `${l}א` : `א${l}`));
      const phrase = words.join(' ');
      const verses = stripped.map((l, i) => addEnglish({
        text: phrase, phrase, source: source('genesis', 1, i + 1),
      }, 'genesis', 1, i + 1, lies));
      return sendJson(res, 200, { letters, end, verses, notes: [] });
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
      if (!validRef(ref)) return fail(404, 'bad_reference', 'No such verse.', 'Check the book, chapter and verse.');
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
      if (ref !== undefined && !validRef(ref)) return fail(404, 'bad_reference', 'No such verse.', 'Check the book, chapter and verse.');
      if (q !== undefined && !validQ(q)) return fail(400, 'bad_parameter', 'q must be Hebrew or a number.', 'Send a number or Hebrew letters.');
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
      if (params.has('ref') && !validRef(params.get('ref'))) return fail(404, 'bad_reference', 'No such verse.', 'Check the book, chapter and verse.');
      if (params.has('q') && !validQ(params.get('q'))) return fail(400, 'bad_parameter', 'q must be Hebrew or a number.', 'Send a number or Hebrew letters.');
      if (date === undefined) date = '2026-12-24';
      if (!validDate(date)) return fail(400, 'bad_date', 'The date is not YYYY-MM-DD.', 'Send a real date like 2026-12-24.');
      if (params.has('tz') && !validTz(params.get('tz'))) return fail(400, 'bad_parameter', 'Unknown timezone.', 'Use an IANA timezone like UTC.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      const q = params.get('q');
      return sendJson(res, 200, {
        daf: dafObj(date, lies), date,
        query: q === undefined ? null : { text: /^\d+$/.test(q) ? null : q, value: /^\d+$/.test(q) ? Number(q) : gematria(q) },
        matches: [pageMatch(345, 'Temurah 4a', lies)],
        bridges: [{ value: 345, onDaf: pageMatch(345, 'Temurah 4a', lies), inParsha: pageMatch(345, 'Genesis 1:1', lies) }],
        parsha: 'Bereshis', notes: [],
      });
    }
    if (path === '/v1/today') {
      let date = params.get('date') ?? new Date().toISOString().slice(0, 10);
      const tz = params.get('tz') ?? 'America/New_York';
      if (!validDate(date)) return fail(400, 'bad_date', 'The date is not YYYY-MM-DD.', 'Send a real date.');
      if (!validTz(tz)) return fail(400, 'bad_parameter', 'Unknown timezone.', 'Use an IANA timezone like UTC.');
      if (params.has('il') && !['true', 'false'].includes(params.get('il'))) return fail(400, 'bad_parameter', 'il must be true or false.', 'Send il=true or il=false.');
      if (params.has('q') && !validQ(params.get('q'))) return fail(400, 'bad_parameter', 'q must be Hebrew or a number.', 'Send a number or Hebrew letters.');
      const todayQ = params.get('q');
      const todayValue = todayQ === undefined ? null : /^\d+$/.test(todayQ) ? Number(todayQ) : gematria(todayQ);
      const personal = todayQ === undefined ? null : {
        text: todayQ,
        value: todayValue,
        inParsha: [pageMatch(todayValue, 'Genesis 1:1', lies)],
        onDaf: [pageMatch(todayValue, 'Temurah 4a', lies)],
        inTanach: matchesFor(todayValue, [], lies),
      };
      return sendJson(res, 200, {
        date, timezone: tz,
        hebrew: { he: 'י״ד כסלו תשפ״ז', year: 5787, yearValue: 700, yearMatches: matchesFor(700, [], lies) },
        parsha: { en: 'Bereshis', he: 'בראשית', shabbos: date },
        daf: dafObj(date, lies), find: null, personal, notes: [],
      });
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
    ['gematria_lookup', ['q'], ['limit']],
    ['gematria_breakdown', ['q'], []],
    ['check_gematria_claim', ['claim'], []],
    ['solve_gematria_equation', ['equation'], ['limit']],
    ['connect_names', ['names'], []],
    ['combine_names', ['names'], ['parsha', 'book', 'chapter', 'limit', 'use_all']],
    ['name_pasuk', ['name'], []],
    ['simcha_vort', ['names'], ['date']],
    ['find_acrostic', ['letters'], ['end']],
    ['find_letter_skips', ['word', 'book'], ['max_skip']],
    ['explore_verse', ['ref'], []],
    ['match_daf_yomi', [], ['date']],
    ['gematria_today', [], ['q', 'date']],
    ['search_baal_haturim', ['ref'], ['q']],
  ];
  const hebrewParams = new Set(['q', 'claim', 'equation', 'names', 'name', 'letters', 'word', 'name']);
  const toolList = TOOLS.map(([name, required, optional]) => ({
    name,
    description:
      `The ${name} tool answers one kind of gematria question and returns the value, the matches and a note about rarity so a person can act on the answer without guessing.` +
      (!lies.noEnglish && ENGLISH_TOOLS.has(name)
        ? ' Every pasuk comes with its English translation (JPS 1917) beside the Hebrew.'
        : ''),
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries([...required, ...optional].map((p) => [p, { type: 'string', description: `The ${p} for the ${name} tool.` }])),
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
      if (typeof v !== 'string') return `${k} must be a string`;
      if (hebrewParams.has(k) && /[A-Za-z]/.test(v)) return `${k} must be Hebrew`;
      if (k === 'ref' && !validRef(v)) return 'bad ref';
      if (k === 'date' && !validDate(v)) return 'bad date';
      if (k === 'book' && !BOOKS[v]) return 'bad book';
    }
    return null;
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
      const text = ENGLISH_TOOLS.has(name) && english !== undefined ? `ok\n  ${english}` : 'ok';
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], structuredContent: { ok: true } } };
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
