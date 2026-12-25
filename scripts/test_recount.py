#!/usr/bin/env python3
"""Tests for scripts/recount.py: a small correct index, broken many ways.

Run with:  python3 -m unittest scripts/test_recount.py
"""
import contextlib
import copy
import io
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import recount  # noqa: E402

GENESIS_LINES = [
    (1, 1, "<big>\u05d1</big>\u05b0\u05e8\u05d0\u05e9\u05d9\u05ea "
           "\u05d1\u05e8\u05d0 \u05d0\u05dc\u05d4\u05d9\u05dd"),
    (1, 2, "\u05d5\u05d9\u05d0\u05de\u05e8 \u05d0\u05dc\u05d4\u05d9\u05dd "
           "<span class=\"mam-kq\"><span class=\"mam-kq-k\">(\u05d4\u05d5\u05e6\u05d0)</span> "
           "<span class=\"mam-kq-q\">[\u05d4\u05d9\u05e6\u05d0]</span></span>\u05c3"),
    (1, 3, "\u05d5\u05d9\u05d0\u05de\u05e8 \u05d0\u05dc\u05d4\u05d9\u05dd "
           "\u05db\u05b4\u05bc\u05d9 \u05d8\u05d5\u05d1\u05c3&nbsp;"
           "<span class=\"mam-spi-pe\">{\u05e4}</span><br>"),
    (1, 4, "\u05d2\u05d3\u05d5\u05dc \u05de\u05e0\u05e9\u05d0"
           "<sup class=\"footnote-marker\">*</sup>"
           "<i class=\"footnote\">(\u05d1\u05e1\u05e4\u05e8\u05d9 "
           "\u05e1\u05e4\u05e8\u05d3 \u05d5\u05d0\u05e9\u05db\u05e0\u05d6 "
           "\u05de\u05e0\u05e9\u05d5\u05d0)</i>\u05c3"),
    (1, 5, "\u05d2"),
    (1, 6, "\u05d0\u05d1"),
    (1, 7, "\u05d1\u05d0"),
    (1, 8, "\u05d0\u05d0 \u05d0"),
    (1, 9, "\u05d0 \u05d0\u05d0"),
    (1, 10, "\u05d0 \u05d0 \u05d0"),
]
RUTH_LINES = [
    (1, 1, "\u05d0 \u05d1 \u05d2"),
]

DDL = """
CREATE TABLE entries(
  value INTEGER, rank INTEGER, text TEXT, kind TEXT, words INTEGER,
  book TEXT, chapter INTEGER, verse INTEGER, word_start INTEGER,
  is_unit INTEGER, occurrences INTEGER, is_repeat INTEGER, reading TEXT,
  PRIMARY KEY(value, rank)) WITHOUT ROWID;
CREATE TABLE verses(
  id INTEGER PRIMARY KEY, book TEXT, chapter INTEGER, verse INTEGER,
  parsha TEXT, text TEXT, text_marked TEXT, value INTEGER,
  first_letters TEXT, last_letters TEXT);
CREATE TABLE texts(text TEXT PRIMARY KEY, value INTEGER, rank INTEGER)
  WITHOUT ROWID;
CREATE TABLE value_stats(
  value INTEGER PRIMARY KEY, distinct_texts INTEGER, total_rows INTEGER);
CREATE TABLE dapim(
  ref TEXT PRIMARY KEY, tractate TEXT, daf INTEGER, amud TEXT, text TEXT);
"""


def write_corpus(root):
    for book, lines in (("genesis", GENESIS_LINES), ("ruth", RUTH_LINES)):
        os.makedirs(os.path.join(root, book), exist_ok=True)
        with open(os.path.join(root, book, "segments.jsonl"), "w",
                  encoding="utf-8") as fh:
            for ch, vv, raw in lines:
                seg = {"id": "girsa:%s/%d:%d#%d" % (book, ch, vv, vv),
                       "kind": "text", "text": raw}
                fh.write(json.dumps(seg, ensure_ascii=False) + "\n")


