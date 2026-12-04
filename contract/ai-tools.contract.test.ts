/** The read tools against a real Exponential: EXPONENTIAL_CONTRACT_URL (a demo or test site, never production). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { createContentTools } from '../src/index.js';

const url = process.env['EXPONENTIAL_CONTRACT_URL'];
const skip = url ? false : 'EXPONENTIAL_CONTRACT_URL is not set';

test('get_node, list_children and search answer on the server', { skip }, async () => {
  const tools = createContentTools(createClient({ url: url ?? '' }), { maxResults: 5 });
  const home = await tools.get_node.execute({ urlAlias: '' });
  assert.ok(home.node, 'the home page is readable');
  assert.equal(typeof home.node.id, 'number');
  const parentId = home.node.location?.id ?? 2;
  const children = await tools.list_children.execute({ parentId, limit: 3 });
  assert.ok(children.nodes.length <= 3);
  const found = await tools.search.execute({ text: 'the', limit: 2 });
  assert.ok(found.nodes.length <= 2);
});

const key = process.env['EXPONENTIAL_CONTRACT_KEY'];

test('content_classes answers with a signed-in key', { skip: url && key ? false : 'EXPONENTIAL_CONTRACT_URL and EXPONENTIAL_CONTRACT_KEY are not set' }, async () => {
  const { apiKey } = await import('@exponentialcms/client');
  const tools = createContentTools(createClient({ url: url ?? '', auth: apiKey(key ?? '') }));
  const answer = await tools.content_classes.execute({});
  assert.ok(answer.classes.length > 0);
});
