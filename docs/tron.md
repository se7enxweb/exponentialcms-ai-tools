# Tron (deep dive)

**What this is.** Exponential Tron and this package's client of it: the connection, the protocol, tron's tools as
tools of this package, writes, answers, and failure handling. **When to use it.** An agent that must do more than read
published content: change content, open tickets, use the administration's tools, with an audit trail.

Quick example:

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
const readOnly = await tronTools(connection);

const writer = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '', allowWrite: true });
const ticketOnly = await tronTools(writer, { allowWrite: true, include: (t) => t.name === 'ticket_create' });
```

## What tron is

Tron is the MCP server of Exponential. Its tools run as a real user of the site, under that user's roles and
policies, through a token of its own, and every call is audited. The site's administrators decide which programs
(tool groups) exist; a user sees only the tools its roles allow. There is no separate MCP package in this SDK: tron is
the bridge.

## The set-up on the site

1. Open tron's HTTP transport (`tron.ini [HTTPSettings]`, see tron's README).
2. Create a user for the agent with the smallest roles that do its job, and give it `tron/use`.
3. Issue a token for it in Setup > tron. Keep it in your secret store.

## The protocol

| Step | Request | Notes |
|---|---|---|
| initialize | `{"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{...}}}` | once per connection; the answer's `protocolVersion` must be one of `TRON_PROTOCOL_VERSIONS` |
| list | `tools/list`, then `tools/list` with `cursor` while `nextCursor` changes | at most 100 pages |
| call | `tools/call` with `name` and `arguments` | |

Every request: `POST`, `Authorization: Bearer <token>`, `Content-Type: application/json`,
`Accept: application/json, text/event-stream`, and after initialize `MCP-Protocol-Version: <negotiated>`. Redirects
are refused; each answer must carry the request's id.

## tron's tools as tools of this package

`tronTools(connection, options)`:

1. lists every tool (all pages);
2. drops tools whose name is not `^[a-z][a-z0-9_]{1,63}$`;
3. drops writes unless `allowWrite: true` (a write is any tool without `readOnlyHint: true`); `allowWrite: true` with a
   connection that was not created with `allowWrite: true` throws a `TypeError` before anything is listed;
4. applies `include`;
5. wraps each: description (or title, or name), input schema (or `{ type: 'object' }`), `write`, and an `execute()`
   that checks the input against tron's schema, calls the tool and passes the answer through `tronAnswer()`.

Tron checks every input again; the check here only spares a round trip and gives the model readable problems.

## Answers

`tronAnswer(result, maxLength)`:

| The answer has | The model gets |
|---|---|
| `isError: true` | nothing: a `TronError` with the tool's text (the framework hands it to the model as the tool's error) |
| `structuredContent` whose JSON fits `maxLength` | the structured content as it is |
| `structuredContent` whose JSON is longer | the JSON text, cut, with `[cut at N characters]` |
| text parts only | the text parts joined with newlines, cut likewise |

## Writes

Writes go through tron only with `allowWrite`, and it is checked in two places:

| Where | Without `allowWrite: true` |
|---|---|
| `createTronConnection({ ..., allowWrite })`: what the connection **calls** | `callTool()` (and `typedTronCaller()`, and every tool `tronTools()` made) refuses a tool that tron does not mark read-only, or does not list, with a `TronError`; nothing is sent to tron. The connection lists the tools once to tell. |
| `tronTools(connection, { allowWrite })`: what an agent is **offered** | write tools are left out; asking for them with a read-only connection throws a `TypeError` |

- Off by default. Turn them on per agent with `allowWrite: true` on both, and narrow with `include`.
- A tool counts as a write unless tron marks it `readOnlyHint: true`; a tool tron does not list counts as a write.
- `isTronWriteTool(tool)` tells you which ones they are (also in the generated `TRON_WRITE_TOOLS`).
- This package never sends a tron call twice.
- Destructive tools carry `destructiveHint` from tron; you can filter on `tool.annotations` in `include`.

```ts
import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const writer = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '', allowWrite: true });
const safeWrites = await tronTools(writer, {
  allowWrite: true,
  include: (t) => t.annotations?.destructiveHint !== true && /^(ticket_|content_draft_)/.test(t.name),
});
```

## Failures

See [errors-and-retries.md](errors-and-retries.md#tronerror) for every `TronError`. A failed `initialize` is forgotten
and tried again on the next call.

## Calling tron without the model

`connection.callTool(name, args)` calls a tool directly (raw answer); a write only on a connection created with
`allowWrite: true`. For compile-time checked calls, see
[tron-types.md](tron-types.md).
