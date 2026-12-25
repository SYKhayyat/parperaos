import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOKS, tokenize } from '@parperaos/core';
import { WORKS_ROOT, readSegments } from './corpus';
import { FOOTNOTE_SENTINEL, KRI_CLOSE, KRI_OPEN, kqHalves, parseMarkup, replaceFootnoteWord } from './markup';

// Real Girsa markup of the ksiv/kri verses, copied from the corpus as kept.
const RAW_VERSES: Record<string, string> = {
  'numbers 23:13': "וַיֹּ֨אמֶר אֵלָ֜יו בָּלָ֗ק <span class=\"mam-kq\"><span class=\"mam-kq-k\">(לך)</span> <span class=\"mam-kq-q\">[לְכָה־]</span></span>נָּ֨א אִתִּ֜י אֶל־מָק֤וֹם אַחֵר֙ אֲשֶׁ֣ר תִּרְאֶ֣נּוּ מִשָּׁ֔ם אֶ֚פֶס קָצֵ֣הוּ תִרְאֶ֔ה וְכֻלּ֖וֹ לֹ֣א תִרְאֶ֑ה וְקׇבְנוֹ־לִ֖י מִשָּֽׁם׃",
  'joshua 9:7': "<span class=\"mam-kq\"><span class=\"mam-kq-k\">(ויאמרו)</span> <span class=\"mam-kq-q\">[וַיֹּ֥אמֶר]</span></span> אִֽישׁ־יִשְׂרָאֵ֖ל אֶל־הַחִוִּ֑י אוּלַ֗י בְּקִרְבִּי֙ אַתָּ֣ה יוֹשֵׁ֔ב וְאֵ֖יךְ <span class=\"mam-kq\"><span class=\"mam-kq-k\">(אכרות)</span> <span class=\"mam-kq-q\">[אֶֽכְרׇת־]</span></span>לְךָ֥ בְרִֽית׃",
  'ii-kings 3:24': "וַיָּבֹ֘אוּ֮ אֶל־מַחֲנֵ֣ה יִשְׂרָאֵל֒ וַיָּקֻ֤מוּ יִשְׂרָאֵל֙ וַיַּכּ֣וּ אֶת־מוֹאָ֔ב וַיָּנֻ֖סוּ מִפְּנֵיהֶ֑ם <span class=\"mam-kq\"><span class=\"mam-kq-k\">(ויבו)</span> <span class=\"mam-kq-q\">[וַיַּ֨כּוּ־]</span></span>בָ֔הּ וְהַכּ֖וֹת אֶת־מוֹאָֽב׃",
  'ii-kings 23:10': "וְטִמֵּ֣א אֶת־הַתֹּ֔פֶת אֲשֶׁ֖ר בְּגֵ֣י <span class=\"mam-kq\"><span class=\"mam-kq-k\">(בני)</span> <span class=\"mam-kq-q\">[בֶן־]</span></span>הִנֹּ֑ם לְבִלְתִּ֗י לְהַעֲבִ֨יר אִ֜ישׁ אֶת־בְּנ֧וֹ וְאֶת־בִּתּ֛וֹ בָּאֵ֖שׁ לַמֹּֽלֶךְ׃",
  'proverbs 19:19': "<span class=\"mam-kq\"><span class=\"mam-kq-k\">(גרל)</span> <span class=\"mam-kq-q\">[גְּֽדׇל־]</span></span>חֵ֭מָה נֹ֣שֵׂא עֹ֑נֶשׁ כִּ֥י אִם־תַּ֝צִּ֗יל וְע֣וֹד תּוֹסִֽף׃",
  'i-chronicles 9:4': "עוּתַ֨י בֶּן־עַמִּיה֤וּד בֶּן־עׇמְרִי֙ בֶּן־אִמְרִ֣י בֶן־<span class=\"mam-kq\"><span class=\"mam-kq-k\">(בנימן)</span>־<span class=\"mam-kq-q\">[בָּנִ֔י מִן־]</span></span>בְּנֵי־פֶ֖רֶץ בֶּן־יְהוּדָֽה׃&nbsp;<span class=\"mam-spi-samekh\">{ס}</span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;",
  'daniel 5:13': "בֵּאדַ֙יִן֙ דָּֽנִיֵּ֔אל הֻעַ֖ל קֳדָ֣ם מַלְכָּ֑א עָנֵ֨ה מַלְכָּ֜א וְאָמַ֣ר לְדָנִיֵּ֗אל <span class=\"mam-kq\"><span class=\"mam-kq-k\">(אנתה)</span> <span class=\"mam-kq-q\">[אַנְתְּ־]</span></span>ה֤וּא דָנִיֵּאל֙ דִּֽי־מִן־בְּנֵ֤י גָלוּתָא֙ דִּ֣י יְה֔וּד דִּ֥י הַיְתִ֛י מַלְכָּ֥א אַ֖בִי מִן־יְהֽוּד׃",
  'ruth 4:6': "וַיֹּ֣אמֶר הַגֹּאֵ֗ל לֹ֤א אוּכַל֙ <span class=\"mam-kq\"><span class=\"mam-kq-k\">(לגאול)</span> <span class=\"mam-kq-q\">[לִגְאׇל־]</span></span>לִ֔י פֶּן־אַשְׁחִ֖ית אֶת־נַחֲלָתִ֑י גְּאַל־לְךָ֤ אַתָּה֙ אֶת־גְּאֻלָּתִ֔י כִּ֥י לֹא־אוּכַ֖ל לִגְאֹֽל׃",
  'job 31:11': "כִּי־<span class=\"mam-kq\"><span class=\"mam-kq-q\">[הִ֥יא]</span> <span class=\"mam-kq-k\">(הוא)</span></span> זִמָּ֑ה <span class=\"mam-kq\"><span class=\"mam-kq-k\">(והיא)</span> <span class=\"mam-kq-q\">[וְ֝ה֗וּא]</span></span> עָוֺ֥ן פְּלִילִֽים׃",
};

