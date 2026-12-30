import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { METHODS } from '@parperaos/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createMcpApp } from './app.js';
import { UNAVAILABLE_MESSAGE } from './api.js';
import type { HttpFetch } from './api.js';
import {
  API_BASE,
  BEARER,
  FIXTURES,
  TOOL_CALLS,
  makeFakeFetch,
  type CapturedCall,
} from './fixtures.js';

const CONTRACT_PARAMS: Record<string, string[]> = {
  '/v1/lookup': ['q', 'book', 'section', 'parsha', 'words', 'method', 'limit'],
  '/v1/breakdown': ['q'],
  '/v1/check': ['claim'],
  '/v1/solve': ['equation', 'limit'],
  '/v1/connect': ['names'],
  '/v1/combine': ['names', 'parsha', 'book', 'chapter', 'limit', 'use_all'],
  '/v1/name-pasuk': ['name'],
  '/v1/simcha': ['names', 'date', 'parsha', 'occasion', 'age', 'il'],
  '/v1/acrostic': ['letters', 'end'],
  '/v1/phrase': ['q', 'limit', 'offset'],
  '/v1/skips': ['word', 'book', 'max_skip'],
  '/v1/verse': ['ref'],
  '/v1/daf': ['q', 'ref', 'date', 'tz', 'il'],
  '/v1/today': ['q', 'date', 'tz', 'il'],
  '/v1/baal-haturim': ['ref', 'q'],
};

const calls: CapturedCall[] = [];
const fakeFetch = makeFakeFetch(calls);

