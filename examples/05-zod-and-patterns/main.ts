// JSON schemas as Zod schemas (for Mastra and older LangChain), and how patterns from the server are handled.
import assert from 'node:assert/strict';
import { z } from 'zod';
import { compilePattern, toZod, type JsonSchema, type ZodLike } from '@exponentialcms/ai-tools';
import { show } from '../_mock/site.js';

const schema: JsonSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', minLength: 1, maxLength: 200, description: 'The words to look for' },
    limit: { type: 'integer', minimum: 1, maximum: 20 },
    sort: { type: 'string', enum: ['name', 'published'] },
  },
  required: ['text'],
  additionalProperties: false,
};

// pass your own z: this package imports no Zod
const zod: ZodLike = z as unknown as ZodLike;
const zodSchema = toZod(schema, zod) as z.ZodTypeAny;
assert.equal(zodSchema.safeParse({ text: 'pasta', limit: 5 }).success, true);
assert.equal(zodSchema.safeParse({ text: '', limit: 5 }).success, false);
assert.equal(zodSchema.safeParse({ text: 'pasta', limit: 2.5 }).success, false);
assert.equal(zodSchema.safeParse({ text: 'pasta', other: 1 }).success, false); // additionalProperties: false is strict
show(zodSchema.description ?? '(object)', Object.keys((zodSchema as z.AnyZodObject).shape));

// an object without additionalProperties: false keeps unknown keys (passthrough)
const open = toZod({ type: 'object', properties: { a: { type: 'string' } } }, zod) as z.ZodTypeAny;
assert.deepEqual(open.parse({ a: 'x', b: 1 }), { a: 'x', b: 1 });

// patterns: compiled when JavaScript can run them safely, else left to the server (which checks every input again)
assert.ok(compilePattern('^[A-Za-z0-9_]{1,100}$') instanceof RegExp);
assert.equal(compilePattern('(a+)+$'), null);        // nested quantifiers: catastrophic backtracking
assert.equal(compilePattern('(a|aa)*$'), null);      // repeated alternation
assert.equal(compilePattern('\\A[a-z]+\\z'), null);   // PHP syntax: does not compile in JavaScript
assert.equal(compilePattern(42), null);              // not a string
