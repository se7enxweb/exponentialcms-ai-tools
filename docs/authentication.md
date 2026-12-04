# Authentication: keys and tokens

**What this is.** Which credential each part of this package needs, how to get it, where it may live, and what the
server checks. **When to use it.** Before an agent touches a real site.

Quick example, the two credentials of a typical agent:

```ts
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools, createTronConnection } from '@exponentialcms/ai-tools';

// 1. a read key for the read tools (scope graphql:read)
const readTools = createContentTools(createClient({ url: 'https://www.example.com', auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing') }));
// 2. a tron token for tron's tools (a real user of the site)
const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
```

## Which credential for what

| Part | Credential | Runs as | Get it |
|---|---|---|---|
| `exp_get_node`, `exp_list_children`, `exp_search` | a personal API key with `graphql:read`, or a public read key, or none (anonymous) | the key's owner (or the role Anonymous) | My account > API access; `exp:graphql:keys --create` |
| `exp_content_classes` | a **signed-in** key with `graphql:read` (introspection) | the key's owner | as above; a public key is refused (`INTROSPECTION_DISABLED`) |
| `tronTools()`, `typedTronCaller()`, `exponential-tron-types` | a tron token | the user the token belongs to, with that user's roles and policies | Setup > tron in the administration (an administrator issues it) |

## Read keys

- The read tools answer **what the key may read**. The model cannot widen that: everything goes through the server's
  policies.
- Give each agent its own key, with only `graphql:read`, limited to the siteaccess it reads
  (`--key-siteaccess`). Its owner should have read-only roles, ideally the same as *Anonymous* for a public assistant.
- A **public read key** (`exp:graphql:keys --create --public --scope=graphql:read --key-siteaccess=site`) is enough
  for published content and has its own rate limit.
- An anonymous client (no `auth`) works too and reads what *Anonymous* may read, under the per-address rate limit.

## Tron tokens

- Tron's HTTP transport is off until the site opens it (`tron.ini [HTTPSettings]`). An administrator issues a token
  for the agent's user in Setup > tron.
- The agent sees only the tools that user may call; every call is in tron's audit log, with the client name of the
  connection (`clientName`).
- Use a dedicated user per agent with the smallest roles that do the job. Never a token of an administrator's own
  account.
- The token goes in `Authorization: Bearer`; the connection refuses URLs that carry credentials and tokens with line
  breaks.
- Rotate by issuing a new token, deploying it, and revoking the old one. With `token` as a function, a new token is
  picked up on the next request without a new connection.

## Where credentials may live

| Place | Read key | Public read key | Tron token |
|---|---|---|---|
| server environment / secret store | yes | yes | yes |
| edge function secrets | yes | yes | yes |
| CI secrets (contract tests, type generation) | yes | yes | yes |
| a file for `--token-file` (mode 0600) | | | yes |
| browser code, mobile bundles, `NEXT_PUBLIC_*`, a repository | **never** | only if you accept it is public | **never** |
| the model's context (prompts, tool answers) | **never** | **never** | **never** |
| a command line argument | **never** | **never** | **never** (`--token` is refused) |

## What the server answers

| Situation | Where | Error |
|---|---|---|
| a wrong or revoked read key | read tools | `ExponentialHttpError` or `ExponentialGraphQLError`, status 401 (from `@exponentialcms/client`) |
| a public or anonymous key asking for content classes | `exp_content_classes` | `ExponentialGraphQLError` with `INTROSPECTION_DISABLED` |
| content the key may not read | read tools | `node: null`, or left out of lists (no error) |
| a missing, unknown, expired or revoked tron token | tron | `TronError`, status 401 |
| a user without `tron/use`, or a foreign `Origin` | tron | `TronError`, status 403 |
| a tool the user may not call | tron | tron lists only the tools the token's user may call; a call of another one fails on tron's side, as a JSON-RPC error (`TronError` with `code`) or a tool answer with `isError` (which `tronAnswer()` throws as a `TronError`) |

See [security.md](security.md) for what an agent with these credentials can and cannot do.
