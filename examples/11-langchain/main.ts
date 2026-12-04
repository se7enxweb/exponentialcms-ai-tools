// The tools for LangChain.js: tool(func, { name, description, schema }), answers as JSON text.
import assert from 'node:assert/strict';
import { z } from 'zod';
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, toLangChainTools, type LangChainHelpers, type ZodLike } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';
// in your app: import { tool } from '@langchain/core/tools';
import { langChainTool as tool, type LangChainTool } from '../_mock/frameworks.js';

const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: contentSite().fetch });
const contentTools = createContentTools(client);

// current @langchain/core takes the JSON schema itself
const helpers: LangChainHelpers<LangChainTool> = { tool };
const tools = toLangChainTools(contentTools, helpers);
assert.deepEqual(tools.map((t) => t.name), ['exp_get_node', 'exp_list_children', 'exp_search', 'exp_content_classes']);
assert.deepEqual(tools[0]?.schema, contentTools.get_node.inputSchema);

// LangChain tools answer strings: the JSON text of the tool's answer
const search = tools.find((t) => t.name === 'exp_search');
const text = await search?.invoke({ text: 'mobility' });
show(text);
assert.equal(JSON.parse(text ?? '{}').nodes[0].name, 'Ten minutes of mobility');

// older @langchain/core wants Zod: pass z, the schema is converted with toZod()
const zodTools = toLangChainTools(contentTools, { tool, z: z as unknown as ZodLike });
const zodSchema = zodTools[2]?.schema as z.ZodTypeAny;
assert.equal(zodSchema.safeParse({ text: 'pasta' }).success, true);
assert.equal(zodSchema.safeParse({}).success, false);
