#!/usr/bin/env python3
"""Independent recount of the Parperaos gematria index.

Reads Girsa's segments.jsonl for the 39 books of Tanach, builds every verse
and every 1-3 word sequence from scratch (ksiv text, footnotes dropped), and
checks data/parperaos.sqlite against it.  Written from the text and DESIGN.md
without reading packages/ or apps/.  Python 3 standard library only.

    python3 scripts/recount.py data/parperaos.sqlite [--corpus DIR] [--books a,b]
"""
import argparse
import html
import json
import os
import re
import sqlite3
import sys
import unicodedata
from collections import Counter, OrderedDict, defaultdict

DEFAULT_CORPUS = "/home/shaul/ink-land/girsa/corpus/works"

BOOKS = (
    "genesis exodus leviticus numbers deuteronomy joshua judges i-samuel ii-samuel "
    "i-kings ii-kings isaiah jeremiah ezekiel hosea joel amos obadiah jonah micah "
    "nahum habakkuk zephaniah haggai zechariah malachi psalms proverbs job "
    "song-of-songs ruth lamentations ecclesiastes esther daniel ezra nehemiah "
    "i-chronicles ii-chronicles"
).split()
BOOK_ORDER = {b: i for i, b in enumerate(BOOKS)}
TORAH = BOOKS[:5]
TORAH_LETTERS = {
    "genesis": 78064,
    "exodus": 63529,
    "leviticus": 44790,
    "numbers": 63530,
    "deuteronomy": 54892,
}

# Daf yomi cycle: (tractate slug, last daf).  First daf of each is 2.
TRACTS = [
    ("berakhot", 64), ("shabbat", 157), ("eruvin", 105), ("pesachim", 121),
    ("shekalim", 22), ("yoma", 88), ("sukkah", 56), ("beitzah", 40),
    ("rosh-hashanah", 35), ("taanit", 31), ("megillah", 32),
    ("moed-katan", 29), ("chagigah", 27), ("yevamot", 122),
    ("ketubot", 112), ("nedarim", 91), ("nazir", 66), ("sotah", 49),
    ("gittin", 90), ("kiddushin", 82), ("bava-kamma", 119),
    ("bava-metzia", 119), ("bava-batra", 176), ("sanhedrin", 113),
    ("makkot", 24), ("shevuot", 49), ("avodah-zarah", 76),
    ("horayot", 14), ("zevachim", 120), ("menachot", 110),
    ("chullin", 142), ("bekhorot", 61), ("arakhin", 34), ("temurah", 34),
    ("keritot", 28), ("meilah", 37), ("niddah", 73),
]
# The Meilah volume of the cycle: daf range -> tractate really learned.
MEILAH_SPLIT = [(2, 22, "meilah"), (23, 25, "kinnim"), (26, 33, "tamid"),
                (34, 37, "middot")]

HEB = "\u05d0-\u05ea"
HEB_RE = re.compile("[" + HEB + "]")
NIKUD_RE = re.compile(
    "[\u0591-\u05bd\u05bf\u05c1-\u05c2\u05c4-\u05c5\u05c7"
    "\u034f\u200c\u200d\u200e\u200f\u202a-\u202e\u2066-\u2069]"
)
GERESH_RE = re.compile(
    "(?<=[" + HEB + "])[\u05f3\u05f4\"'](?=[" + HEB + "])"
)
WORD_SPLIT_RE = re.compile("[^" + HEB + "]+")
TAG_RE = re.compile(r"<[^>]+>")
BRACE_RE = re.compile(r"\{[^}]*\}")
SEGMENT_ID_RE = re.compile(r"^girsa:([^/]+)/(\d+):(\d+)#")

# Kri/ksiv markup: mam-kq-k is the written form (ksiv), mam-kq-q the read
# form (kri).  Both orders occur in the corpus, so each span is handled alone.
FOOTNOTE_RE = re.compile(
    r'<sup class="footnote-marker">.*?</sup>\s*'
    r'<i class="footnote">(.*?)</i>', re.S
)
SEFARD_PREFIXES = (
    "\u05d1\u05e1\u05e4\u05e8\u05d9 \u05e1\u05e4\u05e8\u05d3 \u05d5\u05d0\u05e9\u05db\u05e0\u05d6",
    "\u05d1\u05e1\u05e4\u05e8\u05d9 \u05e1\u05e4\u05e8\u05d3 \u05d5\u05e8\u05d5\u05d1 "
    "\u05e1\u05e4\u05e8\u05d9 \u05d0\u05e9\u05db\u05e0\u05d6",
)

