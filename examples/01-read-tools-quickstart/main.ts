// The 30-second start: read tools on the GraphQL client, called the way an agent framework calls them.
import assert from 'node:assert/strict';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, VERSION, type NodeSummary, type ToolClient } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';

// A client with a read key (scope graphql:read). Remove `fetch` to read a real site.
const site = contentSite();
const client = createClient({ url: 'https://www.example.com', siteaccess: 'site', auth: apiKey('expk_1_read'), fetch: site.fetch });

// Any object with request() is a ToolClient; the client of @exponentialcms/client is one.
const toolClient: ToolClient = client;
const tools = createContentTools(toolClient);

// The keys are short, the names carry the prefix: that is what the model sees.
assert.deepEqual(Object.keys(tools), ['get_node', 'list_children', 'search', 'content_classes']);
assert.equal(tools.get_node.name, 'exp_get_node');
assert.equal(tools.get_node.write, false);
show(tools.get_node.description);

// A model asks for the page at /recipes/pasta-with-spinach:
const { node } = await tools.get_node.execute({ urlAlias: 'recipes/pasta-with-spinach' });
const summary: NodeSummary | null = node;
show(summary);
assert.equal(summary?.name, 'Pasta with spinach');
assert.equal(summary?.location?.parentId, 60);

// by node id, and by the remote id of the location
assert.equal((await tools.get_node.execute({ nodeId: 2 })).node?.name, 'Fit & Healthy');
assert.equal((await tools.get_node.execute({ remoteId: 'demo-80' })).node?.classIdentifier, 'ng_article');
// a node that is not there (or that the key may not read) is null, not an error
assert.equal((await tools.get_node.execute({ nodeId: 999 })).node, null);

// the model's values travel as GraphQL variables, never inside the query text
const sent = site.requests[0];
assert.equal(sent?.variables?.['nodeUrlAlias'], 'recipes/pasta-with-spinach');
assert.doesNotMatch(sent?.query ?? '', /pasta/);
assert.match(VERSION, /^\d+\.\d+\.\d+$/);
