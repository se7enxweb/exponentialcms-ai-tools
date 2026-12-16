import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import {
  createContentTools,
  createTronConnection,
  schemaToType,
  toLangChainTools,
  toMastraTools,
  toVercelAiTools,
  tronAnswer,
  tronTools,
  tronToolTypes,
  typedTronCaller,
  TronError,
  type TronToolInfo,
} from '../src/index.js';
import { main } from '../src/cli.js';

const TOOLS: TronToolInfo[] = [
  { name: 'content_node_read', description: 'Read a node', inputSchema: { type: 'object', properties: { nodeId: { type: 'integer', minimum: 1 } }, required: ['nodeId'] }, annotations: { readOnlyHint: true } },
  { name: 'content_node_trash', description: 'Trash */ a node', inputSchema: { type: 'object', properties: { nodeId: { type: 'integer' } }, required: ['nodeId'] }, annotations: { destructiveHint: true } },
  { name: 'Bad Name', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
];

interface Seen {
  headers: Record<string, string>;
  body: { id: number; method: string; params?: Record<string, unknown> };
}

function server(handle: (body: Seen['body']) => { status?: number; result?: unknown; error?: unknown; id?: unknown; raw?: string }) {
  const seen: Seen[] = [];
  const fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init.body)) as Seen['body'];
    seen.push({ headers: init.headers as Record<string, string>, body });
    const out = handle(body);
    const text = out.raw ?? JSON.stringify({ jsonrpc: '2.0', id: out.id ?? body.id, ...(out.error ? { error: out.error } : { result: out.result }) });
    return new Response(text, { status: out.status ?? 200 });
  };
  return { seen, fetch };
}

function tron(pages: TronToolInfo[][] = [TOOLS]) {
  return server((body) => {
    if (body.method === 'initialize') return { result: { protocolVersion: '2025-11-25', serverInfo: { name: 'tron', version: '0.0.0.13' } } };
    if (body.method === 'tools/list') {
      const index = Number(body.params?.['cursor'] ?? 0);
      return { result: { tools: pages[index] ?? [], ...(index + 1 < pages.length ? { nextCursor: String(index + 1) } : {}) } };
    }
    if (body.method === 'tools/call') {
      return { result: { content: [{ type: 'text', text: `called ${String(body.params?.['name'])}` }], structuredContent: { args: body.params?.['arguments'] } } };
    }
    return { error: { code: -32601, message: 'no such method' } };
  });
}

test('the connection signs in, initializes once and pages through the tools', async () => {
  const s = tron([[TOOLS[0] as TronToolInfo], [TOOLS[1] as TronToolInfo]]);
  const connection = createTronConnection({ url: 'https://site.test/tron/mcp', token: () => 'tok', fetch: s.fetch });
  const tools = await connection.listTools();
  assert.deepEqual(tools.map((t) => t.name), ['content_node_read', 'content_node_trash']);
  await connection.listTools();
  assert.equal(s.seen.filter((x) => x.body.method === 'initialize').length, 1);
  assert.equal(s.seen[0]?.headers['Authorization'], 'Bearer tok');
  assert.equal(s.seen[0]?.headers['MCP-Protocol-Version'], undefined);
  assert.equal(s.seen[1]?.headers['MCP-Protocol-Version'], '2025-11-25');
});

