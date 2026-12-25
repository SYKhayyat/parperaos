import { describe, expect, it } from 'vitest';
import { isUnit, punctuationTokens, sequences, tokenize, type Token } from './units';

const tok = (strength: number): Token => ({ text: 'א', marked: 'א', strength });

describe('tokenize', () => {
  it('splits a marked pasuk and gives the last word strength 5', () => {
    const t = tokenize('בְּרֵאשִׁית בָּרָא אֱלֹהִים');
    expect(t.map((x) => x.text)).toEqual(['בראשית', 'ברא', 'אלהים']);
    expect(t.map((x) => x.strength)).toEqual([0, 0, 5]);
  });

  it('makes maqaf-joined words separate tokens and zeroes the word before a maqaf', () => {
    const t = tokenize('בראשית\u05BEברא אלהים');
    expect(t.map((x) => x.text)).toEqual(['בראשית', 'ברא', 'אלהים']);
    expect(t[0].strength).toBe(0);
  });

  it('maps the teamim to pause strengths', () => {
    expect(tokenize('א\u0591 ב')[0].strength).toBe(4);
    expect(tokenize('א\u0592 ב')[0].strength).toBe(3);
    expect(tokenize('א\u0593 ב')[0].strength).toBe(3);
    expect(tokenize('א\u0594 ב')[0].strength).toBe(3);
    expect(tokenize('א\u0595 ב')[0].strength).toBe(3);
    expect(tokenize('א\u0596 ב')[0].strength).toBe(3);
    expect(tokenize('א\u0597 ב')[0].strength).toBe(2);
    expect(tokenize('א\u0598 ב')[0].strength).toBe(2);
    expect(tokenize('א\u0599 ב')[0].strength).toBe(2);
    expect(tokenize('א\u059A ב')[0].strength).toBe(2);
    expect(tokenize('א\u059B ב')[0].strength).toBe(2);
    expect(tokenize('א\u05AD ב')[0].strength).toBe(2);
    expect(tokenize('א\u059C ב')[0].strength).toBe(1);
    expect(tokenize('א\u05A1 ב')[0].strength).toBe(1);
    expect(tokenize('א\u05C3')).toEqual([{ text: 'א', marked: 'א', strength: 5 }]);
  });

  it('reads ole ve-yored and legarmeh', () => {
    const ole = tokenize('א\u05A5 ב\u05AB ג');
    expect(ole[1].strength).toBe(4);
    const legarmeh = tokenize('א\u05A3\u05C0 ב');
    expect(legarmeh[0].text).toBe('א');
    expect(legarmeh[0].strength).toBe(1);
  });
});

describe('isUnit', () => {
  it('always treats a single word as a unit', () => {
    expect(isUnit([tok(0)], 0, 1)).toBe(true);
    expect(isUnit([tok(0), tok(0)], 1, 1)).toBe(true);
  });

  it('needs a start after a pause, an end on a pause, and no stronger pause inside', () => {
    expect(isUnit([tok(4), tok(2), tok(4)], 1, 2)).toBe(true);
    expect(isUnit([tok(4), tok(3), tok(3)], 1, 2)).toBe(false);
    expect(isUnit([tok(0), tok(0), tok(5)], 0, 2)).toBe(false);
    expect(isUnit([tok(4), tok(2), tok(2)], 1, 2)).toBe(false);
    expect(isUnit([tok(4), tok(0), tok(5)], 1, 2)).toBe(true);
  });
});

describe('sequences', () => {
  it('enumerates every run and its unit flag', () => {
    const t = [tok(4), tok(0), tok(5)];
    const seq = sequences(t, 2);
    expect(seq.filter((s) => s.words === 1).length).toBe(3);
    expect(seq.filter((s) => s.words === 2).length).toBe(2);
    for (const s of seq) {
      expect(s.isUnit).toBe(isUnit(t, s.start, s.words));
      expect(s.text.length).toBeGreaterThan(0);
    }
  });
});

describe('punctuationTokens', () => {
  it('sets strengths from punctuation', () => {
    const t = punctuationTokens('אמר רבי, אמר ליה: יפה.');
    expect(t.map((x) => x.text)).toEqual(['אמר', 'רבי', 'אמר', 'ליה', 'יפה']);
    expect(t.map((x) => x.strength)).toEqual([0, 2, 0, 5, 5]);
  });

  it('maps semicolon and em dash to 4 and leaves the rest at 0', () => {
    const t = punctuationTokens('אבג; דהו — זחט');
    expect(t.map((x) => x.strength)).toEqual([4, 4, 5]);
  });
});
