# Caching around tools

**What this is.** What can be cached when agents call these tools, what is already cached on the server, and what
must never be cached. **When to use it.** Agents that answer many similar questions, or that call the same tools
often.

Quick example, a read tool behind a small cache with a lifetime:

```ts
import type { ToolClient } from '@exponentialcms/ai-tools';
import { createContentTools } from '@exponentialcms/ai-tools';

const memory = new Map<string, { at: number; value: unknown }>();
const cached: ToolClient = {
  async request<TData>(document: string, variables?: Record<string, unknown>, options?: { signal?: AbortSignal }) {
    const key = JSON.stringify([document, variables]);
    const hit = memory.get(key);
    if (hit && Date.now() - hit.at < 60_000) return hit.value as TData;
    const value = await client.request<TData>(document, variables, options ?? {});
    memory.set(key, { at: Date.now(), value });
    return value;
  },
};
const readTools = createContentTools(cached);
```

## What the package caches

Almost nothing:

| | Cached | For how long |
|---|---|---|
| the tron connection's `initialize` answer | yes | the life of the connection object (until a failure) |
| compiled schema patterns (`compilePattern`) | yes | the process; at most 1000 patterns, then cleared |
| answers of tools | **no** | |
| tron's tool list | **no** | call `tronTools()` again to see changes |

## What the server caches

The read tools send **ad-hoc** queries (`POST` with the query text). Exponential's response cache keeps only persisted
queries, so these answers are not cached on the server; each tool call costs a real query (typically tens of
milliseconds). Tron calls run every time.

## Caching tool answers yourself

The read tools call `client.request()`, so a cache can sit in a `ToolClient` (above). Rules:

- **Key by everything that changes the answer**: the query text and the variables (which include the model's
  input), and the credentials (two keys can read different things). Use one cache per key.
- **Give entries a short lifetime** (seconds to minutes) unless you purge them. The tools use `request()`, which does
  not return cache tags; for tag-based purging, build your own tool with `client.execute()` and
  `ClientResult.cacheTags`, and purge by webhook (see `@exponentialcms/client`'s caching guide).
- **Never cache tron calls** that change something, and be careful with read-only tron tools: their answers depend on
  the user and change with the site.
- **Never share a cache between agents with different keys.**

## Caching the tool list and the types

- `tronTools()` asks tron for its tools each time. Call it once at start-up (or per conversation) and keep the result;
  call it again when tron's programs change.
- The output of `exponential-tron-types` is a file you commit. Regenerate it when tron's tools change, as you would
  regenerate GraphQL types when the schema hash changes.

## Prompt caching

Tool descriptions and schemas are sent to the model with every request of an agent. Keep the tool set stable (the same
tools in the same order) so the model provider's prompt caching can reuse it; adding or removing a tool per request
defeats it.
