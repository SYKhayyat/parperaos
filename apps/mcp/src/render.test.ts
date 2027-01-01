import { describe, expect, it } from 'vitest';
import type { BaalHaturim, Breakdown, Daf, Lookup, Match, PageMatch, Today } from '@parperaos/engines';
import {
  matchLine,
  renderAcrostic,
  renderPhrase,
  renderBaalHaturim,
  renderBreakdown,
  renderCheck,
  renderCombine,
  renderConnect,
  renderDaf,
  renderExploreVerse,
  renderLookup,
  renderNamePasuk,
  renderSimcha,
  renderSkips,
  renderSolve,
  renderToday,
} from './render.js';
import {
  acrosticFixture,
  phraseFixture,
  baalHaturimFixture,
  breakdownFixture,
  checkFixture,
  combineFixture,
  connectFixture,
  dafFixture,
  lookupFixture,
  namePasukFixture,
  simchaFixture,
  skipsFixture,
  solveFixture,
  todayFixture,
  verseFixture,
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

describe('the number line of a lookup', () => {
  it('gives the letters, the year and the factors', () => {
    expect(renderLookup(lookupFixture)).toContain('Number: שמ״ה · as a year 5345 (1584-1585) · 3 × 115, 5 × 69, 15 × 23');
  });

  it('says prime, but not for 1, and leaves out a year it is not', () => {
    const line = (value: number, hebrew: string) =>
      renderLookup({ ...lookupFixture, value, number: { hebrew, factors: [] } }).split('\n').find((l) => l.startsWith('Number:'));
    expect(line(13, 'י״ג')).toBe('Number: י״ג · prime');
    expect(line(1, 'א׳')).toBe('Number: א׳');
  });
});

describe('a list that is cut says which part it is', () => {
  const page: Lookup = { ...lookupFixture, total: 41 };

  it('gives the total and how to reach the rest', () => {
    const text = renderLookup({ ...page, offset: 20 });
    expect(text).toContain('41 matches');
    expect(text).toContain('Showing 21-21 of 41; raise offset for more.');
    expect(renderSolve({ ...solveFixture, matches: lookupFixture.matches, total: 41 })).toContain('Showing 1-1 of 41; raise offset for more.');
  });

  it('does not offer more on the last page', () => {
    expect(renderLookup({ ...page, offset: 40 })).toContain('Showing 41-41 of 41.');
  });

  it('says nothing when the list is complete or the page is empty', () => {
    expect(renderLookup(lookupFixture)).not.toContain('Showing');
    expect(renderLookup({ ...page, count: 0, matches: [], offset: 50 })).not.toContain('Showing');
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

describe('English beside the Hebrew', () => {
  const genesis = "In the beginning God created the heaven and the earth.";

  it('prints the English on the line under a match and leaves it off when absent', () => {
    const withEnglish = matchLine({ ...lookupFixture.matches[0], english: genesis });
    expect(withEnglish).toContain(genesis);
    expect(withEnglish.split('\n')[1]).toBe(`  ${genesis}`);
    const plain = matchLine({ ...lookupFixture.matches[0], english: undefined });
    expect(plain.split('\n')).toHaveLength(1);
  });

  it('prints the English for lookup matches and appearsInTanach', () => {
    const text = renderLookup(lookupFixture);
    expect(text).toContain(lookupFixture.matches[0].english!);
    expect(text).toContain(lookupFixture.appearsInTanach!.english!);
  });

  it('prints the English under each pasuk of name_pasuk', () => {
    const text = renderNamePasuk(namePasukFixture);
    expect(text).toContain(namePasukFixture.verses[0].english!);
    expect(renderNamePasuk({ ...namePasukFixture, verses: [{ ...namePasukFixture.verses[0], english: undefined }] })).not.toContain('Out of my straits');
  });

  it('prints the English under an acrostic pasuk', () => {
    expect(renderAcrostic(acrosticFixture)).toContain(acrosticFixture.verses[0].english!);
  });

  it('prints a phrase result with its counts, English and the page left to read', () => {
    const [verse] = phraseFixture.verses;
    const text = renderPhrase(phraseFixture);
    expect(text).toContain('לך לך: 1 time in 1 pasuk');
    expect(text).toContain(verse.english!);
    expect(text).not.toContain('Showing');
    const more = renderPhrase({ ...phraseFixture, total: 3, occurrences: 4, verses: [{ ...verse, times: 2, reading: 'kri' }] });
    expect(more).toContain('4 times in 3 pesukim');
    expect(more).toContain('[2 times; kri]');
    expect(more).toContain('Showing 1-1 of 3');
  });

  it('prints the English of the verse being explored and of each same-value match', () => {
    const text = renderExploreVerse({ ...verseFixture, sameValue: [lookupFixture.matches[0]] });
    expect(text).toContain(genesis);
    expect(text).toContain(lookupFixture.matches[0].english!);
  });

  it('prints the English under a Baal HaTurim comment', () => {
    const text = renderBaalHaturim({
      items: [
        {
          source: { book: 'genesis', chapter: 1, verse: 1, en: 'Genesis 1:1', he: 'בראשית א:א' },
          text: 'ברא שראה',
          mentionsGematria: false,
          english: genesis,
        },
      ],
      notes: [],
    });
    expect(text).toContain(`  ${genesis}`);
  });

  it('prints the English of the parsha side of a daf bridge', () => {
    const onDaf: PageMatch = { text: 'אל שדי', value: 345, words: 2, isUnit: true, where: 'Temurah 4a' };
    const inParsha: PageMatch = { ...onDaf, where: 'Genesis 1:1', english: genesis };
    const text = renderDaf({ ...dafFixture, query: null, matches: [], bridges: [{ value: 345, onDaf, inParsha }] });
    expect(text).toContain(`  ${genesis}`);
  });

  it('prints the English of the first verse of the kapitel Tehillim', () => {
    const text = renderSimcha({
      ...simchaFixture,
      tehillim: { kapitel: 24, firstVerse: 'לדוד מזמור', firstVerseEnglish: 'A Psalm of David.' },
    });
    expect(text).toContain('Tehillim kapitel 24: לדוד מזמור');
    expect(text).toContain('  A Psalm of David.');
  });

  it('prints the English of the parsha page matches and Tanach matches in a simcha', () => {
    const text = renderSimcha({
      ...simchaFixture,
      tanachMatches: [{ ...lookupFixture.matches[0], english: genesis }],
    });
    expect(text).toContain(simchaFixture.parshaMatches[0].matches[0].english!);
    expect(text).toContain(genesis);
  });

  it('prints the English of page matches that come from a pasuk in today', () => {
    const inParsha: PageMatch = { text: 'אל שדי', value: 345, words: 2, isUnit: true, where: 'Genesis 1:1', english: genesis };
    const text = renderToday({
      ...todayFixture,
      find: { value: 345, onDaf: { ...inParsha, where: 'Temurah 4a', english: undefined }, inParsha },
      personal: { text: 'משה', value: 345, inParsha: [inParsha], onDaf: [], inTanach: [] },
    });
    expect(text).toContain(`  ${genesis}`);
  });
});

describe('a simcha vort comes first, ready to read', () => {
  it('puts the vort lines at the top and marks the rest as extra', () => {
    const text = renderSimcha(simchaFixture);
    const lines = text.split('\n');
    expect(lines[0]).toBe(simchaFixture.vort!.idea);
    expect(text).toContain(simchaFixture.vort!.connection);
    expect(text).toContain(simchaFixture.vort!.takeaway);
    expect(text).toContain('Want more? Show the other matches · Show the pasuk for the name.');
    expect(text.indexOf(simchaFixture.vort!.idea)).toBeLessThan(text.indexOf('More material — only if asked:'));
    expect(text.indexOf('More material — only if asked:')).toBeLessThan(text.indexOf('Names: '));
  });

  it('omits the vort block when there is no vort', () => {
    const text = renderSimcha({ ...simchaFixture, vort: null });
    expect(text).not.toContain('More material — only if asked:');
    expect(text.split('\n')[0]).toContain('Names: ');
  });
});

describe('assumed English spelling goes first', () => {
  const moshe = {
    typed: 'Moshe',
    used: 'משה',
    value: 345,
    from: 'name_list' as const,
    others: [{ hebrew: 'מושה', value: 40 + 6 + 300 + 5 }],
  };
  const sarah = {
    typed: 'Sarah',
    used: 'שרה',
    value: 505,
    from: 'name_list' as const,
    others: [],
  };

  it('prints the assumed spelling and the other spellings with values before the answer', () => {
    const lines = renderLookup({ ...lookupFixture, assumed: [moshe] }).split('\n');
    expect(lines[0]).toBe('Read "Moshe" as משה (345).');
    expect(lines[1]).toBe('Other spellings of "Moshe": מושה (351).');
    expect(lines[2]).toContain('345');
  });

  it('leaves out the other spellings line when there are none', () => {
    const lines = renderNamePasuk({ ...namePasukFixture, assumed: [sarah] }).split('\n');
    expect(lines[0]).toBe('Read "Sarah" as שרה (505).');
    expect(lines[1]).not.toContain('Other spelling');
  });

  it('says a transliteration is a guess to check', () => {
    const text = renderBreakdown({ ...breakdownFixture, assumed: [{ ...moshe, from: 'transliteration' as const }] });
    expect(text.split('\n')[0]).toBe('Read "Moshe" as משה (345) — guessed by transliteration, check it.');
  });

  it('starts every answer built from English input with the assumed line', () => {
    const answers = [
      renderLookup({ ...lookupFixture, assumed: [moshe] }),
      renderBreakdown({ ...breakdownFixture, assumed: [moshe] }),
      renderCheck({ ...checkFixture, assumed: [moshe] }),
      renderConnect({ ...connectFixture, assumed: [moshe] }),
      renderCombine({ ...combineFixture, assumed: [moshe] }),
      renderNamePasuk({ ...namePasukFixture, assumed: [moshe] }),
      renderAcrostic({ ...acrosticFixture, assumed: [moshe] }),
      renderPhrase({ ...phraseFixture, assumed: [moshe] }),
      renderDaf({ ...dafFixture, assumed: [moshe] }),
      renderToday({ ...todayFixture, assumed: [moshe] }),
      renderSimcha({ ...simchaFixture, assumed: [moshe] }),
    ];
    for (const text of answers) expect(text.split('\n')[0]).toBe('Read "Moshe" as משה (345).');
  });

  it('prints no assumed line for Hebrew and number input', () => {
    expect(renderLookup(lookupFixture).split('\n')[0]).not.toContain('Read "');
  });
});
