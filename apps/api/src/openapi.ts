import { COMPONENT_SCHEMAS, OPERATION_LIST, type Operation, type OperationId, type Param } from '@parperaos/operations';

const ERROR_SCHEMA = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message', 'hint'],
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        hint: { type: 'string' },
      },
    },
  },
} as const;

function errorResponse(description: string) {
  return {
    description,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  };
}

function jsonResponse(description: string, schema: string | null = null) {
  return {
    description,
    content: {
      'application/json': {
        schema: schema === null ? { type: 'object' } : { $ref: `#/components/schemas/${schema}` },
      },
    },
  };
}

const COMMON_RESPONSES = {
  '400': errorResponse('Bad input: the error says what to send instead.'),
  '401': errorResponse('Missing or wrong API key.'),
  '405': errorResponse('Only GET and HEAD are accepted.'),
  '500': errorResponse('Something went wrong on our side.'),
};

function parameter(name: string, param: Param) {
  return {
    name,
    in: 'query',
    required: param.required === true,
    description: param.description,
    schema: {
      type: param.type === 'date' ? 'string' : param.type,
      ...(param.type === 'date' && { format: 'date' }),
      ...(param.values && { enum: param.values }),
      ...(param.min !== undefined && { minimum: param.min }),
      ...(param.max !== undefined && { maximum: param.max }),
    },
  };
}

function pathItem(id: OperationId, operation: Operation) {
  const parameters = Object.entries(operation.params).map(([name, param]) => parameter(name, param));
  return {
    get: {
      summary: operation.summary,
      operationId: id,
      ...(parameters.length > 0 && { parameters }),
      responses: { '200': jsonResponse(operation.answer, operation.schema), ...COMMON_RESPONSES },
    },
  };
}

export const OPENAPI = {
  openapi: '3.1.0',
  info: {
    title: 'Parperaos gematria API',
    version: '1.0.0',
    description:
      'A gematria index of Tanach: values, phrases, verses, daf yomi and parsha. ' +
      'Every route is GET, needs Authorization: Bearer <key>, and answers JSON. ' +
      'Matches, verses and page matches that come from a pasuk carry the English of the whole pasuk. ' +
      'An English spelling of a name or Hebrew word (Moshe, Sarah) is accepted, read as Hebrew, and the answer says in assumed which spelling it used. ' +
      'Send english=false to leave the translation out. ' +
      'English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria.',
  },
  servers: [{ url: 'https://gematria-api.siachshai.online' }],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'The class key, sent as Authorization: Bearer <key>.' },
    },
    schemas: { Error: ERROR_SCHEMA, ...COMPONENT_SCHEMAS },
  },
  paths: {
    '/': {
      get: {
        summary: 'A short index of the routes, with one example each.',
        operationId: 'index',
        responses: { '200': jsonResponse('The route index.'), ...COMMON_RESPONSES },
      },
    },
    '/v1/openapi.json': {
      get: {
        summary: 'This document.',
        operationId: 'openapi',
        responses: { '200': jsonResponse('The OpenAPI 3.1 document.'), ...COMMON_RESPONSES },
      },
    },
    ...Object.fromEntries(OPERATION_LIST.map(([id, operation]) => [operation.path, pathItem(id, operation)])),
  },
};
