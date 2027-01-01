# Parperaos (פרפראות)

> תקופות וגימטריאות, פרפראות לחכמה. (Avos 3:18)

The gematria of every pasuk in Tanach, and of every phrase of one to three words, in a database; a REST API over it; and a remote MCP server that lets Claude use it. Class homework.

| | |
|---|---|
| MCP server | `https://gematria-mcp.siachshai.online/mcp` |
| REST API | `https://gematria-api.siachshai.online` |
| Playground | <https://gematria.siachshai.online> |
| Key | `Authorization: Bearer <class key>`, on the API and on the MCP server |

```
Claude ──MCP, with the key──> gematria-mcp ──HTTPS, with the key──> gematria-api ──> D1 database
```

The MCP server knows only the API's address and the key. It never touches the database.

## Try it

```sh
curl -H "Authorization: Bearer $CLASS_KEY" "https://gematria-api.siachshai.online/v1/lookup?q=345"
curl -G -H "Authorization: Bearer $CLASS_KEY" "https://gematria-api.siachshai.online/v1/lookup" --data-urlencode "q=משה"
curl -G -H "Authorization: Bearer $CLASS_KEY" "https://gematria-api.siachshai.online/v1/lookup" --data-urlencode "q=Moshe"
```

A name may be typed in English letters too (`Moshe`, `Sarah`). It is read as Hebrew, and the answer says which spelling was assumed: `Read "Moshe" as משה (345).`

A real answer from the live MCP server: `gematria_lookup` with `q` = משה and `limit` = 3.

```
משה → 345 (משה) · method standard · 392 matches
Number: שמ״ה · as a year 5345 (1584-1585) · 3 × 115, 5 × 69, 15 × 23
Rarity: uncommon — 392 of 540,571 different phrases in Tanach have this value, so a match is uncommon.
Appears in Tanach: • משה = 345 — Exodus 2:10 (שמות ב:י) [1 word; 729 times]
  And the child grew, and she brought him unto Pharaoh’s daughter, and he became her son. And she called his name Moses, and said: ‘Because I drew him out of the water.’
• ענני יהוה כי טוב חסדך = 345 — Psalms 69:17 (תהילים סט:יז) [5 words]
  Answer me, O LORD, for Thy mercy is good; According to the multitude of Thy compassions turn Thou unto me.
• והנה דבר יהוה אליו = 345 — Genesis 15:4 (בראשית טו:ד) [4 words; 2 times]
  And, behold, the word of the LORD came unto him, saying: ‘This man shall not be thine heir; but he that shall come forth out of thine own bowels shall be thine heir.’
• ויאמר לו אליהו = 345 — II Kings 2:4 (מלכים ב ב:ד) [3 words; 2 times]
  And Elijah said unto him: ‘Elisha, tarry here, I pray thee; for the LORD hath sent me to Jericho.’ And he said: ‘As the LORD liveth, and as thy soul liveth, I will not leave thee.’ So they came to Jericho.—
Showing 1-3 of 392; raise offset for more.
```

In Claude: Settings → Connectors → Add custom connector, give it the MCP address above, choose the API key sign-in, and enter the class key (the value of `CLASS_KEY`) as the bearer key. Then ask:

- What is the gematria of משה, and what else in Tanach has it?
- I heard that משיח equals נחש. Is that right, and how special is it?
- I need a vort for a bar mitzvah on 2026-03-14. His name is חיים.
- Is there anything for my name on today's daf?

## The text

Tanach is **Miqra according to the Masorah** (מקרא על פי המסורה), CC-BY-SA, from Sefaria. It was chosen because it carries the teamim, and the ranking below uses them.

- Nikud, teamim and punctuation are stripped. Final letters count as their regular forms. A maqaf separates words.
- The text indexed is the ksiv. The kri is indexed as well, and each of its rows is marked `reading: "kri"`.
- Where the edition notes a Sefard/Ashkenaz spelling, that is the one used. The Torah then has exactly 304,805 letters, book by book, and the build stops if it does not.

The other texts are used only by the Part 4 tools:

| Text | Edition | Licence |
|---|---|---|
| Bavli | William Davidson Edition, vocalized | CC-BY-NC |
| Yerushalmi Shekalim | Guggenheimer | CC-BY |
| Mishnah Kinnim and Middos | Torat Emet 357 | CC-BY-NC |
| Kitzur Baal HaTurim | On Your Way | Public domain |
| English translation | The Holy Scriptures: A New Translation (JPS 1917) | Public domain |

