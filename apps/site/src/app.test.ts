import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  API_BASE,
  KEY_STORAGE,
  assumedView,
  replaceName,
  breakdownUrl,
  buildUrl,
  combineParams,
  cardFromLookup,
  drawCard,
  englishParams,
  formatLetterPairs,
  findLine,
  formatNumber,
  lookupUrl,
  noteAttrs,
  passageLine,
  phraseSummary,
  problemFromNetwork,
  problemFromResponse,
  readShowEnglish,
  readStoredKey,
  requestJson,
  todayUrl,
  viewMatch,
  differenceLabel,
  wordCountLabel,
  wrapLines,
  writeShowEnglish,
  writeStoredKey,
  type CardData,
  type CardPainter,
} from './app';

describe('urls', () => {
  it('points every route at the single API constant', () => {
    expect(new URL(lookupUrl('משה')).origin).toBe(API_BASE);
    expect(API_BASE).toBe('https://gematria-api.siachshai.online');
  });

  it('encodes the query and round-trips Hebrew with spaces and punctuation', () => {
    const url = new URL(lookupUrl('אב + אם?'));
    expect(url.pathname).toBe('/v1/lookup');
    expect(url.searchParams.get('q')).toBe('אב + אם?');
    expect(url.search).not.toContain(' ');
  });

  it('builds the breakdown and today urls with no stray parameters', () => {
    const breakdown = new URL(breakdownUrl('בראשית'));
    expect(breakdown.pathname).toBe('/v1/breakdown');
    expect(breakdown.searchParams.get('q')).toBe('בראשית');
    expect(todayUrl()).toBe('https://gematria-api.siachshai.online/v1/today');
  });

  it('drops undefined and empty optional parameters', () => {
    const url = new URL(buildUrl('/v1/lookup', { q: 'משה', book: undefined, section: '', words: 2 }));
    expect([...url.searchParams.keys()]).toEqual(['q', 'words']);
    expect(url.searchParams.get('words')).toBe('2');
  });
});

describe('formatting', () => {
  it('groups thousands with commas', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(345)).toBe('345');
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(1000000)).toBe('1,000,000');
  });

  it('formats a letter-by-letter row', () => {
    const letters = [
      { letter: 'מ', value: 40 },
      { letter: 'ש', value: 300 },
      { letter: 'ה', value: 5 },
    ];
    expect(formatLetterPairs(letters)).toBe('מ 40 · ש 300 · ה 5');
  });

  it('counts words in Hebrew: one, two, then a number', () => {
    expect(wordCountLabel(1)).toBe('מילה אחת');
    expect(wordCountLabel(2)).toBe('שתי מילים');
    expect(wordCountLabel(3)).toBe('3 מילים');
    expect(wordCountLabel(5)).toBe('5 מילים');
    expect(wordCountLabel(0)).toBe('');
  });

  it('describes a recurring phrase and a single verse differently', () => {
    const recurring = viewMatch({
      text: 'אל שדי',
      value: 345,
      kind: 'sequence',
      words: 2,
      occurrences: 7,
      source: { book: 'genesis', chapter: 17, verse: 1, en: 'Genesis 17:1', he: 'בראשית יז:א' },
      isUnit: true,
      english: 'And when Abram was ninety years old and nine, the LORD appeared to Abram.',
    });
    expect(recurring.detail).toBe('שתי מילים · 7 פעמים');
    expect(recurring.valueText).toBe('345');
    expect(recurring.sourceHe).toBe('בראשית יז:א');
    expect(recurring.reading).toBeNull();
    expect(recurring.english).toBe('And when Abram was ninety years old and nine, the LORD appeared to Abram.');

    const verse = viewMatch({
      text: 'בראשית',
      value: 913,
      kind: 'verse',
      words: 1,
      occurrences: 1,
      source: { book: 'genesis', chapter: 1, verse: 1, en: 'Genesis 1:1', he: 'בראשית א:א' },
      isUnit: true,
      reading: 'kri',
    });
    expect(verse.detail).toBe('פסוק');
    expect(verse.reading).toBe('kri');

    const single = viewMatch({
      text: 'משה',
      value: 345,
      kind: 'sequence',
      words: 1,
      occurrences: 1,
      source: { book: 'exodus', chapter: 2, verse: 11, en: 'Exodus 2:11', he: 'שמות ב:יא' },
      isUnit: true,
    });
    expect(single.detail).toBe('מילה אחת');
    expect(single.english).toBeNull();

    const pair = viewMatch({
      text: 'אל שדי',
      value: 345,
      kind: 'sequence',
      words: 2,
      occurrences: 1,
      source: { book: 'genesis', chapter: 17, verse: 1, en: 'Genesis 17:1', he: 'בראשית יז:א' },
      isUnit: true,
    });
    expect(pair.detail).toBe('שתי מילים');
  });

  it('takes the card fields from the top match, or leaves them out when there is no match', () => {
    const lookup = {
      query: 'משה',
      kind: 'text' as const,
      text: 'משה',
      value: 345,
      number: { hebrew: 'שמ״ה', factors: [] },
      method: 'standard',
      count: 1,
      total: 1,
      limit: 20,
      offset: 0,
      matches: [
        {
          text: 'אל שדי',
          value: 345,
          kind: 'sequence' as const,
          words: 2,
          occurrences: 3,
          source: { book: 'genesis', chapter: 17, verse: 1, en: 'Genesis 17:1', he: 'בראשית יז:א' },
          isUnit: true,
        },
      ],
      rarity: { distinctTexts: 1, percent: 0, label: 'very rare' as const, note: '' },
      appearsInTanach: null,
      filters: {},
      notes: [],
    };
    expect(cardFromLookup(lookup, 'משה')).toEqual({
      name: 'משה',
      value: 345,
      phrase: 'אל שדי',
      source: 'בראשית יז:א · Genesis 17:1',
    });

    const numberLookup = {
      ...lookup,
      query: '913',
      kind: 'number' as const,
      text: null,
      value: 913,
      count: 0,
      total: 0,
      matches: [],
    };
    expect(cardFromLookup(numberLookup, ' 913 ')).toEqual({ name: '913', value: 913, phrase: '', source: '' });
  });

  it('wraps a phrase by measured width and truncates past the last line', () => {
    const measure = (line: string) => line.length * 10;
    expect(wrapLines('אב גד הו זח', 60, measure, 3)).toEqual(['אב גד', 'הו זח']);
    expect(wrapLines('אב גד הו זח', 60, measure, 1)).toEqual(['אב גד…']);
    expect(wrapLines('', 60, measure, 3)).toEqual([]);
  });
});

