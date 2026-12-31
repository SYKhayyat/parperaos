import { METHODS } from '@parperaos/core';
import type { ArgsOf, Operation, Param } from './types';

// One entry per operation. The REST routes, the OpenAPI document, the route index
// and the MCP tools are all built from this list, so a change is made here once.

const HEBREW_ONLY = 'Hebrew letters only; write an English name in Hebrew first, e.g. Moshe → משה.';
const ENGLISH_OK = 'English spelling is accepted (Moshe → משה) and tell the user which spelling was assumed.';
const DIGITS_ONLY = 'A number must be digits: Hebrew numerals are read as a word.';

const ENGLISH = {
  type: 'boolean',
  description: 'false leaves out the JPS 1917 English translation, default true.',
  tool: 'False leaves out the JPS 1917 English translation, e.g. false (default true)',
} as const satisfies Param;

const MATCH_OFFSET = {
  type: 'integer', min: 0,
  description: 'How many matches to skip, default 0; total in the answer says how many there are.',
  tool: 'How many matches to skip, for the next page, e.g. 20 (default 0)',
} as const;

const WEEK_IL = {
  type: 'boolean',
  description: 'true for the Eretz Yisrael calendar when parsha is a week such as "this week", default false.',
  tool: 'True for the Eretz Yisrael calendar when parsha is a week, e.g. true',
} as const satisfies Param;

