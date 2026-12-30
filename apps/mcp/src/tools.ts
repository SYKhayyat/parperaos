import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OPERATION_LIST, type OPERATIONS, type OperationId, type Param } from '@parperaos/operations';
import { z } from 'zod';
import type { ApiClient, Query, RoutePath } from './api.js';
import { ApiFailure, UNAVAILABLE_MESSAGE } from './api.js';
import { outputSchema } from './outputs.js';
import {
  renderAcrostic,
  renderBaalHaturim,
  renderBreakdown,
  renderCheck,
  renderCombine,
  renderConnect,
  renderDaf,
  renderExploreVerse,
  renderLookup,
  renderNamePasuk,
  renderPhrase,
  renderSimcha,
  renderSkips,
  renderSolve,
  renderToday,
} from './render.js';

const readOnly = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

type ToolId = { [K in OperationId]: (typeof OPERATIONS)[K] extends { tool: unknown } ? K : never }[OperationId];

// How each answer reads as text. Names, descriptions and inputs are in packages/operations.
const RENDER: Record<ToolId, (data: never) => string> = {
  lookup: renderLookup,
  breakdown: renderBreakdown,
  check: renderCheck,
  solve: renderSolve,
  connect: renderConnect,
  combine: renderCombine,
  namePasuk: renderNamePasuk,
  simcha: renderSimcha,
  acrostic: renderAcrostic,
  phrase: renderPhrase,
  skips: renderSkips,
  exploreVerse: renderExploreVerse,
  daf: renderDaf,
  today: renderToday,
  baalHaturim: renderBaalHaturim,
};

interface ToolResult {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

async function answer(call: () => Promise<unknown>, render: (data: never) => string): Promise<ToolResult> {
  try {
    const data = await call();
    return {
      content: [{ type: 'text', text: render(data as never) }],
      structuredContent: data as Record<string, unknown>,
    };
  } catch (error) {
    if (error instanceof ApiFailure) {
      if (error.kind === 'bad_input') {
        return {
          content: [{ type: 'text', text: `${error.message}${error.hint ? `\nHint: ${error.hint}` : ''}` }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: UNAVAILABLE_MESSAGE }], isError: true };
    }
    console.error('unexpected error in a gematria tool:', error instanceof Error ? error.message : String(error));
    return { content: [{ type: 'text', text: UNAVAILABLE_MESSAGE }], isError: true };
  }
}

function valueSchema(param: Param): z.ZodTypeAny {
  const values = param.toolValues ?? param.values;
  if (values) return z.enum(values as [string, ...string[]]);
  if (param.type === 'boolean') return z.boolean();
  if (param.type !== 'integer') return z.string();
  let number = z.number().int();
  if (param.min !== undefined) number = number.min(param.min);
  if (param.max !== undefined) number = number.max(param.max);
  return number;
}

function inputSchema(params: Readonly<Record<string, Param>>): z.ZodRawShape {
  return Object.fromEntries(
    Object.entries(params).map(([name, param]) => {
      const value = valueSchema(param);
      return [name, (param.required ? value : value.optional()).describe(param.tool)];
    }),
  );
}

export function registerTools(server: McpServer, api: ApiClient): void {
  // The SDK works the argument types out from the schemas, which are only known at run time here.
  const register = server.registerTool.bind(server) as unknown as (
    name: string,
    config: unknown,
    handler: (args: Query) => Promise<ToolResult>,
  ) => unknown;
  for (const [id, operation] of OPERATION_LIST) {
    if (!operation.tool) continue;
    const { name, title, description } = operation.tool;
    register(
      name,
      {
        title,
        description,
        inputSchema: inputSchema(operation.params),
        outputSchema: outputSchema(operation.schema),
        annotations: readOnly,
      },
      (args) => answer(() => api.get(operation.path as RoutePath, args), RENDER[id as ToolId]),
    );
  }
}
