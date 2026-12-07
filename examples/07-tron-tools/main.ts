// tron's tools as tools of this package: writes neither offered nor called unless allowWrite, input checked, answers bounded.
import assert from 'node:assert/strict';
import { createTronConnection, isTronWriteTool, tronAnswer, tronTools, TronError, ToolInputError, type TronCallResult, type TronToolInfo, type TronToolsOptions } from '@exponentialcms/ai-tools';
import { demoTronTools, mockTron } from '../_mock/tron.js';
import { show } from '../_mock/site.js';

const tron = mockTron();
const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 'tron_agent_token', fetch: tron.fetch });

// the default: read-only tools only (tron marks them with readOnlyHint)
const readOnly = await tronTools(connection);
show(readOnly.map((t) => t.name));
assert.deepEqual(readOnly.map((t) => t.name), ['content_node_read', 'api_graphql']);
assert.ok(readOnly.every((t) => !t.write));

// a write tool is refused, offered or called, unless allowWrite is set
await assert.rejects(tronTools(connection, { allowWrite: true }), TypeError);
await assert.rejects(connection.callTool('ticket_create', { title: 'x', priority: 'low' }), (e) => e instanceof TronError && /changes something/.test(e.message));

// writes only when you ask, on the connection and on tronTools(), and best narrowed down with include
const writing = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 'tron_agent_token', fetch: tron.fetch, allowWrite: true });
const options: TronToolsOptions = { allowWrite: true, include: (t: TronToolInfo) => t.name.startsWith('ticket_') || t.annotations?.readOnlyHint === true, maxAnswerLength: 200 };
const withTickets = await tronTools(writing, options);
assert.deepEqual(withTickets.map((t) => [t.name, t.write]), [['content_node_read', false], ['api_graphql', false], ['ticket_create', true]]);

// input is checked against tron's own schema before the call
const ticket = withTickets.find((t) => t.name === 'ticket_create');
assert.ok(ticket);
await assert.rejects(ticket.execute({ title: 'x', priority: 'urgent' } as never), ToolInputError);
assert.equal(await ticket.execute({ title: 'The menu is broken', priority: 'high' } as never), 'ticket "The menu is broken" opened');

// isTronWriteTool: anything not marked read-only counts as a write
assert.equal(isTronWriteTool(demoTronTools[0] as TronToolInfo), false);
assert.equal(isTronWriteTool({ name: 'x_y', inputSchema: {} }), true);

// tronAnswer: structured content first, else the text, cut to a length; an error answer throws
const structured: TronCallResult = { content: [{ type: 'text', text: 'node 2' }], structuredContent: { id: 2 } };
assert.deepEqual(tronAnswer(structured), { id: 2 });
const long: TronCallResult = { content: [{ type: 'text', text: 'x'.repeat(50) }] };
assert.equal(tronAnswer(long, 10), `${'x'.repeat(10)}\n[cut at 10 characters]`);
assert.throws(() => tronAnswer({ content: [{ type: 'text', text: 'no rights' }], isError: true }), TronError);
