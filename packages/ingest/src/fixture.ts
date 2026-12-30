import { buildDatabase, type BuildCounts } from './build';
import { loadBaalHaturim } from './baal';
import { loadAllDapim } from './dapim';
import { loadEnglish } from './english';
import { loadTanach } from './tanach';

export const FIXTURE_VERSES: { book: string; chapters: [number, number] }[] = [
  { book: 'genesis', chapters: [1, 3] },
  { book: 'exodus', chapters: [1, 2] },
  { book: 'psalms', chapters: [1, 1] },
  { book: 'ruth', chapters: [1, 1] },
];

export const FIXTURE_BAAL: { book: string; chapter: number; from: number; to: number } = {
  book: 'genesis',
  chapter: 1,
  from: 1,
  to: 5,
};

export function buildFixture(dbPath: string, log?: (line: string) => void): BuildCounts {
  const inFixture = (book: string, chapter: number, verse: number): boolean => {
    void verse;
    for (const entry of FIXTURE_VERSES) {
      if (entry.book === book && chapter >= entry.chapters[0] && chapter <= entry.chapters[1]) return true;
    }
    return false;
  };
  const tanach = loadTanach(inFixture);
  const english = loadEnglish(tanach.verses);
  const dapim = loadAllDapim().filter((d) => d.tractate === 'temurah' && d.daf === 4);
  const baal = loadBaalHaturim(
    (book, chapter, verse) =>
      book === FIXTURE_BAAL.book && chapter === FIXTURE_BAAL.chapter && verse >= FIXTURE_BAAL.from && verse <= FIXTURE_BAAL.to,
  ).rows;
  const meta: Record<string, string> = {
    corpus: 'parperaos fixture',
    licence: 'CC-BY-SA',
    licence_tanach: 'Miqra according to the Masorah, CC-BY-SA',
    licence_bavli: 'William Davidson Edition - Vocalized Aramaic, CC-BY-NC',
    licence_shekalim: 'The Jerusalem Talmud, ed. Heinrich W. Guggenheimer, CC-BY',
    licence_mishnah: 'Torat Emet 357, CC-BY-NC',
    licence_baal_haturim: 'Kitzur Baal HaTurim, On Your Way, Public Domain',
    daf_text_source: 'William Davidson Edition - Vocalized Aramaic; Shekalim: Guggenheimer; Kinnim and Middot: Torat Emet 357',
    built_at: new Date().toISOString().slice(0, 10),
    books: '4',
    fixture: 'genesis 1-3, exodus 1-2, psalms 1, ruth 1, temurah 4, baal haturim genesis 1:1-5',
  };
  return buildDatabase({ verses: tanach.verses, dapim, baal, english, meta, dbPath, log });
}