describe('assumed English spelling', () => {
  it('makes the Read as line and the other spelling buttons take the value with them', () => {
    const view = assumedView([
      {
        typed: 'Moshe',
        used: 'משה',
        value: 345,
        from: 'name_list',
        others: [{ hebrew: 'מושה', value: 40 + 6 + 300 + 5 }],
      },
      { typed: 'Sarah', used: 'שרה', value: 505, from: 'name_list', others: [] },
    ]);
    expect(view[0].line).toBe('Read Moshe as משה (345)');
    expect(view[0].others).toEqual([{ hebrew: 'מושה', label: 'מושה (351)' }]);
    expect(view[1].line).toBe('Read Sarah as שרה (505)');
    expect(view[1].others).toEqual([]);
    expect(assumedView(undefined)).toEqual([]);
  });

  it('leaves out the typed name when there is only one', () => {
    expect(assumedView([{ typed: 'Moshe', used: 'משה', value: 345, from: 'name_list', others: [] }])[0].line).toBe('Read as משה (345)');
  });

  it('names each spelling when a sum has several, and swaps only the one chosen', () => {
    const item = (typed: string, used: string) => ({ typed, used, value: 1, from: 'name_list' as const, others: [] });
    const view = assumedView([item('Sarah', 'שרה'), item('Sara', 'שרה')]);
    expect(view.map((v) => v.line)).toEqual(['Read Sarah as שרה (1)', 'Read Sara as שרה (1)']);
    expect(replaceName('Sarah + Sara', 'Sara', 'סרה')).toBe('Sarah + סרה');
    expect(replaceName('Sarah + 2', 'Moshe', 'משה')).toBe('Sarah + 2');
    expect(replaceName('Moshe, Aharon', 'Aharon', 'אהרון')).toBe('Moshe, אהרון');
  });

  it('groups thousands in the assumed value', () => {
    const view = assumedView([
      { typed: 'bereshit bara', used: 'בראשית ברא', value: 913 + 203, from: 'transliteration', others: [] },
    ]);
    expect(view[0].line).toBe('Read as בראשית ברא (1,116)');
  });
});

