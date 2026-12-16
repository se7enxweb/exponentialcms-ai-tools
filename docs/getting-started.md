# Getting started

**What this is.** A guided first hour with `@exponentialcms/ai-tools`: from an empty project to an agent that reads
the site through the read tools and acts through tron. **When to use it.** You know TypeScript and one agent framework
(or want to learn with the mocks). Each step builds on the previous; stop when you have what you need.

Quick example, read tools in five lines:

```ts
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const site = createClient({ url: 'https://www.example.com', auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing') });
const readTools = createContentTools(site);
console.log(await readTools.get_node.execute({ urlAlias: 'about' }));
```

## Before you start

| You need | Why | Where |
|---|---|---|
| Node.js 20.3 or later (or Bun, Deno, an edge runtime) | `AbortSignal.any`, `fetch`, Web Streams | `node --version` |
| An Exponential 6 site with the GraphQL API on | the read tools query `/api/graphql` | [exponential-background.md](exponential-background.md#switching-the-api-on) |
| A read key (`graphql:read`), or a public read key | the read tools answer what that key may read | My account > API access, or `exp:graphql:keys` |
| (for writes and admin tools) tron's HTTP transport and a tron token | tron runs each call as a real user and audits it | Setup > tron on the site |
| An agent framework | runs the model's tool calls | Vercel AI SDK, LangChain.js or Mastra |

No site yet? Every step works against the mocks of [`examples/_mock`](../examples/_mock/); see [testing.md](testing.md).

## Step 1: install

```bash
npm install @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client
```

`@exponentialcms/query` is a peer (the read tools build their queries with it); `@exponentialcms/client` is the
client the read tools call. Other package managers: [installation.md](installation.md).

## Step 2: the read tools

```ts
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const site = createClient({
  url: 'https://www.example.com',
  siteaccess: 'site',
  auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing'),
});
const readTools = createContentTools(site, { maxResults: 20, language: 'eng-GB' });

const { node } = await readTools.get_node.execute({ urlAlias: 'recipes' });
const found = await readTools.search.execute({ text: 'pasta', classes: ['ng_recipe'], limit: 5 });
```

You get four tools: `exp_get_node`, `exp_list_children`, `exp_search`, `exp_content_classes`. Each has a name, a
description and an input schema for the model, checks its input, and answers compact JSON. Details:
[read-tools.md](read-tools.md).

## Step 3: hand them to your framework

```ts
import { generateText, tool, jsonSchema } from 'ai';
import { toVercelAiTools } from '@exponentialcms/ai-tools';

const { text } = await generateText({
  model,
  tools: toVercelAiTools(tools, { tool, jsonSchema }),
  prompt: 'Which recipes with pasta did we publish this year?',
});
```

LangChain.js and Mastra work the same way: [frameworks.md](frameworks.md).

## Step 4: fields of your classes

The read tools answer the same base fields for every node. Add fields of your classes, written by you:

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { extraSelection: '... on ng_recipe { intro { text } cooking_time }' });
```

## Step 5: tron, for everything else

Writes, tickets, layouts, roles: anything beyond reading published content goes through Exponential Tron, the MCP
server of Exponential. Every call runs as a real user and is audited.

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
const readOnly = await tronTools(connection);                                       // read-only tools only

// writes: allowWrite on the connection (it calls them) and on tronTools() (it offers them)
const writer = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '', allowWrite: true });
const tickets = await tronTools(writer, { allowWrite: true, include: (t) => t.name === 'ticket_create' });
```

Details: [tron.md](tron.md).

## Step 6: one tool set

```ts
import { toolList, toVercelAiTools, tronTools } from '@exponentialcms/ai-tools';
import { tool, jsonSchema } from 'ai';

const all = toVercelAiTools([...toolList(tools), ...(await tronTools(tron))], { tool, jsonSchema });
```

## Step 7: typed calls of tron from your own code

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
```

Then `typedTronCaller<TronToolInputs>(connection)` checks every call at compile time: [tron-types.md](tron-types.md).

## Step 8: test it

Run the examples: `npm run build && npm run examples`. Copy the mocks into your tests: [testing.md](testing.md).

## Where next

| You want to | Read |
|---|---|
| decide which key or token goes where | [authentication.md](authentication.md) |
| keep an agent from doing harm | [security.md](security.md) |
| handle every error | [errors-and-retries.md](errors-and-retries.md) |
| every option | [configuration.md](configuration.md) |
| every export | [api-reference.md](api-reference.md) |
