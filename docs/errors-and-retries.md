# Errors and retries

**What this is.** Every error the tools of this package can throw, where it comes from, what the model should see,
and what your code should do; and who retries what. **When to use it.** Writing an agent loop, or reading an error in a
log.

Quick example:

```ts
import { ExponentialError } from '@exponentialcms/client';
import { ToolInputError, TronError } from '@exponentialcms/ai-tools';

try {
  await tools.search.execute({ text: '' });
} catch (error) {
  if (error instanceof ToolInputError) {
    // the model's input: hand error.message back to the model so it can correct itself
  } else if (error instanceof ExponentialError) {
    // the site (read tools): see error.kind, error.status, error.requestId
  } else if (error instanceof TronError) {
    // tron: error.status (HTTP), error.code (JSON-RPC)
  } else {
    throw error;
  }
}
```

## Where errors come from

| Error | Thrown by | When | Give it to the model? |
|---|---|---|---|
| `ToolInputError` | every tool, before anything is sent | the input does not fit the tool's schema; `problems` lists every reason; also `exp_get_node` with not exactly one of `nodeId`, `urlAlias`, `remoteId` | **yes**: the message is written for the model to correct its call |
| `ExponentialGraphQLError` | read tools (from `@exponentialcms/client`) | the site answered with errors (`INTROSPECTION_DISABLED`, `COMPLEXITY_LIMIT`, `VALIDATION` for a wrong `extraSelection` ...) | rarely: usually a set-up problem |
| `ExponentialRateLimitError`, `ExponentialNetworkError`, `ExponentialTimeoutError`, `ExponentialHttpError` ... | read tools (from the client) | the site could not answer | no: retry later, or tell the user |
| `TronError` | tron connection, tron tools | see the table below | the tool's own error text can help the model; transport errors cannot |
| `TypeError` | `createContentTools`, `createTronConnection`, adapters, the connection | a programming or set-up mistake (bad prefix, `http:` URL, an empty token, two tools of one name) | no |
| `RangeError` | `toZod` | a schema nested deeper than 32 levels | no |
| `Error` | `checkSelection()` via `createContentTools` | an `extraSelection` that could change the query | no |

Frameworks hand a tool's error back to the model by themselves (the Vercel AI SDK as a tool error, LangChain.js as
the tool's answer, Mastra as a failed call). A `ToolInputError` is exactly what the model needs then.

## `TronError`

| Cause | `status` | `code` | Message starts with |
|---|---|---|---|
| tron could not be reached (DNS, TLS, refused, timeout after `timeoutMs`), or answered with a redirect (never followed) | `undefined` | `undefined` | `tron could not be reached:` |
| 401 | 401 | | `tron refused <method>: the token is missing, unknown, expired or revoked` |
| 403 | 403 | | `... the user may not use tron, or the origin is foreign` |
| another HTTP status (404 when the transport is off, 5xx) | the status | | `tron refused <method>: HTTP <status>` |
| an answer that is not JSON | the status | | `tron answered <method> with something that is not JSON` |
| JSON that is not a JSON-RPC answer object | the status | | `... not a JSON-RPC answer` |
| an answer with another id | the status | | `tron answered another request than <method>` |
| a JSON-RPC error (unknown tool, invalid params) | the status (200) | the JSON-RPC code (`-32602`, `-32601` ...) | `tron: <tron's message>` |
| an answer without a result | the status | | `tron answered <method> without a result` |
| a protocol version this client does not speak | | | `tron speaks protocol ...` |
| more than 100 pages of tools | | | `tron listed more than 100 pages of tools` |
| the tool answered with `isError` (through `tronAnswer()`) | | | `the tool answered with an error: <the tool's text>` |
| `callTool()` of a write tool on a connection without `allowWrite: true` (nothing sent) | | | `<name> changes something: create the connection with allowWrite: true ...` |
| `callTool()` of a tool tron does not list, without `allowWrite: true` (nothing sent) | | | `<name> is not a tool tron lists for this token, so it counts as a write ...` |

A failed `initialize` is forgotten: the next call tries again.

## Retries

| Part | Retries |
|---|---|
| read tools | the client's own retries (`@exponentialcms/client`: 3 attempts for queries on network errors, timeouts, 502/503/504 and short rate limits); the tools add none |
| tron | **none**: a tron call may change something, so it is never sent twice by this package |
| the model | the framework decides how often the model may call a tool again (the Vercel AI SDK's steps, LangChain's iterations); a `ToolInputError` usually leads to one corrected call |

If you retry tron calls yourself, retry only read-only tools (`isTronWriteTool(tool) === false`) and only on
transport errors (`status` undefined or 5xx), never on 401, 403 or a JSON-RPC error.

```ts
import { TronError } from '@exponentialcms/ai-tools';

async function withRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (error) {
      const transient = error instanceof TronError && error.code === undefined && (error.status === undefined || error.status >= 500);
      if (!transient || i >= attempts) throw error;
      await new Promise((r) => setTimeout(r, 250 * 2 ** i));
    }
  }
}
await withRetry(() => tron.callTool('content_node_read', { nodeId: 2 }));
```

## Not errors

- A node that is not there, or that the key may not read: `{ node: null }`.
- Content the key may not read in a list: left out, and not counted in `totalCount`.
- A tron answer longer than `maxAnswerLength`: cut, with a note the model can read.

## Logging

Log the tool name, the error class, `status`, `code`, and the client error's `requestId`. Do not log the model's full
input or the tool's answer wholesale: both can hold content of the site or personal data, and prompts can hold
whatever a user typed.
