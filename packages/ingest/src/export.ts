import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { DEFAULT_DB_PATH, DEFAULT_SQL_DIR } from './corpus';

export const MAX_STATEMENT_BYTES = 90 * 1024;
export const MAX_FILE_BYTES = 40_000_000;
const STATEMENT_BUDGET = MAX_STATEMENT_BYTES - 2048;
const FILE_BUDGET = 38_000_000;
const CHUNK_BUDGET = STATEMENT_BUDGET - 2048;

export interface ExportResult {
  files: string[];
  statements: number;
  bytes: number;
}

export type InsertVerb = 'INSERT' | 'INSERT OR REPLACE';

const TABLE_ORDER = [
  'verses',
  'entries',
  'texts',
  'method_values',
  'value_stats',
  'book_letters',
  'baal_haturim',
  'dapim',
  'meta',
];

export function quote(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'bigint') return String(value);
  if (value instanceof Uint8Array) return `X'${Buffer.from(value).toString('hex')}'`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

function schemaStatements(db: Database.Database): string[] {
  const rows = db
    .prepare(
      `SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, rowid`,
    )
    .all() as { sql: string }[];
  return rows.map((r) => `${r.sql.trim()};`);
}

function tableNames(db: Database.Database): string[] {
  const rows = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as { name: string }[];
  const names = rows.map((r) => r.name);
  const ordered = TABLE_ORDER.filter((t) => names.includes(t));
  for (const name of names) if (!ordered.includes(name)) ordered.push(name);
  return ordered;
}

function quoteSize(value: string): number {
  return Buffer.byteLength(quote(value));
}

/** Splits text into chunks whose quoted form stays inside the chunk budget, never inside a character. */
function chunks(text: string): string[] {
  const out: string[] = [];
  let current = '';
  let size = 2;
  for (const ch of text) {
    const added = quoteSize(ch) - 2;
    if (current && size + added > CHUNK_BUDGET) {
      out.push(current);
      current = '';
      size = 2;
    }
    current += ch;
    size += added;
  }
  if (current) out.push(current);
  return out;
}

/** One row as INSERT statement(s); oversized values are appended in chunks. */
function rowStatements(
  table: string,
  columns: string[],
  pk: string[],
  row: unknown[],
  verb: InsertVerb = 'INSERT',
): string[] {
  const prefix = `${verb} INTO ${table} (${columns.join(', ')}) VALUES `;
  const quoted = row.map(quote);
  const oneLine = prefix + `(${quoted.join(',')});`;
  if (Buffer.byteLength(oneLine) <= STATEMENT_BUDGET) return [oneLine];

  const where = pk.map((c) => `${c} = ${quote(row[columns.indexOf(c)])}`).join(' AND ');
  if (!where) throw new Error(`Row in ${table} is too large to insert without a primary key`);
  const inline = [...quoted];
  const blanked: number[] = [];
  const ordered = quoted
    .map((q, i) => ({ i, size: Buffer.byteLength(q) }))
    .filter(({ i }) => !pk.includes(columns[i]))
    .sort((a, b) => b.size - a.size);
  let insertSize = Buffer.byteLength(oneLine);
  for (const { i, size } of ordered) {
    if (insertSize <= STATEMENT_BUDGET) break;
    inline[i] = "''";
    blanked.push(i);
    insertSize -= size - 2;
  }
  const insert = prefix + `(${inline.join(',')});`;
  if (Buffer.byteLength(insert) > STATEMENT_BUDGET) {
    throw new Error(`Row in ${table} has no short columns to keep its INSERT under ${STATEMENT_BUDGET} bytes`);
  }
  const extra: string[] = [];
  for (const i of blanked) {
    const text = String(row[i]);
    for (const chunk of chunks(text)) {
      extra.push(`UPDATE ${table} SET ${columns[i]} = ${columns[i]} || ${quote(chunk)} WHERE ${where};`);
    }
  }
  return [insert, ...extra];
}