# Standard gematria (final letters count as their regular letter).
GEMATRIA = {}
for _i, _ch in enumerate("\u05d0\u05d1\u05d2\u05d3\u05d4\u05d5\u05d6\u05d7\u05d8",
                          start=1):
    GEMATRIA[_ch] = _i
for _i, _ch in enumerate("\u05d9\u05db\u05dc\u05de\u05e0\u05e1\u05e2\u05e4\u05e6",
                          start=1):
    GEMATRIA[_ch] = _i * 10
for _i, _ch in enumerate("\u05e7\u05e8\u05e9\u05ea", start=1):
    GEMATRIA[_ch] = _i * 100
for _from, _to in (("\u05da", "\u05db"), ("\u05dd", "\u05de"),
                   ("\u05df", "\u05e0"), ("\u05e3", "\u05e4"),
                   ("\u05e5", "\u05e6")):
    GEMATRIA[_from] = GEMATRIA[_to]

FINAL_FOLD = str.maketrans({"\u05da": "\u05db", "\u05dd": "\u05de",
                            "\u05df": "\u05e0", "\u05e3": "\u05e4",
                            "\u05e5": "\u05e6"})


def gematria(text):
    total = 0
    table = GEMATRIA
    for ch in text:
        if ch != " ":
            total += table[ch]
    return total


def letters_of(text):
    return sum(1 for ch in text if HEB_RE.match(ch))


def fold_finals(text):
    return text.translate(FINAL_FOLD)


def normalize_words(marked):
    """Normalized words from a marked string: Hebrew letters only, finals kept."""
    out = []
    for ch in marked:
        if 0xFB1D <= ord(ch) <= 0xFB4F:
            out.append(unicodedata.normalize("NFKC", ch))
        else:
            out.append(ch)
    s = NIKUD_RE.sub("", "".join(out))
    s = GERESH_RE.sub("", s)
    return [w for w in WORD_SPLIT_RE.split(s) if w]


def _tagless(s):
    s = TAG_RE.sub("", s)
    s = html.unescape(s)
    return BRACE_RE.sub(" ", s)


TOKEN_RE = re.compile(r"<[^>]*>|[^<]+")


def _span_end(tokens, i):
    depth = 0
    for j in range(i, len(tokens)):
        t = tokens[j]
        if t.startswith("<span"):
            depth += 1
        elif t.startswith("</span"):
            depth -= 1
            if depth == 0:
                return j
    return len(tokens) - 1


def _inner_span(tokens, start):
    """Return (content, next index) for a span open token at start."""
    end = _span_end(tokens, start)
    return "".join(t for t in tokens[start + 1:end] if not t.startswith("<")), \
        end + 1


def _kq_plain(raw, want):
    """Plain text with kri/ksiv markup resolved to the requested reading.

    A kq-k/kq-q pair inside mam-kq is read one way or the other; a lone
    kq-k or kq-q marks a reading whose letters equal the written ones.
    """
    tokens = TOKEN_RE.findall(raw)
    out = []
    i = 0
    while i < len(tokens):
        t = tokens[i]
        if t.startswith("<span") and 'class="mam-kq"' in t:
            end = _span_end(tokens, i)
            inner = tokens[i + 1:end]
            k = q = None
            j = 0
            while j < len(inner):
                u = inner[j]
                if u.startswith("<span") and "mam-kq-k" in u:
                    k, j = _inner_span(inner, j)
                elif u.startswith("<span") and "mam-kq-q" in u:
                    q, j = _inner_span(inner, j)
                else:
                    j += 1
            if k is not None and q is not None:
                # A maqaf inside one half of the pair separates words in
                # the other half too (DESIGN 3: לך [לכה־]נא is two either way).
                picked = k if want == "ksiv" else q
                other = q if want == "ksiv" else k
                if "\u05be" in other and "\u05be" not in picked:
                    picked += "\u05be"
                out.append(picked)
            elif k is not None:
                out.append(k)
            elif q is not None:
                out.append(q)
            i = end + 1
            continue
        if not t.startswith("<"):
            out.append(t)
        i += 1
    return _tagless("".join(out))