describe('today find and notes', () => {
  const find = {
    value: 345,
    onDaf: { text: 'אל שדי', value: 345, words: 2, isUnit: true, where: 'תמורה ד.' },
    inParsha: { text: 'אל שדי', value: 345, words: 2, isUnit: true, where: 'בראשית יז:א' },
  };

  it('gives both halves of the find, each with its place, around the shared value', () => {
    expect(findLine(find)).toBe('על הדף: אל שדי (תמורה ד.) = 345 = בפרשה: אל שדי (בראשית יז:א)');
    expect(findLine({ ...find, value: 1234 })).toContain('= 1,234 =');
    expect(findLine({ ...find, onDaf: { ...find.onDaf, text: 'כך', where: 'ברכות ב.' } })).toContain('על הדף: כך (ברכות ב.)');
  });

  it('marks an English note as left-to-right and a Hebrew one as right-to-left', () => {
    expect(noteAttrs('Rare: only 3 distinct phrases in Tanach share this value.')).toEqual({ dir: 'ltr', lang: 'en' });
    expect(noteAttrs('הערך הזה נדיר בתנ״ך.')).toEqual({ dir: 'rtl', lang: 'he' });
    expect(noteAttrs('345 — rare in Tanach (בראשית)')).toEqual({ dir: 'rtl', lang: 'he' });
  });
});

describe('phrase summary', () => {
  const verse = { text: 'לך לך', times: 1, source: { book: 'genesis', chapter: 12, verse: 1, en: 'Genesis 12:1', he: 'בראשית יב:א' } };
  const base = { phrase: 'לך לך', words: 2, total: 1, occurrences: 1, limit: 20, offset: 0, verses: [verse], notes: [] };

  it('says when the phrase is not in Tanach, and which page is shown', () => {
    expect(phraseSummary({ ...base, total: 0, occurrences: 0, verses: [] })).toBe('הביטוי אינו כתוב בתנ״ך.');
    expect(phraseSummary(base)).toBe('1 מופעים, 1 פסוקים.');
    expect(phraseSummary({ ...base, total: 45, occurrences: 50, offset: 20 })).toBe('50 מופעים, 45 פסוקים. מוצגים 21–21.');
  });
});

describe('card drawing', () => {
  function recorder(): { painter: CardPainter; texts: string[]; rects: number[][] } {
    const texts: string[] = [];
    const rects: number[][] = [];
    const painter: CardPainter = {
      fillStyle: '',
      font: '',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      direction: 'ltr',
      fillRect: (x, y, w, h) => {
        rects.push([x, y, w, h]);
      },
      fillText: (text) => {
        texts.push(text);
      },
      measureText: (text) => ({ width: text.length * 30 }),
    };
    return { painter, texts, rects };
  }

  it('paints the paper, the name, the value, the phrase and the source', () => {
    const { painter, texts, rects } = recorder();
    const data: CardData = { name: 'משה', value: 345, phrase: 'אל שדי', source: 'בראשית יז:א · Genesis 17:1' };
    drawCard(painter, 1080, 1080, data);
    expect(rects[0]).toEqual([0, 0, 1080, 1080]);
    expect(texts).toContain('משה');
    expect(texts).toContain('345');
    expect(texts).toContain('אל שדי');
    expect(texts).toContain('בראשית יז:א · Genesis 17:1');
  });

  it('leaves out the phrase and source lines when the result has none', () => {
    const { painter, texts } = recorder();
    drawCard(painter, 1080, 1080, { name: '913', value: 913, phrase: '', source: '' });
    expect(texts).toEqual(['913', '913']);
  });
});