test('the connection refuses unsafe settings and wrong answers', async () => {
  assert.throws(() => createTronConnection({ url: 'http://site.test/mcp', token: 't' }), /https/);
  assert.throws(() => createTronConnection({ url: 'https://u:p@site.test/mcp', token: 't' }), /credentials/);
  assert.throws(() => createTronConnection({ url: 'nope', token: 't' }), /not a URL/);
  createTronConnection({ url: 'http://localhost:8080/mcp', token: 't' });
  const s = tron();
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 'a\nb', fetch: s.fetch }).listTools(), /one line/);
  const denied = server(() => ({ status: 401, raw: '' }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: denied.fetch }).listTools(), (e: unknown) => e instanceof TronError && e.status === 401);
  const other = server(() => ({ id: 999, result: {} }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: other.fetch }).initialize(), /another request/);
  const notJson = server(() => ({ raw: '<html>' }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: notJson.fetch }).initialize(), /not JSON/);
  const rpcError = server((b) => (b.method === 'initialize' ? { result: { protocolVersion: '2025-11-25' } } : { error: { code: -32602, message: 'bad' } }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: rpcError.fetch }).callTool('x', {}), (e: unknown) => e instanceof TronError && e.code === -32602);
  const endless = server((b) => (b.method === 'initialize' ? { result: { protocolVersion: '2025-11-25' } } : { result: { tools: [], nextCursor: String(Math.random()) } }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: endless.fetch }).listTools(), /more than 100 pages/);
  const down = async (): Promise<Response> => {
    throw new Error('ECONNREFUSED');
  };
  const c = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: down });
  await assert.rejects(c.initialize(), /could not be reached/);
  await assert.rejects(c.initialize(), /could not be reached/); // a failed initialize is tried again
});

test('tronTools leaves out writes and bad names, and checks the input against tron\'s schema', async () => {
  const s = tron();
  const connection = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch });
  const read = await tronTools(connection);
  assert.deepEqual(read.map((t) => t.name), ['content_node_read']);
  assert.deepEqual(await read[0]?.execute({ nodeId: 2 } as never), { args: { nodeId: 2 } });
  await assert.rejects(read[0]?.execute({ nodeId: 0 } as never) ?? Promise.resolve(), /at least 1/);
  const writing = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch, allowWrite: true });
  const all = await tronTools(writing, { allowWrite: true });
  assert.deepEqual(all.map((t) => [t.name, t.write]), [['content_node_read', false], ['content_node_trash', true]]);
  const only = await tronTools(writing, { allowWrite: true, include: (t) => t.name.endsWith('trash') });
  assert.equal(only.length, 1);
});

test('without allowWrite no write tool is offered or executed', async () => {
  const s = tron();
  const connection = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch });
  assert.equal(connection.allowWrite, false);
  // offered: tronTools() leaves the write out, with or without include
  const offered = await tronTools(connection, { include: () => true });
  assert.deepEqual(offered.map((t) => t.name), ['content_node_read']);
  assert.ok(offered.every((t) => !t.write));
  // asked for anyway: refused before anything is listed or sent
  const before = s.seen.length;
  await assert.rejects(tronTools(connection, { allowWrite: true }), (e: unknown) => e instanceof TypeError && /allowWrite: true/.test(e.message));
  assert.equal(s.seen.length, before);
  // executed directly: the write never reaches tools/call
  await assert.rejects(connection.callTool('content_node_trash', { nodeId: 2 }), (e: unknown) => e instanceof TronError && /changes something/.test(e.message));
  // a tool tron does not list counts as a write
  await assert.rejects(connection.callTool('content_node_unlisted', {}), (e: unknown) => e instanceof TronError && /counts as a write/.test(e.message));
  // the typed caller goes through the same connection, so it is refused too
  const call = typedTronCaller<{ content_node_trash: { nodeId: number } }>(connection);
  await assert.rejects(call('content_node_trash', { nodeId: 2 }), /changes something/);
  assert.equal(s.seen.filter((x) => x.body.method === 'tools/call').length, 0);
});

test('a read tool works without allowWrite; a fresh connection lists the tools once before its first call', async () => {
  const s = tron();
  const connection = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch });
  const result = await connection.callTool('content_node_read', { nodeId: 2 });
  assert.deepEqual(result.structuredContent, { args: { nodeId: 2 } });
  await connection.callTool('content_node_read', { nodeId: 3 });
  assert.deepEqual(s.seen.map((x) => x.body.method), ['initialize', 'tools/list', 'tools/call', 'tools/call']);
  const [tool] = await tronTools(connection);
  assert.deepEqual(await tool?.execute({ nodeId: 4 } as never), { args: { nodeId: 4 } });
});

