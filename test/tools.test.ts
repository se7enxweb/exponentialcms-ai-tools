import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createClient } from '@exponentialcms/client';
import { checkInput, compilePattern, createContentTools, toZod, ToolInputError, VERSION, type JsonSchema, type ToolClient } from '../src/index.js';

// compile-time: the real client fits the tools
const realClient: ToolClient = createClient({ url: 'https://example.invalid' });
void realClient;

function fake(answer: unknown): ToolClient & { calls: { document: string; variables: Record<string, unknown> | undefined }[] } {
  const calls: { document: string; variables: Record<string, unknown> | undefined }[] = [];
  return {
    calls,
    async request<T>(document: string, variables?: Record<string, unknown>): Promise<T> {
      calls.push({ document, variables });
      return answer as T;
    },
  };
}

const schema: JsonSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer', minimum: 1 },
    name: { type: 'string', maxLength: 3, pattern: '^[a-z]+$' },
    tags: { type: 'array', items: { type: 'string' }, maxItems: 2 },
    sort: { type: 'string', enum: ['a', 'b'] },
  },
  required: ['id'],
  additionalProperties: false,
};

test('checkInput reports every problem', () => {
  assert.deepEqual(checkInput(schema, { id: 1, name: 'abc', tags: ['x'], sort: 'a' }), []);
  const problems = checkInput(schema, { id: 0.5, name: 'ABCD', tags: ['x', 'y', 3], sort: 'c', extra: 1 });
  assert.ok(problems.some((p) => p.includes('input.id')));
  assert.ok(problems.some((p) => p.includes('input.name')));
  assert.ok(problems.some((p) => p.includes('input.tags')));
  assert.ok(problems.some((p) => p.includes('input.sort')));
  assert.ok(problems.some((p) => p.includes('input.extra: not allowed')));
  assert.deepEqual(checkInput(schema, {}), ['input.id: required']);
  assert.deepEqual(checkInput(schema, null), ['input: expected object']);
  assert.deepEqual(checkInput(schema, []), ['input: expected object']);
  // a key named like a prototype member is a plain unknown key
  assert.deepEqual(checkInput(schema, JSON.parse('{"id":1,"__proto__":{"x":1}}')), ['input.__proto__: not allowed']);
  assert.deepEqual(checkInput({ type: 'object', properties: {} }, { constructor: 1 }), []);
  assert.deepEqual(checkInput({ type: 'number' }, Number.NaN), ['input: expected number']);
  assert.deepEqual(checkInput({ anyOf: [{ type: 'string' }, { type: 'integer' }] }, true), ['input: matches none of the allowed forms']);
});

test('toZod builds a Zod schema that accepts and refuses the same', () => {
  const zod = toZod(schema, z) as z.ZodTypeAny;
  assert.equal(zod.safeParse({ id: 2, name: 'ab', sort: 'b' }).success, true);
  assert.equal(zod.safeParse({ id: 2, extra: 1 }).success, false);
  assert.equal(zod.safeParse({ id: 1.5 }).success, false);
  assert.equal(zod.safeParse({ name: 'ab' }).success, false);
  assert.equal(zod.safeParse({ id: 1, tags: ['a', 'b', 'c'] }).success, false);
  const mixed = toZod({ type: ['string', 'null'] }, z) as z.ZodTypeAny;
  assert.equal(mixed.safeParse(null).success, true);
  assert.equal((toZod({ enum: [1, 2] }, z) as z.ZodTypeAny).safeParse(3).success, false);
  let deep: JsonSchema = { type: 'string' };
  for (let i = 0; i < 40; i++) deep = { type: 'array', items: deep };
  assert.throws(() => toZod(deep, z), /nested too deeply/);
});

test('get_node sends the model\'s values as variables only', async () => {
  const client = fake({ node: { id: 1, name: 'Home' } });
  const tools = createContentTools(client);
  assert.equal(tools.get_node.name, 'exp_get_node');
  const out = await tools.get_node.execute({ urlAlias: '") { id } evil: node(id: 1' });
  assert.deepEqual(out, { node: { id: 1, name: 'Home' } });
  assert.ok(!client.calls[0]?.document.includes('evil'));
  assert.deepEqual(Object.values(client.calls[0]?.variables ?? {}).includes('") { id } evil: node(id: 1'), true);
  await assert.rejects(tools.get_node.execute({}), ToolInputError);
  await assert.rejects(tools.get_node.execute({ nodeId: 2, urlAlias: 'x' }), /exactly one/);
  await assert.rejects(tools.get_node.execute({ nodeId: -1 }), /at least 1/);
  await assert.rejects(tools.get_node.execute({ remoteId: 'a b' } as never), /does not match/);
});

