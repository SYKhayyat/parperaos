import { describe, expect, it } from 'vitest';
import type { BaalHaturim, Breakdown, Daf, Lookup, Match, PageMatch, Today } from '@parperaos/engines';
import {
  matchLine,
  renderBaalHaturim,
  renderBreakdown,
  renderCheck,
  renderDaf,
  renderLookup,
  renderNamePasuk,
  renderSimcha,
  renderSkips,
  renderToday,
} from './render.js';
import {
  baalHaturimFixture,
  breakdownFixture,
  checkFixture,
  dafFixture,
  lookupFixture,
  namePasukFixture,
  simchaFixture,
  skipsFixture,
  todayFixture,
} from './fixtures.js';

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

describe('lookup appearsInTanach is standard gematria', () => {
  it('says so on the Tanach line when another method was asked for', () => {
    const text = renderLookup({ ...lookupFixture, method: 'gadol', value: 600 });
    expect(text).toContain('Appears in Tanach (standard gematria, not gadol):');
  });

  it('leaves the Tanach line plain for the standard method', () => {
    const text = renderLookup(lookupFixture);
    expect(text).toContain('Appears in Tanach: ');
    expect(text).not.toContain('standard gematria, not');
  });
});

describe('lookup echoes the filters applied', () => {
  it('prints the narrowing filters on one line', () => {
    const text = renderLookup({
      ...lookupFixture,
      filters: { method: 'standard', limit: 20, book: 'genesis', words: 2 },
    });
    expect(text).toContain('Filters: book genesis, words 2');
  });

  it('prints no filter line when nothing narrows the list', () => {
    const text = renderLookup({ ...lookupFixture, filters: { method: 'standard', limit: 20 } });
    expect(text).not.toContain('Filters:');
  });
});

describe('lookup count says when the list may be cut', () => {
  const full: Lookup = { ...lookupFixture, count: 20, filters: { method: 'standard', limit: 20 } };

  it('says top N of M when the standard list is cut with no filters', () => {
    const text = renderLookup(full);
    expect(text).toContain('top 20 of 1204 matches');
  });

  it('says top N without M when a filter narrows the list', () => {
    const text = renderLookup({ ...full, filters: { ...full.filters, book: 'genesis' } });
    expect(text).toContain('top 20 matches');
    expect(text).not.toContain('top 20 of');
  });

  it('says top N without M for a non-standard method', () => {
    const text = renderLookup({ ...full, method: 'gadol' });
    expect(text).toContain('top 20 matches');
    expect(text).not.toContain('top 20 of');
  });

  it('never says top when the list is complete', () => {
    const text = renderLookup({ ...lookupFixture, filters: { method: 'standard', limit: 20 } });
    expect(text).toContain('1 match');
    expect(text).not.toContain('top');
  });

  it('says the plain count when the distinct total is no more than shown', () => {
    const text = renderLookup({ ...full, rarity: { ...lookupFixture.rarity!, distinctTexts: 20 } });
    expect(text).toContain('20 matches');
    expect(text).not.toContain('top');
  });
});

describe('verse and skip lists say when they are cut', () => {
  const source = lookupFixture.appearsInTanach!.source;

  it('adds Showing X of Y when name_pasuk lists fewer than it counted', () => {
    const text = renderNamePasuk({ ...namePasukFixture, count: 3 });
    expect(text).toContain('Showing 1 of 3.');
  });

  it('adds nothing when every pasuk is listed', () => {
    expect(renderNamePasuk(namePasukFixture)).not.toContain('Showing');
  });

  it('adds Showing X of Y inside a simcha', () => {
    const text = renderSimcha({ ...simchaFixture, pesukim: [{ ...namePasukFixture, count: 3 }] });
    expect(text).toContain('Showing 1 of 3.');
  });

  it('adds Showing X of Y when letter skips lists fewer than it found', () => {
    const found = { skip: 7, start: source, end: source };
    const text = renderSkips({ ...skipsFixture, found: [found], totalFound: 4 });
    expect(text).toContain('Showing 1 of 4.');
  });

  it('adds nothing when every skip is listed', () => {
    expect(renderSkips(skipsFixture)).not.toContain('Showing');
  });
});

describe('renderDaf without a name', () => {
  const bare: Daf = { ...dafFixture, query: null, matches: [], bridges: [] };
  const match: PageMatch = { text: 'אל שדי', value: 345, words: 2, isUnit: true, where: 'Temurah 4a' };

  it('does not print No matches when no name was asked and there are no bridges', () => {
    const text = renderDaf(bare);
    expect(text).not.toContain('No matches.');
    expect(text).toContain('No bridges with the parsha today.');
  });

  it('prints the bridges when there are any', () => {
    const text = renderDaf({ ...bare, bridges: [{ value: 345, onDaf: match, inParsha: { ...match, where: 'Genesis 1:1' } }] });
    expect(text).toContain('Bridges with the parsha:');
    expect(text).not.toContain('No matches.');
    expect(text).not.toContain('No bridges');
  });

  it('still prints No matches when a name was asked and none was found', () => {
    const text = renderDaf({ ...dafFixture, query: { text: 'משה', value: 345 }, matches: [], bridges: [] });
    expect(text).toContain('No matches.');
  });
});

describe('check rarity names the value it is about', () => {
  it('names the left side value on the rarity line', () => {
    const text = renderCheck(checkFixture);
    expect(text).toContain('Rarity of the left side (358): rare');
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
