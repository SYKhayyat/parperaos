import { describe, expect, it } from 'vitest';
import { FOOTNOTE_SENTINEL, KRI_CLOSE, KRI_OPEN, parseMarkup, replaceFootnoteWord } from './markup';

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