def expected_dapim():
    out = []
    for tract, last in recount.TRACTS:
        if tract == "meilah":
            for lo, hi, real in recount.MEILAH_SPLIT:
                for daf in range(lo, hi + 1):
                    out.append((real, daf))
        else:
            for daf in range(2, last + 1):
                out.append((tract, daf))
    return out


def interleave(group):
    buckets = defaultdict(list)
    for r in group:
        buckets[r["words"]].append(r)
    for w in buckets:
        buckets[w].sort(key=lambda r: (
            -r["occurrences"], recount.BOOK_ORDER[r["book"]], r["chapter"],
            r["verse"], r["word_start"]))
    order = sorted(buckets, reverse=True)
    out = []
    while any(buckets[w] for w in order):
        for w in order:
            if buckets[w]:
                out.append(buckets[w].pop(0))
    return out


def assign_ranks(rows):
    by_value = defaultdict(list)
    for r in rows:
        by_value[r["value"]].append(r)
    for value in by_value:
        items = by_value[value]
        mains = [r for r in items if not r["is_repeat"]]
        reps = [r for r in items if r["is_repeat"]]
        verses = [r for r in mains if r["kind"] == "verse"]
        seqs = [r for r in mains if r["kind"] == "sequence"]
        units = [r for r in seqs if r["is_unit"]]
        nonunits = [r for r in seqs if not r["is_unit"]]
        ordered = (verses[:5] + interleave(units) + interleave(nonunits)
                   + verses[5:]
                   + sorted(reps, key=lambda r: (
                       recount.BOOK_ORDER[r["book"]], r["chapter"], r["verse"],
                       r["word_start"], r["words"], r["reading"])))
        for i, r in enumerate(ordered, 1):
            r["rank"] = i


def build_context(corpus_root, books):
    verses, skipped, missing = recount.load_verses(corpus_root, books)
    assert not missing and not skipped
    verse_index, variants = recount.verse_positions(verses)
    rows = []
    verse_rows = []
    for v in verses:
        book, ch, vv = v["book"], v["chapter"], v["verse"]
        key = (book, ch, vv)
        words = variants.get(key, v["words"])
        for r in recount.rows_from_words(book, ch, vv, words):
            r["reading"] = "ksiv"
            r["is_unit"] = 1
            rows.append(r)
        text = " ".join(words)
        w = text.split(" ")
        verse_rows.append({
            "book": book, "chapter": ch, "verse": vv, "parsha": None,
            "text": text, "text_marked": v["marked"],
            "value": recount.gematria(text),
            "first_letters": recount.fold_finals("".join(x[0] for x in w)),
            "last_letters": recount.fold_finals("".join(x[-1] for x in w)),
        })
        if v["kri_words"] is not None:
            kw, sw = v["kri_words"], v["words"]
            changed = {i for i in range(max(len(kw), len(sw)))
                       if i >= len(sw) or i >= len(kw) or sw[i] != kw[i]}
            for r in recount.rows_from_words(book, ch, vv, kw):
                span = range(r["word_start"], r["word_start"] + r["words"])
                if any(i in changed for i in span):
                    r["reading"] = "kri"
                    r["is_unit"] = 1
                    rows.append(r)

    groups = defaultdict(list)
    for r in rows:
        groups[r["text"]].append(r)
    for group in groups.values():
        group.sort(key=lambda r: (
            recount.BOOK_ORDER[r["book"]], r["chapter"], r["verse"],
            r["word_start"], r["words"], r["reading"]))
        for i, r in enumerate(group):
            r["occurrences"] = len(group)
            r["is_repeat"] = 0 if i == 0 else 1
    assign_ranks(rows)

    texts = {}
    value_stats = {}
    for r in rows:
        value = r["value"]
        if value not in value_stats:
            value_stats[value] = [set(), 0]
        value_stats[value][0].add(r["text"])
        value_stats[value][1] += 1
        if not r["is_repeat"]:
            texts[r["text"]] = (value, r["rank"])
    value_stats = {v: (len(t[0]), t[1]) for v, t in value_stats.items()}
    dapim = [(tract, daf) for tract, daf in expected_dapim()]
    return {"rows": rows, "verses": verse_rows, "texts": texts,
            "value_stats": value_stats, "dapim": dapim}


