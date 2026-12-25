import { describe, expect, it } from 'vitest';
import type { BaalHaturim, Breakdown, Lookup, Match, Today } from '@parperaos/engines';
import {
  matchLine,
  renderBaalHaturim,
  renderBreakdown,
  renderLookup,
  renderToday,
} from './render.js';
import { baalHaturimFixture, breakdownFixture, lookupFixture, todayFixture } from './fixtures.js';

describe('counts read correctly in the singular', () => {
  it('prints one word, not one words, on a one-word match', () => {
    const one: Match = {
      text: 'משה',
      value: 345,
      kind: 'sequence',
      words: 1,
      occurrences: 1,
      source: { book: 'exodus', chapter: 2, verse: 10, en: 'Exodus 2:10', he: 'שמות ב:י' },
      isUnit: true,
    };
    expect(matchLine(one)).toContain('[1 word]');
    expect(matchLine(one)).not.toContain('1 words');
    expect(matchLine({ ...one, words: 2 })).toContain('[2 words]');
  });

  it('prints one match for a single match in lookup', () => {
    const text = renderLookup({ ...lookupFixture, count: 1 });
    expect(text).toContain('1 match');
    expect(text).not.toContain('1 matches');
  });

  it('prints one letter and one word in a breakdown of a single letter', () => {
    const b: Breakdown = {
      ...breakdownFixture,
      text: 'א',
      letterCount: 1,
      wordCount: 1,
      standard: { ...breakdownFixture.standard, letters: [{ letter: 'א', value: 1 }], words: [{ word: 'א', value: 1 }] },
    };
    const text = renderBreakdown(b);
    expect(text).toContain('1 letter, 1 word');
    expect(text).not.toContain('1 letters');
    expect(text).not.toContain('1 words');
  });
});

describe('renderToday year line', () => {
  it('prints the year number, not the whole Hebrew date', () => {
    const text = renderToday(todayFixture);
    expect(text).toContain('Year 5787 = 787');
    expect(text).not.toContain('Year כ״ד כסלו תשפ״ז');
  });
});

describe('lookup rarity may be null', () => {
  it('prints no rarity line when rarity is null', () => {
    const l: Lookup = { ...lookupFixture, rarity: null };
    const text = renderLookup(l);
    expect(text).not.toContain('Rarity:');
    expect(text).toContain('345');
  });
});

describe('Kitzur Baal HaTurim', () => {
  it('prints each comment with its own source', () => {
    const b: BaalHaturim = {
      items: [
        {
          source: { book: 'genesis', chapter: 1, verse: 1, en: 'Genesis 1:1', he: 'בראשית א:א' },
          text: 'ברא שראה',
          mentionsGematria: true,
        },
      ],
      notes: [],
    };
    const text = renderBaalHaturim(b);
    expect(text).toContain('Genesis 1:1 (בראשית א:א) — ברא שראה [mentions gematria]');
  });

  it('names the work in the empty message', () => {
    expect(renderBaalHaturim(baalHaturimFixture)).toContain('No Kitzur Baal HaTurim comments found.');
  });
});
