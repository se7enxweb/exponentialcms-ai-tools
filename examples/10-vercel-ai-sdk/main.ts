// The tools in the shape of the Vercel AI SDK (generateText({ tools })), for versions 5 and 4.
import assert from 'node:assert/strict';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, toVercelAiTools, type ToolSet, type VercelAiHelpers } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';
// in your app: import { tool, jsonSchema } from 'ai';
import { aiTool as tool, jsonSchema, type AiTool } from '../_mock/frameworks.js';

const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: contentSite().fetch });
const set: ToolSet = createContentTools(client, { maxResults: 5 });

const helpers: VercelAiHelpers<AiTool> = { tool, jsonSchema };
const tools = toVercelAiTools(set, helpers);
show(Object.keys(tools));
assert.deepEqual(Object.keys(tools), ['exp_get_node', 'exp_list_children', 'exp_search', 'exp_content_classes']);
assert.ok(tools['exp_search']?.inputSchema, 'version 5 (default): inputSchema');

// what the SDK does when the model calls a tool: execute(input, { abortSignal, toolCallId, messages })
const answer = (await tools['exp_search']?.execute({ text: 'lentil' }, { abortSignal: new AbortController().signal, toolCallId: 'call_1', messages: [] })) as { totalCount: number };
assert.equal(answer.totalCount, 1);

// the SDK's abort signal reaches the request
const controller = new AbortController();
controller.abort();
await assert.rejects(tools['exp_get_node']?.execute({ nodeId: 2 }, { abortSignal: controller.signal }) ?? Promise.resolve());

// version 4 calls the schema `parameters`
const v4 = toVercelAiTools(set, { tool, jsonSchema, version: 4 });
assert.ok(v4['exp_search']?.parameters && !v4['exp_search'].inputSchema);
