import { dafFor } from '@parperaos/core';
import { loadBaalHaturim } from './baal';
import { buildDatabase, type BuildCounts } from './build';
import { DEFAULT_DB_PATH, FIXTURE_DB_PATH, FIXTURE_SQL_DIR } from './corpus';
import { FOOTNOTES_NOT_APPLIED } from './corrections';
import { loadAllDapim, type DafText } from './dapim';
import { loadEnglish } from './english';
import { exportSqlite } from './export';
import { buildFixture } from './fixture';
import { checkTorahGate, loadTanach } from './tanach';

export { buildFixture } from './fixture';
export { exportSqlite, loadSqlFiles, compareDatabases, tableChecksum } from './export';
export { addEnglish } from './englishSql';
export { buildDatabase } from './build';
export { loadTanach, checkTorahGate, parseVerse } from './tanach';
export { loadAllDapim } from './dapim';
export { loadEnglish, plainEnglish } from './english';
export { loadBaalHaturim, mentionsGematria } from './baal';
export { FOOTNOTE_CORRECTIONS, FOOTNOTES_NOT_APPLIED } from './corrections';

const CYCLE_START = Date.UTC(2020, 0, 5);
const CYCLE_DAYS = 2711;

export function cycleDafim(): { tractate: string; daf: number }[] {
  const out: { tractate: string; daf: number }[] = [];
  for (let i = 0; i < CYCLE_DAYS; i++) {
    const civil = new Date(CYCLE_START + i * 86400000).toISOString().slice(0, 10);
    const info = dafFor(civil);
    out.push({ tractate: info.tractate, daf: info.daf });
  }
  return out;
}

export function checkDafCoverage(dapim: DafText[]): string[] {
  const have = new Set<string>();
  for (const row of dapim) if (row.text.trim()) have.add(`${row.tractate} ${row.daf}`);
  const missing: string[] = [];
  for (const { tractate, daf } of cycleDafim()) {
    if (!have.has(`${tractate} ${daf}`)) missing.push(`${tractate} ${daf}`);
  }
  return missing;
}

function printTable(title: string, rows: [string, string | number][]): void {
  const width = Math.max(title.length, ...rows.map(([k]) => k.length)) + 2;
  console.log(`\n${title}`);
  for (const [k, v] of rows) console.log(`  ${k.padEnd(width)}${v}`);
}

export function runIngest(dbPath: string = DEFAULT_DB_PATH): BuildCounts {
  const started = Date.now();
  console.log('reading Tanach');
  const tanach = loadTanach();
  const gate = checkTorahGate(tanach.letterCounts);
  printTable('Torah letters (ksiv)', Object.entries(tanach.letterCounts));
  if (gate) {
    console.error(`\nGATE FAILED: ${gate}`);
    for (const key of Object.keys(FOOTNOTES_NOT_APPLIED)) console.error(`  not applied: ${key} (${FOOTNOTES_NOT_APPLIED[key]})`);
    throw new Error(`Torah letter gate failed: ${gate}`);
  }
  console.log('Torah letter gate: ok');

  if (tanach.skipped.length) {
    console.log(`skipped ${tanach.skipped.length} verses with no words:`);
    for (const s of tanach.skipped.slice(0, 20)) console.log(`  ${s.ref}: ${s.reason}`);
    if (tanach.skipped.length > 20) console.log(`  ... and ${tanach.skipped.length - 20} more`);
  } else {
    console.log('skipped verses: none');
  }
  console.log(`corrections applied: ${tanach.correctionsApplied.join(', ') || 'none'}`);
  for (const key of Object.keys(FOOTNOTES_NOT_APPLIED)) console.log(`footnote not applied: ${key} (${FOOTNOTES_NOT_APPLIED[key]})`);

  console.log('reading dapim');
  const dapim = loadAllDapim();
  const missingDapim = checkDafCoverage(dapim);
  if (missingDapim.length) {
    throw new Error(`dapim missing for ${missingDapim.length} dafim: ${missingDapim.slice(0, 20).join(', ')}`);
  }
  console.log(`dapim rows: ${dapim.length}; every daf in the cycle has a row`);

  console.log('reading Baal HaTurim');
  const baal = loadBaalHaturim();

  console.log('reading JPS 1917 English');
  const english = loadEnglish(tanach.verses);
  console.log(`english rows: ${english.length}`);

  const meta: Record<string, string> = {
    corpus: 'Miqra according to the Masorah; Bavli (William Davidson); Yerushalmi Shekalim (Guggenheimer); Mishnah Kinnim and Middot',
    licence: 'CC-BY-SA',
    licence_tanach: 'Miqra according to the Masorah, CC-BY-SA',
    licence_bavli: 'William Davidson Edition - Vocalized Aramaic, CC-BY-NC',
    licence_shekalim: 'The Jerusalem Talmud, ed. Heinrich W. Guggenheimer, CC-BY',
    licence_mishnah: 'Torat Emet 357, CC-BY-NC',
    licence_baal_haturim: 'Kitzur Baal HaTurim, On Your Way, Public Domain',
    daf_text_source: 'William Davidson Edition - Vocalized Aramaic; Shekalim: Guggenheimer; Kinnim and Middot: Torat Emet 357',
    built_at: new Date().toISOString().slice(0, 10),
    books: '39',
  };

  const counts = buildDatabase({
    verses: tanach.verses,
    dapim,
    baal: baal.rows,
    english,
    meta,
    dbPath,
    log: (line) => console.log(line),
  });

  printTable('counts', [
    ['verses', counts.verses],
    ['words', counts.words],
    ['entries', counts.entries],
    ['plain ksiv verse/1/2/3-word rows', counts.plainKsivEntries],
    ['distinct texts', counts.distinctTexts],
    ['texts table', counts.texts],
    ['method_values', counts.methodValues],
    ['value_stats', counts.valueStats],
    ['baal_haturim', counts.baalHaturim],
    ['dapim', counts.dapim],
    ['english', counts.english],
    ['seconds', Math.round((Date.now() - started) / 1000)],
  ]);
  return counts;
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (invokedDirectly) {
  const args = process.argv.slice(2);
  if (args[0] === '--fixture') {
    const path = args[1] ?? FIXTURE_DB_PATH;
    buildFixture(path, (line) => console.log(line));
    exportSqlite(path, args[2] ?? FIXTURE_SQL_DIR);
  } else {
    runIngest(args[0] ?? DEFAULT_DB_PATH);
  }
}
