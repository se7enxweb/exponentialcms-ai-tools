# @exponentialcms/ai-tools

[![CI](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml)

Typed tools for AI agents on [Exponential](https://github.com/se7enxweb/exponential):

- **read tools on the GraphQL client**: read a node, list the content below one, search, list the content classes;
- **the tools of Exponential Tron**, the MCP server of Exponential, over its HTTP transport: every call runs as a real
  user of the site, under that user's roles and policies, and is audited;
- **the input types of tron's tools** (`exponential-tron-types`), so calls to tron are checked by the compiler;
- **adapters** for the Vercel AI SDK, LangChain.js and Mastra. No runtime dependency.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/query` (and `@exponentialcms/client` for the client).

There is no separate MCP package: tron is the MCP bridge of Exponential. Writes for agents go through tron, where
the site's administrators decide which tools exist and every write is audited before it runs.

## Install

```bash
npm install @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client
```

## Read tools

```ts
import { createClient, apiKey } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const client = createClient({ url: 'https://www.example.com', auth: apiKey(process.env.EXP_READ_KEY!) });
const tools = createContentTools(client, { maxResults: 20, language: 'eng-GB' });

await tools.search.execute({ text: 'pasta', classes: ['ng_recipe'], limit: 5 });
```

| Tool (name) | Input | Answer |
|---|---|---|
| `exp_get_node` | exactly one of `nodeId`, `urlAlias`, `remoteId` | `{ node }` |
| `exp_list_children` | `parentId`, `classes`, `depth` (1 to 5), `limit`, `offset`, `sort` (`priority`, `published`, `modified`, `name`) | `{ totalCount, nodes }` |
| `exp_search` | `text`, `classes`, `subtree`, `publishedAfter`, `limit`, `offset` | `{ totalCount, nodes }` |
| `exp_content_classes` | `identifiers` | `{ classes }` (needs a signed-in key) |

Every node answers `id remoteId name classIdentifier className published modified url urlAlias language location
{ id parentId }`; add fields of your classes with `extraSelection` (written by you, never by the model, and checked).

## Tron's tools

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const tron = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env.TRON_TOKEN! });
const tools = await tronTools(tron);                                  // read-only tools
const withWrites = await tronTools(tron, { allowWrite: true, include: (t) => t.name.startsWith('content_') });
```

A tool counts as a write unless tron marks it read-only (`readOnlyHint`); writes are left out unless you ask.
The token is a credential of a real user: keep it on the server, never in a browser bundle.

### Typed tool definitions

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
```

```ts
import type { TronToolInputs } from './tron-tools.js';
import { createTronConnection, typedTronCaller } from '@exponentialcms/ai-tools';

const call = typedTronCaller<TronToolInputs>(createTronConnection({ url, token }));
await call('api_graphql', { query: '{ siteaccess { name } }' });        // checked against tron's schema
```

The token comes from `--token-file` or `TRON_TOKEN`, never from the command line.

## Frameworks

```ts
// Vercel AI SDK 5 (version: 4 for parameters instead of inputSchema)
import { generateText, tool, jsonSchema } from 'ai';
const result = await generateText({ model, tools: toVercelAiTools(tools, { tool, jsonSchema }), prompt });

// LangChain.js
import { tool } from '@langchain/core/tools';
const lcTools = toLangChainTools(tools, { tool });          // pass { tool, z } for a Zod schema

// Mastra
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
const agent = new Agent({ name: 'site', instructions, model, tools: toMastraTools(tools, { createTool, z }) });
```

Each adapter takes the framework's own helper, so this package imports none of them.

## Safety

- The model's values travel only as GraphQL **variables**; a URL alias or a search text cannot change a query.
- Every tool checks its input against its JSON schema before it runs, whatever framework called it, and refuses
  unknown keys (`ToolInputError` lists every problem, so the model can correct itself).
- Lists are capped (`maxResults`, at most 100); tron answers are cut at `maxAnswerLength` characters.
- The read tools answer what their key may read: give them a read key or a public read key.
- The tron connection talks https only (http for localhost), never follows redirects, and checks that each answer
  belongs to its request.

See [docs/guide.md](docs/guide.md) for the whole guide.

## License

GNU General Public License v2.0 or (at your option) any later version. Copyright (C) Exponential Foundation and 7x.
