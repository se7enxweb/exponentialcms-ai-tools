// One agent, both kinds of tools: the read tools on the client and a few of tron's tools, in one tool set.
import assert from 'node:assert/strict';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, createTronConnection, toolList, tronTools, toVercelAiTools, type ExponentialTool } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { mockTron } from '../_mock/tron.js';
import { show } from '../_mock/site.js';
import { aiTool as tool, jsonSchema } from '../_mock/frameworks.js';

const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: contentSite().fetch });
const tron = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: 'tron_agent_token', fetch: mockTron().fetch, allowWrite: true });

const content = createContentTools(client, { maxResults: 10 });
const fromTron = await tronTools(tron, { allowWrite: true, include: (t) => t.name === 'ticket_create' });

// toolList turns the record of createContentTools() into a list, so both kinds go into one set
const all: ExponentialTool<never, unknown>[] = [...toolList(content), ...fromTron];
show(all.map((t) => `${t.name}${t.write ? ' (write)' : ''}`));
assert.equal(all.length, 5);

const set = toVercelAiTools(all, { tool, jsonSchema });

// a stand-in for the model: it searches, then files a ticket about what it found
const found = (await set['exp_search']?.execute({ text: 'soup' })) as { nodes: { name: string; url: string }[] };
const page = found.nodes[0];
assert.ok(page);
const ticket = await set['ticket_create']?.execute({ title: `Check the photo of ${page.name}`, priority: 'low' });
assert.equal(ticket, 'ticket "Check the photo of Green lentil soup" opened');

// two tools of one name are refused (here: the same read tools twice)
assert.throws(() => toVercelAiTools([...toolList(content), ...toolList(content)], { tool, jsonSchema }), /two tools are named exp_get_node/);
// a prefix keeps two sites apart in one agent
const shop = createContentTools(client, { prefix: 'shop_' });
assert.equal(Object.keys(toVercelAiTools([...toolList(content), ...toolList(shop)], { tool, jsonSchema })).length, 8);