test('with allowWrite on the connection and on tronTools a write tool is offered and executed', async () => {
  const s = tron();
  const connection = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch, allowWrite: true });
  assert.equal(connection.allowWrite, true);
  // the connection alone does not offer writes to an agent: tronTools() still needs its own allowWrite
  assert.deepEqual((await tronTools(connection)).map((t) => t.name), ['content_node_read']);
  const tools = await tronTools(connection, { allowWrite: true });
  const trash = tools.find((t) => t.name === 'content_node_trash');
  assert.ok(trash?.write);
  assert.deepEqual(await trash?.execute({ nodeId: 2 } as never), { args: { nodeId: 2 } });
  const direct = await connection.callTool('content_node_trash', { nodeId: 5 });
  assert.deepEqual(direct.structuredContent, { args: { nodeId: 5 } });
  assert.deepEqual(s.seen.filter((x) => x.body.method === 'tools/call').map((x) => x.body.params?.['name']), ['content_node_trash', 'content_node_trash']);
});

test('tronAnswer prefers structured content, cuts long text, throws on tool errors', () => {
  assert.deepEqual(tronAnswer({ content: [], structuredContent: { a: 1 } }), { a: 1 });
  assert.equal(tronAnswer({ content: [{ type: 'text', text: 'abcdef' }] }, 3), 'abc\n[cut at 3 characters]');
  assert.throws(() => tronAnswer({ content: [{ type: 'text', text: 'denied' }], isError: true }), /denied/);
});

test('tronToolTypes writes input types that cannot be broken by tron\'s texts', () => {
  const source = tronToolTypes(TOOLS);
  assert.match(source, /"content_node_read": \{\n {4}"nodeId": number;\n {2}\};/);
  assert.ok(!source.includes('Bad Name'));
  assert.ok(source.includes('Trash *\\/ a node'));
  assert.match(source, /TRON_WRITE_TOOLS = \["content_node_trash"\] as const/);
  assert.equal(schemaToType({ type: 'array', items: { enum: ['a', 'b'] } }), '("a" | "b")[]');
  assert.equal(schemaToType({ type: ['string', 'null'] }), 'string | null');
  assert.equal(schemaToType({ type: 'object', properties: { 'a-b': { type: 'boolean' } } }), '{\n  "a-b"?: boolean;\n}');
});

test('typedTronCaller passes the call through', async () => {
  const s = tron();
  const call = typedTronCaller<{ content_node_read: { nodeId: number } }>(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch }));
  const result = await call('content_node_read', { nodeId: 5 });
  assert.deepEqual(result.structuredContent, { args: { nodeId: 5 } });
});

test('the CLI never takes the token on the command line', async () => {
  await assert.rejects(main(['--url', 'https://s/mcp', '--token', 'x'], {}), /never on the command line/);
  await assert.rejects(main([], {}), /--url/);
  await assert.rejects(main(['--url', 'https://s/mcp'], {}), /token/);
  assert.match(await main(['--help'], {}), /exponential-tron-types/);
});

test('the adapters hand the tools to the frameworks', async () => {
  const client = { async request<T>(): Promise<T> { return { search: { totalCount: 0, nodes: [] } } as T; } };
  const tools = createContentTools(client);
  const ai = toVercelAiTools(tools, { tool: (d) => d, jsonSchema: (s) => ({ wrapped: s }) });
  const search = ai['exp_search'] as { inputSchema: unknown; execute: (i: unknown, c?: unknown) => Promise<unknown> };
  assert.deepEqual((search.inputSchema as { wrapped: unknown }).wrapped, tools.search.inputSchema);
  assert.deepEqual(await search.execute({ text: 'x' }, { abortSignal: new AbortController().signal }), { totalCount: 0, nodes: [] });
  const v4 = toVercelAiTools(tools, { tool: (d) => d, jsonSchema: (s) => s, version: 4 });
  assert.ok('parameters' in (v4['exp_search'] as object));
  const lc = toLangChainTools(tools, { tool: (func, fields) => ({ func, fields }) });
  assert.equal(lc.length, 4);
  assert.equal(await lc.find((t) => (t as { fields: { name: string } }).fields.name === 'exp_search')?.func({ text: 'x' }), '{"totalCount":0,"nodes":[]}');
  const lcZod = toLangChainTools(tools, { tool: (func, fields) => ({ func, fields }), z });
  assert.equal((lcZod[0]?.fields.schema as z.ZodTypeAny).safeParse({}).success, true);
  const mastra = toMastraTools(tools, { createTool: (d) => d, z });
  const m = mastra['exp_search'] as { execute: (...a: unknown[]) => Promise<unknown>; inputSchema: z.ZodTypeAny };
  assert.deepEqual(await m.execute({ context: { text: 'x' }, runtimeContext: {} }), { totalCount: 0, nodes: [] });
  assert.deepEqual(await m.execute({ text: 'x' }, {}), { totalCount: 0, nodes: [] });
  assert.equal(m.inputSchema.safeParse({}).success, false);
  await assert.rejects(m.execute({ context: {}, mastra: {} }), /required/);
  assert.throws(() => toVercelAiTools([tools.search, tools.search], { tool: (d) => d, jsonSchema: (s) => s }), /two tools/);
});