describe('errors', () => {
  it('keeps the API message and hint for a rejected query', () => {
    const problem = problemFromResponse(400, {
      error: {
        code: 'not_hebrew',
        message: 'The query is not in Hebrew.',
        hint: 'Send the name in Hebrew letters, for example משה for Moshe',
      },
    });
    expect(problem).toEqual({
      code: 'not_hebrew',
      message: 'The query is not in Hebrew.',
      hint: 'Send the name in Hebrew letters, for example משה for Moshe',
      retryable: false,
    });
  });

  it('explains a wrong or missing key, with an API answer or without one', () => {
    const fromApi = problemFromResponse(401, {
      error: { code: 'unauthorized', message: 'Missing or invalid API key', hint: 'Send Authorization: Bearer <key>' },
    });
    expect(fromApi.code).toBe('unauthorized');
    expect(fromApi.message).toBe('המפתח חסר או שגוי.');
    expect(fromApi.hint).toBe('הזינו מפתח API תקין בתיבת המפתח ונסו שוב.');
    expect(fromApi.retryable).toBe(false);

    const bare = problemFromResponse(401, null);
    expect(bare.code).toBe('unauthorized');
    expect(bare.message).toBe('המפתח חסר או שגוי.');
    expect(bare.retryable).toBe(false);
  });

  it('maps a bare server or missing-route response to a readable problem', () => {
    const server = problemFromResponse(500, null);
    expect(server.code).toBe('server');
    expect(server.retryable).toBe(true);

    const missing = problemFromResponse(404, null);
    expect(missing.code).toBe('not_found');
    expect(missing.retryable).toBe(false);
  });

  it('separates a slow network from no connection', () => {
    expect(problemFromNetwork(true).code).toBe('timeout');
    expect(problemFromNetwork(true).retryable).toBe(true);
    expect(problemFromNetwork(false).code).toBe('network');
    expect(problemFromNetwork(false).retryable).toBe(true);
  });
});

describe('the Show English switch', () => {
  it('asks the API to leave the English out only when switched off', () => {
    expect(englishParams(true)).toEqual({});
    expect(new URL(lookupUrl('משה', false)).searchParams.get('english')).toBe('false');
    expect(new URL(todayUrl(false)).searchParams.get('english')).toBe('false');
    expect(new URL(lookupUrl('משה')).searchParams.has('english')).toBe(false);
  });

  it('is on until switched off, and remembers the choice', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    expect(readShowEnglish(storage)).toBe(true);
    writeShowEnglish(storage, false);
    expect(readShowEnglish(storage)).toBe(false);
    writeShowEnglish(storage, true);
    expect(readShowEnglish(storage)).toBe(true);
  });

  it('is on the page, checked by default', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    expect(html).toMatch(/<input id="show-english" type="checkbox" role="switch" checked>/);
  });
});

describe('requests', () => {
  type FetchCall = { url: string; headers: Record<string, string> };

  it('sends the bearer key and returns the parsed body', async () => {
    const calls: FetchCall[] = [];
    const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), headers: { ...(init?.headers as Record<string, string>) } });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const result = await requestJson<{ ok: boolean }>('/v1/health', {}, 'test-key', { fetch: fakeFetch });
    expect(result).toEqual({ ok: true, data: { ok: true } });
    expect(calls[0].url).toBe('https://gematria-api.siachshai.online/v1/health');
    expect(calls[0].headers.Authorization).toBe('Bearer test-key');
  });

  it('turns an error response into a problem with the API hint', async () => {
    const fakeFetch = (async () =>
      new Response(
        JSON.stringify({ error: { code: 'bad_reference', message: 'Unknown reference', hint: 'Send a book and a verse' } }),
        { status: 400 },
      )) as typeof fetch;

    const result = await requestJson('/v1/verse', { ref: 'nope' }, 'test-key', { fetch: fakeFetch });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem.code).toBe('bad_reference');
      expect(result.problem.hint).toBe('Send a book and a verse');
    }
  });

  it('treats a 200 without a JSON object as a server problem, not a crash', async () => {
    const fakeFetch = (async () => new Response('<html>gateway</html>', { status: 200 })) as typeof fetch;
    const result = await requestJson('/v1/today', {}, 'test-key', { fetch: fakeFetch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem.retryable).toBe(true);
  });

  it('reports a slow network as a timeout', async () => {
    const hangingFetch = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch;

    const result = await requestJson('/v1/today', {}, 'test-key', { fetch: hangingFetch, timeoutMs: 10 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem.code).toBe('timeout');
      expect(result.problem.retryable).toBe(true);
    }
  });

  it('reports a refused connection as a network problem', async () => {
    const brokenFetch = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;

    const result = await requestJson('/v1/today', {}, 'test-key', { fetch: brokenFetch });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem.code).toBe('network');
  });
});

describe('stored key', () => {
  function memoryStorage(): {
    data: Map<string, string>;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  } {
    const data = new Map<string, string>();
    return {
      data,
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: (key) => {
        data.delete(key);
      },
    };
  }

  it('stores the key under its own name and clears it when emptied', () => {
    const storage = memoryStorage();
    expect(readStoredKey(storage)).toBe('');
    writeStoredKey(storage, 'abc123');
    expect(storage.data.get(KEY_STORAGE)).toBe('abc123');
    expect(readStoredKey(storage)).toBe('abc123');
    writeStoredKey(storage, '');
    expect(readStoredKey(storage)).toBe('');
    expect(storage.data.has(KEY_STORAGE)).toBe(false);
  });
});

