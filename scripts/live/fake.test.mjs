import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { startFake } from './fake-server.mjs';
import { runChecks } from './check.mjs';

const KEY = 'MCON_368';
const here = dirname(fileURLToPath(import.meta.url));

async function check(lies) {
  const fake = await startFake({ lies: lies ?? {} });
  try {
    return await runChecks({ api: fake.apiUrl, mcp: fake.mcpUrl, key: KEY });
  } finally {
    await fake.close();
  }
}

function failed(results) {
  return results.filter((r) => !r.ok);
}

function describe(results) {
  return failed(results).slice(0, 8).map((r) => `${r.name} | sent: ${r.sent} | expected: ${r.expected} | came: ${r.came}`).join('\n');
}

test('a server that keeps every check passes', async () => {
  const results = await check();
  assert.equal(failed(results).length, 0, describe(results));
});

test('a wrong value is caught', async () => {
  const results = await check({ wrongValue: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('spec:')), describe(results));
});

test('a route answering 200 without a key is caught', async () => {
  const results = await check({ authBypass: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('auth api:')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('auth mcp:')), describe(results));
});

test('a leaked stack trace is caught', async () => {
  const results = await check({ leakStack: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => /5xx|stack trace/i.test(r.came ?? '')), describe(results));
});

test('a wrong daf is caught', async () => {
  const results = await check({ dafWrong: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.includes('2026-12-24') || r.name.includes('cycle arithmetic')), describe(results));
});

test('an empty error hint is caught', async () => {
  const results = await check({ emptyHint: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('hostile api:')), describe(results));
});

test('the CLI prints one line per check and exits 1 on a failure', async () => {
  const fake = await startFake({ lies: { wrongValue: true } });
  try {
    const child = spawn(process.execPath, [join(here, 'check.mjs'), '--api', fake.apiUrl, '--mcp', fake.mcpUrl, '--key', KEY], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    const code = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(code, 1, out.slice(-2000));
    assert.match(out, /^FAIL spec:/m);
    assert.match(out, /sent: .*expected: .*came: /);
  } finally {
    await fake.close();
  }
});
