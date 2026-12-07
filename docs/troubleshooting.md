# Troubleshooting

**What this is.** Symptoms, causes and fixes for what commonly goes wrong with the read tools, tron, the adapters and
the type generator. **When to use it.** Something fails and the error alone does not tell you why.

Quick example, the first check: can the tools reach the site and tron at all?

```ts
console.log(await tools.get_node.execute({ urlAlias: '' }));    // the home page of the siteaccess
console.log(await tron.initialize());                            // { protocolVersion, serverInfo }
console.log((await tron.listTools()).map((t) => t.name));
```

## Read tools

| Symptom | Cause | Fix |
|---|---|---|
| `ToolInputError: exp_get_node: give exactly one of nodeId, urlAlias, remoteId` | the model sent none or several | nothing: the model corrects itself; improve your instructions if it keeps happening |
| `ToolInputError ... input.limit: at most 20` | the model asked for more than `maxResults` | raise `maxResults` (at most 100) or keep it |
| `node: null` | not there, hidden, or not readable with this key | check the alias and the key's rights; try with an editor's key |
| fewer nodes than on the site | the key reads less (policies), or the language filter | check the key's owner's roles |
| `INTROSPECTION_DISABLED` from `exp_content_classes` | the key is anonymous or public | use a signed-in key with `graphql:read` |
| `VALIDATION` errors on every call | `extraSelection` names a field or class the schema does not have (naming style, a renamed class) | fix the selection; compare with the site's schema |
| `COMPLEXITY_LIMIT` | `extraSelection` with nested lists times `limit` | smaller nested lists, or a lower `maxResults` |
| `TypeError: a tool prefix holds letters, digits and _ only` | a prefix with `-` or spaces, or longer than 20 | use `my_site_` |
| an error from `checkSelection` when creating the tools | `extraSelection` with unbalanced braces | fix the selection |
| `ExponentialRateLimitError` | the agent loops over searches | cap the framework's steps; a public read key has a higher limit |

## Tron

| Symptom | Cause | Fix |
|---|---|---|
| `TypeError: the tron URL must be https` | `http:` to a host that is not localhost | use `https` |
| `TypeError: a tron token is needed (one line)` | an empty token, or one read from a file with a stray line break inside | check the token source; `--token-file` trims, a function you write should too |
| `TronError` 401 | token missing, unknown, expired or revoked | issue a new token in Setup > tron |
| `TronError` 403 | the user lacks `tron/use`, or the request carried a foreign `Origin` | give the user the policy; call from a server, not a browser |
| `TronError` 404 | the HTTP transport is off, or the URL is wrong | `tron.ini [HTTPSettings]`; try `/tron/mcp` |
| `tron could not be reached: ... redirect` | the URL redirects (http to https, a trailing slash) | use the final URL; redirects are refused on purpose |
| `tron speaks protocol ...` | tron negotiated a version this client does not speak | update this package or tron |
| `tron answered ... with something that is not JSON` | tron answered with an event stream, or a proxy answered HTML | check the URL and proxies; this client reads JSON answers only |
| `tronTools()` returns an empty list | every tool of the user is a write, or your `include` filters everything | `allowWrite: true` (on the connection and on `tronTools()`) if you mean it; check `include` |
| `TypeError: tronTools({ allowWrite: true }) needs a connection created with allowWrite: true` | writes asked of `tronTools()` on a read-only connection | create the connection with `allowWrite: true` as well |
| `TronError: <name> changes something: create the connection with allowWrite: true ...` | `callTool()` of a write tool on a read-only connection; nothing was sent | `allowWrite: true` on the connection if you mean it |
| a tool is missing | tron does not list it for this user, or its name is not `^[a-z][a-z0-9_]{1,63}$` | check the user's roles and the tool's name |
| `the tool answered with an error: ...` | the tool ran and failed (bad arguments, no rights on that content) | read the text; the model usually can correct the call |

## Adapters

| Symptom | Cause | Fix |
|---|---|---|
| `TypeError: two tools are named exp_get_node` | the same tools twice, or two sites without prefixes | a `prefix` per site |
| `TypeError: not a tool of @exponentialcms/ai-tools` | something else in the tool set | pass only tools of this package (wrap your own with `defineTool`) |
| Vercel AI SDK ignores the schema | SDK 4 with the default (version 5) | `version: 4` |
| Mastra tool gets `{ context: ... }` as input | your Mastra version passes the context style without its own keys | `callStyle: 'context'` |
| Mastra tool gets the wrapper object | the opposite | `callStyle: 'input'` |
| LangChain rejects the schema | an older `@langchain/core` that wants Zod | pass `z` |

## Type generator

| Symptom | Cause | Fix |
|---|---|---|
| `--token-file (or TRON_TOKEN) is needed` | neither given | give one |
| `give the token with --token-file or TRON_TOKEN, never on the command line` | `--token` used | use a file |
| `unknown argument ...` | a typo or an unsupported flag | `--help` |
| a tool's input is `unknown` or `Record<string, unknown>` | tron's schema has no type or no properties there | nothing to fix on this side |

## Getting help

Collect the package version (`VERSION`), the runtime, the error's class, `status` and `code`, the client error's
`requestId` for read tools, and the tool name. Never include keys, tokens or model transcripts with personal data.