describe('parseMarkup', () => {
  it('drops parsha marks and keeps the letters and paseq', () => {
    const raw =
      'וַיִּקְרָ֨א אֱלֹהִ֤ים&thinsp;<small>׀</small>&thinsp;לָאוֹר֙ י֔וֹם׃&nbsp;<span class="mam-spi-pe">{פ}</span><br>';
    const out = parseMarkup(raw);
    expect(out.ksiv).not.toContain('{פ}');
    expect(out.ksiv).not.toContain('<');
    expect(out.ksiv).toContain('׀');
    expect(out.footnote).toBeNull();
  });

  it('keeps the ksiv word and the kri word apart, marks on the ksiv word', () => {
    const raw =
      'עַל־הָאָ֖רֶץ <span class="mam-kq"><span class="mam-kq-k">(הוצא)</span> <span class="mam-kq-q">[הַיְצֵ֣א]</span></span> אִתָּ֑ךְ';
    const out = parseMarkup(raw);
    expect(out.ksiv).toContain('הוצא');
    expect(out.ksiv).not.toContain(KRI_OPEN);
    expect(out.kri).toContain(KRI_OPEN + 'הַיְצֵ֣א' + KRI_CLOSE);
    expect(out.kri).not.toContain('הוצא');
    expect(out.ksiv).toContain('\u05B5'); // the kri's tsere carried over to the ksiv word
  });

  it('keeps trivial kq text once', () => {
    const raw = 'שָׁ֤ם <span class="mam-kq-trivial">אׇֽהֳלֹה֙</span> בַּתְּחִלָּ֔ה';
    const out = parseMarkup(raw);
    expect(out.ksiv).toContain('אׇֽהֳלֹה֙');
    expect(out.kri).toContain('אׇֽהֳלֹה֙');
  });

  it('records the footnote and marks the word it hangs on', () => {
    const raw =
      'גָּד֥וֹל עֲוֺנִ֖י מִנְּשֹֽׂא<sup class="footnote-marker">*</sup><i class="footnote">(בספרי תימן מִנְּשֽׂוֹא)</i>׃';
    const out = parseMarkup(raw);
    expect(out.ksiv).not.toContain('footnote');
    expect(out.ksiv).not.toContain('תימן');
    expect(out.footnote).toBe('(בספרי תימן מִנְּשֽׂוֹא)');
    expect(out.ksiv).toContain(FOOTNOTE_SENTINEL);
    const replaced = replaceFootnoteWord(out.ksiv, 'מִנְּשֽׂוֹא');
    expect(replaced).not.toContain(FOOTNOTE_SENTINEL);
    expect(replaced).toContain('מִנְּשֽׂוֹא');
    expect(replaced).not.toContain('מִנְּשֹֽׂא');
  });

  it('replaces only the last word before the maqaf-joined marker', () => {
    const marked = 'כׇּֽל־מַעְיְנֹת\u0001 תְּה֣וֹם';
    expect(replaceFootnoteWord(marked, 'מַעְיְנוֹת')).toBe('כׇּֽל־מַעְיְנוֹת תְּה֣וֹם');
  });
});

function words(marked: string): string[] {
  return tokenize(marked.replaceAll(KRI_OPEN, ' ').replaceAll(KRI_CLOSE, ' ')).map((t) => t.text);
}