describe('combine form', () => {
  it('sends the trimmed fields and drops the empty ones', () => {
    const url = buildUrl('/v1/combine', combineParams(' משה, אהרן ', ' בשלח ', '', ''));
    const sent = new URL(url).searchParams;
    expect(sent.get('names')).toBe('משה, אהרן');
    expect(sent.get('parsha')).toBe('בשלח');
    expect([...sent.keys()]).toEqual(['names', 'parsha']);
  });
});

describe('page source', () => {
  it('never embeds an API key in the page or its module', () => {
    for (const file of ['public/index.html', 'public/app.js', 'public/styles.css']) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect(source).not.toMatch(/MCON_/);
    }
  });

  it('carries the motto and its source, and drops the old disclaimer', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    expect(html).toContain('תקופות וגימטריאות, פרפראות לחכמה');
    expect(html).toContain('אבות ג, יח');
    expect(html).not.toContain('גימטריא היא פרפרא');
    expect(html).not.toMatch(/גימטריא(?!ות)/);
  });

  it('gives the English line under the introduction and the repository link at the end', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    expect(html).toMatch(/<p[^>]*lang="en"[^>]*dir="ltr"[^>]*>Gematria of the whole Tanach: every verse and every short phrase, with its source\. For Claude, connect the address below\.<\/p>/);
    expect(html).toContain('href="https://github.com/SYKhayyat/parperaos"');
  });

  it('credits the JPS 1917 English translation in the footer', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    expect(html).toContain(
      '<bdi dir="ltr" lang="en">English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria.</bdi>',
    );
  });

  it('credits each source through Sefaria with its edition and licence', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    for (const line of [
      'תנ״ך: מקרא על פי המסורה, <bdi dir="ltr">CC BY-SA</bdi>',
      'תלמוד בבלי: מהדורת ויליאם דוידסון, הארמית המנוקדת, <bdi dir="ltr">CC BY-NC</bdi>',
      'ירושלמי שקלים: מהדורת היינריך גוגנהיימר, <bdi dir="ltr">CC BY</bdi>',
      'משנה קינים ומידות: תורת אמת 357, <bdi dir="ltr">CC BY-NC</bdi>',
      'קיצור בעל הטורים: מהדורת <bdi dir="ltr">On Your Way</bdi>, נחלת הכלל',
    ]) {
      expect(html).toContain(line);
    }
    expect(html).toContain('ירושלמי שקלים: מהדורת היינריך גוגנהיימר');
    expect(html).not.toContain('תרגום גוגנהיימר');
  });

  it('takes an English spelling in the search box and says which Hebrew spelling was read', () => {
    const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    expect(html).toContain('placeholder="למשל: משה, Moshe, 345, ראובן + שמעון - חנה"');
    expect(html).toContain('Moshe, Sarah');
    const js = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
    expect(js).toContain('Read as ');
    expect(js).toContain('assumed-others');
    expect(js).toContain('spelling');
  });

  it('ships the built module with the fixed labels', () => {
    const js = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
    expect(js).toContain('מילה אחת');
    expect(js).toContain('שתי מילים');
    expect(js).toContain('קרי');
    expect(js).not.toContain('המוצא של היום');
    expect(js).toContain('המציאה של היום');
    expect(js).toContain('match-english');
  });
});

describe('near values', () => {
  it('labels the difference, keeping the sign readable right to left', () => {
    expect(differenceLabel(0)).toBe('ערך מדויק');
    expect(differenceLabel(2)).toBe('הפרש \u200e+2');
    expect(differenceLabel(-3)).toBe('הפרש \u200e-3');
  });
});

describe('passage summary', () => {
  it('states the total and the number of pesukim', () => {
    const source = { book: 'psalms', chapter: 23, verse: 1, en: 'Psalms 23', he: 'תהילים כג' } as const;
    const line = passageLine({ source, verses: [], verseCount: 6, value: 100, letterCount: 0, wordCount: 0 });
    expect(line).toContain(formatNumber(100));
    expect(line).toContain('6');
  });
});
