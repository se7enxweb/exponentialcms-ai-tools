// The connection to Exponential Tron's HTTP transport: initialize, list the tools, call one, and what fails how.
import assert from 'node:assert/strict';
import { createTronConnection, TRON_PROTOCOL_VERSION, TRON_PROTOCOL_VERSIONS, TronError, type TronConnection, type TronConnectionOptions } from '@exponentialcms/ai-tools';
import { mockTron } from '../_mock/tron.js';
import { show } from '../_mock/site.js';

const tron = mockTron({ pageSize: 3 });
const options: TronConnectionOptions = {
  url: 'https://www.example.com/tron/mcp',
  token: async () => 'tron_agent_token', // read from a secret store when needed
  fetch: tron.fetch,
  timeoutMs: 10_000,
  clientName: 'docs-example',
};
const connection: TronConnection = createTronConnection(options);

const hello = await connection.initialize();
show(hello);
assert.equal(hello.protocolVersion, TRON_PROTOCOL_VERSION);
assert.ok(TRON_PROTOCOL_VERSIONS.includes(hello.protocolVersion));
await connection.initialize(); // once only: the second call reuses the first answer
assert.equal(tron.requests.filter((r) => r.method === 'initialize').length, 1);

// tools/list is paged by tron; listTools() follows the cursors (here 4 tools on pages of 3)
const tools = await connection.listTools();
assert.equal(tools.length, 4);
assert.equal(tron.requests.filter((r) => r.method === 'tools/list').length, 2);
// every request after initialize names the negotiated version
assert.equal(tron.requests.at(-1)?.headers['MCP-Protocol-Version'], '2025-11-25');

const result = await connection.callTool('content_node_read', { nodeId: 80 });
show(result);
assert.deepEqual(result.structuredContent, { node: { id: 80, name: 'Ten minutes of mobility' } });

// without allowWrite the connection calls read-only tools only: a write, or a tool tron does not list, is refused
// before it is sent
await assert.rejects(connection.callTool('ticket_create', { title: 'x', priority: 'low' }), (e) => e instanceof TronError && /changes something/.test(e.message));
await assert.rejects(connection.callTool('no_such_tool', {}), (e) => e instanceof TronError && /counts as a write/.test(e.message));
assert.equal(tron.requests.filter((r) => r.method === 'tools/call').length, 1);

// failures are TronErrors with status (HTTP) and code (JSON-RPC)
const writing = createTronConnection({ ...options, allowWrite: true });
await assert.rejects(writing.callTool('no_such_tool', {}), (e) => e instanceof TronError && e.code === -32602 && e.status === 200);
const wrongToken = createTronConnection({ ...options, token: 'revoked' });
await assert.rejects(wrongToken.listTools(), (e) => e instanceof TronError && e.status === 401 && /expired or revoked/.test(e.message));

// unsafe settings are refused when the connection is created
assert.throws(() => createTronConnection({ ...options, url: 'http://www.example.com/tron/mcp' }), /must be https/);
assert.throws(() => createTronConnection({ ...options, url: 'https://agent:secret@www.example.com/tron/mcp' }), /may not carry credentials/);
createTronConnection({ ...options, url: 'http://localhost:8080/tron/mcp' }); // http only for localhost
// a token with a line break is refused before anything is sent
await assert.rejects(createTronConnection({ ...options, token: 'a\nb' }).initialize(), TypeError);
