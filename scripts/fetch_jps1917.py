#!/usr/bin/env python3
"""Download the JPS 1917 English of every book in `verses` from Sefaria into data/jps1917/.

Each file is checked against scripts/jps1917.sha256 and must cover every verse in the database.
`--check` verifies the files on disk without downloading.
"""
import hashlib
import json
import sqlite3
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / 'data' / 'parperaos.sqlite'
OUT_DIR = ROOT / 'data' / 'jps1917'
MANIFEST = ROOT / 'scripts' / 'jps1917.sha256'
TITLE = 'The Holy Scriptures: A New Translation (JPS 1917)'


def sefaria_url(book):
    name = ' '.join(w.upper() if w in ('i', 'ii') else w if w == 'of' else w.capitalize() for w in book.split('-'))
    return 'https://www.sefaria.org/api/v3/texts/%s?version=%s' % (
        urllib.parse.quote(name),
        urllib.parse.quote('english|' + TITLE),
    )


def manifest_key(book):
    return 'data/jps1917/%s.json' % book


def read_manifest():
    if not MANIFEST.exists():
        raise SystemExit('missing manifest: %s' % MANIFEST)
    entries = {}
    for line in MANIFEST.read_text(encoding='utf-8').splitlines():
        if not line.strip():
            continue
        digest, rel = line.split('  ', 1)
        entries[rel] = digest
    return entries


def ref_set(text):
    return {(i + 1, j + 1) for i, chapter in enumerate(text) for j, t in enumerate(chapter) if isinstance(t, str) and t.strip()}


def main(argv):
    check_only = '--check' in argv
    manifest = read_manifest()
    db = sqlite3.connect('file:%s?mode=ro' % DB_PATH, uri=True)
    books = [r[0] for r in db.execute('select book from verses group by book order by min(id)')]
    expected = {manifest_key(b) for b in books}
    if set(manifest) != expected:
        raise SystemExit(
            'manifest lists %d files, verses has %d books (diff: %s)'
            % (len(manifest), len(expected), sorted(expected ^ set(manifest))[:5])
        )

    if not check_only:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
    bad = []
    extras = []
    for b in books:
        ours = {(c, n) for c, n in db.execute('select chapter, verse from verses where book=?', (b,))}
        path = OUT_DIR / ('%s.json' % b)
        if check_only:
            if not path.exists():
                bad.append((b, 'missing file', str(path)))
                continue
            raw = path.read_text(encoding='utf-8')
            payload = json.loads(raw)
            text = payload.get('text')
        else:
            url = sefaria_url(b)
            data = json.load(urllib.request.urlopen(url, timeout=60))
            versions = data.get('versions') or []
            if not versions or versions[0].get('versionTitle') != TITLE:
                bad.append((b, 'no version', data.get('warnings')))
                continue
            text = versions[0]['text']
            payload = {
                'book': b,
                'versionTitle': TITLE,
                'license': versions[0].get('license'),
                'url': url,
                'text': text,
            }
            raw = json.dumps(payload, ensure_ascii=False)
            path.write_text(raw, encoding='utf-8')
            time.sleep(0.3)

        if payload.get('book') != b or payload.get('versionTitle') != TITLE or not isinstance(text, list):
            bad.append((b, 'bad payload', payload.get('book'), payload.get('versionTitle')))
            continue
        digest = hashlib.sha256(raw.encode('utf-8')).hexdigest()
        want = manifest[manifest_key(b)]
        if digest != want:
            bad.append((b, 'sha256 mismatch', 'have %s want %s' % (digest, want)))
            continue
        theirs = ref_set(text)
        missing = sorted(ours - theirs)
        if missing:
            bad.append((b, 'missing', len(missing), missing[:4]))
            continue
        extra = sorted(theirs - ours)
        if extra:
            extras.append('%s %s' % (b, extra))

    print('%d books checked' % len(books))
    for line in extras:
        print('extra in JPS, not in verses (skipped): %s' % line)
    if bad:
        print(*bad, sep='\n')
        return 1
    print('ok: every verse has English and every file matches %s' % MANIFEST.relative_to(ROOT))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