const errorFetch: HttpFetch = async (url, init) => {
  const parsed = new URL(url);
  const q = parsed.searchParams.get('q');
  if (q === 'bad') {
    return new Response(
      JSON.stringify({
        error: { code: 'not_hebrew', message: 'This is not Hebrew.', hint: 'Send the name in Hebrew letters, for example משה for Moshe' },
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }
  if (q === 'missing') {
    return new Response(
      JSON.stringify({ error: { code: 'not_found', message: 'No such verse.', hint: 'Check the reference.' } }),
      { status: 404, headers: { 'Content-Type': 'application/json' } },
    );
  }
  if (q === 'banana') {
    return new Response(JSON.stringify({ error: { code: 'weird', message: 'secret detail', hint: 'secret' } }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (q === 'boom') {
    return new Response(JSON.stringify({ error: { code: 'internal', message: 'secret detail', hint: 'secret' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (q === 'offline') {
    throw new TypeError('fetch failed');
  }
  if (q === 'no-rarity') {
    const body = { ...(FIXTURES['/v1/lookup'] as Record<string, unknown>), rarity: null };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (q === 'Moshe') {
    const body = {
      ...(FIXTURES['/v1/lookup'] as Record<string, unknown>),
      query: 'Moshe',
      assumed: [
        { typed: 'Moshe', used: 'משה', value: 345, from: 'name_list', others: [{ hebrew: 'מושה', value: 40 + 6 + 300 + 5 }] },
      ],
    };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (q === 'משה + אב') {
    const expression = { text: q, terms: [{ text: 'משה', value: 345 }, { text: 'אב', value: 3 }], result: 348 };
    const body = { ...(FIXTURES['/v1/lookup'] as Record<string, unknown>), query: q, kind: 'number', text: null, value: 348, expression };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return fakeFetch(url, init);
};

let server: ReturnType<typeof serve>;
let url: string;
let client: Client;
let transport: StreamableHTTPClientTransport;

beforeAll(async () => {
  const app = createMcpApp({ apiBaseUrl: API_BASE, apiKey: BEARER, fetcher: errorFetch });
  server = serve({ fetch: (request) => app.fetch(request), port: 0, hostname: '127.0.0.1' });
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  url = `http://127.0.0.1:${address.port}/mcp`;
  transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: `Bearer ${BEARER}` } },
  });
  client = new Client({ name: 'mcp-test-client', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);
});

afterAll(async () => {
  await client.close();
  server.close();
  await once(server, 'close');
});

describe('tools/list', () => {
  it('lists every tool with a title, description, described fields and read-only annotations', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(
      [
        'check_gematria_claim',
        'combine_names',
        'connect_names',
        'explore_verse',
        'find_acrostic',
        'find_letter_skips',
        'find_phrase',
        'gematria_breakdown',
        'gematria_lookup',
        'gematria_today',
        'match_daf_yomi',
        'name_pasuk',
        'search_baal_haturim',
        'simcha_vort',
        'solve_gematria_equation',
      ].sort(),
    );
    for (const tool of tools) {
      expect(tool.title, tool.name).toBeTruthy();
      expect(tool.description, tool.name).toBeTruthy();
      const words = (tool.description ?? '').trim().split(/\s+/).filter(Boolean);
      expect(words.length, tool.name).toBeLessThanOrEqual(125);
      expect(tool.annotations, tool.name).toEqual({
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      });
      const properties = (tool.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
      expect(Object.keys(properties).length, tool.name).toBeGreaterThan(0);
      for (const [field, schema] of Object.entries(properties)) {
        expect(schema.description, `${tool.name}.${field}`).toBeTruthy();
        expect(schema.description, `${tool.name}.${field} example`).toMatch(/e\.g\./);
      }
      expect(tool.outputSchema, tool.name).toBeTruthy();
    }
  });

  it('each description points at another tool by name', async () => {
    const { tools } = await client.listTools();
    const all = new Set(tools.map((t) => t.name));
    for (const tool of tools) {
      const mentioned = [...all].filter((name) => name !== tool.name && (tool.description ?? '').includes(name));
      expect(mentioned.length, tool.name).toBeGreaterThan(0);
    }
  });

  it('book and parsha fields say they take English names, spellings, slugs and Hebrew, with an example', async () => {
    const { tools } = await client.listTools();
    const fields: [string, string][] = [
      ['gematria_lookup', 'book'],
      ['gematria_lookup', 'parsha'],
      ['simcha_vort', 'parsha'],
      ['find_letter_skips', 'book'],
      ['combine_names', 'book'],
      ['combine_names', 'parsha'],
    ];
    for (const [toolName, field] of fields) {
      const tool = tools.find((t) => t.name === toolName);
      const properties = (tool?.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
      const description = properties[field]?.description ?? '';
      expect(description, `${toolName}.${field}`).toMatch(/English/);
      expect(description, `${toolName}.${field}`).toMatch(/slug/);
      expect(description, `${toolName}.${field}`).toMatch(/Hebrew/);
      expect(description, `${toolName}.${field}`).toMatch(/e\.g\./);
    }
  });

  it('every name or word field accepts English and says the assumed spelling must be told, while equation and word stay Hebrew only', async () => {
    const { tools } = await client.listTools();
    const englishFields = ['q', 'name', 'names', 'claim', 'letters'];
    const hebrewOnlyFields = ['equation', 'word'];
    let englishSeen = 0;
    let hebrewSeen = 0;
    for (const tool of tools) {
      const properties = (tool.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
      for (const field of englishFields) {
        const description = properties[field]?.description;
        if (!description) continue;
        if (tool.name === 'search_baal_haturim' && field === 'q') continue;
        englishSeen += 1;
        expect(description, `${tool.name}.${field}`).toMatch(/English spelling is accepted/);
        expect(description, `${tool.name}.${field}`).toMatch(/assumed/);
        expect(description, `${tool.name}.${field}`).toContain('Moshe → משה');
        expect(description, `${tool.name}.${field}`).not.toContain('Hebrew letters only');
      }
      for (const field of hebrewOnlyFields) {
        const description = properties[field]?.description;
        if (!description) continue;
        hebrewSeen += 1;
        expect(description, `${tool.name}.${field}`).toContain('Hebrew letters only');
        expect(description, `${tool.name}.${field}`).toContain('Moshe → משה');
      }
    }
    expect(englishSeen).toBe(11);
    expect(hebrewSeen).toBe(2);
    const baal = tools.find((t) => t.name === 'search_baal_haturim');
    const baalQ = (baal?.inputSchema.properties as Record<string, { description?: string }> | undefined)?.q?.description ?? '';
    expect(baalQ).toContain('Hebrew letters only');
  });

  it('every tool that takes a name or word says English spelling is accepted and the assumed spelling must be told to the user', async () => {
    const { tools } = await client.listTools();
    const acceptsEnglish = [
      'gematria_lookup',
      'gematria_breakdown',
      'check_gematria_claim',
      'connect_names',
      'combine_names',
      'name_pasuk',
      'simcha_vort',
      'find_acrostic',
      'find_phrase',
      'match_daf_yomi',
      'gematria_today',
    ];
    for (const toolName of acceptsEnglish) {
      const tool = tools.find((t) => t.name === toolName);
      const description = tool?.description ?? '';
      expect(description, toolName).toMatch(/English spelling is accepted/);
      expect(description, toolName).toMatch(/tell the user which spelling was assumed/);
    }
    for (const toolName of ['solve_gematria_equation', 'find_letter_skips', 'search_baal_haturim']) {
      const tool = tools.find((t) => t.name === toolName);
      expect(tool?.description ?? '', toolName).not.toMatch(/English spelling is accepted/);
    }
  });

  it('gematria_lookup takes the core method ids as an enum and says to leave method out unless asked', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'gematria_lookup');
    const method = (tool?.inputSchema.properties as Record<string, { enum?: string[]; description?: string }>).method;
    expect(method.enum).toEqual(Object.keys(METHODS));
    expect(method.description).toMatch(/Leave out unless the user names a method/);
    for (const id of ['gadol', 'katan', 'kolel', 'milui', 'atbash']) {
      expect(method.description, id).toContain(id);
    }
  });

  it('every tool that returns English says so in its description', async () => {
    const { tools } = await client.listTools();
    const withEnglish = [
      'gematria_lookup',
      'solve_gematria_equation',
      'connect_names',
      'combine_names',
      'name_pasuk',
      'simcha_vort',
      'find_acrostic',
      'find_phrase',
      'explore_verse',
      'match_daf_yomi',
      'gematria_today',
      'search_baal_haturim',
    ];
    for (const toolName of withEnglish) {
      const tool = tools.find((t) => t.name === toolName);
      expect(tool?.description, toolName).toMatch(/English/);
      expect(tool?.description, toolName).toContain('JPS 1917');
    }
  });

  it('every English-returning tool takes an optional english flag and forwards false', async () => {
    const { tools } = await client.listTools();
    const flagged = tools.filter((t) => 'english' in (t.inputSchema.properties ?? {}));
    expect(flagged.map((t) => t.name).sort()).toEqual([
      'combine_names',
      'connect_names',
      'explore_verse',
      'find_acrostic',
      'find_phrase',
      'gematria_lookup',
      'gematria_today',
      'match_daf_yomi',
      'name_pasuk',
      'search_baal_haturim',
      'simcha_vort',
      'solve_gematria_equation',
    ]);
    for (const tool of flagged) {
      expect(tool.inputSchema.required ?? [], tool.name).not.toContain('english');
      expect(tool.description, tool.name).toContain('english=false');
      const call = TOOL_CALLS.find((c) => c.name === tool.name);
      calls.length = 0;
      await client.callTool({ name: tool.name, arguments: { ...call!.args, english: false } });
      expect(calls[0].url.searchParams.get('english'), tool.name).toBe('false');
    }
  });

  it('gematria_lookup says how the matches are ordered', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'gematria_lookup');
    const description = tool?.description ?? '';
    expect(description).toMatch(/whole pesukim first/);
    expect(description).toMatch(/trop reads as one unit/);
    expect(description).toMatch(/more frequent phrases earlier/);
    expect(description).toMatch(/each phrase once with its count/);
  });

  it('gematria_lookup and match_daf_yomi say a number must be digits, not Hebrew numerals', async () => {
    const { tools } = await client.listTools();
    for (const toolName of ['gematria_lookup', 'match_daf_yomi']) {
      const tool = tools.find((t) => t.name === toolName);
      const properties = (tool?.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
      expect(properties.q?.description, toolName).toMatch(/digits/);
      expect(properties.q?.description, toolName).toContain('Hebrew numerals are read as a word');
    }
  });

  it('simcha_vort sends only a lone name\'s pasuk to name_pasuk', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'simcha_vort');
    const description = tool?.description ?? '';
    expect(description).toContain('For only the pasuk of a name use name_pasuk');
    expect(description).not.toMatch(/For one name only/);
  });

  it('find_letter_skips does not describe the book field as English only', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'find_letter_skips');
    const properties = (tool?.inputSchema.properties ?? {}) as Record<string, { description?: string }>;
    expect(tool?.description ?? '').not.toContain('the English book name');
    expect(properties.book?.description ?? '').toMatch(/Hebrew/);
    expect(properties.book?.description ?? '').toMatch(/spelling/);
  });

  it('accepts an age up to 130 for a simcha', async () => {
    const tool = (await client.listTools()).tools.find((t) => t.name === 'simcha_vort');
    const age = (tool?.inputSchema.properties as Record<string, { maximum?: number }>).age;
    expect(age.maximum).toBe(130);
    const result = await client.callTool({ name: 'simcha_vort', arguments: { names: 'חיים, שרה', age: 130 } });
    expect(result.isError).toBeFalsy();
  });
});

describe('tools/call', () => {
  it('calls every tool once and returns the api json as structuredContent plus readable text', async () => {
    calls.length = 0;
    for (const call of TOOL_CALLS) {
      const result = await client.callTool({ name: call.name, arguments: call.args });
      expect(result.isError, call.name).toBeFalsy();
      expect(result.structuredContent, call.name).toEqual(FIXTURES[call.path]);
      const content = result.content as { type: string; text: string }[];
      expect(content[0].type).toBe('text');
      expect(content[0].text.length, call.name).toBeGreaterThan(10);
    }
    expect(calls.length).toBe(TOOL_CALLS.length);
  });

  it('calls only parameters the rest contract names, on the right path', async () => {
    calls.length = 0;
    for (const call of TOOL_CALLS) {
      await client.callTool({ name: call.name, arguments: call.args });
    }
    expect(calls.length).toBe(TOOL_CALLS.length);
    for (let i = 0; i < TOOL_CALLS.length; i++) {
      const call = TOOL_CALLS[i];
      const captured = calls[i];
      expect(captured.url.pathname).toBe(call.path);
      expect(captured.url.origin).toBe(API_BASE);
      const allowed = CONTRACT_PARAMS[call.path];
      expect(allowed, call.path).toBeTruthy();
      for (const key of captured.url.searchParams.keys()) {
        expect(allowed, `${call.path}?${key}`).toContain(key);
      }
      const expectedKeys = Object.keys(call.args).filter((key) => !(key === 'method' && call.path !== '/v1/lookup'));
      for (const key of expectedKeys) {
        expect([...captured.url.searchParams.keys()], `${call.name}.${key}`).toContain(key);
      }
      const headers = captured.init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe(`Bearer ${BEARER}`);
      expect(captured.url.toString()).not.toContain(BEARER);
    }
  });

  it('renders hebrew text, value, source, rarity and notes in text content', async () => {
    const lookup = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'משה' } });
    const text = (lookup.content as { text: string }[])[0].text;
    expect(text).toContain('משה');
    expect(text).toContain('345');
    expect(text).toContain('Genesis 17:1');
    expect(text).toContain('אל שדי');
    expect(text).toContain('Rarity: common');
    expect(text).toContain('Note: Standard gematria.');

    const today = await client.callTool({ name: 'gematria_today', arguments: {} });
    const todayText = (today.content as { text: string }[])[0].text;
    expect(todayText).toContain('Temurah 4');
    expect(todayText).toContain('כ״ד כסלו תשפ״ז');
    expect(todayText).toContain('787');
    expect(todayText).toContain('Vayigash');
  });

  it('puts the assumed English spelling and the other spellings first and returns them as assumed', async () => {
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'Moshe' } });
    expect(result.isError).toBeFalsy();
    const text = (result.content as { text: string }[])[0].text;
    const lines = text.split('\n');
    expect(lines[0]).toBe('Read "Moshe" as משה (345).');
    expect(lines[1]).toBe('Other spellings of "Moshe": מושה (351).');
    expect(result.structuredContent).toMatchObject({
      assumed: [{ typed: 'Moshe', used: 'משה', value: 345, from: 'name_list' }],
    });
  });

  it('passes arithmetic through and reports the terms and result', async () => {
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'משה + אב' } });
    expect(result.isError).toBeFalsy();
    expect((result.content as { text: string }[])[0].text).toContain('Arithmetic: משה + אב = 348 (terms: משה = 345, אב = 3)');
    expect(result.structuredContent).toMatchObject({ value: 348, expression: { result: 348 } });
  });

  it('renders a lookup whose rarity is null without a rarity line', async () => {
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'no-rarity' } });
    expect(result.isError).toBeFalsy();
    const text = (result.content as { text: string }[])[0].text;
    expect(text).not.toContain('Rarity:');
    expect(result.structuredContent).toMatchObject({ rarity: null });
  });

  it('turns an api 400 into a readable tool error with the hint', async () => {
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'bad' } });
    expect(result.isError).toBe(true);
    const text = (result.content as { text: string }[])[0].text;
    expect(text).toContain('This is not Hebrew.');
    expect(text).toContain('Hint: Send the name in Hebrew letters');
    expect(result.structuredContent).toBeUndefined();
  });

  it('turns an api 404 into a readable tool error with the hint', async () => {
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q: 'missing' } });
    expect(result.isError).toBe(true);
    const text = (result.content as { text: string }[])[0].text;
    expect(text).toContain('No such verse.');
    expect(text).toContain('Hint: Check the reference.');
  });

  it.each(['banana', 'boom', 'offline'])('hides an api failure (%s) behind the service message', async (q) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await client.callTool({ name: 'gematria_lookup', arguments: { q } });
    expect(result.isError).toBe(true);
    expect((result.content as { text: string }[])[0].text).toBe(UNAVAILABLE_MESSAGE);
    expect(JSON.stringify(result)).not.toContain('secret detail');
    for (const entry of logged.mock.calls) {
      expect(JSON.stringify(entry)).not.toContain(BEARER);
    }
    logged.mockRestore();
  });

  it('rejects bad tool arguments as a readable tool error', async () => {
    const result = await client.callTool({ name: 'find_acrostic', arguments: { letters: 'אלול', end: 'middle' } });
    expect(result.isError).toBe(true);
    const text = (result.content as { text: string }[])[0].text;
    expect(text).toContain('Input validation error');
  });
});

