# Parperaos (פרפראות): design

> תקופות וגימטריאות, פרפראות לחכמה. (Avos 3:18)

A gematria index of Tanach, a REST API over it, and a remote MCP server over the API.
Class homework. Status: approved 2026-12-24, daf yomi added. free-pi workers write the code; Claude writes briefs, reviews, gates, deploys.

## 1. Rules that shape everything
- Every outside thing sits behind a port, chosen by config: store, text source, gematria method, ranker, API address.
- MCP -> REST over HTTP only. It never imports the store.
- Ranking is computed once, at build time, so a lookup is one short indexed read.
- Every claim the tools make is honest: rarity is reported beside every "wow".

## 2. Layout (TypeScript, npm workspaces, vitest)
    packages/core     pure: normalize, methods, phrase units, ranking, ports. No I/O.
    packages/ingest   Girsa JSONL -> index -> SQL / SQLite file (runs on the laptop)
    packages/stores   IndexStore adapters: d1, sqlite (node), libsql (Turso)
    packages/operations  one entry per operation (parameters, descriptions, answer schema); API routes, OpenAPI and MCP tools are built from it
    apps/api          REST Worker (Hono); also runs on Node
    apps/mcp          Streamable HTTP MCP Worker, stateless; needs only API_BASE_URL and API_KEY
    apps/site         small public page: what it is, connect steps, playground (visitor types the key)

| Port | Default | Swaps |
|---|---|---|
| TextSource | Girsa: Miqra al pi ha-Mesorah | tanach.us text-only |
| IndexStore | D1 | SQLite file, Turso |
| Method (registry) | standard | list in section 6 |
| Ranker | trop-aware | any scoring function, applied at ingest |
| Calendar | own arithmetic | any library with the same three functions |

## 3. Text
Source: Miqra according to the Masorah (Aleppo Codex tradition), CC-BY-SA, as held in Girsa's corpus from Sefaria.
Chosen because it has teamim, which the ranking needs. README credits it.
- Drop HTML, footnotes, parsha marks. Maqaf, paseq and spaces separate words. Finals count as regular letters.
- Ksiv is the indexed text. Kri rows are added and flagged `reading: "kri"`.
  A maqaf inside one half of a ksiv/kri pair separates words in the other half too (לך [לכה־]נא is two words either way).
- Footnotes marked "ספרי ספרד ואשכנז" supply the Ashkenaz/Sefard spelling, which is what we index.
- English with every pasuk: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria, plain text in its own `english` table. The extra English of Joshua 21:36-37 is skipped. The credit line appears in the README, the OpenAPI info and the site footer: "English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria."
- GATE: Torah letter count must be 304,805 (Gen 78064, Ex 63529, Lev 44790, Num 63530, Deut 54892).
  Prototype with footnotes dropped but not applied: 304,801.
- Verses with no words (textual gaps) are skipped, never stored as value 0.

## 4. Index
Prototype count: 23.2k verses, 305k words, 870k rows for verse + 1/2/3-word sequences.
Added: kri rows, and 4- and 5-word sequences where the trop makes them one unit.

    entries(value, rank, text, kind, words, book, chapter, verse, word_start,
            is_unit, occurrences, is_repeat, reading,  PRIMARY KEY(value, rank)) WITHOUT ROWID
    verses(id, book, chapter, verse, parsha, text, text_marked, value, first_letters, last_letters)
    method_values(method, value, text, kind, first_ref)   -- distinct texts only
    baal_haturim(id, verse_id, text, mentions_gematria)
    dapim(ref, tractate, daf, amud, text)              -- one row per amud, tags and nikud removed, punctuation kept
    english(book, chapter, verse, text, PRIMARY KEY(book, chapter, verse)) WITHOUT ROWID
    meta(key, value)                                    -- row counts, corpus name, build date
Clustered on (value, rank): top 20 = 20 rows read, no second index to pay for.

## 5. Ranking rule (goes in the README as is)
1. A phrase that occurs many times is listed once, with its count and first source. Repeats are stored, ranked last.
2. Whole pesukim first, at most five.
3. Then phrases the trop itself treats as a unit (starts after a pause, ends on a pause), before phrases cut mid-thought.
4. Inside each group the lengths take turns, longest first (5, 4, 3, 2, 1 words), so one length never fills the page.
5. Inside each length: more occurrences first, then Tanach order.
   `occurrences` is the number of places the text stands in Tanach, ksiv and kri rows counted together.
Checked on real data: משה gives אל שדי; משיח gives נחש; יוסף gives ציון and אהל מועד. All on page one.

## 6. Methods
standard, gadol (finals 500-900), katan, siduri, kolel (+1), im ha-osiyos (+letters), milui, atbash, albam, boneh, perati.
Default is always standard. Others run only when asked for, and the answer names the method.

