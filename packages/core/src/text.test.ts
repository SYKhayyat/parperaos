import { describe, expect, it } from 'vitest';
import { InputError, letters, normalize, parseQuery, plainText, words } from './text';

describe('normalize', () => {
  it('removes nikud and teamim without splitting', () => {
    expect(normalize('בְּרֵאשִׁית בָּרָא אֱלֹהִים')).toBe('בראשית ברא אלהים');
    expect(normalize('בראשית\u0591 ברא\u05C3')).toBe('בראשית ברא');
  });

  it('keeps final letters', () => {
    expect(normalize('אֱלֹהִים')).toBe('אלהים');
    expect(normalize('ארץ')).toBe('ארץ');
  });

  it('separates on maqaf, paseq, sof pasuk, dashes and whitespace', () => {
    expect(normalize('א־ב ג׀ד ה׃ו')).toBe('א ב ג ד ה ו');
    expect(normalize('א–ב א—ב א-ב')).toBe('א ב א ב א ב');
    expect(normalize('א\u00A0ב א\u2009ב')).toBe('א ב א ב');
  });

  it('separates on ASCII and Hebrew punctuation', () => {
    expect(normalize('משה, אהרן; ישראל! תורה?')).toBe('משה אהרן ישראל תורה');
    expect(normalize('א:ב')).toBe('א ב');
  });

  it('drops CGJ, ZWJ, ZWNJ and bidi marks without splitting', () => {
    expect(normalize('י\u200Dה\u034Fו\u200Eה')).toBe('יהוה');
    expect(normalize('א\u200Cב\u202Aג\u202C')).toBe('אבג');
  });

  it('decomposes presentation forms and Yiddish ligatures', () => {
    expect(normalize('\uFB2A\uFB31')).toBe('שב');
    expect(normalize('\uFB4F')).toBe('אל');
    expect(normalize('אײװױ')).toBe('אייוווי');
  });

  it('drops gershayim and geresh between letters without splitting', () => {
    expect(normalize('תשפ״ז')).toBe('תשפז');
    expect(normalize('ג׳')).toBe('ג');
    expect(normalize('משה "רבי"')).toBe('משה רבי');
  });
});

describe('letters and words', () => {
  it('folds finals and drops spaces', () => {
    expect(letters('בְּרֵאשִׁית')).toBe('בראשית');
    expect(letters('אלהים ארץ')).toBe('אלהימארצ');
  });

  it('splits words', () => {
    expect(words('תשפ״ז טוב')).toEqual(['תשפז', 'טוב']);
    expect(words('')).toEqual([]);
  });
});

describe('plainText', () => {
  it('folds finals, splits words by one space and drops marks', () => {
    expect(plainText('אֱלֹהִים אָרֶץ')).toBe('אלהימ ארצ');
    expect(plainText('  בראשית   ברא  ')).toBe('בראשית ברא');
    expect(plainText('')).toBe('');
  });

  it('drops a geresh or gershayim inside a word and splits on a maqaf', () => {
    expect(plainText("גימ'")).toBe('גימ');
    expect(plainText('גימ׳')).toBe('גימ');
    expect(plainText('תשפ״ז')).toBe('תשפז');
    expect(plainText('בית־המקדש')).toBe('בית המקדש');
  });
});

describe('parseQuery', () => {
  it('reads whole numbers with optional commas and spaces', () => {
    expect(parseQuery('345')).toEqual({ kind: 'number', value: 345 });
    expect(parseQuery(' 1,000 ')).toEqual({ kind: 'number', value: 1000 });
    expect(parseQuery('1000000')).toEqual({ kind: 'number', value: 1000000 });
  });

  it('reads Hebrew text', () => {
    expect(parseQuery('מֹשֶׁה')).toEqual({ kind: 'text', text: 'משה', words: ['משה'] });
  });

  it('rejects bad numbers with a hint', () => {
    for (const [q, code] of [['1000001', 'number_out_of_range'], ['0', 'number_out_of_range'], ['-5', 'number_out_of_range'], ['12.5', 'not_whole_number']] as const) {
      try {
        parseQuery(q);
        throw new Error('expected error');
      } catch (e) {
        expect(e).toBeInstanceOf(InputError);
        const err = e as InputError;
        expect(err.code).toBe(code);
        expect(err.status).toBe(400);
        expect(err.hint.length).toBeGreaterThan(0);
      }
    }
  });

  it('rejects empty, mixed, Latin and too-long input', () => {
    expect(() => parseQuery('   ')).toThrowError(expect.objectContaining({ code: 'empty_query' }));
    expect(() => parseQuery('משה 345')).toThrowError(expect.objectContaining({ code: 'mixed_query' }));
    try {
      parseQuery('Moshe');
      throw new Error('expected error');
    } catch (e) {
      expect(e).toBeInstanceOf(InputError);
      expect((e as InputError).code).toBe('not_hebrew');
      expect((e as InputError).hint).toContain('משה for Moshe');
    }
    expect(() => parseQuery('א'.repeat(101))).toThrowError(expect.objectContaining({ code: 'too_long' }));
  });
});