describe('mam-kq pair endings', () => {
  const expected: Record<string, { ksiv: string[]; kri: string[] }> = {
    'numbers 23:13': {
      ksiv: ['ויאמר', 'אליו', 'בלק', 'לך', 'נא', 'אתי', 'אל', 'מקום', 'אחר', 'אשר', 'תראנו', 'משם', 'אפס', 'קצהו', 'תראה', 'וכלו', 'לא', 'תראה', 'וקבנו', 'לי', 'משם'],
      kri: ['ויאמר', 'אליו', 'בלק', 'לכה', 'נא', 'אתי', 'אל', 'מקום', 'אחר', 'אשר', 'תראנו', 'משם', 'אפס', 'קצהו', 'תראה', 'וכלו', 'לא', 'תראה', 'וקבנו', 'לי', 'משם'],
    },
    'joshua 9:7': {
      ksiv: ['ויאמרו', 'איש', 'ישראל', 'אל', 'החוי', 'אולי', 'בקרבי', 'אתה', 'יושב', 'ואיך', 'אכרות', 'לך', 'ברית'],
      kri: ['ויאמר', 'איש', 'ישראל', 'אל', 'החוי', 'אולי', 'בקרבי', 'אתה', 'יושב', 'ואיך', 'אכרת', 'לך', 'ברית'],
    },
    'ii-kings 3:24': {
      ksiv: ['ויבאו', 'אל', 'מחנה', 'ישראל', 'ויקמו', 'ישראל', 'ויכו', 'את', 'מואב', 'וינסו', 'מפניהם', 'ויבו', 'בה', 'והכות', 'את', 'מואב'],
      kri: ['ויבאו', 'אל', 'מחנה', 'ישראל', 'ויקמו', 'ישראל', 'ויכו', 'את', 'מואב', 'וינסו', 'מפניהם', 'ויכו', 'בה', 'והכות', 'את', 'מואב'],
    },
    'ii-kings 23:10': {
      ksiv: ['וטמא', 'את', 'התפת', 'אשר', 'בגי', 'בני', 'הנם', 'לבלתי', 'להעביר', 'איש', 'את', 'בנו', 'ואת', 'בתו', 'באש', 'למלך'],
      kri: ['וטמא', 'את', 'התפת', 'אשר', 'בגי', 'בן', 'הנם', 'לבלתי', 'להעביר', 'איש', 'את', 'בנו', 'ואת', 'בתו', 'באש', 'למלך'],
    },
    'proverbs 19:19': {
      ksiv: ['גרל', 'חמה', 'נשא', 'ענש', 'כי', 'אם', 'תציל', 'ועוד', 'תוסף'],
      kri: ['גדל', 'חמה', 'נשא', 'ענש', 'כי', 'אם', 'תציל', 'ועוד', 'תוסף'],
    },
    'i-chronicles 9:4': {
      ksiv: ['עותי', 'בן', 'עמיהוד', 'בן', 'עמרי', 'בן', 'אמרי', 'בן', 'בנימן', 'בני', 'פרץ', 'בן', 'יהודה'],
      kri: ['עותי', 'בן', 'עמיהוד', 'בן', 'עמרי', 'בן', 'אמרי', 'בן', 'בני', 'מן', 'בני', 'פרץ', 'בן', 'יהודה'],
    },
    'daniel 5:13': {
      ksiv: ['באדין', 'דניאל', 'העל', 'קדם', 'מלכא', 'ענה', 'מלכא', 'ואמר', 'לדניאל', 'אנתה', 'הוא', 'דניאל', 'די', 'מן', 'בני', 'גלותא', 'די', 'יהוד', 'די', 'היתי', 'מלכא', 'אבי', 'מן', 'יהוד'],
      kri: ['באדין', 'דניאל', 'העל', 'קדם', 'מלכא', 'ענה', 'מלכא', 'ואמר', 'לדניאל', 'אנת', 'הוא', 'דניאל', 'די', 'מן', 'בני', 'גלותא', 'די', 'יהוד', 'די', 'היתי', 'מלכא', 'אבי', 'מן', 'יהוד'],
    },
    'ruth 4:6': {
      ksiv: ['ויאמר', 'הגאל', 'לא', 'אוכל', 'לגאול', 'לי', 'פן', 'אשחית', 'את', 'נחלתי', 'גאל', 'לך', 'אתה', 'את', 'גאלתי', 'כי', 'לא', 'אוכל', 'לגאל'],
      kri: ['ויאמר', 'הגאל', 'לא', 'אוכל', 'לגאל', 'לי', 'פן', 'אשחית', 'את', 'נחלתי', 'גאל', 'לך', 'אתה', 'את', 'גאלתי', 'כי', 'לא', 'אוכל', 'לגאל'],
    },
    'job 31:11': {
      ksiv: ['כי', 'הוא', 'זמה', 'והיא', 'עון', 'פלילים'],
      kri: ['כי', 'היא', 'זמה', 'והוא', 'עון', 'פלילים'],
    },
  };

  for (const ref of Object.keys(expected)) {
    it(`splits the words of ${ref} the same in both readings`, () => {
      const out = parseMarkup(RAW_VERSES[ref]);
      expect(words(out.ksiv)).toEqual(expected[ref].ksiv);
      expect(words(out.kri)).toEqual(expected[ref].kri);
    });
  }

  it('puts the kri maqaf after the ksiv word and its marks, before the next word', () => {
    const out = parseMarkup(RAW_VERSES['numbers 23:13']);
    const at = out.ksiv.indexOf('\u05BE');
    expect(at).toBeGreaterThan(0);
    expect(out.ksiv[at + 1]).toBe('נ');
    expect(out.ksiv.slice(0, at)).toContain('לך');
    expect(out.ksiv.slice(0, at)).not.toContain('נָּ');
  });

  it('copies a trailing space from one half to the other', () => {
    const raw =
      '<span class="mam-kq"><span class="mam-kq-k">(אב)</span> <span class="mam-kq-q">[אָב&nbsp;]</span></span>גד';
    const out = parseMarkup(raw);
    expect(words(out.ksiv)).toEqual(['אב', 'גד']);
    expect(words(out.kri)).toEqual(['אב', 'גד']);
  });

  it('copies a maqaf the ksiv half alone carries', () => {
    const raw =
      'אל <span class="mam-kq"><span class="mam-kq-k">(אב)־</span> <span class="mam-kq-q">[אָב]</span></span>גד';
    const out = parseMarkup(raw);
    expect(words(out.ksiv)).toEqual(['אל', 'אב', 'גד']);
    expect(words(out.kri)).toEqual(['אל', 'אב', 'גד']);
    expect(out.kri).toContain('אָב\u05BE');
  });

  it('reads a lone half as both ksiv and kri', () => {
    const raw = 'אל <span class="mam-kq"><span class="mam-kq-k">(אב)</span></span> גד';
    const out = parseMarkup(raw);
    expect(words(out.ksiv)).toEqual(['אל', 'אב', 'גד']);
    expect(words(out.kri)).toEqual(['אל', 'אב', 'גד']);
  });

  it('refuses a mam-kq with no letters in either half', () => {
    const raw = '<span class="mam-kq"><span class="mam-kq-k">()</span> <span class="mam-kq-q">[]</span></span>';
    expect(() => parseMarkup(raw)).toThrow('mam-kq without ksiv or kri part');
  });
});

