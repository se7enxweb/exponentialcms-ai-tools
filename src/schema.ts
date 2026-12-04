/**
 * The JSON Schema subset the tools of this package use for their input (the subset MCP tools, the Vercel AI SDK and
 * LangChain.js read), and its translation to Zod for frameworks that want Zod (Mastra). No dependency: pass your own
 * `z` to toZod().
 *
 * Schemas of tron's tools come from the server: they are trusted to describe the tools, not to be well-formed for
 * JavaScript. A pattern JavaScript cannot compile, or one that could backtrack for a long time, is not checked here
 * (tron checks every input again with its own engine).
 */

type SchemaType = 'object' | 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'null';

/**
 * The JSON Schema subset the tools of this package describe their input with, and the subset MCP tools, the Vercel
 * AI SDK and LangChain.js read: types (or a list of types), properties, required, items, enum, const, minimum,
 * maximum, minLength, maxLength, minItems, maxItems, pattern, additionalProperties, oneOf, anyOf, description,
 * default. Other keywords are ignored by `checkInput()` and `toZod()`.
 *
 * @example
 * ```ts
 * import type { JsonSchema } from '@exponentialcms/ai-tools';
 *
 * const schema: JsonSchema = {
 *   type: 'object',
 *   properties: { nodeId: { type: 'integer', minimum: 1, description: 'The node id' } },
 *   required: ['nodeId'],
 *   additionalProperties: false,
 * };
 * ```
 */
