// The tools for Mastra: createTool({ id, description, inputSchema (Zod), execute }), with both call styles.
import assert from 'node:assert/strict';
import { z } from 'zod';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, mastraInput, toMastraTools, type MastraHelpers, type ZodLike } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';
// in your app: import { createTool } from '@mastra/core/tools';
import { createTool, type MastraTool } from '../_mock/frameworks.js';

const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: contentSite().fetch });
const helpers: MastraHelpers<MastraTool> = { createTool, z: z as unknown as ZodLike };
const tools = toMastraTools(createContentTools(client), helpers);
show(Object.keys(tools));
const getNode = tools['exp_get_node'];
assert.ok(getNode);
assert.equal((getNode.inputSchema as z.ZodTypeAny).safeParse({ nodeId: 2 }).success, true);

// older Mastra: execute({ context, runtimeContext, ... })
const older = (await getNode.execute({ context: { nodeId: 61 }, runtimeContext: {} })) as { node: { name: string } };
assert.equal(older.node.name, 'Articles');
// newer Mastra: execute(inputData, context)
const newer = (await getNode.execute({ nodeId: 60 }, { abortSignal: new AbortController().signal })) as { node: { name: string } };
assert.equal(newer.node.name, 'Recipes');

// mastraInput decides which style a call is ('auto'), or follows the style you set
assert.deepEqual(mastraInput([{ context: { nodeId: 1 }, mastra: {} }]).input, { nodeId: 1 });
assert.deepEqual(mastraInput([{ context: { nodeId: 1 } }]).input, { context: { nodeId: 1 } }); // no Mastra key next to it: the input itself
assert.deepEqual(mastraInput([{ context: { nodeId: 1 } }], 'context').input, { nodeId: 1 });
const signal = new AbortController().signal;
assert.equal(mastraInput([{ nodeId: 1 }, { abortSignal: signal }], 'input').signal, signal);

// fix the style when a tool's own input has a key named context
const fixed = toMastraTools(createContentTools(client), { ...helpers, callStyle: 'input' });
assert.ok(fixed['exp_search']);
