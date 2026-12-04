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
`content` yourself. It does not check input at run time (the compiler did); tron checks it again.

## Keeping the file current

- Commit the file; regenerate it when tron's programs change, or on a schedule in CI with a token from CI secrets.
- A changed input type then fails your type check exactly where your code calls the tool.
- The command needs no browser and never takes the token on the command line.

See [configuration.md](configuration.md#the-command-exponential-tron-types) for every argument.
