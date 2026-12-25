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
  get: { parameters?: DocParam[] };
}

const paths = OPENAPI.paths as unknown as Record<string, DocOperation>;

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
});
