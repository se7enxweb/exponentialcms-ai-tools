# Typed tool definitions of tron (deep dive)

**What this is.** The command `exponential-tron-types`, the module it writes, `tronToolTypes()`, `schemaToType()` and
`typedTronCaller()`: compile-time checked calls of tron's tools from your own code. **When to use it.** Code (not a
model) that calls tron's tools, and wants a compile error when tron's inputs change.

Quick example:

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
```

```ts
import { typedTronCaller } from '@exponentialcms/ai-tools';

interface TronToolInputs { content_node_read: { nodeId: number } } // in your app: import type { TronToolInputs } from './tron-tools.js'
const call = typedTronCaller<TronToolInputs>(tron);
await call('content_node_read', { nodeId: 2 });
```

## The generated module

```ts
/* Written by exponential-tron-types from tron tools/list. Do not edit. */

export interface TronToolInputs {
  /** Read a node: Reads one node with its fields. */
  "content_node_read": {
    /** The node id */
    "nodeId": number;
  };
  /** Trash a node: Moves a node to the trash. Changes something (not read-only). */
  "content_node_trash": {
    "nodeId": number;
  };
}

/** The tools that change something. */
export const TRON_WRITE_TOOLS = ["content_node_trash"] as const;
```

## From the server's catalogue (with hashes)

Exponential publishes tron's tool catalogue on its API contract (the feature set `tron`): every tool with its input
and output JSON Schema, flags, policy, a **hash per tool** and a **catalogue hash**. Generate from it instead of a live
`tools/list` when you want to know exactly which tools changed:

```bash
# the file of ./console exp:tron:catalogue:export on the server
npx exponential-tron-types --catalogue tron-catalogue.json > src/tron-tools.ts
# or the contract operation tron.tools, with an API key (scope read)
TRON_TOKEN=expk_... npx exponential-tron-types --catalogue https://www.example.com/api/content/v1/tron/tools > src/tron-tools.ts
```

Every hash is recomputed before anything is written (`verifyTronCatalogue()`); a changed or partial file fails. The
module gets `TRON_CATALOGUE_HASH`, so a deployment can compare it with `GET /api/content/v1/tron/hash`.

```ts
import { readFile } from 'node:fs/promises';
import { diffTronCatalogues, parseTronCatalogue, verifyTronCatalogue } from '@exponentialcms/ai-tools';

const read = async (file: string) => verifyTronCatalogue(parseTronCatalogue(JSON.parse(await readFile(file, 'utf8'))));
const { added, removed, changed } = diffTronCatalogues(await read('old.json'), await read('tron-catalogue.json'));
console.log({ added, removed, changed });
```

The package ships a **reference catalogue** (`@exponentialcms/ai-tools/tron-catalogue.json`, exported from an
installation with tron 0.0.0.16) and its types (`@exponentialcms/ai-tools/tron-tools`). The test suite fails when the
committed types are not what the catalogue generates (`npm run catalogue:types` regenerates them). Your own
installation may offer fewer or more tools: generate from its catalogue for exact types.

- One key per tool, sorted by name; tools with invalid names are left out.
- The doc comment: the title (or name), the description, and "Changes something (not read-only)" for writes; at most
  500 characters, `*/` escaped, line breaks and control characters removed.
- The tools listed are those **the token's user** may call: generate with the token of the agent's user, or of a user
  with the same roles.

## How schemas become types

| JSON schema | TypeScript |
|---|---|
| `string` / `integer`, `number` / `boolean` / `null` | `string` / `number` / `boolean` / `null` |
| `enum`, `const` | a union of literal types (quoted strings, finite numbers, booleans, null) |
| `array` with `items` | `T[]` (in parentheses for unions) |
| `object` with `properties` | an object type, quoted keys, `?` where not `required`, descriptions as comments |
| `object` without properties | `Record<string, unknown>` |
| `oneOf`, `anyOf`, a list of types | a union |
| anything else, or nesting deeper than 24 levels | `unknown` |

## The typed caller

`typedTronCaller<TInputs>(connection)` returns `call(name, args, signal?)`, which the compiler checks against
`TInputs`. It answers tron's raw `TronCallResult`; use `tronAnswer()` for a model, or read `structuredContent` and
`content` yourself. It does not check input at run time (the compiler did); tron checks it again. It calls through the connection, so a tool that changes something runs only on a connection
created with `allowWrite: true`; otherwise the call is refused with a `TronError` before it is sent.

## Keeping the file current

- Commit the file; regenerate it when tron's programs change, or on a schedule in CI with a token from CI secrets.
- A changed input type then fails your type check exactly where your code calls the tool.
- The command needs no browser and never takes the token on the command line.

See [configuration.md](configuration.md#the-command-exponential-tron-types) for every argument.