export const OPERATIONS = {
  lookup: {
    path: '/v1/lookup',
    summary: 'Number, word or name to its value and top matches.',
    example: '/v1/lookup?q=משה',
    answer: 'The value, its matches and how rare the value is; rarity is null for methods other than standard.',
    schema: 'Lookup',
    params: {
      q: {
        type: 'string', required: true,
        description: 'A number, a Hebrew word or a name, or arithmetic on them with + - * / and parentheses, for example "ראובן + שמעון - חנה". An English spelling such as Moshe or Sarah is accepted and read as Hebrew; the answer says which spelling was assumed.',
        tool: `A word or name in Hebrew or English, a number, or arithmetic on them with + - * / and parentheses, e.g. משה, Moshe, 345 or ראובן + שמעון - חנה. ${ENGLISH_OK} ${DIGITS_ONLY}`,
      },
      book: {
        type: 'string',
        description: 'Book name, alias or slug, for example genesis, Genesis or Bereshit.',
        tool: 'Limit to one book of Tanach: English name, common spelling, slug or a Hebrew name in Hebrew letters (Genesis, Bereshit, genesis, בראשית), e.g. Genesis or בראשית',
      },
      section: {
        type: 'string', values: ['torah', 'neviim', 'ksuvim'],
        description: 'One part of Tanach.',
        tool: 'Limit to one section of Tanach, e.g. torah',
      },
      parsha: {
        type: 'string',
        description: 'Parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית. A double parsha (Matot-Masei) and "this week", "next week" or "last week" work too; the answer says which parsha was used.',
        tool: 'Limit to one parsha: English name, common spelling, slug or a Hebrew name in Hebrew letters (Bereishit, bereshit, בראשית), e.g. bereshit or בראשית. Also a double parsha (Matot-Masei), or this week, next week, last week for that week\'s parsha',
      },
      words: {
        type: 'integer', min: 1, max: 5,
        description: 'Only phrases of this many words.',
        tool: 'Only phrases of exactly this many words, 1 to 5, e.g. 2',
      },
      method: {
        type: 'string', toolValues: Object.keys(METHODS),
        description: 'Gematria method, default standard.',
        tool: 'Leave out unless the user names a method, e.g. gadol. gadol counts finals 500-900, katan drops the zeros, kolel adds one, milui spells each letter out, im_haosiyos adds the letters, atbash and albam swap letters, siduri numbers the letters 1-22, boneh sums running totals, perati squares each letter',
      },
      limit: {
        type: 'integer', min: 1, max: 100,
        description: 'How many matches to return, default 20.',
        tool: 'How many matches to return, 1 to 100, e.g. 10 (default 20)',
      },
      offset: MATCH_OFFSET,
      within: {
        type: 'integer', min: 0, max: 10,
        description: 'Also return values up to this far from the exact one, exact matches first, default 0.',
        tool: 'Also list values up to this far from the exact one, 0 to 10, e.g. 2 (default 0)',
      },
      il: WEEK_IL,
      english: ENGLISH,
    },
    tool: {
      name: 'gematria_lookup',
      title: 'Gematria of a word, name or number',
      description:
        `Finds the value of a word or name, or the phrases worth a number. Returns the value with its letters, year and factors, top matches with source, English (JPS 1917; english=false omits it) and rarity. Order: whole pesukim first, then phrases the trop reads as one unit, more frequent phrases earlier, each phrase once with its count. Use it for "What is my name's gematria?" or "What equals 345?". q takes a word (משה), number or arithmetic (+ - * / and parentheses); English spelling is accepted; tell the user which spelling was assumed; book, section, parsha, words, method and limit narrow it. within adds nearby values. For letters use gematria_breakdown; to test claims check_gematria_claim; for gaps solve_gematria_equation; to locate words find_phrase; for sums combine_names.`,
    },
  },
  breakdown: {
    path: '/v1/breakdown',
    summary: 'The arithmetic letter by letter, in every method.',
    example: '/v1/breakdown?q=משה',
    answer: 'Letters, words and totals in every method.',
    schema: 'Breakdown',
    params: {
      q: {
        type: 'string', required: true,
        description: 'Hebrew text to break down, or an English spelling such as Moshe, read as Hebrew; the answer says which spelling was assumed.',
        tool: `Hebrew text to break down, or an English spelling, e.g. משה or Moshe. ${ENGLISH_OK}`,
      },
    },
    tool: {
      name: 'gematria_breakdown',
      title: 'The arithmetic letter by letter',
      description:
        `Shows the arithmetic of one word or phrase letter by letter and in every method: each letter's value, each word's total, and the total for standard, gadol, katan and the rest. Use it for "How do you get 345 from משה?" or to check someone's arithmetic. It returns the letter count, word count, the letters with their values, and every method with its explanation. Put the text in q (Hebrew, or an English spelling like Moshe); English spelling is accepted; tell the user which spelling was assumed. To find other words with the same value use gematria_lookup; to test a claim that two sides are equal use check_gematria_claim.`,
    },
  },
  check: {
    path: '/v1/check',
    summary: 'Is this gematria claim right, and how rare is it.',
    example: '/v1/check?claim=משיח%20%3D%20נחש',
    answer: 'The two sides, the verdict and the methods that work.',
    schema: 'Check',
    params: {
      claim: {
        type: 'string', required: true,
        description: 'A claim of the form "משיח = נחש", each side may use + - * / and parentheses. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.',
        tool: `A claim with two sides joined by =, e.g. משיח = נחש or 2 * חי + 322 = משיח. ${ENGLISH_OK}`,
      },
    },
    tool: {
      name: 'check_gematria_claim',
      title: 'Is this gematria vort true?',
      description:
        `Checks one gematria claim: whether the two sides are equal, by which method, or how far off it is. It returns each side's value and terms, the difference, the methods that work and the value's rarity. Use it for "I heard a vort that משיח equals נחש — is it true?". Put the whole claim in claim, like "משיח = נחש" or "2 * חי + 322 = משיח", with arithmetic; English spelling is accepted; tell the user which spelling was assumed. When asked for an explanation, try to explain the connection between the two things the gematria links, as a suggested interpretation rather than proof. To find what fills a gap use solve_gematria_equation; to see one word's arithmetic use gematria_breakdown.`,
    },
  },
  solve: {
    path: '/v1/solve',
    summary: 'Finds the words that fill the gap in an equation.',
    example: '/v1/solve?equation=משה%20%2B%20%3F%20%3D%20תורה',
    answer: 'The unknown value and the words that have it.',
    schema: 'Solve',
    params: {
      equation: {
        type: 'string', required: true,
        description: 'An equation with exactly one ?, for example "משה + ? = תורה"; + - * / and parentheses work.',
        tool: `An equation with one ?, e.g. משה + ? = תורה. ${HEBREW_ONLY}`,
      },
      limit: {
        type: 'integer', min: 1, max: 100,
        description: 'How many matches to return.',
        tool: 'How many matches to return, 1 to 100, e.g. 10 (default 20)',
      },
      offset: MATCH_OFFSET,
      within: {
        type: 'integer', min: 0, max: 10,
        description: 'Also return values up to this far from the exact one, exact matches first, default 0.',
        tool: 'Also list values up to this far from the exact one, 0 to 10, e.g. 2 (default 0)',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'solve_gematria_equation',
      title: 'Fill the gap in a gematria equation',
      description:
        `Finds the Hebrew words and phrases that fill the gap in a gematria equation with exactly one "?". It returns the number the unknown must have and the Tanach phrases worth that number, with sources, notes, the total and each pasuk's English (JPS 1917; english=false omits it). Use it for "משה + ? = תורה" or "2 * חי + ? = ישראל". Put the equation in equation, with one ? and + - * / or parentheses; within adds nearby values, and with no exact match the nearest are given. To check an equation that has no gap use check_gematria_claim; to list everything worth one number use gematria_lookup; to break down a word use gematria_breakdown; to have operations chosen for names use combine_names.`,
    },
  },
  connect: {
    path: '/v1/connect',
    summary: 'Links two or more names: shared values, the sum, and bridges.',
    example: '/v1/connect?names=אברהם,שרה',
    answer: 'Shared values, sum matches and bridges between the names.',
    schema: 'Connect',
    params: {
      names: {
        type: 'string', required: true,
        description: 'Two to five names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.',
        tool: `Two to five names, comma or + separated, in Hebrew or English, e.g. חיים + שרה or Chaim + Sarah. ${ENGLISH_OK}`,
      },
      english: ENGLISH,
    },
    tool: {
      name: 'connect_names',
      title: 'What links two or more names',
      description:
        `Links two to five names: each value, their sum, shared values, phrases worth the sum, and gaps with what bridges them, with the methods where they meet. Every match and bridge carries its pasuk's English (JPS 1917; english=false omits it). Use it for "What connects חיים and שרה?". For an explanation, explain simply the connection between the two linked things, as interpretation not proof, and offer a follow-up for more. Put 2 to 5 names in names, comma or + separated; English spelling is accepted; tell the user which spelling was assumed. For one name use gematria_lookup; for name pesukim use name_pasuk; for a simcha use simcha_vort.`,
    },
  },
  combine: {
    path: '/v1/combine',
    summary: 'Arithmetic on two to six names that equals a pasuk or phrase in a parsha, book or chapter.',
    example: '/v1/combine?names=משה,אהרן,מרים&parsha=beshalach',
    answer: 'The expressions, simplest first, with the text each one equals. Exactly one of parsha or book is required.',
    schema: 'Combine',
    params: {
      names: {
        type: 'string', required: true,
        description: 'Two to six names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.',
        tool: `Two to six names or phrases, comma or + separated, in Hebrew or English, e.g. משה, אהרן, מרים or Moshe, Aharon. ${ENGLISH_OK}`,
      },
      parsha: {
        type: 'string',
        description: 'Parsha name, slug or Hebrew name; send this or book. A double parsha (Matot-Masei) and "this week", "next week" or "last week" work too; the answer says which parsha was used.',
        tool: 'Parsha to search, instead of book: English name, common spelling, slug or a Hebrew name in Hebrew letters (Beshalach, beshalach, בשלח), e.g. beshalach or בשלח. Also a double parsha (Matot-Masei), or this week, next week, last week for that week\'s parsha',
      },
      book: {
        type: 'string',
        description: 'Book name, alias or slug; send this or parsha.',
        tool: 'Book to search, instead of parsha: English name, common spelling, slug or a Hebrew name in Hebrew letters (Psalms, Tehillim, psalms, תהלים), e.g. Psalms or תהלים',
      },
      chapter: {
        type: 'integer', min: 1, max: 150,
        description: 'One chapter of the book.',
        tool: 'Only this chapter of the book, e.g. 23',
      },
      limit: {
        type: 'integer', min: 1, max: 100,
        description: 'How many results to return, default 10.',
        tool: 'How many results to return, 1 to 100, e.g. 5 (default 10)',
      },
      use_all: {
        type: 'boolean',
        description: 'false to let some names go unused, default true.',
        tool: 'False lets some names go unused, e.g. false (default true: each name exactly once)',
      },
      il: WEEK_IL,
      english: ENGLISH,
    },
    tool: {
      name: 'combine_names',
      title: 'Arithmetic on names that equals a pasuk',
      description:
        'Finds arithmetic on 2 to 6 names (+ − × ÷, exact only, parentheses), each name used once, that equals a pasuk, phrase or word in one parsha, book or chapter. It returns each expression with names and numbers, the value, the matching text, source, pasuk and English (JPS 1917; english=false omits it), the total found and notes. So much freedom matches almost anything, so results are few, simplest first. Use it for "Can משה, אהרן and מרים make something in Beshalach?". Put names in names, and give parsha, or book with optional chapter; English spelling is accepted; tell the user which spelling was assumed. For the plain sum and gaps use connect_names; to fill a gap use solve_gematria_equation; for one number use gematria_lookup.',
    },
  },
  namePasuk: {
    path: '/v1/name-pasuk',
    summary: 'Pesukim that begin and end with the letters of a name.',
    example: '/v1/name-pasuk?name=אברהם',
    answer: 'The pesukim, their sources and their English.',
    schema: 'NamePasuk',
    params: {
      name: {
        type: 'string', required: true,
        description: 'A name, in Hebrew or in English letters (e.g. Sarah); the answer says which Hebrew spelling was assumed.',
        tool: `A name in Hebrew or English, e.g. שרה or Sarah. ${ENGLISH_OK}`,
      },
      english: ENGLISH,
    },
    tool: {
      name: 'name_pasuk',
      title: 'Pesukim that begin and end with a name',
      description:
        `Finds the pesukim whose first word begins with the first letter of a name and whose last word ends with its last letter — the verses said at the end of Shemoneh Esrei. It returns the name, its first and last letters, the count, and each pasuk in Hebrew with its English translation (JPS 1917; english=false omits it), its source and whether it contains the name. Use it for "Which pasuk goes with the name שרה?" Put the name in name; English spelling is accepted (Sarah) and tell the user which spelling was assumed. For a whole simcha that includes this and more use simcha_vort; to spell a phrase from the initials of words in pesukim use find_acrostic; for a name's gematria use gematria_lookup.`,
    },
  },
  simcha: {
    path: '/v1/simcha',
    summary: 'A vort for a simcha: names, date or parsha, and the week around them.',
    example: '/v1/simcha?names=אברהם&date=2026-12-24',
    answer: 'The names, the day, the parsha and the matches.',
    schema: 'Simcha',
    params: {
      names: {
        type: 'string', required: true,
        description: 'One to five names, separated by commas or +. English spellings are accepted; the answer says which spelling was assumed for each.',
        tool: `One to five names, comma or + separated, in Hebrew or English, e.g. חיים + שרה or Chaim + Sarah. ${ENGLISH_OK}`,
      },
      date: {
        type: 'date',
        description: 'Civil date, YYYY-MM-DD; default today.',
        tool: 'Civil date of the simcha as YYYY-MM-DD, e.g. 2026-03-15',
      },
      parsha: {
        type: 'string',
        description: 'Parsha name, slug or Hebrew name, instead of the date, for example bereshit or Bereishis. A double parsha (Matot-Masei) and "this week", "next week" or "last week" work too; the answer says which parsha was used. With a date, the week is counted from it.',
        tool: 'Parsha to build the vort from: English name, common spelling, slug or a Hebrew name in Hebrew letters (Ki Tavo, ki-tavo, כי תבוא), e.g. ki-tavo or כי תבוא. Also a double parsha (Matot-Masei), or this week, next week, last week for that week\'s parsha',
      },
      occasion: {
        type: 'string', values: ['bar-mitzvah', 'bas-mitzvah', 'wedding', 'bris', 'birthday', 'kiddush', 'other'],
        description: 'What is being celebrated.',
        tool: 'Kind of simcha, e.g. bar-mitzvah',
      },
      age: {
        type: 'integer', min: 1, max: 130,
        description: 'Age, for a birthday.',
        tool: 'Age being celebrated for a birthday, e.g. 30',
      },
      il: {
        type: 'boolean',
        description: 'true for Eretz Yisrael, default false.',
        tool: 'True for Eretz Yisrael parsha and dates, e.g. true',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'simcha_vort',
      title: 'A vort for a simcha',
      description:
        `Builds a simcha vort from the names: values, sum, parsha and Tanach matches, name pesukim, year gematria, daf, and birthday kapitel Tehillim. Pesukim and matches carry English (JPS 1917; english=false omits it), and the kapitel its first verse. Use it for "I need a vort for a bar mitzvah". For a vort, write a short, simple devar Torah: one coherent Torah idea built on the best match and its pasuk, explaining the connection, not proof, and offer a follow-up for more, not a list of statistics. Put 1 to 5 names in names; English spelling is accepted; tell the user which spelling was assumed; optional date, parsha, occasion, age, il. For only the pasuk of a name use name_pasuk; for the daf use match_daf_yomi.`,
    },
  },
  acrostic: {
    path: '/v1/acrostic',
    summary: 'Roshei and sofei teivos: the phrases whose words spell the letters.',
    example: '/v1/acrostic?letters=אלול',
    answer: 'The verses and the phrase that spells the letters.',
    schema: 'Acrostic',
    params: {
      letters: {
        type: 'string', required: true,
        description: 'Two to twenty letters, in Hebrew or in English letters (e.g. Elul); the answer says which Hebrew spelling was assumed.',
        tool: `Two to twenty letters, in Hebrew or English, e.g. אלול or Elul. ${ENGLISH_OK}`,
      },
      end: {
        type: 'string', values: ['first', 'last'],
        description: 'first for roshei teivos, last for sofei teivos.',
        tool: 'Take the first letter of each word or the last, e.g. first',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'find_acrostic',
      title: 'Acrostic: initials or final letters spell a phrase',
      description:
        `Finds pesukim whose first letters or last letters spell a phrase — roshei teivos and sofei teivos. It returns the letters, which end was matched, and each pasuk with the phrase, its source and the English of the whole pasuk (JPS 1917; english=false omits it). Use it for "אלול — אני לדודי ודודי לי, where is that in Tanach?". Put 2 to 20 letters in letters (Hebrew, or English like Elul), and end as first or last; English spelling is accepted; tell the user which spelling was assumed. For pesukim that begin with a name's first letter and end with its last use name_pasuk; for letters at equal steps through a book use find_letter_skips; to locate a phrase use find_phrase; for a value use gematria_lookup.`,
    },
  },
  phrase: {
    path: '/v1/phrase',
    summary: 'Every pasuk where a Hebrew word or phrase stands, with its English.',
    example: '/v1/phrase?q=לך%20לך',
    answer: 'The total counts and one page of pesukim in Tanach order.',
    schema: 'Phrase',
    params: {
      q: {
        type: 'string', required: true,
        description: 'A word or phrase, in Hebrew or in English letters (e.g. Moshe); the answer says which Hebrew spelling was assumed. Whole words only; nikud and teamim are ignored.',
        tool: `A word or phrase, in Hebrew or English, e.g. לך לך or Moshe. ${ENGLISH_OK}`,
      },
      limit: {
        type: 'integer', min: 1, max: 100,
        description: 'How many pesukim to return, default 20.',
        tool: 'How many pesukim to return, 1 to 100, e.g. 10 (default 20)',
      },
      offset: {
        type: 'integer', min: 0,
        description: 'How many pesukim to skip, default 0.',
        tool: 'How many pesukim to skip, for the next page, e.g. 20 (default 0)',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'find_phrase',
      title: 'Where a word or phrase stands in Tanach',
      description:
        'Lists every pasuk where a word or phrase stands in Tanach. It returns the total number of pesukim and occurrences, then in Tanach order each source, the whole pasuk, how often it holds the phrase and its English (JPS 1917; english=false omits it). Use it for "Where does לך לך appear?" or "How many times is הנני said?". Put it in q; English spelling is accepted; tell the user which spelling was assumed; page with limit and offset. Whole words only, nikud and teamim ignored, other spellings or prefixes not matched. For words of equal value use gematria_lookup; for initials or final letters use find_acrostic; for one known pasuk use explore_verse.',
    },
  },
  skips: {
    path: '/v1/skips',
    summary: 'Equidistant letter skips in one book, with the number expected by chance.',
    example: '/v1/skips?word=תורה&book=genesis',
    answer: 'The skips found and the number expected by chance.',
    schema: 'Skips',
    params: {
      word: {
        type: 'string', required: true,
        description: 'Three to twelve Hebrew letters.',
        tool: `A Hebrew word of 3 to 12 letters, e.g. תורה. ${HEBREW_ONLY}`,
      },
      book: {
        type: 'string', required: true,
        description: 'Book name, alias or slug, for example genesis, Genesis or Bereshit.',
        tool: 'One book of Tanach: English name, common spelling, slug or a Hebrew name in Hebrew letters (Genesis, Bereshit, genesis, בראשית), e.g. Genesis or בראשית',
      },
      max_skip: {
        type: 'integer', min: 2, max: 500,
        description: 'Largest skip to try, default 50.',
        tool: 'Largest skip to search, 2 to 500, e.g. 50 (default 50)',
      },
    },
    tool: {
      name: 'find_letter_skips',
      title: 'Letter skips (dilugim) in one book',
      description:
        `Looks for a Hebrew word spelled at equal letter steps (dilugim) inside one book of Tanach, in both directions. It returns each find with its skip and start and end source, the total found, and the number of finds expected by pure chance, which the note says means nothing follows. Use it for "Is תורה spelled in skips in Genesis?". Put a 3 to 12 letter Hebrew word in word, the book in book (required), and optional max_skip. For letters running consecutively through the words of a pasuk use find_acrostic; for a word's ordinary value and matches use gematria_lookup.`,
    },
  },
  exploreVerse: {
    path: '/v1/verse',
    summary: 'One pasuk in depth, or a range or whole perek with the value of each pasuk and the total.',
    example: '/v1/verse?ref=Genesis%201:1',
    answer: 'For one pasuk: the verse, its English, its words and its matches. For a range or chapter: each pasuk with its value and English, and the total.',
    schema: 'VerseOrPassage',
    params: {
      ref: {
        type: 'string', required: true,
        description: 'A pasuk, a range inside one chapter or a whole chapter: Genesis 1:1, Genesis 1:1-5, Psalms 23 or בראשית א:א. At most 90 verses.',
        tool: 'A pasuk, a range inside one chapter or a whole chapter, e.g. Genesis 1:1, Genesis 1:1-5, Psalms 23 or בראשית א:א',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'explore_verse',
      title: 'Explore a pasuk or passage',
      description:
        `Explores one pasuk, a range or a whole perek. One pasuk: its gematria value, letter and word counts, value word by word, its English translation (JPS 1917; english=false omits all English), other phrases with the same value (with their English), rarity, parsha and Kitzur Baal HaTurim. A range or perek (at most 90 pesukim): each pasuk with its value and English, and the total value. Use it for "What is the gematria of Genesis 1:1?" or "Add up Psalms 23". Put in ref "Genesis 1:1", "Genesis 1:1-5", "Psalms 23" or "בראשית א:א". For Kitzur Baal HaTurim by word or number use search_baal_haturim; for one word's arithmetic use gematria_breakdown; for a bare number or name use gematria_lookup; to locate words use find_phrase.`,
    },
  },
  daf: {
    path: '/v1/daf',
    summary: 'The daf of the day, or a daf asked for: its matches and the parsha bridge.',
    example: '/v1/daf?date=2026-12-24',
    answer: 'The daf, its matches and the bridges to the parsha.',
    schema: 'Daf',
    params: {
      q: {
        type: 'string',
        description: 'A word, name or number to look for on the daf. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.',
        tool: `A name or word, or a number, in Hebrew or English, e.g. משה, Moshe or 345. ${ENGLISH_OK} ${DIGITS_ONLY}`,
      },
      ref: {
        type: 'string',
        description: 'A daf such as Temurah 4 or ברכות ב.',
        tool: 'A daf to look at, e.g. Temurah 4 or Berachos 2a',
      },
      date: {
        type: 'date',
        description: 'Civil date, YYYY-MM-DD; default today.',
        tool: 'Civil date of the daf as YYYY-MM-DD, e.g. 2026-03-15',
      },
      tz: {
        type: 'string',
        description: 'Timezone, default America/New_York.',
        tool: 'Timezone for the date, e.g. America/New_York',
      },
      il: {
        type: 'boolean',
        description: 'true for Eretz Yisrael, default false.',
        tool: 'True for Eretz Yisrael parsha, e.g. true',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'match_daf_yomi',
      title: 'A name, word or number on the daf',
      description:
        `Finds a name, word or number on today's daf or any daf or date: the tractate, daf, date and phrases with that value. The daf has no English; a bridge's parsha side carries its pasuk's English (JPS 1917; english=false omits it). With no q it returns only bridges: phrases shared with this week's parsha, rarest first. Use it for "Anything on today's daf for my name?" or "What is on the daf for 2026-03-15?". Put the word or number in q; English spelling is accepted; tell the user which spelling was assumed; give ref (e.g. "Temurah 4" or "Berachos 2a") or date, with tz and il. For the whole day — Hebrew date, parsha and year's gematria — use gematria_today; for a simcha use simcha_vort.`,
    },
  },
  today: {
    path: '/v1/today',
    summary: 'Hebrew date, parsha, daf, the year value and one find for the day.',
    example: '/v1/today',
    answer: 'The day: Hebrew date, parsha, daf and one find.',
    schema: 'Today',
    params: {
      q: {
        type: 'string',
        description: 'A word, name or number, to make the day personal. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.',
        tool: `A name or word to make it personal, in Hebrew or English, e.g. משה or Moshe. ${ENGLISH_OK}`,
      },
      date: {
        type: 'date',
        description: 'Civil date, YYYY-MM-DD; default today.',
        tool: 'Civil date as YYYY-MM-DD, e.g. 2026-03-15 (default today)',
      },
      tz: {
        type: 'string',
        description: 'Timezone, default America/New_York.',
        tool: 'Timezone for the date, e.g. America/New_York',
      },
      il: {
        type: 'boolean',
        description: 'true for Eretz Yisrael, default false.',
        tool: 'True for Eretz Yisrael parsha, e.g. true',
      },
      english: ENGLISH,
    },
    tool: {
      name: 'gematria_today',
      title: 'Today in gematria',
      description:
        `The day in gematria: the Hebrew date, this week's parsha, today's daf, the year's gematria with matches, and one find shared by daf and parsha. A name makes it personal: its value in the parsha, on the daf and in Tanach. Pesukim and their matches carry the English of the pasuk (JPS 1917; english=false omits it); the daf has none. Use it for "What is today in gematria?" or "Anything for my name today?". Put a name or word in q; English spelling is accepted; tell the user which spelling was assumed; optional date, tz and il. For one specific daf alone use match_daf_yomi; for a simcha with names and a date use simcha_vort; for a plain lookup of a word or number use gematria_lookup.`,
    },
  },
  baalHaturim: {
    path: '/v1/baal-haturim',
    summary: 'What the Kitzur Baal HaTurim says, by pasuk, word or number.',
    example: '/v1/baal-haturim?ref=Genesis%201:1',
    answer: 'The Kitzur Baal HaTurim comments found, each with its own verse and that verse in English.',
    schema: 'BaalHaturim',
    params: {
      ref: {
        type: 'string',
        description: 'A verse reference.',
        tool: 'A pasuk reference, e.g. Genesis 1:1',
      },
      q: {
        type: 'string',
        description: 'A Hebrew word or a number.',
        tool: `A Hebrew word or a number, e.g. שרה or 345. ${HEBREW_ONLY}`,
      },
      english: ENGLISH,
    },
    tool: {
      name: 'search_baal_haturim',
      title: 'What the Kitzur Baal HaTurim said',
      description:
        'Searches what the Kitzur Baal HaTurim wrote, by pasuk, by Hebrew word or by number. It returns each comment with its own source, the English of that pasuk (JPS 1917; english=false omits it) and whether it mentions gematria, plus notes. Use it for "What does the Kitzur Baal HaTurim say on Genesis 1:1?" or "Any Kitzur Baal HaTurim on the word שרה?". Give ref (e.g. "Genesis 1:1") or q as a Hebrew word or a number; give at least one. To explore a whole pasuk (value, word-by-word values, matches, rarity) or add up a range or perek, use explore_verse; for the value of a word or number use gematria_lookup.',
    },
  },
  health: {
    path: '/v1/health',
    summary: 'Whether the API is up, what corpus it holds and how much of it, from the counts kept in meta.',
    example: '/v1/health',
    answer: 'ok, the corpus name and the row counts from meta, with no local path.',
    schema: 'Health',
    params: {},
  },
} as const satisfies Record<string, Operation>;

export type OperationId = keyof typeof OPERATIONS;
export type Args<K extends OperationId> = ArgsOf<(typeof OPERATIONS)[K]['params']>;

export const OPERATION_LIST = Object.entries(OPERATIONS) as [OperationId, Operation][];
