/**
 * The JSON Schema subset the tools of this package use for their input (the subset MCP tools, the Vercel AI SDK and
 * LangChain.js read), and its translation to Zod for frameworks that want Zod (Mastra). No dependency: pass your own
 * `z` to toZod().
 */

export interface JsonSchema {
  type?: 'object' | 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'null' | ('object' | 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'null')[];
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: (string | number | boolean | null)[];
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

/** The part of Zod that toZod() calls (zod 3 and 4 have it); typed loosely, so every Zod version fits. */
export type ZodLike = Record<'object' | 'string' | 'number' | 'boolean' | 'array' | 'enum' | 'union' | 'literal' | 'null' | 'unknown', (...args: never[]) => unknown>;

type ZodCalls = Record<keyof ZodLike, (...args: unknown[]) => unknown>;
type Chain = Record<string, (...args: unknown[]) => unknown>;

function call(target: unknown, method: string, ...args: unknown[]): unknown {
  const fn = (target as Chain)[method];
  return typeof fn === 'function' ? fn.apply(target, args) : target;
}

const MAX_DEPTH = 32;

/**
 * A Zod schema of a JSON schema of the subset above. Unknown keywords are ignored, unknown types become z.unknown();
 * an object is strict about its known properties only where additionalProperties is false.
 */
export function toZod(schema: JsonSchema, zod: ZodLike, depth = 0): unknown {
  const z = zod as unknown as ZodCalls;
  if (depth > MAX_DEPTH) {
    throw new RangeError('the schema is nested too deeply');
  }
  let out: unknown;
  const variants = schema.oneOf ?? schema.anyOf;
  const type = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (variants && variants.length > 0) {
    const parts = variants.map((v) => toZod(v, zod, depth + 1));
    out = parts.length === 1 ? parts[0] : z.union(parts);
  } else if (schema.enum && schema.enum.length > 0) {
    const values = schema.enum;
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
        const required = new Set(schema.required ?? []);
        for (const [key, prop] of Object.entries(schema.properties ?? {})) {
          const field = toZod(prop, zod, depth + 1);
          shape[key] = required.has(key) ? field : call(field, 'optional');
        }
        out = z.object(shape);
        if (schema.additionalProperties === false) out = call(out, 'strict');
        break;
      }
      case 'string':
        out = z.string();
        if (schema.minLength !== undefined) out = call(out, 'min', schema.minLength);
        if (schema.maxLength !== undefined) out = call(out, 'max', schema.maxLength);
        if (schema.pattern !== undefined) out = call(out, 'regex', new RegExp(schema.pattern, 'u'));
        break;
      case 'integer':
      case 'number':
        out = z.number();
        if (type[0] === 'integer') out = call(out, 'int');
        if (schema.minimum !== undefined) out = call(out, 'min', schema.minimum);
        if (schema.maximum !== undefined) out = call(out, 'max', schema.maximum);
        break;
      case 'boolean':
        out = z.boolean();
        break;
      case 'null':
        out = z.null();
        break;
      case 'array':
        out = z.array(schema.items ? toZod(schema.items, zod, depth + 1) : z.unknown());
        if (schema.minItems !== undefined) out = call(out, 'min', schema.minItems);
        if (schema.maxItems !== undefined) out = call(out, 'max', schema.maxItems);
        break;
      default:
        out = z.unknown();
    }
  }
  if (schema.description) out = call(out, 'describe', schema.description);
  return out;
}

/**
 * Checks a value against a schema of the subset (types, required, enums, ranges, lengths); returns the problems, an
 * empty list when it fits. Tools call it before they run, whatever framework called them, since a model can send
 * anything.
 */
export function checkInput(schema: JsonSchema, value: unknown, path = 'input', depth = 0): string[] {
  if (depth > MAX_DEPTH) return [`${path}: nested too deeply`];
  const variants = schema.oneOf ?? schema.anyOf;
  if (variants && variants.length > 0) {
    return variants.some((v) => checkInput(v, value, path, depth + 1).length === 0) ? [] : [`${path}: matches none of the allowed forms`];
  }
  if (schema.enum && !schema.enum.some((e) => e === value)) {
    return [`${path}: one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}`];
  }
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (types.length === 0) return [];
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const fits = types.some((t) =>
    t === 'integer' ? typeof value === 'number' && Number.isInteger(value) : t === 'number' ? typeof value === 'number' && Number.isFinite(value) : t === kind,
  );
  if (!fits) return [`${path}: expected ${types.join(' or ')}`];
  const problems: string[] = [];
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) problems.push(`${path}: at least ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) problems.push(`${path}: at most ${schema.maximum}`);
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) problems.push(`${path}: at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) problems.push(`${path}: at most ${schema.maxLength} characters`);
    if (schema.pattern !== undefined && !new RegExp(schema.pattern, 'u').test(value)) problems.push(`${path}: does not match ${schema.pattern}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) problems.push(`${path}: at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) problems.push(`${path}: at most ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => problems.push(...checkInput(schema.items as JsonSchema, item, `${path}[${i}]`, depth + 1)));
  }
  if (kind === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(record, key) || record[key] === undefined) problems.push(`${path}.${key}: required`);
    }
    for (const [key, item] of Object.entries(record)) {
      const prop = schema.properties && Object.prototype.hasOwnProperty.call(schema.properties, key) ? schema.properties[key] : undefined;
      if (prop) problems.push(...checkInput(prop, item, `${path}.${key}`, depth + 1));
      else if (schema.additionalProperties === false) problems.push(`${path}.${key}: not allowed`);
    }
  }
  return problems;
}