test('list_children and search clamp to maxResults and map sorts', async () => {
  const client = fake({ children: { totalCount: 1, nodes: [{ id: 3 }] }, search: { totalCount: 2, nodes: [] } });
  const tools = createContentTools(client, { maxResults: 5, language: 'ger-DE', prefix: 'site_' });
  assert.deepEqual(await tools.list_children.execute({ parentId: 2, sort: 'published' }), { totalCount: 1, nodes: [{ id: 3 }] });
  const raw = client.calls[0]?.variables ?? {};
  const vars = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.replace(/^[a-z]+/, '').replace(/^./, (c) => c.toLowerCase()), v]));
  assert.equal(vars['limit'], 5);
  assert.equal(vars['sortField'], 'PUBLISHED');
  assert.equal(vars['sortOrder'], 'DESC');
  assert.equal(vars['language'], 'ger-DE');
  await assert.rejects(tools.list_children.execute({ parentId: 2, limit: 6 }), /at most 5/);
  await assert.rejects(tools.list_children.execute({ parentId: 2, classes: ['a b'] }), /does not match/);
  assert.deepEqual(await tools.search.execute({ text: 'pasta', limit: 2 }), { totalCount: 2, nodes: [] });
  assert.equal(tools.search.name, 'site_search');
  await assert.rejects(tools.search.execute({ text: '' }), /at least 1 characters/);
  await assert.rejects(tools.search.execute({ text: 'x', publishedAfter: 'yesterday' }), /does not match/);
});

test('content_classes and the options are checked', async () => {
  const client = fake({ contentClasses: [{ identifier: 'article' }] });
  const tools = createContentTools(client, { extraSelection: '... on article { title }' });
  assert.deepEqual(await tools.content_classes.execute({ identifiers: ['article'] }), { classes: [{ identifier: 'article' }] });
  assert.deepEqual(client.calls[0]?.variables, { identifiers: ['article'] });
  assert.throws(() => createContentTools(client, { extraSelection: 'x } y {' }), /unbalanced|selection/);
  assert.throws(() => createContentTools(client, { prefix: 'a-b' }), /prefix/);
  assert.throws(() => createContentTools(client, { maxResults: Number.NaN }), /maxResults/);
  for (const t of Object.values(tools)) assert.equal(t.write, false);
});

test('review: patterns that could backtrack or do not compile are left to the server', () => {
  const start = Date.now();
  assert.deepEqual(checkInput({ type: 'string', pattern: '^(a+)+$' }, `${'a'.repeat(40)}!`), []);
  assert.ok(Date.now() - start < 500);
  assert.equal(compilePattern('^(a|aa)*$'), null);
  assert.equal(compilePattern('\\A[a-z]+\\z'), null);
  assert.ok(compilePattern('^\\d{4}(-\\d{2})?$'));
  assert.deepEqual(checkInput({ type: 'string', pattern: '\\A[a-z]+\\z' }, 'abc'), []);
  // a string of the wrong length is not tested against the pattern at all
  assert.deepEqual(checkInput({ type: 'string', maxLength: 3, pattern: '^a+$' }, 'bbbb'), ['input: at most 3 characters']);
  assert.ok(toZod({ type: 'string', pattern: '\\A[a-z]+\\z' }, z));
});

test('review: const, implicit object schemas, and Zod keeping unlisted keys', () => {
  assert.deepEqual(checkInput({ const: 'a' }, 'b'), ['input: must be "a"']);
  assert.deepEqual(checkInput({ properties: { a: { type: 'string' } }, required: ['a'] }, {}), ['input.a: required']);
  const loose = toZod({ type: 'object', properties: { tool: { type: 'string' }, arguments: { type: 'object' } }, required: ['tool'] }, z) as z.ZodTypeAny;
  assert.deepEqual(loose.parse({ tool: 't', arguments: { nodeId: 2 }, extra: 1 }), { tool: 't', arguments: { nodeId: 2 }, extra: 1 });
  assert.equal((toZod({ const: 3 }, z) as z.ZodTypeAny).safeParse(3).success, true);
});

test('review: tool inputs are bounded', async () => {
  const tools = createContentTools(fake({}));
  await assert.rejects(tools.search.execute({ text: '   ' }), /does not match/);
  await assert.rejects(tools.search.execute({ text: 'x', publishedAfter: '2026-01-01junk' }), /does not match/);
  await assert.rejects(tools.get_node.execute({ nodeId: 2 ** 31 }), /at most/);
});

test('VERSION follows package.json', async () => {
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  assert.equal(VERSION, pkg.version);
});

test('toolList takes the record of createContentTools()', async () => {
  const { toolList } = await import('../src/index.js');
  const list = toolList(createContentTools(fake({})));
  assert.deepEqual(list.map((t) => t.name).sort(), ['exp_content_classes', 'exp_get_node', 'exp_list_children', 'exp_search']);
});