describe('prompts', () => {
  it('lists both prompts', async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual(['daf_and_parsha', 'vort_for_a_simcha']);
  });

  it('builds the vort_for_a_simcha message', async () => {
    const prompt = await client.getPrompt({
      name: 'vort_for_a_simcha',
      arguments: { names: 'חיים + שרה', occasion: 'wedding', date: '2026-03-15' },
    });
    const text = prompt.messages[0].content;
    expect(text.type).toBe('text');
    if (text.type !== 'text') return;
    expect(text.text).toContain('חיים + שרה');
    expect(text.text).toContain('wedding');
    expect(text.text).toContain('2026-03-15');
    expect(text.text).toContain('simcha_vort');
  });

  it('builds the daf_and_parsha message with and without a name', async () => {
    const withName = await client.getPrompt({ name: 'daf_and_parsha', arguments: { name: 'משה' } });
    const withText = withName.messages[0].content;
    expect(withText.type).toBe('text');
    if (withText.type === 'text') {
      expect(withText.text).toContain('משה');
      expect(withText.text).toContain('gematria_today');
    }
    const withoutName = await client.getPrompt({ name: 'daf_and_parsha', arguments: {} });
    const withoutText = withoutName.messages[0].content;
    expect(withoutText.type).toBe('text');
    if (withoutText.type === 'text') {
      expect(withoutText.text).toContain('gematria_today');
      expect(withoutText.text).not.toContain('My name');
    }
  });
});

describe('stateless transport', () => {
  it('never hands out a session id', () => {
    expect(transport.sessionId).toBeUndefined();
  });
});
