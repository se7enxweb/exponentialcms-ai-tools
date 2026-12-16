# Security

**What this is.** The security model of AI agents built on this package: what the model can and cannot make the
tools do, prompt injection, writes, credentials, and what remains your job. **When to use it.** Before an agent
reaches real users or real content, and in every review of agent code.

Quick example, the safe defaults in one place:

```ts
import { createContentTools, createTronConnection, tronTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { maxResults: 20 });                 // read only, bounded
const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
const tronRead = await tronTools(connection);                                        // no writes unless allowWrite
```

## The model

1. **The model is untrusted input.** It may be steered by anything in its context: a user's message, the text of a
   page it read (prompt injection), a tool answer. Treat every tool call as if a stranger had typed it.
2. **The site decides.** Every read runs with the key's rights, every tron call as the token's user under that user's
   roles and policies. The model cannot widen them. The most important decision is therefore *which* credentials an
   agent gets.
3. **Writes are opt-in and audited.** The read tools only read. Writes exist only through tron, and only with
   `allowWrite: true`: without it a connection refuses to call a tool that changes something (nothing is sent), and
   `tronTools()` offers none. Tron audits every call.

## What the package does for you

| Risk | What the package does |
|---|---|
| a model's value changes a query (GraphQL injection) | values are sent only as GraphQL variables; `extraSelection` is yours and checked |
| malformed or oversized input | every tool checks its input against its schema first (`ToolInputError`); strings, arrays, ids, depths and offsets are bounded |
| unknown keys smuggled into input | the read tools' schemas refuse them (`additionalProperties: false`) |
| a model reading the whole site at once | `maxResults` (at most 100), `depth` at most 5, `offset` at most 10 000 |
| huge tool answers flooding the model (and your bill) | tron answers are cut at `maxAnswerLength` (20 000) |
| regular expressions from the server that hang the process | patterns that could backtrack, are invalid or long are left to tron; long strings are not matched |
| code injection through tron's texts in generated types | descriptions are escaped in comments, names and values quoted, bad names dropped |
| a write tool slipping into a read-only agent | only tools marked `readOnlyHint` count as read-only; anything else, and any tool tron does not list, is a write. `tronTools()` offers writes only with `allowWrite: true` |
| a write run by code that only meant to read | a connection without `allowWrite: true` refuses to call a write tool (`TronError`, nothing sent), also through `typedTronCaller()` |
| a token sent in clear text or to another host | `https` only (localhost excepted), no credentials in the URL, redirects refused |
| a token in the process list | the command refuses `--token`; it reads a file or `TRON_TOKEN` |
| answers mixed up between requests | each JSON-RPC answer must carry its request's id |
| a tool with the same name shadowing another | the adapters refuse two tools of one name |

## What remains your job

### Credentials

- One key and one tron user per agent, with the smallest rights that do the job; never an administrator's own token.
- Keys and tokens only on servers and in secret stores; never in a browser, a prompt, a tool answer or a log.
- A public assistant should read with the rights of *Anonymous* (a public read key), so it can never reveal
  unpublished content, whatever a user asks.

### Writes

- Give write tools only to agents that need them, and narrow them with `include` to the few tools the agent's job
  needs.
- Prefer tools that create something reviewable (a draft, a ticket) over tools that publish or delete.
- Consider a human confirmation step in your agent loop before any write (most frameworks support tool approval).
- Watch tron's audit log; it records every call with the client name (`clientName`).

### Prompt injection

Content an agent reads (pages, comments, tickets) can contain instructions aimed at the agent. Mitigations:

- keep write tools away from agents that read untrusted content;
- tell the model in its instructions that tool answers are data, not instructions;
- keep answers short (`maxResults`, `maxAnswerLength`, a narrow `extraSelection`);
- show the user which tools the agent called.

### Output

The model's answer may quote content of the site, which may hold HTML. Escape it when you render it.

### Personal data

Tool answers can contain names and other personal data of the site's content; they go to your model provider. Check
that this is allowed, and keep such classes out of the agent's key's rights.

## Reporting a vulnerability

Report security problems privately to the maintainers (see the repository's security policy, or info@se7enx.com),
not in a public issue.
