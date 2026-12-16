// Runtime cases of @exponentialcms/ai-tools: run by exponentialcms-ci's runtime matrix in Node.js, Bun, Deno and
// workerd against its echo server. They use the built package and nothing but each runtime's own fetch, AbortSignal
// (timeout, any) and JSON: the tron connection over real HTTP, the read tools through @exponentialcms/client, and the
// write gate (allowWrite), which must hold in every runtime.
/* global fetch, AbortSignal, Response */
import { apiKey, createClient } from '@exponentialcms/client';
import { TronError, createContentTools, createTronConnection, tronTools } from '../../dist/esm/index.js';

// a tron of a few lines for the write gate: initialize, tools/list (one read, one write), tools/call
function fakeTron() {
  const calls = [];
  const fetch = async (_url, init) => {
    const body = JSON.parse(String(init.body));
    let result;
    if (body.method === 'initialize') result = { protocolVersion: '2025-11-25' };
    else if (body.method === 'tools/list') {
      result = {
        tools: [
          { name: 'content_node_read', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
          { name: 'content_node_trash', inputSchema: { type: 'object' }, annotations: { destructiveHint: true } },
        ],
      };
    } else {
      calls.push(body.params.name);
      result = { content: [{ type: 'text', text: 'done' }], structuredContent: { called: body.params.name } };
    }
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }), { headers: { 'content-type': 'application/json' } });
  };
  return { fetch, calls };
}

export default [
  {
    name: 'tron: a JSON-RPC POST over the runtime\'s fetch; an answer that is not JSON-RPC is a TronError',
    async run({ base, assert }) {
      // the echo server answers GraphQL-shaped JSON at /api/graphql: not an answer to the request's id
      const tron = createTronConnection({ url: `${base}/api/graphql`, token: 'tron_runtime_test' });
      const error = await assert.rejects(() => tron.initialize(), (e) => e instanceof TronError);
      assert.equal(error.status, 200);
      assert.match(error.message, /another request|without a result|not a JSON-RPC/);
      const log = await (await fetch(`${base}/log`)).json();
      const seen = log.filter((r) => r.path === '/api/graphql').at(-1);
      assert.equal(seen.method, 'POST');
      assert.equal(seen.contentType, 'application/json');
    },
  },
  {
    name: 'tron: an HTTP error status is a TronError with that status',
    async run({ base, assert }) {
      const tron = createTronConnection({ url: `${base}/api/graphql?status=503`, token: 'tron_runtime_test' });
      const error = await assert.rejects(() => tron.listTools(), (e) => e instanceof TronError);
      assert.equal(error.status, 503);
    },
  },
  {
    name: 'tron: timeoutMs stops a slow answer (AbortSignal.timeout and AbortSignal.any)',
    async run({ base, assert }) {
      const tron = createTronConnection({ url: `${base}/slow?ms=3000`, token: 'tron_runtime_test', timeoutMs: 150 });
      const started = Date.now();
      await assert.rejects(() => tron.initialize(), (e) => e instanceof TronError && e.status === undefined && /could not be reached/.test(e.message));
      assert.ok(Date.now() - started < 2500, 'the timeout did not stop the request in time');
    },
  },
  {
    name: 'write gate: without allowWrite no write tool is offered or called; with it, it is',
    async run({ assert }) {
      const readOnly = fakeTron();
      const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 't', fetch: readOnly.fetch });
      const offered = await tronTools(connection);
      assert.deepEqual(offered.map((t) => t.name), ['content_node_read']);
      await assert.rejects(() => tronTools(connection, { allowWrite: true }), (e) => e instanceof TypeError);
      await assert.rejects(() => connection.callTool('content_node_trash', {}), (e) => e instanceof TronError && /changes something/.test(e.message));
      assert.deepEqual(await offered[0].execute({}), { called: 'content_node_read' });
      assert.deepEqual(readOnly.calls, ['content_node_read']);

      const writing = fakeTron();
      const writer = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 't', fetch: writing.fetch, allowWrite: true });
      const all = await tronTools(writer, { allowWrite: true });
      assert.deepEqual(all.map((t) => [t.name, t.write]), [['content_node_read', false], ['content_node_trash', true]]);
      assert.deepEqual(await all[1].execute({}), { called: 'content_node_trash' });
      assert.deepEqual(writing.calls, ['content_node_trash']);
    },
  },
  {
    name: 'read tools: a query through the client carries the API key; the model\'s value is a variable',
    async run({ base, assert }) {
      await fetch(`${base}/log/reset`, { method: 'POST' });
      const client = createClient({ url: base, siteaccess: 'site', auth: apiKey('expk_runtime_test'), retry: false });
      let answer;
      const seen = { request: async (document, variables, options) => (answer = await client.request(document, variables, options)) };
      const tools = createContentTools(seen);
      // the echo server answers { echo } instead of { node }: the tool answers no node, after a real round trip
      assert.deepEqual(await tools.get_node.execute({ urlAlias: 'about/company' }), { node: null });
      assert.equal(answer.echo.authorization, 'present');
      assert.equal(answer.echo.siteaccess, 'site');
      assert.ok(!answer.echo.query.includes('about/company'), 'the URL alias is in the query text');
      assert.ok(JSON.stringify(answer.echo.variables).includes('about/company'), `variables: ${JSON.stringify(answer.echo.variables)}`);
      const log = await (await fetch(`${base}/log`)).json();
      assert.equal(log.filter((r) => r.path === '/api/graphql' && r.method === 'POST').length, 1);
    },
  },
  {
    name: 'read tools: the caller\'s AbortSignal reaches the request',
    async run({ base, assert }) {
      const client = createClient({ url: base, siteaccess: 'site', retry: false, headers: { 'X-Echo-Delay': '3000' } });
      const tools = createContentTools(client);
      const started = Date.now();
      await assert.rejects(() => tools.search.execute({ text: 'soup' }, { signal: AbortSignal.timeout(150) }));
      assert.ok(Date.now() - started < 2500, 'the signal did not stop the request in time');
    },
  },
];
