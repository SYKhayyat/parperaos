import { COMPONENT_SCHEMAS, type SchemaName } from '@parperaos/operations';
import { z } from 'zod';

// Turns the JSON Schema of an answer into the zod schema the MCP SDK asks for. It
// knows the keywords packages/operations uses and throws on any other shape.
interface JsonSchema {
  $ref?: string;
  type?: string | readonly string[];
  enum?: readonly string[];
  oneOf?: readonly JsonSchema[];
  items?: JsonSchema;
  properties?: Readonly<Record<string, JsonSchema>>;
  required?: readonly string[];
  additionalProperties?: JsonSchema;
}

const named = new Map<string, z.ZodTypeAny>();

function resolve(ref: string): [string, JsonSchema] {
  const name = ref.replace('#/components/schemas/', '');
  const schema = (COMPONENT_SCHEMAS as Record<string, JsonSchema>)[name];
  if (!schema) throw new Error(`no schema named ${name}`);
  return [name, schema];
}

function fromRef(ref: string): z.ZodTypeAny {
  const [name, schema] = resolve(ref);
  const known = named.get(name);
  if (known) return known;
  const built = toZod(schema);
  named.set(name, built);
  return built;
}

function scalar(type: string): z.ZodTypeAny {
  if (type === 'string') return z.string();
  if (type === 'integer' || type === 'number') return z.number();
  if (type === 'boolean') return z.boolean();
  throw new Error(`no zod schema for the type ${type}`);
}

function object(schema: JsonSchema): z.ZodTypeAny {
  if (schema.additionalProperties) return z.record(toZod(schema.additionalProperties));
  const required = new Set(schema.required);
  return z.object(
    Object.fromEntries(
      Object.entries(schema.properties ?? {}).map(([name, property]) => {
        const value = toZod(property);
        return [name, required.has(name) ? value : value.optional()];
      }),
    ),
  );
}

// A tool's output schema has to be one object, so an answer that has one of several
// shapes becomes an object that requires only what they share.
function merged(shapes: readonly JsonSchema[]): z.ZodTypeAny {
  const objects = shapes.map((shape) => (shape.$ref ? resolve(shape.$ref)[1] : shape));
  return object({
    properties: Object.assign({}, ...objects.map((o) => o.properties)),
    required: objects.map((o) => o.required ?? []).reduce((a, b) => a.filter((name) => b.includes(name))),
  });
}

function toZod(schema: JsonSchema): z.ZodTypeAny {
  if (schema.$ref) return fromRef(schema.$ref);
  if (schema.oneOf) {
    const shapes = schema.oneOf.filter((s) => s.type !== 'null');
    const value = shapes.length === 1 ? toZod(shapes[0]) : merged(shapes);
    return shapes.length < schema.oneOf.length ? value.nullable() : value;
  }
  if (schema.enum) return z.enum(schema.enum as [string, ...string[]]);
  if (schema.type === 'array' && schema.items) return z.array(toZod(schema.items));
  if (schema.type === 'object') return object(schema);
  if (typeof schema.type === 'string') return scalar(schema.type);
  if (!schema.type) throw new Error('a schema needs a type');
  const types = schema.type.filter((t) => t !== 'null').map(scalar);
  const value = types.length === 1 ? types[0] : z.union(types as [z.ZodTypeAny, z.ZodTypeAny]);
  return types.length < schema.type.length ? value.nullable() : value;
}

export function outputSchema(name: SchemaName): z.ZodTypeAny {
  return fromRef(`#/components/schemas/${name}`);
}