def clean_ksiv(raw):
    return _kq_plain(raw, "ksiv")


def clean_kri(raw):
    return _kq_plain(raw, "kri")


def parse_footnote(content):
    """Return {'text': readable note, 'alt': single-word reading or None}."""
    plain = html.unescape(TAG_RE.sub("", content)).strip()
    text = plain
    if plain.startswith("(") and plain.endswith(")"):
        plain = plain[1:-1].strip()
    alt = None
    for pref in SEFARD_PREFIXES:
        if plain.startswith(pref):
            rest = plain[len(pref):].strip()
            words = normalize_words(rest)
            if len(words) == 1:
                alt = words[0]
            break
    return {"text": text, "alt": alt}


def parse_segment(raw):
    """One segment's markup -> ksiv words, kri words and footnotes."""
    footnotes = []
    pos = 0
    words = []
    for m in FOOTNOTE_RE.finditer(raw):
        words.extend(normalize_words(clean_ksiv(raw[pos:m.start()])))
        info = parse_footnote(m.group(1))
        info["attached"] = words[-1] if words else None
        info["word_index"] = len(words) - 1
        footnotes.append(info)
        pos = m.end()
    words.extend(normalize_words(clean_ksiv(raw[pos:])))
    kri_words = normalize_words(clean_kri(FOOTNOTE_RE.sub("", raw)))
    return {"ksiv_words": words, "kri_words": kri_words,
            "footnotes": footnotes}


# ---------------------------------------------------------------------------
# corpus -> verses -> rows

def load_verses(corpus_root, books):
    """Read every verse of the requested books in Tanach order."""
    verses = []
    skipped = []
    missing = []
    for book in books:
        path = os.path.join(corpus_root, book, "segments.jsonl")
        if not os.path.exists(path):
            missing.append(book)
            continue
        found = []
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                seg = json.loads(line)
                m = SEGMENT_ID_RE.match(seg.get("id", ""))
                if not m:
                    continue
                parsed = parse_segment(seg.get("text", ""))
                words = parsed["ksiv_words"]
                if not words:
                    skipped.append((book, int(m.group(2)), int(m.group(3))))
                    continue
                kri_words = parsed["kri_words"]
                if kri_words == words:
                    kri_words = None
                found.append({
                    "book": book,
                    "chapter": int(m.group(2)),
                    "verse": int(m.group(3)),
                    "words": words,
                    "kri_words": kri_words,
                    "footnotes": parsed["footnotes"],
                    "marked": seg.get("text", ""),
                })
        found.sort(key=lambda v: (v["chapter"], v["verse"]))
        verses.extend(found)
    verses.sort(key=lambda v: (BOOK_ORDER.get(v["book"], 999),
                               v["chapter"], v["verse"]))
    return verses, skipped, missing


def verse_positions(verses):
    """Map (book, chapter, verse) -> verse dict; also footnote variants."""
    index = {}
    variants = {}
    for v in verses:
        key = (v["book"], v["chapter"], v["verse"])
        index[key] = v
        if v["book"] in TORAH and v["footnotes"]:
            words = list(v["words"])
            changed = False
            for fn in v["footnotes"]:
                alt = fn.get("alt")
                if not alt:
                    continue
                idx = fn.get("word_index")
                if idx is None or idx < 0 or idx >= len(words):
                    continue
                if words[idx] != fn.get("attached"):
                    continue
                if words[idx] != alt:
                    words[idx] = alt
                    changed = True
            if changed:
                variants[key] = words
    return index, variants


