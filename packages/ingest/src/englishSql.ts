import { statSync } from 'node:fs';
import Database from 'better-sqlite3';
import { ENGLISH_TABLE_SQL } from '@parperaos/core';
import { DEFAULT_DB_PATH, ENGLISH_SQL_DIR } from './corpus';
import { loadEnglish } from './english';
import { tableInsertStatements, writeSqlFiles, type InsertVerb } from './export';

export interface EnglishExportResult {
  rows: number;
  files: string[];
  bytes: number;
}

const REPLACE: InsertVerb = 'INSERT OR REPLACE';

/** Adds the english table to an existing database and writes it alone as re-runnable SQL files. */
export function addEnglish(dbPath: string, outDir: string = ENGLISH_SQL_DIR): EnglishExportResult {
  const before = statSync(dbPath).size;
  const db = new Database(dbPath);
  db.pragma('journal_mode = OFF');
  const refs = db.prepare('SELECT book, chapter, verse FROM verses ORDER BY id').all() as {
    book: string;
    chapter: number;
    verse: number;
  }[];
  const rows = loadEnglish(refs);
  db.exec(`${ENGLISH_TABLE_SQL};`);
  const insert = db.prepare(`INSERT INTO english (book, chapter, verse, text) VALUES (@book, @chapter, @verse, @text)`);
  const write = db.transaction(() => {
    db.prepare('DELETE FROM english').run();
    for (const row of rows) insert.run(row);
  });
  write();
  const createSql = `${ENGLISH_TABLE_SQL.replace(/\s+/g, ' ')};`;
  const statements = [createSql, ...tableInsertStatements(db, 'english', REPLACE)];
  const { files, bytes } = writeSqlFiles(statements, outDir);
  db.close();
  const after = statSync(dbPath).size;
  console.log(`english: ${rows.length} rows, ${files.length} sql file(s), ${(bytes / 1024 / 1024).toFixed(1)} MB in ${outDir}`);
  console.log(`database: ${dbPath} ${before} -> ${after} bytes`);
  return { rows: rows.length, files, bytes };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = process.argv.slice(2);
  addEnglish(args[0] ?? DEFAULT_DB_PATH, args[1] ?? ENGLISH_SQL_DIR);
}