def write_db(ctx, path):
    if os.path.exists(path):
        os.remove(path)
    conn = sqlite3.connect(path)
    try:
        conn.executescript(DDL)
        conn.executemany(
            "INSERT INTO entries(value,rank,text,kind,words,book,chapter,verse,"
            "word_start,is_unit,occurrences,is_repeat,reading) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [(r["value"], r["rank"], r["text"], r["kind"], r["words"],
              r["book"], r["chapter"], r["verse"], r["word_start"],
              r["is_unit"], r["occurrences"], r["is_repeat"], r["reading"])
             for r in ctx["rows"]])
        conn.executemany(
            "INSERT INTO verses(id,book,chapter,verse,parsha,text,text_marked,"
            "value,first_letters,last_letters) VALUES(?,?,?,?,?,?,?,?,?,?)",
            [(i, v["book"], v["chapter"], v["verse"], v["parsha"], v["text"],
              v["text_marked"], v["value"], v["first_letters"],
              v["last_letters"])
             for i, v in enumerate(ctx["verses"], 1)])
        conn.executemany(
            "INSERT INTO texts(text,value,rank) VALUES(?,?,?)",
            [(t, v, r) for t, (v, r) in ctx["texts"].items()])
        conn.executemany(
            "INSERT INTO value_stats(value,distinct_texts,total_rows) "
            "VALUES(?,?,?)",
            [(v, d, n) for v, (d, n) in ctx["value_stats"].items()])
        conn.executemany(
            "INSERT INTO dapim(ref,tractate,daf,amud,text) VALUES(?,?,?,?,?)",
            [("%s-%d" % (t, d), t, d, "a", "\u05d3\u05e3")
             for t, d in ctx["dapim"]])
        conn.commit()
    finally:
        conn.close()


class RecountTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.corpus = os.path.join(cls.tmp.name, "corpus")
        write_corpus(cls.corpus)
        cls.books = ["genesis", "ruth"]
        cls.base = build_context(cls.corpus, cls.books)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def run_check(self, ctx, **kw):
        path = os.path.join(self.tmp.name, "test.sqlite")
        write_db(ctx, path)
        kw.setdefault("expected_torah_by_book", None)
        return recount.check_database(path, self.corpus, self.books,
                                      out=lambda *a: None, **kw)

    def broke(self, ctx, category):
        rep = self.run_check(ctx)
        self.assertGreater(rep.failure_count, 0,
                           "break was not caught: %s" % category)
        self.assertIn(category, rep.problems,
                      "expected category %r, got %s" % (
                          category, list(rep.problems)))
        return rep

    # --- the parsing and the arithmetic, by hand
    def test_hand_values(self):
        self.assertEqual(recount.gematria("\u05d1\u05e8\u05d0\u05e9\u05d9\u05ea"), 913)
        self.assertEqual(recount.gematria("\u05ea\u05d5\u05e8\u05d4"), 611)
        self.assertEqual(recount.gematria("\u05d0\u05dc\u05d4\u05d9\u05dd"), 86)
        self.assertEqual(recount.gematria("\u05d5\u05d9\u05d0\u05de\u05e8"), 257)
        self.assertEqual(recount.gematria("\u05d2\u05d3\u05d5\u05dc"), 43)
        self.assertEqual(recount.gematria("\u05de\u05e0\u05e9\u05d0"), 391)
        self.assertEqual(recount.gematria("\u05de\u05e0\u05e9\u05d5\u05d0"), 397)
        self.assertEqual(recount.gematria("\u05d4\u05d5\u05e6\u05d0"), 102)
        self.assertEqual(recount.gematria("\u05d4\u05d9\u05e6\u05d0"), 106)

    def test_parse_ksiv_kri_footnote(self):
        verses, _, _ = recount.load_verses(self.corpus, self.books)
        index, variants = recount.verse_positions(verses)
        v2 = index[("genesis", 1, 2)]
        self.assertEqual(v2["words"],
                         ["\u05d5\u05d9\u05d0\u05de\u05e8",
                          "\u05d0\u05dc\u05d4\u05d9\u05dd", "\u05d4\u05d5\u05e6\u05d0"])
        self.assertEqual(v2["kri_words"],
                         ["\u05d5\u05d9\u05d0\u05de\u05e8",
                          "\u05d0\u05dc\u05d4\u05d9\u05dd", "\u05d4\u05d9\u05e6\u05d0"])
        # a maqaf in one half of a ksiv/kri pair separates both readings
        pair = ('<span class="mam-kq"><span class="mam-kq-k">(\u05d0\u05d1)</span> '
                '<span class="mam-kq-q">[\u05d0\u05d1\u05be]</span></span>\u05d2\u05d3')
        self.assertEqual(recount.normalize_words(recount.clean_ksiv(pair)),
                         ["\u05d0\u05d1", "\u05d2\u05d3"])
        self.assertEqual(recount.normalize_words(recount.clean_kri(pair)),
                         ["\u05d0\u05d1", "\u05d2\u05d3"])
        v4 = index[("genesis", 1, 4)]
        self.assertEqual(v4["words"],
                         ["\u05d2\u05d3\u05d5\u05dc", "\u05de\u05e0\u05e9\u05d0"])
        self.assertEqual(variants[("genesis", 1, 4)],
                         ["\u05d2\u05d3\u05d5\u05dc", "\u05de\u05e0\u05e9\u05d5\u05d0"])
        # parsha mark {פ} and nbsp and <br> left no words behind
        v3 = index[("genesis", 1, 3)]
        self.assertEqual(len(v3["words"]), 4)

    def test_correct_db_passes(self):
        rep = self.run_check(self.base,
                             expected_torah_by_book={"genesis": 66})
        self.assertEqual(rep.problems, {})
        self.assertEqual(rep.failure_count, 0)
        self.assertTrue(any("\u05de\u05e0\u05e9\u05d0" in s
                            for s in rep.footnote_verses))

    def test_cli_exit_codes(self):
        path = os.path.join(self.tmp.name, "cli.sqlite")
        write_db(self.base, path)
        argv = [path, "--corpus", self.corpus, "--books", "genesis,ruth"]
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(recount.main(argv), 0)
        ctx = copy.deepcopy(self.base)
        ctx["rows"][0]["value"] += 1
        write_db(ctx, path)
        with contextlib.redirect_stdout(buf):
            self.assertEqual(recount.main(argv), 1)

    # --- one break per test, each must be caught
    def test_break_wrong_value(self):
        ctx = copy.deepcopy(self.base)
        ctx["rows"][0]["value"] += 1
        self.broke(ctx, "entry value != gematria(text)")

    def test_break_missing_row(self):
        ctx = copy.deepcopy(self.base)
        seq = next(i for i, r in enumerate(ctx["rows"])
                   if r["kind"] == "sequence" and r["book"] == "genesis")
        del ctx["rows"][seq]
        self.broke(ctx, "row in recount, missing from entries")

    def test_break_extra_row(self):
        ctx = copy.deepcopy(self.base)
        max_rank = max(r["rank"] for r in ctx["rows"] if r["value"] == 376) \
            if any(r["value"] == 376 for r in ctx["rows"]) else 0
        ctx["rows"].append({
            "value": 376, "rank": max_rank + 1, "text": "\u05e9\u05dc\u05d5\u05dd",
            "kind": "sequence", "words": 1, "book": "genesis", "chapter": 1,
            "verse": 1, "word_start": 0, "is_unit": 1,
            "occurrences": 1, "is_repeat": 0, "reading": "ksiv"})
        self.broke(ctx, "row in entries, not in recount")

    def test_break_rank_gap(self):
        ctx = copy.deepcopy(self.base)
        by_value = defaultdict(list)
        for r in ctx["rows"]:
            by_value[r["value"]].append(r)
        group = next(g for g in by_value.values() if len(g) >= 2)
        group[-1]["rank"] += 5
        self.broke(ctx, "ranks not 1..n without gaps")

    def test_break_duplicate_non_repeat(self):
        ctx = copy.deepcopy(self.base)
        main = next(r for r in ctx["rows"] if not r["is_repeat"])
        dup = copy.deepcopy(main)
        dup["rank"] = max(r["rank"] for r in ctx["rows"]
                          if r["value"] == main["value"]) + 1
        dup["is_repeat"] = 0
        ctx["rows"].append(dup)
        self.broke(ctx, "non-repeat text listed twice")

    def test_break_wrong_occurrences(self):
        ctx = copy.deepcopy(self.base)
        ctx["rows"][0]["occurrences"] += 1
        self.broke(ctx, "occurrences wrong")

    def test_break_repeats_not_last(self):
        ctx = copy.deepcopy(self.base)
        by_value = defaultdict(list)
        for r in ctx["rows"]:
            by_value[r["value"]].append(r)
        group = next(g for g in by_value.values()
                     if any(r["is_repeat"] for r in g)
                     and any(not r["is_repeat"] for r in g))
        main = next(r for r in group if not r["is_repeat"])
        repeat = next(r for r in group if r["is_repeat"])
        main["rank"], repeat["rank"] = repeat["rank"], main["rank"]
        self.broke(ctx, "repeats do not come last")

    def test_break_six_pesukim_before_sequence(self):
        ctx = copy.deepcopy(self.base)
        v3 = [r for r in ctx["rows"] if r["value"] == 3]
        ordered = sorted(v3, key=lambda r: r["rank"])
        verses = [r for r in ordered
                  if r["kind"] == "verse" and not r["is_repeat"]]
        rest = [r for r in ordered if r not in verses]
        self.assertGreaterEqual(len(verses), 6)
        reordered = verses + rest
        for i, r in enumerate(reordered, 1):
            r["rank"] = i
        self.broke(ctx, "more than five pesukim before first sequence")

    def test_break_word_start(self):
        ctx = copy.deepcopy(self.base)
        seq = next(r for r in ctx["rows"]
                   if r["kind"] == "sequence" and r["reading"] == "ksiv")
        seq["word_start"] = 99
        self.broke(ctx, "entry text not at word_start in verse")

    def test_break_kri_row_uses_ksiv_text(self):
        ctx = copy.deepcopy(self.base)
        kri = next(r for r in ctx["rows"]
                   if r["reading"] == "kri" and r["kind"] == "sequence"
                   and r["words"] == 1)
        kri["text"] = "\u05d4\u05d5\u05e6\u05d0"
        kri["value"] = recount.gematria(kri["text"])
        kri["rank"] = max(r["rank"] for r in ctx["rows"]
                          if r["value"] == kri["value"]) + 1
        self.broke(ctx, "entry text not at word_start in verse")

    def test_break_value_stats(self):
        ctx = copy.deepcopy(self.base)
        value = next(iter(ctx["value_stats"]))
        distinct, total = ctx["value_stats"][value]
        ctx["value_stats"][value] = (distinct, total + 1)
        self.broke(ctx, "value_stats mismatch")

    def test_break_texts_table(self):
        ctx = copy.deepcopy(self.base)
        text = next(iter(ctx["texts"]))
        del ctx["texts"][text]
        self.broke(ctx, "texts missing non-repeat text")

    def test_break_verses_value(self):
        ctx = copy.deepcopy(self.base)
        ctx["verses"][0]["value"] += 1
        self.broke(ctx, "verses value wrong")

    def test_break_missing_daf(self):
        ctx = copy.deepcopy(self.base)
        ctx["dapim"].pop(100)
        self.broke(ctx, "daf with no text")

    def test_break_torah_letters(self):
        rep = self.run_check(self.base,
                             expected_torah_by_book={"genesis": 65})
        self.assertIn("Torah letters for book wrong", rep.problems)


if __name__ == "__main__":
    unittest.main()
