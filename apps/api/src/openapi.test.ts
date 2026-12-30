import { describe, expect, it } from 'vitest';
import { OPENAPI } from './openapi';
import { ROUTES } from './routes';

interface DocParam {
  name: string;
  in: string;
  required: boolean;
  schema: { type?: string; enum?: string[]; minimum?: number; maximum?: number };
}
interface DocOperation {
  get: {
    parameters?: DocParam[];
    responses: Record<string, { content?: { 'application/json'?: { schema?: { $ref?: string } } } }>;
  };
}

interface DocSchema {
  required?: string[];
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
      const served = route.params.map((p) => ({ name: p.name, required: p.required === true }));
      expect(documented, route.path).toEqual(served);
    }
  });

  it('gives each parameter the same type, values and bounds the app enforces', () => {
    for (const route of ROUTES) {
      const documented = paths[route.path].get.parameters ?? [];
      for (const spec of route.params) {
        const p = documented.find((d) => d.name === spec.name);
        expect(p, `${route.path} ${spec.name}`).toBeDefined();
        if (p === undefined) continue;
        const wantType = spec.type === 'integer' ? 'integer' : spec.type === 'boolean' ? 'boolean' : 'string';
        expect(p.schema.type, `${route.path} ${spec.name}`).toBe(wantType);
        if (spec.type === 'date') expect(p.schema.enum, `${route.path} ${spec.name}`).toBeUndefined();
        if (spec.values) expect(p.schema.enum, `${route.path} ${spec.name}`).toEqual([...spec.values]);
        if (spec.min !== undefined) expect(p.schema.minimum, `${route.path} ${spec.name}`).toBe(spec.min);
        if (spec.max !== undefined) expect(p.schema.maximum, `${route.path} ${spec.name}`).toBe(spec.max);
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

  it('points every endpoint response at the schema that declares its fields', () => {
    const expected: Record<string, string> = {
      '/v1/lookup': 'Lookup',
      '/v1/breakdown': 'Breakdown',
      '/v1/check': 'Check',
      '/v1/solve': 'Solve',
      '/v1/connect': 'Connect',
      '/v1/name-pasuk': 'NamePasuk',
      '/v1/simcha': 'Simcha',
      '/v1/acrostic': 'Acrostic',
      '/v1/phrase': 'Phrase',
      '/v1/skips': 'Skips',
      '/v1/verse': 'ExploreVerse',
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