The CC-BY-NC texts may not be used commercially.

Every pasuk also carries its English, in the `english` table beside the Hebrew. It is the plain text of the JPS 1917 translation (footnote and HTML markup removed), one row per pasuk, all 23,204 of them. Where the JPS has Joshua 21:36-37 and our Hebrew does not, the extra English is skipped.

English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria.

## The index

The database has **949,682** rows, covering 23,204 pesukim and 305,449 words:

| Rows | Ksiv | Kri |
|---|---:|---:|
| Whole pesukim | 23,204 | 934 |
| One word | 305,449 | 1,036 |
| Two words | 282,245 | 1,928 |
| Three words | 258,899 | 2,606 |
| Four words (units only) | 41,758 | 541 |
| Five words (units only) | 30,587 | 495 |

Every row holds the Hebrew text, its gematria, and its source (book, chapter, verse). Besides the pesukim and the one-, two- and three-word phrases, there are four- and five-word phrases where the trop reads them as one unit.

The rows were checked by a second program, `scripts/recount.py`. It is written in another language, by a worker who had not seen the first program, and it rebuilds every row from the source text and compares.

## Ranking rule

A value can have hundreds of matches, and the API returns the top 20. They are chosen like this:

1. **A phrase is listed once.** If it occurs many times, it appears with its count and its first source. The repeats are stored, but ranked last.
2. **Whole pesukim come first**, five at most.
3. **Then phrases that are a unit.** The teamim are punctuation: they show where a pasuk pauses. A phrase that starts after a pause and ends on one is a thought; the rest are cut from the middle of one, so they come later.
4. **Lengths take turns**, longest first: five words, four, three, two, one, and round again. No one length fills the page.
5. **Within a length, more occurrences first**, then the order of Tanach. An occurrence is a place where the phrase stands, ksiv and kri counted together.

The rank is worked out when the index is built, so a lookup is a short read from the start of the list.

## The number itself

Every lookup says what its number is, in `number`: the number in Hebrew letters, `factors` (every pair that multiplies to it, such as 13 × 26 for 338; empty for a prime), and `year` when it reads as a Hebrew year. That is 5000 to 6000, or 100 to 999 with the 5000 left out, as in תשפ״ז for 5787. Smaller numbers are not read as years, since almost any of them could be one. How common the value is comes in `rarity`.

## Paging

`limit` (1 to 100, default 20) and `offset` (default 0) give one part of a lookup or an equation, and `total` says how many matches there are in all under the same filters. The order is fixed, so `offset=20` starts right after the first 20. An `offset` past the last match gives an empty `matches` and a note that says so. For a method other than standard, the total counts the phrases indexed for it.

## Near values

`within` (0 to 10, default 0) on a lookup or an equation also lists values that far from the exact one. Exact matches come first, then those 1 away, then 2, the lower value before the higher, and the ranking rule inside each value. Each match says its `difference` (its value minus the value asked), and `limit` covers the whole list.

When nothing matches, with or without `within`, `matches` stays empty and `nearest` holds the matches of the closest value that has any (both, if two are equally close), under the same filters and method. With filters or another method the search for it reads at most 5000 index rows on each side, so under a very narrow filter `nearest` can be absent.

## REST API

All `GET`. Every request needs the key; without it the answer is 401, even for a path that does not exist. The one exception is a browser's `OPTIONS` preflight, which cannot carry a key: it gets an empty 204.

