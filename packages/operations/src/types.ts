import type { SchemaName } from './schemas';

export type ParamType = 'string' | 'integer' | 'boolean' | 'date';

export interface Param {
  type: ParamType;
  required?: boolean;
  values?: readonly string[];
  min?: number;
  max?: number;
  // For the REST API and its OpenAPI document.
  description: string;
  // For the MCP tool: written for a model, with an example in each.
  tool: string;
  // Set when the tool lists the values and the API leaves the check to the engine.
  toolValues?: readonly string[];
}

export interface Tool {
  name: string;
  title: string;
  description: string;
}

export interface Operation {
  path: string;
  summary: string;
  example: string;
  answer: string;
  schema: SchemaName;
  params: Readonly<Record<string, Param>>;
  // Absent when the operation is not offered as an MCP tool.
  tool?: Tool;
}

type ValueOf<P extends Param> = P extends { values: readonly (infer V)[] }
  ? V
  : P extends { type: 'integer' }
    ? number
    : P extends { type: 'boolean' }
      ? boolean
      : string;

type RequiredNames<P> = { [K in keyof P]: P[K] extends { required: true } ? K : never }[keyof P];

// The arguments an operation receives, worked out from its parameter list.
export type ArgsOf<P extends Readonly<Record<string, Param>>> = {
  -readonly [K in RequiredNames<P>]: ValueOf<P[K]>;
} & {
  -readonly [K in Exclude<keyof P, RequiredNames<P>>]?: ValueOf<P[K]>;
};
