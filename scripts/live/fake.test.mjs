import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { startFake } from './fake-server.mjs';
import { runChecks } from './check.mjs';

const KEY = 'TestKey_123';
const here = dirname(fileURLToPath(import.meta.url));

function findOpenssl() {
  if (spawnSync('openssl', ['version'], { stdio: 'ignore' }).status === 0) return 'openssl';
  for (const dir of ['/run/current-system/sw/bin', '/usr/bin', '/usr/local/bin']) {
    const p = join(dir, 'openssl');
    if (existsSync(p)) return p;
  }
  try {
    for (const entry of readdirSync('/nix/store')) {
      if (!/-openssl(?:-|$)/.test(entry)) continue;
      const p = join('/nix/store', entry, 'bin', 'openssl');
      if (existsSync(p)) return p;
    }
  } catch { /* no nix store */ }
  return null;
}

let tlsDir;
let tls;
before(() => {
  const openssl = findOpenssl();
  if (!openssl) return;
  tlsDir = mkdtempSync(join(tmpdir(), 'live-tls-'));
  const keyPath = join(tlsDir, 'key.pem');
  const certPath = join(tlsDir, 'cert.pem');
  execFileSync(openssl, [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', keyPath, '-out', certPath, '-days', '2',
    '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
  ], { stdio: 'ignore' });
  tls = { key: readFileSync(keyPath), cert: readFileSync(certPath), certPath };
});
after(() => {
  if (tlsDir) rmSync(tlsDir, { recursive: true, force: true });
});

function runCli(fake, env) {
  const child = spawn(process.execPath, [join(here, 'check.mjs'), '--api', fake.apiUrl, '--mcp', fake.mcpUrl, '--key', KEY], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env,
  });
  let out = '';
  let err = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { err += c; });
  return new Promise((resolve) => {
    child.on('close', (code) => resolve({ code, out: out + err }));
  });
}

async function check(lies) {
  const fake = await startFake({ lies: lies ?? {}, key: KEY });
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
  const time = results.find((r) => r.name.startsWith('time: 30 lookups stay under'));
  assert.ok(time?.ok, describe(results));
  assert.match(time.name, /median \d+\.\d ms, worst \d+\.\d ms \(30 lookups\)/);
});

test('a wrong value is caught', async () => {
  const results = await check({ wrongValue: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('spec:')), describe(results));
});

test('a wrong difference on a near match is caught', async () => {
  const results = await check({ wrongDifference: true });
  assert.ok(failed(results).some((r) => r.name === 'contract: near matches are exact first and state their difference'), describe(results));
});

test("a week's parsha that is not named is caught", async () => {
  const results = await check({ weekUnsaid: true });
  assert.ok(failed(results).some((r) => r.name === "contract: this week's parsha is named in the answer"), describe(results));
});

test('a missing factor is caught', async () => {
  const results = await check({ factorMissing: true });
  assert.ok(failed(results).some((r) => r.name === 'contract: a number comes with its year and factors'), describe(results));
});

test('an offset that is ignored is caught', async () => {
  const results = await check({ offsetIgnored: true });
  assert.ok(failed(results).some((r) => r.name === 'contract: offset gives the next page of a lookup'), describe(results));
});

test('missing English is caught across the endpoints and the MCP tools', async () => {
  const results = await check({ noEnglish: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('english: /v1/verse')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('english: lookup')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('english: name-pasuk')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('english: daf bridges')), describe(results));
  assert.ok(fails.some((r) => r.name === 'mcp: tools that return English say so in their description'), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('mcp: rendered text shows the JPS 1917 English')), describe(results));
});

test('a wrong English text is caught', async () => {
  const results = await check({ wrongEnglish: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('english: /v1/verse') && /expected/.test(r.came ?? '')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('english: lookup') && /Genesis 1:1/.test(r.came ?? '')), describe(results));
  assert.ok(fails.some((r) => r.name === 'mcp: rendered text shows the JPS 1917 English of Genesis 1:1 beside the Hebrew'), describe(results));
});

test('an ignored english=false is caught on the API and the MCP tools', async () => {
  const results = await check({ ignoreEnglishFlag: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('english: english=false')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('mcp: english=false')), describe(results));
});

test('a wrong passage total is caught', async () => {
  const results = await check({ wrongTotal: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('passage: a range')), describe(results));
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

test('lookup with method=atbash is checked and accepts a null rarity', async () => {
  const results = await check();
  const atbash = results.find((r) => r.name.startsWith('spec: lookup with method=atbash'));
  assert.ok(atbash?.ok, describe(results));
});

test('a server that drops the assumed spelling is caught on the API and the MCP text', async () => {
  const results = await check({ noAssumed: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('english names: lookup reads Moshe')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('english names: every endpoint that takes a name')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('mcp: gematria_lookup reads Moshe')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('mcp: name_pasuk reads Sarah')), describe(results));
  assert.ok(fails.some((r) => r.name.startsWith('mcp: tools that take a name say English')), describe(results));
});

test('a null rarity on a standard lookup is caught', async () => {
  const results = await check({ rarityNullOnStandard: true });
  const fails = failed(results);
  assert.ok(fails.some((r) => r.name.startsWith('contract: /v1/lookup shape')), describe(results));
});

test('https: the checker speaks https and verifies the certificate', async (t) => {
  if (!tls) return t.skip('openssl is not available');
  const fake = await startFake({ tls, key: KEY });
  try {
    const trusted = await runCli(fake, { ...process.env, NODE_EXTRA_CA_CERTS: tls.certPath });
    assert.equal(trusted.code, 0, trusted.out.slice(-2000));
    assert.match(trusted.out, /median \d+\.\d ms, worst \d+\.\d ms \(30 lookups\)/);
    const env = { ...process.env };
    delete env.NODE_EXTRA_CA_CERTS;
    const untrusted = await runCli(fake, env);
    assert.notEqual(untrusted.code, 0, untrusted.out.slice(-2000));
  } finally {
    await fake.close();
  }
});


test('the CLI refuses to run without a key, by --key or CLASS_KEY', async () => {
  const env = { ...process.env };
  delete env.CLASS_KEY;
  const child = spawn(process.execPath, [join(here, 'check.mjs')], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env,
  });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  const code = await new Promise((resolve) => child.on('close', resolve));
  assert.equal(code, 1, out.slice(-2000));
  assert.match(out, /--key or set CLASS_KEY/);
});

test('the CLI reads the key from CLASS_KEY when --key is not given', async () => {
  const fake = await startFake({ key: KEY });
  try {
    const child = spawn(process.execPath, [join(here, 'check.mjs'), '--api', fake.apiUrl, '--mcp', fake.mcpUrl], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CLASS_KEY: KEY },
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { out += c; });
    const code = await new Promise((resolve) => child.on('close', resolve));
    assert.equal(code, 0, out.slice(-2000));
  } finally {
    await fake.close();
  }
});

test('the CLI prints one line per check and exits 1 on a failure', async () => {
  const fake = await startFake({ lies: { wrongValue: true }, key: KEY });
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
