/**
 * Typed tool definitions of tron: TypeScript types of the input of every tool tron offers, written from the JSON
 * schemas of tools/list, so code that calls tron's tools is checked by the compiler:
 *
 *   npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
 *
 *   import type { TronToolInputs } from './tron-tools.js';
 *   const call = typedTronCaller<TronToolInputs>(createTronConnection({ url, token }));
 *   await call('content_node_read', { nodeId: 2 });           // checked against tron's schema
 */

import type { JsonSchema } from './schema.js';
import type { TronCallResult, TronConnection, TronToolInfo } from './tron.js';

const MAX_DEPTH = 24;

function quote(text: string): string {
  return JSON.stringify(text);
}

/** A doc comment that cannot be closed early by the text it holds; anything but a string gives none. */
function comment(text: unknown, indent: string): string {
  if (typeof text !== 'string' || !text) return '';
  // eslint-disable-next-line no-control-regex -- line breaks and controls would leave the comment line
  const safe = text.replace(/\*\//g, '*\\/').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, 500);
  return `${indent}/** ${safe} */\n`;
}

/** A literal type of a JSON value: strings quoted, finite numbers, booleans, null; anything else is unknown. */
function literalType(value: unknown): string {
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'number';
  if (typeof value === 'boolean' || value === null) return JSON.stringify(value);
  return 'unknown';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const TYPES = new Set(['string', 'integer', 'number', 'boolean', 'null', 'array', 'object']);

/** The TypeScript type of a JSON schema of the subset tron writes; every value from the schema is checked or quoted. */
export function schemaToType(schema: JsonSchema | undefined, indent = '', depth = 0): string {
  if (!isObject(schema) || depth > MAX_DEPTH) return 'unknown';
  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : undefined;
  if (variants && variants.length > 0) {
    return variants.map((v) => schemaToType(v, indent, depth + 1)).join(' | ');
  }
  if (schema.const !== undefined) return literalType(schema.const);
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return [...new Set(schema.enum.map(literalType))].join(' | ');
  }
  const raw = Array.isArray(schema.type) ? schema.type : schema.type !== undefined ? [schema.type] : isObject(schema.properties) ? ['object'] : [];
  const types = raw.filter((t): t is NonNullable<JsonSchema['type']> & string => typeof t === 'string' && TYPES.has(t));
  if (types.length > 1) {
    return types.map((t) => schemaToType({ ...schema, type: t }, indent, depth + 1)).join(' | ');
  }
  switch (types[0]) {
    case 'string':
      return 'string';
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array': {
      const item = schemaToType(schema.items as JsonSchema | undefined, indent, depth + 1);
      return /[|&]/.test(item) ? `(${item})[]` : `${item}[]`;
    }
    case 'object': {
      const props = Object.entries(isObject(schema.properties) ? schema.properties : {});
      if (props.length === 0) return 'Record<string, unknown>';
      const required = new Set(Array.isArray(schema.required) ? schema.required.filter((k) => typeof k === 'string') : []);
      const inner = `${indent}  `;
      const lines = props.map(
        ([key, prop]) =>
          `${comment(isObject(prop) ? prop['description'] : undefined, inner)}${inner}${quote(key)}${required.has(key) ? '' : '?'}: ${schemaToType(prop as JsonSchema, inner, depth + 1)};`,
      );
      return `{\n${lines.join('\n')}\n${indent}}`;
    }
    default:
      return 'unknown';
  }
}

/** The source of a module with the input types of tron's tools (interface TronToolInputs, one key per tool). */
export function tronToolTypes(tools: TronToolInfo[], header = 'Written by exponential-tron-types from tron tools/list. Do not edit.'): string {
  const sorted = [...tools].filter((t) => /^[a-z][a-z0-9_]{1,63}$/.test(t.name)).sort((a, b) => a.name.localeCompare(b.name));
  const entries = sorted.map((tool) => {
    const write = tool.annotations?.readOnlyHint === true ? '' : ' Changes something (not read-only).';
    return `${comment(`${tool.title ?? tool.name}: ${tool.description ?? ''}${write}`, '  ')}  ${quote(tool.name)}: ${schemaToType(tool.inputSchema, '  ')};`;
  });
  const names = sorted.filter((t) => t.annotations?.readOnlyHint !== true).map((t) => quote(t.name));
  return [
    `/* ${header.replace(/\*\//g, '')} */`,
    '',
    'export interface TronToolInputs {',
    ...entries,
    '}',
    '',
    '/** The tools that change something. */',
    `export const TRON_WRITE_TOOLS = [${names.join(', ')}] as const;`,
    '',
  ].join('\n');
}

/** A caller of tron's tools checked against the generated TronToolInputs. */
export function typedTronCaller<TInputs extends object>(connection: TronConnection) {
  return function call<K extends keyof TInputs & string>(name: K, args: TInputs[K], signal?: AbortSignal): Promise<TronCallResult> {
    return connection.callTool(name, args as Record<string, unknown>, signal);
  };
}
