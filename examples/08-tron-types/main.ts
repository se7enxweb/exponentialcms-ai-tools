// TypeScript input types of tron's tools, and a caller the compiler checks against them.
import assert from 'node:assert/strict';
import { createTronConnection, schemaToType, tronToolTypes, typedTronCaller } from '@exponentialcms/ai-tools';
import { demoTronTools, mockTron } from '../_mock/tron.js';
import { show } from '../_mock/site.js';

// schemaToType: one JSON schema as a TypeScript type
assert.equal(schemaToType({ type: 'string', enum: ['low', 'high'] }), '"low" | "high"');
assert.equal(schemaToType({ type: 'array', items: { type: ['string', 'null'] } }), '(string | null)[]');
assert.equal(schemaToType({ type: 'object', properties: { nodeId: { type: 'integer' } }, required: ['nodeId'] }), '{\n  "nodeId": number;\n}');

// tronToolTypes: the module exponential-tron-types writes
const source = tronToolTypes(demoTronTools);
show(source);
assert.match(source, /export interface TronToolInputs \{/);
assert.match(source, /"content_node_read": \{\n {4}\/\*\* The node id \*\/\n {4}"nodeId": number;/);
assert.match(source, /export const TRON_WRITE_TOOLS = \["content_node_trash", "ticket_create"\] as const;/);

// the generated interface (written by hand here, as the file above would declare it)
interface TronToolInputs {
  content_node_read: { nodeId: number };
  ticket_create: { title: string; priority?: 'low' | 'normal' | 'high' };
}
const tron = mockTron();
// ticket_create changes something: the connection calls it only when made with allowWrite: true
const call = typedTronCaller<TronToolInputs>(createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 'tron_agent_token', fetch: tron.fetch, allowWrite: true }));
const result = await call('ticket_create', { title: 'Broken link', priority: 'normal' });
assert.equal(result.content[0]?.text, 'ticket "Broken link" opened');
// @ts-expect-error: the compiler refuses an input tron's schema does not allow
await call('content_node_read', { nodeId: 'two' }).catch(() => undefined);