def rows_from_words(book, chapter, verse, words):
    """Every verse and 1-3 word sequence for one verse, with its value."""
    n = len(words)
    one = {
        "book": book, "chapter": chapter, "verse": verse,
        "text": " ".join(words), "kind": "verse", "words": n,
        "word_start": 0, "value": gematria(" ".join(words)),
    }
    yield one
    for start in range(n):
        for length in (1, 2, 3):
            if start + length > n:
                break
            if length == n and start == 0:
                continue
            text = " ".join(words[start:start + length])
            yield {
                "book": book, "chapter": chapter, "verse": verse,
                "text": text, "kind": "sequence", "words": length,
                "word_start": start, "value": gematria(text),
            }


def computed_rows(verses, variants):
    """All ksiv rows, plus the rows of the Sefard/Ashkenaz variant readings."""
    ksiv = []
    variant = []
    for v in verses:
        b, c, vv = v["book"], v["chapter"], v["verse"]
        ksiv.extend(rows_from_words(b, c, vv, v["words"]))
        words = variants.get((b, c, vv))
        if words is not None:
            variant.extend(rows_from_words(b, c, vv, words))
    return ksiv, variant


class Bucket:
    def __init__(self):
        self.count = 0
        self.samples = []

    def add(self, msg):
        self.count += 1
        if len(self.samples) < 20:
            self.samples.append(msg)


class Report:
    def __init__(self):
        self.problems = OrderedDict()
        self.notes = []
        self.footnote_verses = []

    def problem(self, category, msg):
        bucket = self.problems.get(category)
        if bucket is None:
            bucket = self.problems[category] = Bucket()
        bucket.add(msg)

    @property
    def failure_count(self):
        return sum(b.count for b in self.problems.values())

    def note(self, msg):
        self.notes.append(msg)

    def print(self, out=print):
        for msg in self.notes:
            out(msg)
        for cat, bucket in self.problems.items():
            out("FAIL  %-38s %6d  %s" % (cat, bucket.count,
                                         "first %d:" % len(bucket.samples)
                                         if bucket.samples else ""))
            for s in bucket.samples:
                out("      %s" % s)


# ---------------------------------------------------------------------------
# database checks

ENTRY_COLS = ("value", "rank", "text", "kind", "words", "book", "chapter",
              "verse", "word_start", "is_unit", "occurrences", "is_repeat",
              "reading")


def table_columns(conn, table):
    try:
        return {row[1] for row in conn.execute("PRAGMA table_info(%s)" % table)}
    except sqlite3.Error:
        return set()


def detect_word_start_base(conn, verse_index, variants):
    """Entries may number word_start from 0 or from 1; detect which."""
    rows = conn.execute(
        "SELECT book,chapter,verse,text,words,word_start,reading FROM entries "
        "WHERE kind='sequence' LIMIT 400").fetchall()
    hits = {0: 0, 1: 0}
    for book, ch, vv, text, words, ws, reading in rows:
        v = verse_index.get((book, ch, vv))
        if v is None:
            continue
        choices = words_for_reading(v, reading, variants)
        for base in (0, 1):
            idx = ws - base
            if idx >= 0 and any(
                    idx + words <= len(c) and
                    " ".join(c[idx:idx + words]) == text
                    for c in choices):
                hits[base] += 1
    return 1 if hits[1] > hits[0] else 0


def words_for_reading(v, reading, variants):
    """Candidate word lists a row of this reading may stand in."""
    key = (v["book"], v["chapter"], v["verse"])
    candidates = []
    if reading == "kri" and v["kri_words"] is not None:
        candidates.append(v["kri_words"])
    else:
        if key in variants:
            candidates.append(variants[key])
        candidates.append(v["words"])
        if v["kri_words"] is not None:
            candidates.append(v["kri_words"])
    return candidates