function withoutKqBlocks(raw: string): string {
  const out: string[] = [];
  let depth = 0;
  let skipping = false;
  for (const tok of raw.match(/<[^>]*>|[^<]+/g) ?? []) {
    if (tok.startsWith('<') && /class="mam-kq"/.test(tok) && !tok.startsWith('</')) {
      skipping = true;
      depth = 0;
    }
    if (skipping) {
      if (tok.startsWith('<span')) depth++;
      else if (tok.startsWith('</span') && --depth === 0) skipping = false;
      continue;
    }
    out.push(tok);
  }
  return out.join('');
}

const CORPUS_PRESENT = existsSync(`${WORKS_ROOT}/numbers/segments.jsonl`);

describe.skipIf(!CORPUS_PRESENT)('mam-kq word counts over the corpus', () => {
  it('counts each reading as the words outside the blocks plus its own halves', () => {
    const bad: string[] = [];
    let blocks = 0;
    for (const slug of BOOKS.map((b) => b.slug)) {
      for (const seg of readSegments(`${WORKS_ROOT}/${slug}/segments.jsonl`)) {
        if (!seg.text.includes('class="mam-kq"')) continue;
        const halves = kqHalves(seg.text);
        if (!halves.length) continue;
        blocks += halves.length;
        const outside = parseMarkup(withoutKqBlocks(seg.text));
        const out = parseMarkup(seg.text);
        const ksivWant = words(outside.ksiv).length + halves.reduce((n, h) => n + words(h.ksiv).length, 0);
        const kriWant = words(outside.kri).length + halves.reduce((n, h) => n + words(h.kri).length, 0);
        if (words(out.ksiv).length !== ksivWant || words(out.kri).length !== kriWant) {
          bad.push(`${seg.id}: ksiv ${words(out.ksiv).length} vs ${ksivWant}, kri ${words(out.kri).length} vs ${kriWant}`);
        }
      }
    }
    expect(blocks).toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });
});
