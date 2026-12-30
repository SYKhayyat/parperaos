import { describe, expect, it } from 'vitest';
import { OPENAPI } from './openapi';
import { ROUTES } from './routes';

interface DocParam {
  name: string;
  in: string;
  required: boolean;
  description?: string;
  schema: { type?: string; enum?: string[]; minimum?: number; maximum?: number };
}
interface DocOperation {
  get: {
    parameters?: DocParam[];
    responses: Record<string, { content?: { 'application/json'?: { schema?: { $ref?: string } } } }>;
  };
}

interface DocSchema {
  $ref?: string;
  required?: string[];
  enum?: string[];
  properties?: Record<string, DocSchema & { $ref?: string }>;
  items?: DocSchema;
  oneOf?: DocSchema[];
}

const paths = OPENAPI.paths as unknown as Record<string, DocOperation>;
const schemas = OPENAPI.components.schemas as unknown as Record<string, DocSchema>;

function englishOfSchema(schema: DocSchema): DocSchema | undefined {
  return schema.properties?.english ?? schema.items?.properties?.english;
}

const EXTRA_PATHS = ['/', '/v1/openapi.json'];

describe('the OpenAPI document', () => {
  it('documents every route the app serves, and no other', () => {
    const documented = Object.keys(paths).sort();
    const served = [...ROUTES.map((r) => r.path), ...EXTRA_PATHS].sort();
    expect(documented).toEqual(served);
  });

  it('lists exactly the parameters each route accepts', () => {
    for (const route of ROUTES) {
      const op = paths[route.path].get;
      const documented = (op.parameters ?? []).map((p) => ({
        name: p.name,
        required: p.required === true,
      }));
      const served = Object.entries(route.params).map(([name, p]) => ({ name, required: p.required === true }));
      expect(documented, route.path).toEqual(served);
    }
  });

  it('gives each parameter the same type, values and bounds the app enforces', () => {
    for (const route of ROUTES) {
      const documented = paths[route.path].get.parameters ?? [];
      for (const [name, spec] of Object.entries(route.params)) {
        const p = documented.find((d) => d.name === name);
        expect(p, `${route.path} ${name}`).toBeDefined();
        if (p === undefined) continue;
        const wantType = spec.type === 'integer' ? 'integer' : spec.type === 'boolean' ? 'boolean' : 'string';
        expect(p.schema.type, `${route.path} ${name}`).toBe(wantType);
        if (spec.type === 'date') expect(p.schema.enum, `${route.path} ${name}`).toBeUndefined();
        if (spec.values) expect(p.schema.enum, `${route.path} ${name}`).toEqual([...spec.values]);
        if (spec.min !== undefined) expect(p.schema.minimum, `${route.path} ${name}`).toBe(spec.min);
        if (spec.max !== undefined) expect(p.schema.maximum, `${route.path} ${name}`).toBe(spec.max);
      }
    }
  });

  it('declares the bearer scheme and the error shape', () => {
    expect(OPENAPI.openapi).toBe('3.1.0');
    expect(OPENAPI.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
    expect(OPENAPI.components.schemas.Error.required).toContain('error');
  });

  it('credits the JPS 1917 English translation in the document description', () => {
    expect(OPENAPI.info.description).toContain(
      'English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria.',
    );
  });

  it('declares the optional english field on Match and PageMatch', () => {
    for (const name of ['Match', 'PageMatch']) {
      expect(englishOfSchema(schemas[name]), name).toBeDefined();
      expect(schemas[name].required, name).not.toContain('english');
    }
  });

  it('declares the english field on the verse, acrostic, verse-explore and Baal HaTurim results', () => {
    expect(englishOfSchema(schemas.NamePasuk.properties!.verses), 'NamePasuk.verses').toBeDefined();
    expect(englishOfSchema(schemas.Acrostic.properties!.verses), 'Acrostic.verses').toBeDefined();
    expect(englishOfSchema(schemas.Phrase.properties!.verses), 'Phrase.verses').toBeDefined();
    expect(englishOfSchema(schemas.ExploreVerse), 'ExploreVerse').toBeDefined();
    expect(englishOfSchema(schemas.BaalHaturim.properties!.items), 'BaalHaturim.items').toBeDefined();
  });

  it('declares firstVerseEnglish on the simcha Tehillim', () => {
    const tehillim = schemas.Simcha.properties!.tehillim;
    const object = tehillim.oneOf?.find((option) => option.properties !== undefined);
    expect(object?.properties?.firstVerseEnglish).toBeDefined();
  });

  it('declares the Assumed item with typed, used, value, from and others', () => {
    const assumed = schemas.Assumed;
    expect(assumed.required).toEqual(['typed', 'used', 'value', 'from', 'others']);
    expect(assumed.properties?.from?.enum).toEqual(['name_list', 'transliteration']);
    const other = assumed.properties?.others?.items;
    expect(other?.required).toEqual(['hebrew', 'value']);
    expect(other?.properties?.hebrew).toBeDefined();
    expect(other?.properties?.value).toBeDefined();
  });

  it('declares the optional assumed list on every result that reads English input', () => {
    const withAssumed = ['Lookup', 'Breakdown', 'Check', 'Connect', 'NamePasuk', 'Acrostic', 'Phrase', 'Combine', 'Simcha', 'Daf', 'Today'];
    for (const name of withAssumed) {
      const schema = schemas[name];
      expect(schema.properties?.assumed, name).toBeDefined();
      expect(schema.properties?.assumed?.items?.$ref, name).toBe('#/components/schemas/Assumed');
      expect(schema.required, name).not.toContain('assumed');
    }
    for (const name of ['Solve', 'Skips', 'ExploreVerse', 'Health']) {
      expect(schemas[name].properties?.assumed, name).toBeUndefined();
    }
  });

  it('says in the parameter text where an English spelling is accepted', () => {
    const accepted: [string, string][] = [
      ['/v1/lookup', 'q'],
      ['/v1/breakdown', 'q'],
      ['/v1/check', 'claim'],
      ['/v1/connect', 'names'],
      ['/v1/combine', 'names'],
      ['/v1/name-pasuk', 'name'],
      ['/v1/simcha', 'names'],
      ['/v1/acrostic', 'letters'],
      ['/v1/phrase', 'q'],
      ['/v1/daf', 'q'],
      ['/v1/today', 'q'],
    ];
    for (const [path, name] of accepted) {
      const description = (paths[path].get.parameters ?? []).find((p) => p.name === name)?.description ?? '';
      expect(description, `${path} ${name}`).toMatch(/English/);
      expect(description, `${path} ${name}`).toMatch(/assumed/);
    }
    for (const [path, name] of [['/v1/solve', 'equation'], ['/v1/skips', 'word']] as [string, string][]) {
      const description = (paths[path].get.parameters ?? []).find((p) => p.name === name)?.description ?? '';
      expect(description, `${path} ${name}`).not.toMatch(/English spelling/);
    }
    expect(OPENAPI.info.description).toContain('assumed');
  });

  it('points every endpoint response at the schema that declares its fields', () => {
    const expected: Record<string, string> = {
      '/v1/lookup': 'Lookup',
      '/v1/breakdown': 'Breakdown',
      '/v1/check': 'Check',
      '/v1/solve': 'Solve',
      '/v1/connect': 'Connect',
      '/v1/combine': 'Combine',
      '/v1/name-pasuk': 'NamePasuk',
      '/v1/simcha': 'Simcha',
      '/v1/acrostic': 'Acrostic',
      '/v1/phrase': 'Phrase',
      '/v1/skips': 'Skips',
      '/v1/verse': 'VerseOrPassage',
      '/v1/baal-haturim': 'BaalHaturim',
      '/v1/daf': 'Daf',
      '/v1/today': 'Today',
      '/v1/health': 'Health',
    };
    for (const [path, name] of Object.entries(expected)) {
      const response = paths[path].get.responses['200'];
      const schema = response?.content?.['application/json']?.schema;
      expect(schema?.$ref, path).toBe(`#/components/schemas/${name}`);
      expect(schemas[name], path).toBeDefined();
    }
  });
});