| Path | Answers |
|---|---|
| `/v1/lookup?q=` | a number, word, name or arithmetic on them → its gematria and the top 20. Optional: `book`, `section`, `parsha` (a name, or `this week`, `next week`, `last week`), `il`, `words`, `method`, `limit`, `offset`, `within` |
| `/v1/breakdown?q=` | the arithmetic, letter by letter, in every method |
| `/v1/check?claim=` | is `משיח = נחש` true? |
| `/v1/solve?equation=` | `משה + ? = תורה`. Optional: `limit`, `offset`, `within` |
| `/v1/connect?names=` | what links two to five names |
| `/v1/combine?names=` | arithmetic on two to six names (`+ − × ÷`) that equals a pasuk or phrase in one place: `parsha` or `book` (with `chapter`). Optional: `il`, `limit` (default 10), `use_all` |
| `/v1/name-pasuk?name=` | pesukim for a name |
| `/v1/simcha?names=` | a ready `vort` (idea, best match, connection, takeaway, follow-ups) and the material behind it. Optional: `date`, `parsha`, `occasion`, `age`, `il` |
| `/v1/phrase?q=` | every pasuk where a word or phrase stands (whole words, nikud and te'amim ignored), with the total. Optional: `limit`, `offset` |
| `/v1/acrostic?letters=` | roshei teivos, or sofei teivos with `end=last` |
| `/v1/skips?word=&book=` | letter skips. Optional: `max_skip` |
| `/v1/verse?ref=` | one pasuk in depth; or a range (`Genesis 1:1-5`) or a whole chapter (`Psalms 23`): each pasuk with its value and English, and the total. At most 90 verses, inside one chapter |
| `/v1/daf?q=` | today's daf, or the daf of a `date` or a `ref` |
| `/v1/today` | Hebrew date, parsha, daf and a find. Optional: `q`, `date`, `tz`, `il` |
| `/v1/baal-haturim` | by `ref` or `q` |
| `/v1/health`, `/v1/openapi.json` | status, and the full description of the API |

A word is never its own match: lookup leaves the queried word or phrase out of its matches, and the name and simcha engines drop a name from its own matches.

Every match, verse, verse-explore result, acrostic verse, phrase result, combine result, Baal HaTurim comment and page match that comes from a pasuk carries `english`: the whole pasuk it stands in, in the JPS 1917 translation. Page matches from the daf's own Gemara text have no `english`. A simcha's kapitel Tehillim carries `firstVerseEnglish`. It is on by default. `english=false` on any of these endpoints (the parameter takes only `true` or `false`; anything else is a 400) leaves out `english` and `firstVerseEnglish` altogether, and the translation is not read from the database. The playground has one "Show English" switch for the whole page, remembered in the browser.

Errors are always `{"error": {"code", "message", "hint"}}`, and the hint says how to fix the request.

### English spellings

Every route that takes a name or Hebrew word accepts an English spelling: lookup `q`, breakdown `q`, check `claim`, connect `names`, combine `names`, name-pasuk `name`, simcha `names`, acrostic `letters`, phrase `q`, daf `q` and today `q`. The first likely Hebrew spelling is used, and the answer says so in `assumed`: one item per English input, with `typed` (what was sent), `used` (the Hebrew spelling the value was computed from), `value` (its standard gematria), `from` (`name_list` for a common name, `transliteration` for a rule-based guess to check) and `others` (the other likely spellings, each with its value). Where the result has `notes`, it carries a note too: `Read "Moshe" as משה (345).` Hebrew input and numbers carry no `assumed`. `solve`, `skips` and the Baal HaTurim word search stay Hebrew only, and Hebrew mixed with English letters, digits with letters, or text with nothing to transliterate is a 400.

### Arithmetic

`q=ראובן + שמעון - חנה` is worked out (259 + 466 - 63 = 662) and answered as a lookup of 662, with an `expression` field listing each term's value and the result. The same arithmetic works on either side of a claim or an equation.

- `+ - * × /` and parentheses, with ordinary precedence. Words are valued under the chosen `method`; integers are taken as written.
- In a lookup a hyphen or maqaf joining two words is still part of the phrase; put spaces around `-` to subtract. In a claim or equation a hyphen always subtracts.
- Nothing is rounded. A division that is not exact, division by zero, or a lookup result outside 1 to 1,000,000 is an error that says so.
- At most 1000 characters, 50 terms and 20 levels of parentheses.
- In a URL, encode `+` as `%2B` (`curl --data-urlencode` does it).
- An English name works as a term too (`Moshe + Sarah`) in a lookup or claim; `assumed` lists how each was read. A hyphen inside an English name (`Bat-Sheva`) is part of the name.

## MCP tools

| Tool | What it does |
|---|---|
| `gematria_lookup` | The value of a word or name and its top matches in Tanach, or the top matches for a number or a sum like `ראובן + שמעון - חנה` |
| `gematria_breakdown` | The arithmetic letter by letter, in every method |
| `check_gematria_claim` | Whether a gematria is right; if not, by how much it is off or which method makes it work; and how rare it is |
| `solve_gematria_equation` | The Tanach phrases that fill the `?` in an equation |
| `connect_names` | What links two to five names: shared values, phrases worth their sum, words that bridge the gap |
| `combine_names` | Sums, differences, products and exact quotients of two to six names that equal a pasuk or phrase in a parsha, book or chapter |
| `name_pasuk` | Pesukim that begin and end with the letters of a name, as said after Shemoneh Esrei |
| `simcha_vort` | A ready vort for the names and the date — idea, best match with source, pasuk and English, connection, takeaway, follow-ups — with the rest of the material behind it |
| `find_phrase` | Every pasuk where a word or phrase stands, such as לך לך, with the total; says so when it does not occur |
| `find_acrostic` | Roshei and sofei teivos, such as אלול in אני לדודי ודודי לי |
| `find_letter_skips` | Letter skips in one book, with the number to expect from chance alone |
| `explore_verse` | One pasuk: its value word by word, its matches, and the Kitzur Baal HaTurim on it. Or a range or perek (up to 90 pesukim) with each value and the total |
| `match_daf_yomi` | A name, word or number on today's daf, or any daf |
| `gematria_today` | The Hebrew date, parsha, daf and year, with one find for the day |
| `search_baal_haturim` | What the Kitzur Baal HaTurim says, by pasuk, word or number |

Every tool whose answer includes pesukim or Tanach matches prints the English of each pasuk under the Hebrew, and says so in its description. The daf's own text has no English. Each of them takes an optional `english` boolean (default true); `english=false` leaves the translation out.

The tools that take a name or Hebrew word also take an English spelling (`Moshe`, `Sarah`) and say so in their description. The tool text starts with `Read "Moshe" as משה (345).` and the other spellings with their values, before the answer; `assumed` is in the structured result, and the description tells the model to pass the assumed spelling on to the user. `solve_gematria_equation`, `find_letter_skips` and the word search of `search_baal_haturim` stay Hebrew only.

There are also two prompts, `vort_for_a_simcha` and `daf_and_parsha`. Every tool is read-only.

## What was added, and why

- **Checking a vort** (`check_gematria_claim`, `gematria_breakdown`). People mostly meet gematria as a claim someone else made. The useful question is whether it is right.
- **Rarity.** Nearly any two words can be matched somehow. Each answer says how common the value is, and a claim says how many methods were tried, so an ordinary match is not dressed up as a wonder. Letter skips come with the number chance would give.
- **Eleven methods**: standard, gadol, katan, siduri, kolel, im ha-osiyos, milui, atbash, albam, boneh and perati. Standard is the default, and an answer in any other method names it.
- **Names and simchos** (`connect_names`, `name_pasuk`, `simcha_vort`). This is what people want gematria for: a wedding, a bar mitzvah, a bris.
- **Combining names** (`combine_names`). Give the names and a place, and the arithmetic is chosen for you. Each name is used once (`use_all=false` allows leaving some out); every step must be a positive whole number. The search builds every value reachable from each subset of the names, keeping the simplest expression, and looks those values up among the pesukim and phrases of up to five words in the place. Results put plain addition first, then fewest `×` and `÷`. With this much freedom almost anything can be matched, and the answer says so. Intermediate values above 1,000,000 are not followed, and the answer marks `cut` if the work budget runs out. D1 reads one row per pasuk in the place (about 150 for a parsha, 2,500 for all of Tehillim) plus one per English pasuk returned.
- **Daf yomi, parsha and today** (`match_daf_yomi`, `gematria_today`). There is something new every day, and it ties to what people are learning.
- **Equations, roshei teivos and skips** (`solve_gematria_equation`, `find_acrostic`, `find_letter_skips`). These are the other tools of remez, and they are hopeless by hand.
- **Kitzur Baal HaTurim** (`search_baal_haturim`, `explore_verse`). The classic gematria commentary, beside the pasuk it explains.
- **English spellings** (`assumed`). A name can be typed as it is spelled in English; the answer says which Hebrew spelling it read, offers the other likely spellings with their values, and marks a rule-based guess as one to check.
- **Filters** on the lookup: book, section, parsha and number of words.
- **The week's parsha by name** (`parsha=this week`, also next and last week, in English or Hebrew). A vort is usually wanted for a coming Shabbos, and a model should not have to work out the calendar. The answer states which parsha and Shabbos it used; on a Yom Tov week it takes the next parsha read, and says so. `il=true` follows Eretz Yisrael, which can be a parsha ahead.
- **Near values** (`within`, and `nearest` when a number has no match). Gematria is often read with a difference of one or two, and an empty answer helps nobody; the difference is always stated.
- **Finding a phrase** (`find_phrase`). "Where does it say that?" comes up before any gematria does. It needs no new table: it looks up the rows of the words' value and keeps those with the same letters. A phrase of four words or more is found by its rarest three words and checked against the pasuk, as written (ksiv).
- **A playground** for people without Claude: lookup (in the whole Tanach or one parsha, `this week` included), a vort for a simcha, a pasuk or perek, where a phrase stands, sums of names, and the day. Every result there has a button that copies a link to the search: opening it fills in the same search and runs it. The link never holds the API key, so whoever opens it types their own, and it names the parsha that was found, so a search of "this week" does not move. Each match of a lookup and each combined sum can also be copied as a vort: the name and its value, the phrase and its value (with the difference, if it is only near), the source in Hebrew and English, and the pasuk's English when Show English is on.

Known limits: Kinnim and Middos have no daf marks in this text, so those seven dapim answer with a whole perek and `approximate: true`. Dates follow the civil day; the Hebrew date changes at nightfall. For methods other than standard, the index keeps the first 40 phrases for each value.

## Code

```
packages/core     letters, methods, ranking, calendar; no input or output
packages/ingest   source text -> index -> SQL
packages/stores   the database, behind one interface: D1, SQLite or libSQL (Turso)
packages/engines  the logic behind each endpoint
packages/operations  each operation once: parameters, tool text and answer schema; the API, OpenAPI and MCP tools are built from it
apps/api          REST API (Hono), for Cloudflare Workers or Node
apps/mcp          MCP server, stateless Streamable HTTP
apps/site         playground
scripts           the recount, and a checker for the live servers
```

`DESIGN.md` has the reasons behind the design.

### Run it locally

```sh
npm install
npx vitest run packages/core packages/stores packages/engines apps   # these use a small built-in index

# API on the built-in sample index (use data/parperaos.sqlite after a full build)
PARPERAOS_DB=packages/ingest/fixtures/fixture.sqlite STORE=sqlite API_KEY=$CLASS_KEY PORT=8791 npx tsx apps/api/src/node.ts

# MCP server, in a second terminal
API_BASE_URL=http://127.0.0.1:8791 API_KEY=$CLASS_KEY PORT=8792 npx tsx apps/mcp/src/index.ts
```

A full build needs the source texts, as `segments.jsonl` files in the folder `PARPERAOS_CORPUS` points to:

```sh
npm run ingest                                  # data/parperaos.sqlite
npx tsx packages/ingest/src/export.ts           # data/sql/*.sql
npx vitest run packages/ingest                  # these tests read the source texts too
python3 scripts/recount.py data/parperaos.sqlite --corpus DIR/works
```

### Deploy

```sh
npx wrangler d1 create parperaos                # put its id in apps/api/wrangler.toml
cd apps/api
for f in ../../data/sql/*.sql; do npx wrangler d1 execute parperaos --remote --yes --file "$f"; done
for f in ../../data/sql-english/*.sql; do npx wrangler d1 execute parperaos --remote --yes --file "$f"; done
npx wrangler secret put API_KEY && npx wrangler deploy
cd ../mcp  && npx wrangler secret put API_KEY && npx wrangler deploy
cd ../site && npx wrangler deploy

node scripts/live/check.mjs --api https://gematria-api.siachshai.online --mcp https://gematria-mcp.siachshai.online --key "$CLASS_KEY"
```

### Add English to an existing D1

The English table is additive, so a database that already holds the index does not need the index loaded again. `data/sql-english/` is written by `npx tsx packages/ingest/src/englishSql.ts` (the `ingest:english` script in `packages/ingest`) and holds only the `english` table: `CREATE TABLE IF NOT EXISTS` and `INSERT OR REPLACE`, so applying it twice is safe.

```sh
cd apps/api
for f in ../../data/sql-english/*.sql; do npx wrangler d1 execute parperaos --remote --yes --file "$f"; done
```
