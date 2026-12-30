import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CORPUS_ROOT = process.env.PARPERAOS_CORPUS ?? '/home/shaul/ink-land/girsa/corpus';
export const WORKS_ROOT = `${CORPUS_ROOT}/works`;
export const SCHEMAS_ROOT = `${CORPUS_ROOT}/sefaria/schemas`;

const PACKAGE_DIR = fileURLToPath(new URL('../', import.meta.url));
/** Repo data directory: <repo>/data/. */
export const DATA_DIR = fileURLToPath(new URL('../../../data/', import.meta.url));
export const DEFAULT_DB_PATH = `${DATA_DIR}parperaos.sqlite`;
export const DEFAULT_SQL_DIR = `${DATA_DIR}sql/`;
export const ENGLISH_SQL_DIR = `${DATA_DIR}sql-english/`;
export const FIXTURE_DIR = `${PACKAGE_DIR}fixtures/`;
export const FIXTURE_DB_PATH = `${FIXTURE_DIR}fixture.sqlite`;
export const FIXTURE_SQL_DIR = `${FIXTURE_DIR}sql/`;

export interface Segment {
  id: string;
  text: string;
}

export function readSegments(path: string): Segment[] {
  const out: Segment[] = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const parsed = JSON.parse(line) as { id?: unknown; text?: unknown };
    if (typeof parsed.id !== 'string' || typeof parsed.text !== 'string') {
      throw new Error(`Bad segment line in ${path}: ${line.slice(0, 120)}`);
    }
    out.push({ id: parsed.id, text: parsed.text });
  }
  return out;
}

export function hasWork(slug: string): boolean {
  return existsSync(`${WORKS_ROOT}/${slug}/segments.jsonl`);
}