def check_database(db_path, corpus_root, books, expected_torah_letters=304805,
                   expected_torah_by_book=None, out=print):
    report = Report()
    verses, skipped, missing_books = load_verses(corpus_root, books)
    for b in missing_books:
        report.problem("corpus book missing", b)
    if skipped:
        report.note("skipped %d verse(s) with no words: %s" % (
            len(skipped), ", ".join("%s %d:%d" % s for s in skipped[:20])))
    verse_index, variants = verse_positions(verses)

    ksiv_rows, variant_rows = computed_rows(verses, variants)
    ksiv_counter = Counter()
    for r in ksiv_rows:
        ksiv_counter[(r["text"], r["value"], r["book"], r["chapter"],
                      r["verse"])] += 1
    variant_counter = Counter()
    for r in variant_rows:
        variant_counter[(r["text"], r["value"], r["book"], r["chapter"],
                         r["verse"])] += 1

    report.note("corpus: %d verses, %d ksiv rows (verse + 1-3 words), "
                "%d Sefard/Ashkenaz variant row(s) in %d verse(s)" % (
                    len(verses), len(ksiv_rows), len(variant_rows),
                    len(variants)))

    if not os.path.exists(db_path):
        report.problem("database", "no such file: %s" % db_path)
        report.print(out)
        return report
    conn = sqlite3.connect("file:%s?mode=ro" % db_path, uri=True)
    try:
        _check_all(conn, verses, verse_index, variants, ksiv_counter,
                   variant_counter, report, books, expected_torah_letters,
                   expected_torah_by_book, out)
    finally:
        conn.close()
    return report


