# @exponentialcms/ai-tools

[![CI](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md) ![npm: not published yet](https://img.shields.io/badge/npm-not%20published%20yet-lightgrey)

Typed tools for AI agents on [Exponential](https://github.com/se7enxweb/exponential):

- **read tools on the GraphQL client**: read a node, list the content below one, search, list the content classes;
- **the tools of Exponential Tron**, the MCP server of Exponential, over its HTTP transport: every call runs as a real
  user of the site, under that user's roles and policies, and is audited;
- **the input types of tron's tools** (`exponential-tron-types`), so calls to tron are checked by the compiler;
- **adapters** for the Vercel AI SDK, LangChain.js and Mastra. No runtime dependency.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/query` (and `@exponentialcms/client` for the client).

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

There is no separate MCP package: tron is the MCP bridge of Exponential. Writes for agents go through tron, where
the site's administrators decide which tools exist and every write is audited before it runs.

## Install

```bash
npm install @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client
```

## 30-second quick start

```ts
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const site = createClient({ url: 'https://www.example.com', auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing') });
const readTools = createContentTools(site, { maxResults: 20, language: 'eng-GB' });

await readTools.search.execute({ text: 'pasta', classes: ['ng_recipe'], limit: 5 });
```

No site at hand? `npm run build && npm run examples` runs 13 examples against a mock site and a mock tron.

## Read tools

| Tool (name) | Input | Answer |
|---|---|---|
| `exp_get_node` | exactly one of `nodeId`, `urlAlias`, `remoteId` | `{ node }` |
| `exp_list_children` | `parentId`, `classes`, `depth` (1 to 5), `limit`, `offset`, `sort` (`priority`, `published`, `modified`, `name`) | `{ totalCount, nodes }` |
| `exp_search` | `text`, `classes`, `subtree`, `publishedAfter`, `limit`, `offset` | `{ totalCount, nodes }` |
| `exp_content_classes` | `identifiers` | `{ classes }` (needs a signed-in key) |

Every node answers `id remoteId name classIdentifier className published modified url urlAlias language location
{ id parentId }`; add fields of your classes with `extraSelection` (written by you, never by the model, and checked).
Details: [docs/read-tools.md](docs/read-tools.md).

## Tron's tools

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
const readOnly = await tronTools(connection);                                       // read-only tools
const withWrites = await tronTools(connection, { allowWrite: true, include: (t) => t.name.startsWith('content_') });
```

A tool counts as a write unless tron marks it read-only (`readOnlyHint`); writes are left out unless you ask.
The token is a credential of a real user: keep it on the server, never in a browser bundle. Details:
[docs/tron.md](docs/tron.md).

### Typed tool definitions

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
npx exponential-tron-types --catalogue tron-catalogue.json > src/tron-tools.ts   # the server's catalogue, hashes checked
```

```ts
import { createTronConnection, typedTronCaller } from '@exponentialcms/ai-tools';

interface TronToolInputs { api_graphql: { query: string } } // in your app: import type { TronToolInputs } from './tron-tools.js'
const call = typedTronCaller<TronToolInputs>(createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' }));
await call('api_graphql', { query: '{ siteaccess { name } }' });        // checked against tron's schema
```

The token comes from `--token-file` or `TRON_TOKEN`, never from the command line. Details:
[docs/tron-types.md](docs/tron-types.md).

## Frameworks

```ts
import { generateText, tool, jsonSchema } from 'ai';
import { tool as lcTool } from '@langchain/core/tools';
import { createTool } from '@mastra/core/tools';
import { Agent } from '@mastra/core/agent';
import { z } from 'zod';
import { toLangChainTools, toMastraTools, toVercelAiTools, type ZodLike } from '@exponentialcms/ai-tools';

// Vercel AI SDK 5 (version: 4 for parameters instead of inputSchema)
const result = await generateText({ model, tools: toVercelAiTools(tools, { tool, jsonSchema }), prompt: 'Find recipes with lentils.' });

// LangChain.js (pass { tool, z } for a Zod schema)
const lcTools = toLangChainTools(tools, { tool: lcTool });

// Mastra
const agent = new Agent({ name: 'site', instructions, model, tools: toMastraTools(tools, { createTool, z: z as unknown as ZodLike }) });
```

Each adapter takes the framework's own helper, so this package imports none of them. Details:
[docs/frameworks.md](docs/frameworks.md).

## Safety

- The model's values travel only as GraphQL **variables**; a URL alias or a search text cannot change a query.
- Every tool checks its input against its JSON schema before it runs, whatever framework called it, and refuses
  unknown keys (`ToolInputError` lists every problem, so the model can correct itself).
- Lists are capped (`maxResults`, at most 100); tron answers are cut at `maxAnswerLength` characters.
- The read tools answer what their key may read: give them a read key or a public read key.
- The tron connection talks https only (http for localhost), never follows redirects, and checks that each answer
  belongs to its request.

More: [docs/security.md](docs/security.md).

## Features

- Four read tools on the GraphQL client, with strict, bounded input schemas and compact answers.
- Tron's audited tools as tools of this package, read-only unless you allow writes, narrowed with `include`.
- Typed tool definitions of tron (`exponential-tron-types`, `typedTronCaller()`).
- Adapters for the Vercel AI SDK (4 and 5), LangChain.js (JSON schema or Zod) and Mastra (both call styles).
- `defineTool()`, `checkInput()`, `toZod()` and `compilePattern()` for tools of your own.
- No runtime dependency; ESM and CommonJS; abort signals all the way to the site.

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js | 20.3 and later | 20, 22, 24 |
| Bun, Deno 2, edge runtimes | current | no (standard Web APIs only) |
| Browsers | not supported on purpose (keys and tokens) | |
| Vercel AI SDK | 4 and 5 | with stand-ins of `tool` and `jsonSchema` |
| LangChain.js | JSON schema or Zod | with a stand-in of `tool` |
| Mastra | older and newer call styles | with a stand-in of `createTool` and real Zod 3 |
| Exponential | 6.0 and later with the GraphQL API; tron with its HTTP transport | read tools against the demo image |

## Documentation

Start at **[docs/README.md](docs/README.md)**: reading paths for beginners, framework developers, operations and
maintainers.

| | |
|---|---|
| [Getting started](docs/getting-started.md), [Guide](docs/guide.md) | the first hour; the package on one page |
| [Installation](docs/installation.md), [Configuration](docs/configuration.md) | set-up; every option |
| [API reference](docs/api-reference.md) | every export, generated from the source |
| [Read tools](docs/read-tools.md), [Tron](docs/tron.md), [Typed tron tools](docs/tron-types.md), [Frameworks](docs/frameworks.md), [Schemas](docs/schemas.md) | deep dives |
| [Authentication](docs/authentication.md), [Security](docs/security.md) | keys, tokens, the model |
| [Errors and retries](docs/errors-and-retries.md), [Caching](docs/caching.md), [Performance](docs/performance.md) | running it well |
| [Where agents run](docs/rendering-ssr-ssg-edge.md), [Languages](docs/i18n.md), [Testing](docs/testing.md) | |
| [Troubleshooting](docs/troubleshooting.md), [FAQ](docs/faq.md), [Glossary](docs/glossary.md) | help |
| [Exponential background](docs/exponential-background.md), [Upgrading](docs/upgrading.md), [Maintainers](docs/maintainers.md) | |
| [Examples](examples/README.md) | 13 runnable programs |

## Development

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples
```

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
