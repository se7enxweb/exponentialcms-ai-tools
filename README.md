# @exponentialcms/ai-tools

[![CI](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-ai-tools/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md)

Typed tools for AI agents on [Exponential](https://github.com/se7enxweb/exponential), for developers who build agents
with the Vercel AI SDK, LangChain.js or Mastra on a server: read tools on the GraphQL client (read a node, list the
content below one, search, list the content classes); the tools of Exponential Tron, the MCP server of Exponential,
over its HTTP transport, where every call runs as a real user of the site, under that user's roles and policies, and
is audited; the input types of tron's tools (`exponential-tron-types`), so calls to tron are checked by the compiler;
and adapters for the three frameworks. No runtime dependency. There is no separate MCP package: tron is the MCP
bridge of Exponential, and writes for agents go only through tron, only with `allowWrite`.

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

## Install

> Not on npm yet: until the first release, install it from GitHub: `npm i github:se7enxweb/exponentialcms-ai-tools`.

```bash
npm i @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client
```

| Package | Version | Why |
|---|---|---|
| `@exponentialcms/query` | `^1.0.0` (peer dependency) | the GraphQL documents of the read tools |
| `@exponentialcms/client` | `^1.0.0` (for the read tools) | the client `createContentTools()` reads with; tron's tools need none |

Exponential 6.0.15 or later (main) with the GraphQL API for the read tools; for tron's tools, the tron extension with
its HTTP transport (`tron.ini [HTTPSettings]`). Node.js 20.3 or later.

## Quick start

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

// writes: allowWrite on the connection (it may call them) and on tronTools() (it offers them)
const writer = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '', allowWrite: true });
const withWrites = await tronTools(writer, { allowWrite: true, include: (t) => t.name.startsWith('content_') });
```

A tool counts as a write unless tron marks it read-only (`readOnlyHint`); writes are neither offered nor called
unless you set `allowWrite` (see [Security](#security)). The token is a credential of a real user: keep it on the
server, never in a browser bundle. Details: [docs/tron.md](docs/tron.md).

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

## API reference

Every export with its signature and an example: [docs/api-reference.md](docs/api-reference.md), generated from the
TSDoc of the source by `npm run docs:api` (CI checks it is current). The main exports:

| Export | What |
|---|---|
| `createContentTools(client, options)` | the four read tools on the GraphQL client |
| `createTronConnection(options)` | a connection to tron's HTTP transport: `initialize()`, `listTools()`, `callTool()` |
| `tronTools(connection, options)` | tron's tools as tools of this package (read-only unless `allowWrite`) |
| `typedTronCaller()`, `tronToolTypes()`, `tronCatalogueTypes()` | compile-time checked tron calls |
| `parseTronCatalogue()`, `verifyTronCatalogue()`, `diffTronCatalogues()` | the server's tron tool catalogue |
| `toVercelAiTools()`, `toLangChainTools()`, `toMastraTools()` | the framework adapters |
| `defineTool()`, `checkInput()`, `toZod()`, `compilePattern()` | tools of your own |
| `ToolInputError`, `TronError` | the errors |

## Configuration

Every option with its type and default: [docs/configuration.md](docs/configuration.md). The main ones:

| Option | Of | Type | Default | Description |
|---|---|---|---|---|
| `maxResults` | `createContentTools()` | `number` | `20` | the highest `limit` the model may ask for (1 to 100) |
| `language` | `createContentTools()` | `string` | the siteaccess's | the language of every query |
| `extraSelection` | `createContentTools()` | `string` | none | GraphQL fields added to every node (yours, checked; never from the model) |
| `prefix` | `createContentTools()` | `string` | `exp_` | put before every tool name |
| `url`, `token` | `createTronConnection()` | `string`; `string \| () => string \| Promise<string>` | (required) | tron's end point (`https`, `http` for localhost only) and the agent's token |
| `allowWrite` | `createTronConnection()` | `boolean` | `false` | may `callTool()` run tools that change something |
| `timeoutMs` | `createTronConnection()` | `number` | `60000` | how long one call to tron may take |
| `clientName` | `createTronConnection()` | `string` | `exponentialcms-ai-tools` | the name tron's audit log shows |
| `fetch` | `createTronConnection()` | `(input, init) => Promise<Response>` | `globalThis.fetch` | the fetch to call |
| `allowWrite` | `tronTools()` | `boolean` | `false` | offer tools that change something (needs the connection's `allowWrite`) |
| `include` | `tronTools()` | `(tool) => boolean` | all | keep only these tools |
| `maxAnswerLength` | `tronTools()` | `number` | `20000` | the most characters of a tool's answer the model sees |

## Errors

| Error | Thrown by | When |
|---|---|---|
| `ToolInputError` | every tool's `execute()` | the input does not match the tool's JSON schema; `problems` lists each problem so the model can correct itself |
| `TronError` | the tron connection and tron's tools | tron cannot be reached or times out (`status` undefined), refuses (`status` 401, 403, other), answers something that is not JSON-RPC, answers a JSON-RPC error (`code`), a tool answers `isError`, or a write tool is called on a connection without `allowWrite` |
| `TypeError` | `createTronConnection()`, `tronTools()`, `createContentTools()` | an unsafe tron URL, an empty or multi-line token, `tronTools({ allowWrite: true })` on a read-only connection, a bad `prefix` or `extraSelection` |
| the client's errors | the read tools | whatever `@exponentialcms/client` throws (network, timeouts, GraphQL errors), passed on unchanged |

Every cause and message: [docs/errors-and-retries.md](docs/errors-and-retries.md). Tron calls are never retried by
this package (a call may change something).

## Runtime compatibility

| Runtime | Supported | Tested in CI |
|---|---|---|
| Node.js 20.3+ (20, 22, 24) | yes | yes (unit tests, examples, docs) |
| Bun | yes | yes (runtime cases: tron and the read tools over real HTTP) |
| Deno 2 | yes | yes (runtime cases, Deno 2.9) |
| Cloudflare Workers (workerd) | yes, server side | yes (runtime cases) |
| Browsers | not supported on purpose: keys and tokens must stay on a server | no |
| Vercel AI SDK 4 and 5, LangChain.js, Mastra | yes | with stand-ins of each framework's helpers (and real Zod 3) |
| Exponential | 6.0.15 or later (main) with the GraphQL API; tron with its HTTP transport | contract tests against the demo container image |

## Security

**Writes go through tron only with `allowWrite`, and it is checked twice:**

- a connection made without `allowWrite: true` calls read-only tools only: `callTool()` (and `typedTronCaller()`,
  and every tool `tronTools()` made) refuses a tool that tron does not mark read-only, or does not list, with a
  `TronError`, before anything is sent to tron;
- `tronTools()` offers write tools to an agent only with its own `allowWrite: true`, and throws a `TypeError` when
  the connection was not made with `allowWrite: true`.

Both are off by default; turn them on per agent, narrowed with `include`. The read tools never write.

- **Keys and tokens stay on the server.** A tron token is a credential of a real user and a read key reads what its
  user may read: never put either in a browser bundle, a prompt, a tool answer or a log. Nothing of this package is
  meant for a browser.
- The model's values travel only as GraphQL **variables**; a URL alias or a search text cannot change a query.
- Every tool checks its input against its JSON schema before it runs, whatever framework called it, and refuses
  unknown keys (`ToolInputError` lists every problem, so the model can correct itself).
- Lists are capped (`maxResults`, at most 100); tron answers are cut at `maxAnswerLength` characters.
- The tron connection talks https only (http for localhost), never follows redirects, and checks that each answer
  belongs to its request.

More, including prompt injection: [docs/security.md](docs/security.md).

## Related packages

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client): the GraphQL client the read tools use.
- [@exponentialcms/query](https://github.com/se7enxweb/exponentialcms-query): the GraphQL documents (peer dependency).
- [@exponentialcms/api](https://github.com/se7enxweb/exponentialcms-api): the typed client of the feature sets,
  including the tron tool catalogue (`createTronApi`).
- [@exponentialcms/write](https://github.com/se7enxweb/exponentialcms-write): content writes from your own code (not
  from a model).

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

Exponential itself: [doc.exponential.earth](https://doc.exponential.earth/) and
[github.com/se7enxweb/exponential](https://github.com/se7enxweb/exponential).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The checks before a pull request:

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