test('review: the protocol version is negotiated and sent afterwards', async () => {
  const s = server((b) => (b.method === 'initialize' ? { result: { protocolVersion: '2025-06-18' } } : { result: { tools: [] } }));
  const c = createTronConnection({ url: 'https://s/mcp', token: 't', fetch: s.fetch });
  await c.listTools();
  assert.equal(s.seen[1]?.headers['MCP-Protocol-Version'], '2025-06-18');
  const old = server(() => ({ result: { protocolVersion: '2024-11-05' } }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: old.fetch }).initialize(), /speaks protocol 2024-11-05/);
});

test('review: malformed answers are TronErrors, not TypeErrors', async () => {
  const nullBody = server(() => ({ raw: 'null' }));
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: nullBody.fetch }).initialize(), TronError);
  assert.equal(tronAnswer({} as never), '');
  assert.equal(tronAnswer({ content: [{ type: 'text' }] } as never), '');
  const big = { rows: Array.from({ length: 100 }, (_, i) => ({ i, text: 'x'.repeat(50) })) };
  const cutAnswer = tronAnswer({ content: [], structuredContent: big }, 500);
  assert.equal(typeof cutAnswer, 'string');
  assert.match(String(cutAnswer), /\[cut at 500 characters\]$/);
});

test('review: tron texts and values cannot inject code into the generated types', () => {
  const evil: TronToolInfo[] = [
    {
      name: 'evil_tool',
      description: 'a b */ console.log(1) /*',
      inputSchema: {
        type: 'object',
        properties: {
          x: { enum: [['x;\n}\nconsole.log("pwned");\nexport interface Y {\n  b'], 1, Number.POSITIVE_INFINITY, null, true] } as never,
          y: { const: 'c"d' },
          z: { description: { toString: () => '*/ alert(1)' } } as never,
        },
        required: 'x' as never,
      },
      annotations: { readOnlyHint: true },
    },
  ];
  const source = tronToolTypes(evil);
  assert.ok(!/^\s*console\.log/m.test(source), source);
  assert.ok(!source.includes('alert(1)'));
  assert.match(source, /"x"\?: unknown \| 1 \| number \| null \| true;/);
  assert.match(source, /"y"\?: "c\\"d";/);
  assert.ok(!source.includes(' '));
});

test('a redirect is never followed: fetch gets redirect manual (workerd refuses error) and a 3xx is a TronError', async () => {
  const modes: unknown[] = [];
  const fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    modes.push(init.redirect);
    return new Response(null, { status: 302, headers: { Location: 'https://elsewhere.test/mcp' } });
  };
  const connection = createTronConnection({ url: 'https://s/mcp', token: 't', fetch });
  await assert.rejects(connection.initialize(), (e: unknown) => e instanceof TronError && e.status === undefined && /redirect, which is refused/.test(e.message));
  assert.deepEqual(modes, ['manual']);
  const opaque = async (): Promise<Response> => {
    const r = new Response(null, { status: 200 });
    Object.defineProperty(r, 'type', { value: 'opaqueredirect' });
    return r;
  };
  await assert.rejects(createTronConnection({ url: 'https://s/mcp', token: 't', fetch: opaque }).initialize(), /redirect, which is refused/);
});