/** One table's INSERT statements, batched under the statement budget; long rows are chunked. */
export function tableInsertStatements(db: Database.Database, table: string, verb: InsertVerb = 'INSERT'): string[] {
  const info = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; pk: number }[];
  const columns = info.map((c) => c.name);
  if (columns.length === 0) throw new Error(`Table ${table} does not exist`);
  const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  const prefix = `${verb} INTO ${table} (${columns.join(', ')}) VALUES `;
  const order = pk.length ? ` ORDER BY ${pk.join(', ')}` : '';
  const stmt = db.prepare(`SELECT ${columns.join(', ')} FROM ${table}${order}`);
  stmt.raw(true);
  const statements: string[] = [];
  let values: string[] = [];
  let bytes = 0;
  const flush = () => {
    if (values.length === 0) return;
    statements.push(prefix + values.join(',') + ';');
    values = [];
    bytes = 0;
  };
  for (const row of stmt.iterate() as Iterable<unknown[]>) {
    const encoded = `(${row.map(quote).join(',')})`;
    const size = Buffer.byteLength(encoded);
    if (size + Buffer.byteLength(prefix) > STATEMENT_BUDGET) {
      flush();
      statements.push(...rowStatements(table, columns, pk, row, verb));
      continue;
    }
    if (values.length > 0 && bytes + size + 1 > STATEMENT_BUDGET) flush();
    values.push(encoded);
    bytes += size + 1;
  }
  flush();
  return statements;
}

export function writeSqlFiles(statements: string[], outDir: string): { files: string[]; bytes: number } {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const files: string[] = [];
  let fileIndex = 0;
  let current: string[] = [];
  let currentBytes = 0;
  const writeFile = () => {
    if (current.length === 0) return;
    const name = `${String(fileIndex).padStart(3, '0')}.sql`;
    writeFileSync(join(outDir, name), current.join('\n') + '\n');
    files.push(name);
    fileIndex++;
    current = [];
    currentBytes = 0;
  };
  for (const statement of statements) {
    const size = Buffer.byteLength(statement) + 1;
    if (size > MAX_STATEMENT_BYTES) throw new Error(`Statement exceeds ${MAX_STATEMENT_BYTES} bytes: ${statement.slice(0, 80)}`);
    if (current.length > 0 && currentBytes + size > FILE_BUDGET) writeFile();
    current.push(statement);
    currentBytes += size;
  }
  writeFile();
  const bytes = files.reduce((n, f) => n + readFileSyncSafe(join(outDir, f)).length, 0);
  return { files, bytes };
}

export function exportSqlite(dbPath: string, outDir: string): ExportResult {
  const db = new Database(dbPath, { readonly: true });
  const statements: string[] = schemaStatements(db);
  for (const table of tableNames(db)) statements.push(...tableInsertStatements(db, table));
  db.close();
  const { files, bytes } = writeSqlFiles(statements, outDir);
  return { files, statements: statements.length, bytes };
}

function readFileSyncSafe(path: string): Buffer {
  return readFileSync(path);
}

export function tableChecksum(db: Database.Database, table: string): { rows: number; checksum: string } {
  const info = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; pk: number }[];
  const columns = info.map((c) => c.name);
  const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
  const order = pk.length ? pk : columns;
  const stmt = db.prepare(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY ${order.join(', ')}`);
  stmt.raw(true);
  let rows = 0;
  let hash = 0x811c9dc5;
  for (const row of stmt.iterate() as Iterable<unknown[]>) {
    rows++;
    const s = JSON.stringify(row);
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return { rows, checksum: hash.toString(16).padStart(8, '0') };
}

export function loadSqlFiles(dbPath: string, sqlDir: string): string[] {
  const db = new Database(dbPath);
  db.pragma('journal_mode = OFF');
  const files = readdirSync(sqlDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) db.exec(readFileSyncSafe(join(sqlDir, file)).toString('utf8'));
  db.close();
  return files;
}

export function compareDatabases(sourcePath: string, loadedPath: string): string[] {
  const source = new Database(sourcePath, { readonly: true });
  const loaded = new Database(loadedPath, { readonly: true });
  const problems: string[] = [];
  for (const table of tableNames(source)) {
    const a = tableChecksum(source, table);
    const b = tableChecksum(loaded, table);
    if (a.rows !== b.rows) problems.push(`${table}: row count ${a.rows} != ${b.rows}`);
    if (a.checksum !== b.checksum) problems.push(`${table}: checksum ${a.checksum} != ${b.checksum}`);
  }
  source.close();
  loaded.close();
  return problems;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const args = process.argv.slice(2);
  const dbPath = args[0] ?? DEFAULT_DB_PATH;
  const outDir = args[1] ?? DEFAULT_SQL_DIR;
  const result = exportSqlite(dbPath, outDir);
  console.log(`exported ${result.statements} statements to ${result.files.length} files, ${(result.bytes / 1024 / 1024).toFixed(1)} MB in ${outDir}`);
  const checkPath = `/tmp/parperaos-export-check.sqlite`;
  rmSync(checkPath, { force: true });
  loadSqlFiles(checkPath, outDir);
  const problems = compareDatabases(dbPath, checkPath);
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log('reload check: row counts and checksums match');
}