def _check_all(conn, verses, verse_index, variants, ksiv_counter,
               variant_counter, report, books, expected_torah_letters,
               expected_torah_by_book, out):
    # --- schema
    for table, cols in (
        ("entries", ENTRY_COLS),
        ("verses", ("book", "chapter", "verse", "text", "value")),
        ("texts", ("text", "value", "rank")),
        ("value_stats", ("value", "distinct_texts", "total_rows")),
        ("dapim", ("tractate", "daf", "text")),
    ):
        have = table_columns(conn, table)
        if not have:
            report.problem("schema", "table %s is missing" % table)
            report.print(out)
            return
        lack = [c for c in cols if c not in have]
        if lack:
            report.problem("schema", "table %s lacks column(s): %s" % (
                table, ", ".join(lack)))
    if any(cat == "schema" for cat in report.problems):
        report.print(out)
        return

    # --- 1. every computed row is in entries, and nothing extra
    db_counter = Counter()
    for text, value, book, ch, vv in conn.execute(
            "SELECT text,value,book,chapter,verse FROM entries "
            "WHERE reading='ksiv' AND (kind='verse' OR words<=3)"):
        db_counter[(text, value, book, ch, vv)] += 1
    report.note("entries ksiv verse/1-3-word rows: %d (recount: %d)" % (
        sum(db_counter.values()), sum(ksiv_counter.values())))

    def footnote_note(key):
        v = verse_index.get((key[2], key[3], key[4]))
        if v is None:
            return None
        for fn in v["footnotes"]:
            if fn.get("alt") and fn.get("attached") != fn["alt"]:
                return "%s %d:%d  %s -> %s  footnote: %s" % (
                    key[2], key[3], key[4], fn.get("attached"), fn["alt"],
                    fn["text"])
        return None

    explained = []
    missing_rows = []
    extra_rows = []
    for key, cnt in ksiv_counter.items():
        other = db_counter.get(key, 0)
        for _ in range(max(0, cnt - other)):
            k = (key[2], key[3], key[4])
            if k in variants:
                explained.append(footnote_note(key)
                                 or "footnote variant: %s %d:%d" % k)
            else:
                missing_rows.append(key)
    for key, cnt in db_counter.items():
        other = ksiv_counter.get(key, 0)
        for _ in range(max(0, cnt - other)):
            if variant_counter.get(key, 0) > 0:
                explained.append(footnote_note(key)
                                 or "footnote variant: %s %d:%d" % tuple(
                                     key[2:5]))
            else:
                extra_rows.append(key)
    for key in missing_rows:
        report.problem("row in recount, missing from entries", repr(key))
    for key in extra_rows:
        report.problem("row in entries, not in recount", repr(key))
    report.note("rows differing only by Sefard/Ashkenaz footnote: %d" %
                len(explained))
    for note in explained:
        if note not in report.footnote_verses:
            report.footnote_verses.append(note)

    # --- 2. every entries row: value, text and word_start against the text
    ws_base = detect_word_start_base(conn, verse_index, variants)
    report.note("word_start is %d-based" % ws_base)
    cur = conn.execute(
        "SELECT value,rank,text,kind,words,book,chapter,verse,word_start,"
        "is_unit,occurrences,is_repeat,reading FROM entries "
        "ORDER BY value, rank")
    checked = 0
    for (value, rank, text, kind, words, book, ch, vv, ws, is_unit,
         occurrences, is_repeat, reading) in cur:
        checked += 1
        if kind not in ("verse", "sequence"):
            report.problem("entry kind", "%s %d:%d rank %d kind=%r" % (
                book, ch, vv, rank, kind))
        if reading not in ("ksiv", "kri"):
            report.problem("entry reading", "%s %d:%d rank %d reading=%r" % (
                book, ch, vv, rank, reading))
        try:
            want = gematria(text)
        except KeyError:
            report.problem("entry text has non-letters", repr(text))
            continue
        if want != value:
            report.problem("entry value != gematria(text)",
                           "%s %d:%d rank %d text=%r value=%d want=%d" % (
                               book, ch, vv, rank, text, value, want))
        if words != len(text.split(" ")):
            report.problem("entry words != word count of text",
                           "%s %d:%d rank %d words=%d text=%r" % (
                               book, ch, vv, rank, words, text))
        v = verse_index.get((book, ch, vv))
        if v is None:
            report.problem("entry verse not in corpus",
                           "%s %d:%d rank %d" % (book, ch, vv, rank))
            continue
        cands = words_for_reading(v, reading, variants)
        idx = ws - ws_base
        found = False
        if idx >= 0:
            for cand in cands:
                if idx + words <= len(cand) and " ".join(
                        cand[idx:idx + words]) == text:
                    found = True
                    break
        if not found:
            report.problem("entry text not at word_start in verse",
                           "%s %d:%d rank %d reading=%s ws=%d words=%d "
                           "text=%r" % (book, ch, vv, rank, reading, ws,
                                       words, text))
        if kind == "verse":
            whole = any(" ".join(c) == text for c in cands)
            if not whole or ws != ws_base:
                report.problem("verse row text is not the whole verse",
                               "%s %d:%d rank %d text=%r" % (
                                   book, ch, vv, rank, text))
    report.note("entry rows checked against their own text: %d" % checked)
    del checked

    # --- 3. ranking within each value
    # DESIGN 5 (amended 03586cc): occurrences is the number of places the
    # text stands in Tanach, ksiv and kri rows counted together.
    occ = {}
    occ_reading = {}
    for text, reading, total in conn.execute(
            "SELECT text, reading, COUNT(*) FROM entries GROUP BY text, reading"):
        occ_reading[(text, reading)] = total
    for text, total, mains in conn.execute(
            "SELECT text, COUNT(*), "
            "SUM(CASE WHEN is_repeat=0 THEN 1 ELSE 0 END) "
            "FROM entries GROUP BY text"):
        occ[text] = (total, mains)
    for text, (total, mains) in occ.items():
        if mains != 1:
            report.problem("non-repeat text counted %d times" % mains,
                           "text=%r" % text)
    split_occ = sum(
        1 for (text, reading), n in occ_reading.items()
        if n != occ[text][0])
    if split_occ:
        report.note(
            "note: %d (text,reading) groups have fewer rows than occurrences "
            "counts; occurrences counts ksiv and kri rows together "
            "(DESIGN 5; the task brief said 'that text and reading group')"
            % split_occ)

    cur = conn.execute(
        "SELECT value, rank, kind, text, reading, is_repeat, occurrences "
        "FROM entries ORDER BY value, rank")
    cur_val = None
    rows = []

    def flush(val, rows):
        if not rows:
            return
        n = len(rows)
        ranks = [r[0] for r in rows]
        if ranks != list(range(1, n + 1)):
            report.problem("ranks not 1..n without gaps",
                           "value=%d ranks=%s" % (val, ranks[:20]))
        seen_nonrepeat = set()
        max_nonrepeat = 0
        min_repeat = None
        first_sequence_rank = None
        verses_before = 0
        for rank, kind, text, reading, is_repeat, occurrences in rows:
            total, mains = occ.get(text, (None, None))
            if total is not None and occurrences != total:
                report.problem("occurrences wrong",
                               "value=%d rank=%d text=%r reading=%s "
                               "occurrences=%d rows=%d" % (
                                   val, rank, text, reading, occurrences,
                                   total))
            if not is_repeat:
                if text in seen_nonrepeat:
                    report.problem("non-repeat text listed twice",
                                   "value=%d text=%r" % (val, text))
                seen_nonrepeat.add(text)
                max_nonrepeat = max(max_nonrepeat, rank)
            else:
                if min_repeat is None or rank < min_repeat:
                    min_repeat = rank
            if kind == "sequence" and first_sequence_rank is None:
                first_sequence_rank = rank
            if kind == "verse" and first_sequence_rank is None:
                verses_before += 1
        if min_repeat is not None and max_nonrepeat > min_repeat:
            report.problem("repeats do not come last",
                           "value=%d last main rank=%d first repeat rank=%d" %
                           (val, max_nonrepeat, min_repeat))
        if first_sequence_rank is not None and verses_before > 5:
            report.problem("more than five pesukim before first sequence",
                           "value=%d pesukim=%d first sequence rank=%d" % (
                               val, verses_before, first_sequence_rank))
        # repeats last also when a value has only sequences

    for value, rank, kind, text, reading, is_repeat, occurrences in cur:
        if value != cur_val:
            flush(cur_val, rows)
            rows = []
            cur_val = value
        rows.append((rank, kind, text, reading, is_repeat, occurrences))
    flush(cur_val, rows)
    report.note("entries values checked: %d" % (
        conn.execute("SELECT COUNT(DISTINCT value) FROM entries").fetchone()[0]))

    # --- 4. value_stats, texts, verses, Torah letters
    stats = {}
    for value, total, distinct in conn.execute(
            "SELECT value, COUNT(*), COUNT(DISTINCT text) FROM entries "
            "GROUP BY value"):
        stats[value] = (distinct, total)
    seen_stats = set()
    for value, distinct_texts, total_rows in conn.execute(
            "SELECT value, distinct_texts, total_rows FROM value_stats"):
        seen_stats.add(value)
        if value not in stats:
            report.problem("value_stats row for unused value",
                           "value=%s" % value)
            continue
        want_d, want_t = stats[value]
        if distinct_texts != want_d or total_rows != want_t:
            report.problem("value_stats mismatch",
                           "value=%s stats=(distinct=%s,total=%s) "
                           "entries=(distinct=%s,total=%s)" % (
                               value, distinct_texts, total_rows, want_d,
                               want_t))
    for value in stats:
        if value not in seen_stats:
            report.problem("value_stats missing value", "value=%s" % value)

    want_texts = {}
    for text, value, rank in conn.execute(
            "SELECT text, value, rank FROM entries WHERE is_repeat=0"):
        want_texts[text] = (value, rank)
    have_texts = {}
    for text, value, rank in conn.execute(
            "SELECT text, value, rank FROM texts"):
        have_texts[text] = (value, rank)
    for text, want in want_texts.items():
        got = have_texts.get(text)
        if got is None:
            report.problem("texts missing non-repeat text", repr(text))
        elif got != want:
            report.problem("texts row disagrees with entries",
                           "text=%r texts=%s entries=%s" % (text, got, want))
    for text in have_texts:
        if text not in want_texts:
            report.problem("texts has a row not in entries (non-repeat)",
                           repr(text))

    db_verses = {}
    for row in conn.execute(
            "SELECT book, chapter, verse, text, value, first_letters, "
            "last_letters FROM verses"):
        db_verses[(row[0], row[1], row[2])] = row[3:]
    for v in verses:
        key = (v["book"], v["chapter"], v["verse"])
        row = db_verses.get(key)
        if row is None:
            report.problem("verse missing from verses table", repr(key))
            continue
        text, value, first, last = row
        options = [" ".join(v["words"])]
        if key in variants:
            options.append(" ".join(variants[key]))
        if text not in options:
            report.problem("verses text disagrees with recount",
                           "%s %d:%d text=%r" % (key[0], key[1], key[2], text))
            continue
        if value != gematria(text):
            report.problem("verses value wrong",
                           "%s %d:%d value=%s want=%s" % (
                               key[0], key[1], key[2], value, gematria(text)))
        w = text.split(" ")
        want_first = fold_finals("".join(x[0] for x in w))
        want_last = fold_finals("".join(x[-1] for x in w))
        if first != want_first:
            report.problem("verses first_letters wrong",
                           "%s %d:%d" % key)
        if last != want_last:
            report.problem("verses last_letters wrong",
                           "%s %d:%d" % key)
    for key in db_verses:
        if key not in verse_index:
            report.problem("verses row not in corpus", repr(key))

    per_book = Counter()
    for key, row in db_verses.items():
        if key[0] in TORAH:
            per_book[key[0]] += letters_of(row[0])
    if expected_torah_by_book is not None:
        for b, want in expected_torah_by_book.items():
            if b in books and per_book.get(b, 0) != want:
                report.problem("Torah letters for book wrong",
                               "%s verses=%d want=%d" % (
                                   b, per_book.get(b, 0), want))
    full_torah = all(b in books for b in TORAH)
    if full_torah:
        for b in TORAH:
            if per_book.get(b, 0) != TORAH_LETTERS[b]:
                report.problem("Torah letters for book wrong",
                               "%s verses=%d want=%d" % (
                                   b, per_book.get(b, 0), TORAH_LETTERS[b]))
        total = sum(per_book.values())
        if expected_torah_letters is not None and total != expected_torah_letters:
            report.problem("Torah letters wrong",
                           "verses=%d want=%d" % (total,
                                                  expected_torah_letters))
    if per_book:
        report.note("Torah letters in the verses table: %s" % (
            ", ".join("%s %d" % (b, per_book[b]) for b in TORAH
                      if b in per_book)))

    # --- 5. every daf of the daf yomi cycle has text
    expected = set()
    for tract, last in TRACTS:
        if tract == "meilah":
            for lo, hi, real in MEILAH_SPLIT:
                for daf in range(lo, hi + 1):
                    expected.add((real, daf))
        else:
            for daf in range(2, last + 1):
                expected.add((tract, daf))
    if len(expected) != 2711:
        report.problem("daf cycle table", "expected %d dapim, table has %d" % (
            2711, len(expected)))
    have = {}
    all_refs = set()
    for tract, daf, text in conn.execute(
            "SELECT tractate, daf, text FROM dapim"):
        all_refs.add((tract, daf))
        if text and text.strip():
            have[(tract, daf)] = have.get((tract, daf), 0) + 1
    missing_daf = sorted(expected - set(have))
    for tract, daf in missing_daf:
        report.problem("daf with no text", "%s %d" % (tract, daf))
    for tract, daf in sorted(set(have) - expected):
        report.problem("daf not in the cycle", "%s %d" % (tract, daf))
    report.note("daf yomi: %d of %d dapim have text" % (
        len(expected & set(have)), len(expected)))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("database")
    ap.add_argument("--corpus", default=DEFAULT_CORPUS)
    ap.add_argument("--books", default=None,
                    help="comma-separated book slugs (default: all 39)")
    args = ap.parse_args(argv)
    books = args.books.split(",") if args.books else list(BOOKS)
    unknown = [b for b in books if b not in BOOK_ORDER]
    if unknown:
        print("unknown book(s): %s" % ", ".join(unknown))
        return 1
    report = check_database(args.database, args.corpus, books)
    if report.footnote_verses:
        print("\nSefard/Ashkenaz footnote readings in the Torah:")
        for line in report.footnote_verses[:60]:
            print("  " + line)
        if len(report.footnote_verses) > 60:
            print("  ... %d more" % (len(report.footnote_verses) - 60))
    print()
    report.print(print)
    print()
    if report.failure_count:
        print("RESULT: %d unexplained difference(s) in %d categories" % (
            report.failure_count, len(report.problems)))
        return 1
    print("RESULT: OK, no unexplained differences")
    return 0


if __name__ == "__main__":
    sys.exit(main())
