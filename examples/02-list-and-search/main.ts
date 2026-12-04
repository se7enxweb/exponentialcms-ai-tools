// Listing below a node and searching, with the options that bound what a model can ask for.
import assert from 'node:assert/strict';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, ToolInputError, type ContentToolsOptions, type ListChildrenInput, type SearchInput } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';

const site = contentSite();
const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: site.fetch });
const options: ContentToolsOptions = { maxResults: 2, language: 'eng-GB', prefix: 'site_' };
const tools = createContentTools(client, options);
assert.equal(tools.search.name, 'site_search');

// the recipes below node 60, newest first
const input: ListChildrenInput = { parentId: 60, classes: ['ng_recipe'], sort: 'published', limit: 2 };
const list = await tools.list_children.execute(input);
show(list.totalCount, list.nodes.map((n) => n.name));
assert.equal(list.totalCount, 3);
assert.deepEqual(list.nodes.map((n) => n.name), ['Pasta salad', 'Green lentil soup']);
const vars = site.requests[0]?.variables ?? {};
assert.equal(vars['listSortField'], 'PUBLISHED');
assert.equal(vars['listSortOrder'], 'DESC');
assert.equal(vars['listLanguage'], 'eng-GB');

// the whole subtree of the home page, to depth 2, page 2
const subtree = await tools.list_children.execute({ parentId: 2, depth: 2, limit: 2, offset: 2 });
assert.equal(subtree.totalCount, 6);
assert.equal(subtree.nodes.length, 2);

// a limit above maxResults is refused before anything is sent, so the model can correct itself
await assert.rejects(tools.list_children.execute({ parentId: 60, limit: 50 }), (e) => e instanceof ToolInputError && /at most 2/.test(e.message));

// search: words, classes, below some nodes, published after a date
const query: SearchInput = { text: 'pasta', classes: ['ng_recipe'], subtree: [60], publishedAfter: '2026-04-01' };
const found = await tools.search.execute(query);
show(found);
assert.equal(found.totalCount, 1);
assert.equal(found.nodes[0]?.name, 'Pasta salad');

// without a limit, a list answers min(10, maxResults) items
const two = await tools.search.execute({ text: 'pasta' });
assert.equal(two.nodes.length, 2);
assert.equal(site.requests.at(-1)?.variables?.['searchLimit'], 2);
