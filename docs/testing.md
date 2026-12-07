# Testing with the mocks

**What this is.** How to test agents and tools built on this package without a site, a tron or a language model: the
mock site, the mock tron, the framework stand-ins, and how to test the agent loop itself. **When to use it.** Unit
tests, CI, and trying the package before you have credentials.

Quick example, the read tools against a fake client:

```ts
import { createContentTools, type ToolClient } from '@exponentialcms/ai-tools';

const fake: ToolClient = {
  request: async <TData,>() => ({ node: { id: 1, name: 'Home' } }) as TData,
};
const readTools = createContentTools(fake);
console.log(await readTools.get_node.execute({ nodeId: 2 })); // { node: { id: 1, name: 'Home' } }
```

## The seams

| Part | Seam | Replace it with |
|---|---|---|
| read tools | the `ToolClient` (`request()`) | a fake object, or a real client with a mock `fetch` |
| tron | `TronConnectionOptions.fetch` | a fetch that answers JSON-RPC |
| frameworks | the helpers you pass (`tool`, `jsonSchema`, `createTool`, `z`) | the real ones, or stand-ins that keep what they get |
| the model | the framework's model | a scripted model (most frameworks ship one for tests) |

## The mocks of the examples

Copy them from [`examples/_mock/`](../examples/_mock/):

| File | What it is |
|---|---|
| `site.ts` | a mock `/api/graphql` that answers by operation name, records requests, sends real headers |
| `content.ts` | demo content (a home page, recipes, articles) for the four queries of the read tools, with their variables |
| `tron.ts` | a mock tron: `initialize`, paged `tools/list`, `tools/call`, token check, JSON-RPC errors |
| `frameworks.ts` | stand-ins of `tool`/`jsonSchema` (`ai`), `tool` (`@langchain/core/tools`), `createTool` (`@mastra/core/tools`) |

The read tools' operation names are `ExponentialNode`, `ExponentialChildren`, `ExponentialSearch` and
`ExponentialAiContentClasses`; their variables are prefixed (`nodeId`, `nodeUrlAlias`, `listParentId`,
`searchText` ...).

## What to test

- **Input checking**: call each tool with input a model might send wrongly (missing keys, numbers as strings, extra
  keys) and expect `ToolInputError` with readable `problems`.
- **Values as variables**: assert that the query text holds none of the model's values (`site.requests[0].query`).
- **Writes**: assert that `tronTools(connection)` without `allowWrite` holds no write tool, that
  `connection.callTool()` of a write tool is refused on a connection without `allowWrite`, and that your `include`
  lets through exactly the tools you mean.
- **Answers**: assert the size of what reaches the model (`maxResults`, `maxAnswerLength`).
- **Errors**: a 401 from tron, an unknown tool, a tool answer with `isError`, a site that is down.

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';
import { mockTron } from '../examples/_mock/tron.js';

test('the agent gets no write tool unless it asks', async () => {
  const connection = createTronConnection({ url: 'https://tron.test/tron/mcp', token: 'tron_agent_token', fetch: mockTron().fetch });
  const list = await tronTools(connection);
  assert.ok(list.every((t) => !t.write));
});
```

## Testing the agent loop

A language model is not deterministic. Test the tools and their wiring with scripted calls (as the examples do: call
`execute()` the way the framework would), and keep a small set of real-model evaluations separate from CI.

## Contract tests

The repository's own contract tests (`npm run test:contract`) run the read tools against a demo site in a container
in CI (`scripts/demo-site.sh`). The tron contract test runs only when `TRON_CONTRACT_URL` and
`TRON_CONTRACT_TOKEN_FILE` name a test tron; it calls `tools/list` only, so nothing runs on the site. Do the same for
your agent with a test site, never production.

## Limits of the mocks

The mock site does not validate queries against a schema, enforce policies or rate limits; the mock tron does not
audit or check roles. A contract test against a real test site catches what they cannot.
