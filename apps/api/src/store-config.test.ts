import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { storeFromEnv } from './store-config';

describe('storeFromEnv', () => {
  it('opens the sqlite file when STORE is missing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'parperaos-api-'));
    const file = join(dir, 'db.sqlite');
    try {
      const store = storeFromEnv({ PARPERAOS_DB: file });
      expect(typeof store.lookup).toBe('function');
      expect(existsSync(file)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('opens sqlite when STORE=sqlite', () => {
    const store = storeFromEnv({ STORE: 'sqlite', PARPERAOS_DB: ':memory:' });
    expect(typeof store.meta).toBe('function');
  });

  it('builds a libsql store when STORE=libsql', () => {
    const store = storeFromEnv({ STORE: 'libsql', PARPERAOS_DB: 'file::memory:' });
    expect(typeof store.lookup).toBe('function');
  });

  it('says what is wrong when the database is not configured', () => {
    expect(() => storeFromEnv({})).toThrow(/PARPERAOS_DB/);
    expect(() => storeFromEnv({ PARPERAOS_DB: '' })).toThrow(/PARPERAOS_DB/);
  });

  it('refuses an unknown store kind', () => {
    expect(() => storeFromEnv({ STORE: 'postgres', PARPERAOS_DB: ':memory:' })).toThrow(/sqlite or libsql/);
  });
});