## 6b. Daf yomi, parsha, today
- Shas is not in the index. A daf is 300-1,000 words, so its 1-5 word sequences are computed when asked. "Top 20 in Tanach" stays Tanach.
- Cycle 14 began 2020-01-05 and has 2,711 dapim (table in the core brief; its lengths add up to exactly 2,711). 2026-12-24 is Temurah 4.
- Text: Girsa's Bavli (William Davidson vocalized). Shekalim is Yerushalmi (Guggenheimer), split by its own "Daf Yomi" table.
  Kinnim and Midos have no daf marks in the source, so those seven dapim serve a perek each and answer `approximate: true`.
- On a daf, punctuation plays the part trop plays in Tanach: a phrase between two stops is a unit.
- The week's parsha is matched the same way, from `verses`.
- Any `parsha` parameter also takes this, next or last week (New York's date; in simcha, the date given). engines/place.ts turns it into a parsha and a note saying which one. A Yom Tov Shabbos gives the next parsha read. `il` picks the Eretz Yisrael reading.
- daf <-> parsha bridge: a phrase on today's daf equal to a phrase in this week's parsha, rarest value first.
- Dates: `date` is a civil date; default is today in `tz` (default America/New_York). Answers say the Hebrew date changes at nightfall.
- Hebrew calendar is our own arithmetic (molad and dechiyos), checked against Intl in tests. Diaspora by default, `il=true` for Eretz Yisrael.

## 7. API (all GET, all need Authorization: Bearer <class key>)
    /v1/lookup?q=        number, word, name or arithmetic (+ - * / parentheses) -> value, its letters/year/factors + top 20. Optional: book, section, parsha, il, words, method, limit, offset, within
    /v1/breakdown?q=     letter by letter, every method
    /v1/check?claim=     "משיח = נחש", "אברהם + X = Y"
    /v1/connect?names=   /v1/name-pasuk?name=   /v1/simcha?names=&date=|parsha=
    /v1/phrase?q=&limit=&offset=   whole words, nikud/te'amim ignored; limit 1..100, default 20
    /v1/combine?names=&parsha=|book=&chapter=&il=&limit=&use_all=   2..6 names, arithmetic chosen for them; subset DP, max 500,000 pair operations, values <= 1,000,000
    /v1/acrostic?letters=&end=first|last        /v1/skips?word=&book=&max_skip=
    /v1/verse?ref=       /v1/baal-haturim?ref=|value=|q=
    /v1/daf?q=&date=|ref=      /v1/today?q=&date=&tz=&il=      /v1/solve?equation=    (optional: limit, offset, within)
    /v1/health
Every match, verse and page match from a pasuk carries `english`, the whole pasuk in the JPS 1917 translation; page matches from the daf's Gemara text have none, and a simcha's kapitel Tehillim carries `firstVerseEnglish`. It can be turned off with `english=false` (GET endpoints that return it; only `true`/`false` accepted): no `english` or `firstVerseEnglish` in the answer and the `english` table is not queried. On by default.
Arithmetic (lookup, check, solve) is one small parser in packages/engines/src/expression.ts, with exact fractions and no eval. A lookup treats input as arithmetic only when an operator has a word or number on both sides, so plain input answers as before. An English name may stand in for a word in a lookup or claim; a hyphen between two English letters belongs to the name.
Phrase finder, no new table: 1-3 words read the `entries` rows of the phrase's value (primary key) and keep equal text; D1 rows read are
the rows sharing that value (about 131 on average, at most about 8,900) plus the verses of the returned page. 4+ words read `value_stats`
for each 3-word window, take the rarest, and check the words in each candidate pasuk (ksiv only).
Without the key every path answers 401, unknown paths included. Errors: {error:{code,message,hint}}.
A word is never its own match: lookup excludes the queried text, and name, simcha, daf, today and combine matches exclude the words asked about. Every result that takes a name or Hebrew word also accepts an English spelling (Moshe, Sarah): lookup `q`, check/breakdown text, connect `names`, combine `names`, name-pasuk, acrostic, phrase `q`, simcha `names`, today `q`, daf `q`. The first likely Hebrew spelling is used and the result carries `assumed?: {typed, used, value, from: 'name_list'|'transliteration', others: [{hebrew, value}]}[]`, one item per English input (value = standard gematria of `used`, computed by core), absent for Hebrew and number input; where a result has `notes`, a note `Read "Moshe" as משה (345).` is added, plus that a transliteration is a guess to check. Solve equations, letter skips and the Baal HaTurim word search stay Hebrew only.
Bad input is 400 with a hint that says how to fix it (Hebrew mixed with English letters, digits with letters, or text with nothing to transliterate). Never a bare 500.
Caps: 100 letters for a word or name, 1..1,000,000 for a number, limit 1..100, within 0..10, passage 1..90 verses (every chapter but Psalm 119 fits).
Near values (lookup, solve): order is distance, then lower value, then rank, so later paging is stable; each such match carries `difference`. `within` reuses the exact lookup once per value (at most 21 short reads). An empty answer adds `nearest`: one range read each way on the primary key, capped at 5000 rows. No new table or index.

## 8. MCP tools
| Tool | For |
|---|---|
| gematria_lookup | number, word, name or arithmetic on them -> value and top matches (Parts 1-3) |
| gematria_breakdown | the arithmetic, letter by letter, in every method |
| check_gematria_claim | is this vort's gematria right? If not: which method, or how far off. And how rare is it? |
| connect_names | links two or more names: shared values, phrases equal to the sum, the Tanach word that bridges the gap |
| combine_names | arithmetic on 2..6 names that equals a pasuk or phrase in a parsha, book or chapter, simplest first |
| name_pasuk | pesukim that begin and end with the letters of a name (said at the end of Shemoneh Esrei) |
| simcha_vort | names + date or parsha -> a ready vort (idea, one best match with source, pasuk and English, connection, takeaway, follow-ups) built from the week's parsha, Tanach, name pesukim, the year's gematria, that day's daf, or the kapitel Tehillim; the full material stays below it |
| find_phrase | every pasuk where a word or phrase stands, with the total |
| find_acrostic | roshei and sofei teivos: אלול -> אני לדודי ודודי לי |
| find_letter_skips | dilugim, always with the number expected by pure chance |
| explore_verse | one pasuk: values word by word, letter count, its best matches, Baal HaTurim on it. A range or whole perek (at most 90 pesukim, one chapter): each pasuk with value and English, and the total |
| match_daf_yomi | a name, word or number on today's daf (or any daf or date); with no name, the daf's best matches with the parsha |
| gematria_today | Hebrew date, parsha, daf, the year's gematria, and one find for the day; a name makes it personal |
| solve_gematria_equation | "משה + ? = תורה", "2 * חי + ? = ישראל": finds the words that fill the gap |
| search_baal_haturim | what the Baal HaTurim himself said, by pasuk, word or number |
Descriptions say what comes back, when to use it, when to use a different tool, that English spellings are accepted
by every tool that takes a name or word (except solve, letter skips and the Baal HaTurim word search), and that the assumed spelling must be told to the user. MCP prompts:
`vort_for_a_simcha`, `daf_and_parsha`. All tools are read-only. Errors come back as readable tool errors.

Tool text puts the assumed spelling and the other spellings with their values first, then the answer, and prints
the English of each pasuk under the Hebrew; the tool descriptions of every tool that returns English say so.
Those tools take an optional boolean `english` (default true). The playground has a single "Show English" switch, stored in localStorage, applied to its searches.
Its share links are the page's own address with `search=lookup|simcha|verse|phrase|combine` and that search's fields (`apps/site/src/share.ts` lists them); nothing outside the list, such as the key, can enter a link.

Honesty meter: the share of Tanach's distinct phrases with that value, and how many method choices were tried to get the match.

## 9. Hosting
Cloudflare Workers: gematria-api, gematria-mcp and gematria on siachshai.online.
D1 free allows 100,000 row writes a day, so 900k rows need Workers Paid ($5/month) or the Turso adapter (free: 10M writes a month).

## 10. Gates
- Golden: בראשית 913, תורה 611, משה 345, משיח = נחש 358, ישראל 541. Finals equal regulars. With and without nikud agree.
- An independent recount: a second script, written by a different worker, recomputes every row from the text.
- Contract test: same suite against sqlite, d1 and libsql.
- Calendar: 100 years of dates, parshiyos and dapim compared with an outside library by Claude, once, outside the repo.
- Auth: missing, wrong, lower-case scheme, key in the query string; on API and MCP, every route and every HTTP method.
- Blind test: Claude sees only the tool list, gets 25 questions, must choose the right tool.
- Live smoke test against the deployed URLs before anything is called done.

## 11. Crew (free-pi, deepseek; no web access)
Round 1: core (alone; it fixes the types everyone uses).
Round 2, parallel: ingest | stores | engines | api | mcp | site.
Round 3: recount script and hostile-input hunter, neither having written the code they test. Then fixes.
README is written last, from what is deployed.

## 12. Left out on purpose
Other seforim in the main index: "top 20 in Tanach" should mean Tanach. A `corpus` can be added through TextSource later.
Accounts, saved lists, anything that writes.