export interface JsonSchema {
  type?: SchemaType | SchemaType[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: (string | number | boolean | null)[];
  const?: string | number | boolean | null;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
  default?: unknown;
  additionalProperties?: boolean | JsonSchema;
  oneOf?: JsonSchema[];
  anyOf?: JsonSchema[];
}

/**
 * The part of Zod that `toZod()` calls (`object`, `string`, `number`, `boolean`, `array`, `enum`, `union`, `literal`,
 * `null`, `unknown`). Zod 3 and 4 both have it; the package imports no Zod, you pass yours.
 *
 * @example
 * ```ts
 * import { z } from 'zod';
 * import { toZod, type ZodLike } from '@exponentialcms/ai-tools';
 *
 * const zod = z as unknown as ZodLike;
 * const schema = toZod({ type: 'string', minLength: 1 }, zod);
 * ```
 */
export type ZodLike = Record<'object' | 'string' | 'number' | 'boolean' | 'array' | 'enum' | 'union' | 'literal' | 'null' | 'unknown', (...args: never[]) => unknown>;

type ZodCalls = Record<keyof ZodLike, (...args: unknown[]) => unknown>;
type Chain = Record<string, (...args: unknown[]) => unknown>;

function call(target: unknown, method: string, ...args: unknown[]): unknown {
  const fn = (target as Chain)[method];
  return typeof fn === 'function' ? fn.apply(target, args) : target;
}

const MAX_DEPTH = 32;
/** Strings longer than this are never tested against a pattern. */
const MAX_PATTERN_INPUT = 10_000;

const patterns = new Map<string, RegExp | null>();

/**
 * The `pattern` of a schema as a JavaScript `RegExp` (with the `u` flag), or `null` when it is not checked on this
 * side: not a string, longer than 500 characters, not valid in JavaScript (patterns written for PHP such as `\\A`,
 * `\\z`, `(?i)`), or shaped for catastrophic backtracking (a group with an unbounded quantifier or an alternation,
 * repeated without bound: `(a+)+`, `(a|aa)*`). Tron checks every input again with its own engine. Results are cached
 * (up to 1000 patterns).
 *
 * @param pattern - The pattern of a schema.
 *
 * @example
 * ```ts
 * import { compilePattern } from '@exponentialcms/ai-tools';
 *
 * compilePattern('^[a-z_]+$'); // a RegExp
 * compilePattern('(a+)+$');    // null: could backtrack for a long time
 * compilePattern(undefined);   // null
 * ```
 */
export function compilePattern(pattern: unknown): RegExp | null {
  if (typeof pattern !== 'string') return null;
  const cached = patterns.get(pattern);
  if (cached !== undefined) return cached;
  let out: RegExp | null = null;
  // a group holding an unbounded quantifier or an alternation, repeated without bound: (a+)+, (a|aa)*, (x{2,})+
  const nested = /\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,\})(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)/;
  const alternated = /\((?:[^()\\]|\\.)*\|(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,)/;
  if (pattern.length <= 500 && !nested.test(pattern) && !alternated.test(pattern)) {
    try {
      out = new RegExp(pattern, 'u');
    } catch {
      out = null;
    }
  }
  if (patterns.size > 1000) patterns.clear();
  patterns.set(pattern, out);
  return out;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The types a schema allows; a schema with properties or required but no type is an object schema. */
function typesOf(schema: JsonSchema): SchemaType[] {
  if (Array.isArray(schema.type)) return schema.type;
  if (typeof schema.type === 'string') return [schema.type];
  if (isObject(schema.properties) || Array.isArray(schema.required)) return ['object'];
  return [];
}

function literalValue(value: unknown): value is string | number | boolean | null {
  return value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
}

/**
 * A Zod schema of a JSON schema of the subset: objects (strict with `additionalProperties: false`, else passthrough;
 * properties not in `required` are optional), strings with lengths and a safe pattern, integers and numbers with
 * ranges, booleans, null, arrays with item counts, enums, `const`, `oneOf`/`anyOf`, type lists, descriptions. Unknown
 * types become `z.unknown()`.
 *
 * @param schema - The JSON schema.
 * @param zod - Your `z`.
 * @param depth - Used internally for recursion; leave it out.
 * @throws RangeError when the schema is nested deeper than 32 levels.
 *
 * @example
 * ```ts
 * import { z } from 'zod';
 * import { toZod, type ZodLike } from '@exponentialcms/ai-tools';
 *
 * const schema = toZod({ type: 'object', properties: { text: { type: 'string', minLength: 1 } }, required: ['text'] }, z as unknown as ZodLike) as z.ZodTypeAny;
 * schema.safeParse({ text: 'pasta' }).success; // true
 * ```
 */
export function toZod(schema: JsonSchema, zod: ZodLike, depth = 0): unknown {
  const z = zod as unknown as ZodCalls;
  if (depth > MAX_DEPTH) {
    throw new RangeError('the schema is nested too deeply');
  }
  if (!isObject(schema)) return z.unknown();
  let out: unknown;
  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : undefined;
  const type = typesOf(schema);
  if (schema.const !== undefined && literalValue(schema.const)) {
    out = z.literal(schema.const);
  } else if (variants && variants.length > 0) {
    const parts = variants.map((v) => toZod(v, zod, depth + 1));
    out = parts.length === 1 ? parts[0] : z.union(parts);
  } else if (Array.isArray(schema.enum) && schema.enum.filter(literalValue).length > 0) {
    const values = schema.enum.filter(literalValue);
    out = values.every((v): v is string => typeof v === 'string')
      ? z.enum(values as [string, ...string[]])
      : values.length === 1
        ? z.literal(values[0])
        : z.union(values.map((v) => z.literal(v)));
  } else if (type.length > 1) {
    out = z.union(type.map((t) => toZod({ ...schema, type: t }, zod, depth + 1)));
  } else {
    switch (type[0]) {
      case 'object': {
        const shape: Record<string, unknown> = {};
        const required = new Set(Array.isArray(schema.required) ? schema.required : []);
        for (const [key, prop] of Object.entries(isObject(schema.properties) ? schema.properties : {})) {
          const field = toZod(prop as JsonSchema, zod, depth + 1);
          shape[key] = required.has(key) ? field : call(field, 'optional');
        }
        out = z.object(shape);
        out = schema.additionalProperties === false ? call(out, 'strict') : call(out, 'passthrough');
        break;
      }
      case 'string': {
        out = z.string();
        if (typeof schema.minLength === 'number') out = call(out, 'min', schema.minLength);
        if (typeof schema.maxLength === 'number') out = call(out, 'max', schema.maxLength);
        const re = compilePattern(schema.pattern);
        if (re) out = call(out, 'regex', re);
        break;
      }
      case 'integer':
      case 'number':
        out = z.number();
        if (type[0] === 'integer') out = call(out, 'int');
        if (typeof schema.minimum === 'number') out = call(out, 'min', schema.minimum);
        if (typeof schema.maximum === 'number') out = call(out, 'max', schema.maximum);
        break;
      case 'boolean':
        out = z.boolean();
        break;
      case 'null':
        out = z.null();
        break;
      case 'array':
        out = z.array(isObject(schema.items) ? toZod(schema.items, zod, depth + 1) : z.unknown());
        if (typeof schema.minItems === 'number') out = call(out, 'min', schema.minItems);
        if (typeof schema.maxItems === 'number') out = call(out, 'max', schema.maxItems);
        break;
      default:
        out = z.unknown();
    }
  }
  if (typeof schema.description === 'string' && schema.description) out = call(out, 'describe', schema.description);
  return out;
}

/**
 * Checks a value against a schema of the subset (types, required, const, enums, ranges, lengths, item counts, safe
 * patterns, unknown keys under `additionalProperties: false`) and returns every problem as a line
 * (`input.nodeId: at least 1`), or an empty list when the value fits. Every tool of this package calls it before it
 * runs, since a model can send anything.
 *
 * @param schema - The schema.
 * @param value - The value (the model's input).
 * @param path - The name of the value in the messages (default `input`).
 * @param depth - Used internally for recursion; leave it out.
 *
 * @example
 * ```ts
 * import { checkInput } from '@exponentialcms/ai-tools';
 *
 * checkInput({ type: 'object', properties: { nodeId: { type: 'integer', minimum: 1 } }, required: ['nodeId'] }, { nodeId: 0 });
 * // ['input.nodeId: at least 1']
 * ```
 */
export function checkInput(schema: JsonSchema, value: unknown, path = 'input', depth = 0): string[] {
  if (depth > MAX_DEPTH) return [`${path}: nested too deeply`];
  if (!isObject(schema)) return [];
  const variants = Array.isArray(schema.oneOf) ? schema.oneOf : Array.isArray(schema.anyOf) ? schema.anyOf : undefined;
  if (variants && variants.length > 0) {
    return variants.some((v) => checkInput(v, value, path, depth + 1).length === 0) ? [] : [`${path}: matches none of the allowed forms`];
  }
  if (schema.const !== undefined && value !== schema.const) {
    return [`${path}: must be ${JSON.stringify(schema.const)}`];
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => e === value)) {
    return [`${path}: one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}`];
  }
  const types = typesOf(schema);
  if (types.length === 0) return [];
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const fits = types.some((t) =>
    t === 'integer' ? typeof value === 'number' && Number.isInteger(value) : t === 'number' ? typeof value === 'number' && Number.isFinite(value) : t === kind,
  );
  if (!fits) return [`${path}: expected ${types.join(' or ')}`];
  const problems: string[] = [];
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) problems.push(`${path}: at least ${schema.minimum}`);
    if (typeof schema.maximum === 'number' && value > schema.maximum) problems.push(`${path}: at most ${schema.maximum}`);
  }
  if (typeof value === 'string') {
    const before = problems.length;
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) problems.push(`${path}: at least ${schema.minLength} characters`);
    if (typeof schema.maxLength === 'number' && value.length > schema.maxLength) problems.push(`${path}: at most ${schema.maxLength} characters`);
    // a pattern runs only on a string of a fitting length, and never on a very long one
    if (problems.length === before && schema.pattern !== undefined) {
      const re = compilePattern(schema.pattern);
      if (re && (value.length > MAX_PATTERN_INPUT || !re.test(value))) problems.push(`${path}: does not match ${schema.pattern}`);
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) problems.push(`${path}: at least ${schema.minItems} items`);
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) problems.push(`${path}: at most ${schema.maxItems} items`);
    else if (isObject(schema.items)) value.forEach((item, i) => problems.push(...checkInput(schema.items as JsonSchema, item, `${path}[${i}]`, depth + 1)));
  }
  if (kind === 'object') {
    const record = value as Record<string, unknown>;
    const properties = isObject(schema.properties) ? schema.properties : {};
    for (const key of Array.isArray(schema.required) ? schema.required : []) {
      if (typeof key === 'string' && (!Object.prototype.hasOwnProperty.call(record, key) || record[key] === undefined)) problems.push(`${path}.${key}: required`);
    }
    for (const [key, item] of Object.entries(record)) {
      const prop = Object.prototype.hasOwnProperty.call(properties, key) ? properties[key] : undefined;
      if (prop) problems.push(...checkInput(prop, item, `${path}.${key}`, depth + 1));
      else if (schema.additionalProperties === false) problems.push(`${path}.${key}: not allowed`);
    }
  }
  return problems;
}
