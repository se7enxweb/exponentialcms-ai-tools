# Guide: AI agents on Exponential

**What this is.** The whole package on one page: how an agent built with the Vercel AI SDK, LangChain.js or Mastra
reads an Exponential site through the read tools of this package, and uses the tools of Exponential Tron for
everything else. **When to use it.** For an overview; each section links to its deep dive.

Quick example:

```ts
import { createContentTools, createTronConnection, toolList, tronTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { maxResults: 20 });
const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
const all = [...toolList(readTools), ...(await tronTools(connection))];
```

## 1. Choose the path

| You need | Use |
|---|---|
| an agent that answers questions from published content | `createContentTools()` on a client with a (public) read key |
| content classes and their fields | `createContentTools()` with a signed-in read key (`exp_content_classes`) |
| anything that changes the site, or the administration's tools (tickets, layouts, roles, INI) | tron: `tronTools()` |
| compile-time checked calls of tron's tools from your own code | `exponential-tron-types` and `typedTronCaller()` |

## 2. A read key

Deep dive: [read-tools.md](read-tools.md), keys: [authentication.md](authentication.md).

Create a key in the administration (Setup > GraphQL, or `exp:graphql:keys`) with the scope `graphql:read`, limited to
the siteaccess the agent reads. A public read key (`exp:graphql:keys --public`) is enough for published content.

```ts
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

const site = createClient({ url: 'https://www.example.com', siteaccess: 'site', auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing') });
const readTools = createContentTools(site, { maxResults: 20 });
```

Options: `language` (read in one language), `maxResults` (cap of lists, at most 100), `extraSelection` (fields of
your classes, for example `... on ng_article { intro { text } }`), `prefix` (tool names; default `exp_`).

## 3. Tron

Deep dive: [tron.md](tron.md).

Tron's HTTP transport is off until the site opens it (`tron.ini [HTTPSettings] Enabled=true`, see tron's README).
An administrator issues a token for the agent's user in Setup > tron; the agent sees only the tools that user may
call, and every call is in tron's audit log.

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

declare function readToken(): Promise<string>;
const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: () => readToken() });
const readOnly = await tronTools(connection, { allowWrite: false });
```

- Writes are off twice over: a connection calls tools that change something only when created with
  `allowWrite: true`, and `tronTools()` offers them only with its own `allowWrite: true` (which needs the
  connection's). Restrict them with `include`.
- `maxAnswerLength` (default 20 000) cuts long answers; a structured answer is passed as it is when its JSON fits,
  and as cut JSON text when it does not.
- Errors: `TronError` with `status` (401 token, 403 not allowed or foreign origin, 404 transport off) and `code`
  (JSON-RPC error).

## 4. Typed tool definitions of tron

Deep dive: [tron-types.md](tron-types.md).

```bash
TRON_TOKEN=$(cat ~/.config/tron/agent.token) npx exponential-tron-types --url https://www.example.com/tron/mcp > src/tron-tools.ts
```

The file holds `interface TronToolInputs` (one key per tool, the input type from tron's JSON schema, the description
as a doc comment) and `TRON_WRITE_TOOLS`. Write it again when tron's programs change; commit it with your code.

## 5. Frameworks

Deep dive: [frameworks.md](frameworks.md).

All three adapters take a record of tools (`createContentTools()`) or a list (`tronTools()`), and refuse two tools of
one name. Combine them: `toVercelAiTools([...Object.values(contentTools), ...tronReadTools], { tool, jsonSchema })`.

- **Vercel AI SDK**: `toVercelAiTools(tools, { tool, jsonSchema })`; version 5 writes `inputSchema`, `version: 4`
  writes `parameters`. The abort signal of the SDK reaches the request.
- **LangChain.js**: `toLangChainTools(tools, { tool })` passes the JSON schema; give `z` for versions that want Zod.
  Answers are JSON text.
- **Mastra**: `toMastraTools(tools, { createTool, z, callStyle })`. With `callStyle: 'auto'` (default) the input is
  read from `{ context }` when Mastra's own keys (runtimeContext, mastra ...) are next to it, else from the first
  argument; set `'context'` or `'input'` to fix the style.

## 6. Troubleshooting

All of it: [troubleshooting.md](troubleshooting.md).

| Symptom | Cause |
|---|---|
| `ToolInputError` | the model sent something the schema refuses; the message lists each problem |
| `INTROSPECTION_DISABLED` from `exp_content_classes` | the key is anonymous or public; content classes need a signed-in key |
| `TronError` 401 | the token is missing, unknown, expired or revoked |
| `TronError` 403 | the user lacks `tron/use`, or the request carried a foreign `Origin` |
| empty tool list from `tronTools()` | every tool of the user is a write; pass `allowWrite: true` if you mean it |

## 7. How schemas from tron are read

Deep dive: [schemas.md](schemas.md).

Tron writes its schemas for PHP. A `pattern` that JavaScript cannot compile, or one that nests unbounded
quantifiers (`(a+)+`, the shape of catastrophic backtracking), is not checked on this side: tron checks every input
again with its own engine. Strings longer than 10 000 characters are never tested against a pattern. Objects keep keys
their schema does not list unless it says `additionalProperties: false`. The protocol version is negotiated in
`initialize` (2025-11-25, 2025-06-18 or 2025-03-26) and sent on every later request.
