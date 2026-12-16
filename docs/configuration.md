# Configuration reference

**What this is.** Every option of `@exponentialcms/ai-tools`: the read tools, the tron connection, tron's tools, the
adapters, the schema helpers, the type generator and the command, with type, default and example. **When to use
it.** Whenever you set an option and want to know exactly what it does.

Quick example, every option of the read tools:

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, {
  language: 'eng-GB',                                // read in this language
  maxResults: 20,                                    // the most items per list or search (1 to 100)
  extraSelection: '... on ng_recipe { intro { text } }', // more fields per node, written by you
  prefix: 'exp_',                                    // tool names: exp_get_node ...
});
```

## `createContentTools(client, options)`: `ContentToolsOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `language` | `string` | the siteaccess's | Sent as the `language` argument of every query (`eng-GB`, `ger-DE`). A node without that translation is read in the siteaccess's language; `language` in the answer says which. |
| `maxResults` | `number` | `20` | The highest `limit` the model may ask for; rounded down and kept between 1 and 100. Without a `limit`, a list answers `min(10, maxResults)`. `NaN` throws `TypeError`. |
| `extraSelection` | `string` | none | GraphQL fields added to every node (`... on ng_article { intro { text } }`). Checked with `checkSelection()` of `@exponentialcms/query` when the tools are created; an unbalanced selection throws. Never from the model. |
| `prefix` | `string` | `exp_` | Put before every tool name. Letters, digits and `_`, at most 20 characters (empty allowed); anything else throws `TypeError`. |

The tool inputs (what the model may send) are listed in [read-tools.md](read-tools.md).

## `createTronConnection(options)`: `TronConnectionOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `url` | `string` | (required) | Tron's HTTP end point, `https://www.example.com/tron/mcp` (or `/mcp` with tron's URL alias). `https` only, `http` for `localhost`, `127.0.0.1`, `[::1]`; no credentials in the URL. Checked when the connection is created (`TypeError`). |
| `token` | `string \| () => string \| Promise<string>` | (required) | The agent's tron token, sent as `Authorization: Bearer`. A function is called before every request (rotate tokens without a new connection). An empty token or one with a line break throws `TypeError` at the request. |
| `fetch` | `(input: string, init: RequestInit) => Promise<Response>` | `globalThis.fetch` | The fetch to call (a mock in tests, a fetch with a proxy). |
| `timeoutMs` | `number` | `60000` | Milliseconds one JSON-RPC request may take; combined with the caller's signal. |
| `clientName` | `string` | `exponentialcms-ai-tools` | The client name sent in `initialize`; tron's audit log shows it. |
| `allowWrite` | `boolean` | `false` | Let `callTool()` run tools that change something. Without it a write tool, or a tool tron does not list, is refused with a `TronError` before anything is sent (the connection lists the tools once to tell). |

```ts
import { createTronConnection } from '@exponentialcms/ai-tools';

const connection = createTronConnection({
  url: 'https://www.example.com/tron/mcp',
  token: async () => process.env['TRON_TOKEN'] ?? '',
  timeoutMs: 30_000,
  clientName: 'support-agent',
});
```

## `tronTools(connection, options)`: `TronToolsOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `allowWrite` | `boolean` | `false` | Include tools that are not marked read-only. Needs a connection created with `allowWrite: true`; with any other connection `tronTools()` throws `TypeError`. |
| `include` | `(tool: TronToolInfo) => boolean` | all | Keep only the tools this returns true for (applied after `allowWrite`). |
| `maxAnswerLength` | `number` | `20000` | The most characters of a tool's answer that reach the model (see `tronAnswer()`). |

## `tronAnswer(result, maxLength)`

| Parameter | Type | Default | Description |
|---|---|---|---|
| `result` | `TronCallResult` | (required) | The answer of `callTool()`. |
| `maxLength` | `number` | `20000` | Longer text (or structured content whose JSON is longer) is cut, with `[cut at N characters]`. |

## Adapters

| Function | Helpers | Default | Description |
|---|---|---|---|
| `toVercelAiTools(tools, helpers)` | `tool`, `jsonSchema` (required), `version: 4 \| 5` | `version: 5` | 5 writes `inputSchema`, 4 writes `parameters`. |
| `toLangChainTools(tools, helpers)` | `tool` (required), `z` | no `z` | Without `z` the schema is the JSON schema; with `z` a Zod schema. |
| `toMastraTools(tools, helpers)` | `createTool`, `z` (required), `callStyle: 'auto' \| 'context' \| 'input'` | `auto` | How Mastra hands over the input; see [frameworks.md](frameworks.md#mastra). |
| `mastraInput(args, style)` | | `auto` | The same decision, on its own. |

`tools` is a `ToolSet`: a record (`createContentTools()`) or a list (`tronTools()`, `toolList()`). Every adapter
throws `TypeError` for something that is not a tool or for two tools of one name.

## Schema helpers

| Function | Parameters | Defaults |
|---|---|---|
| `checkInput(schema, value, path, depth)` | `path`: the name used in messages | `path = 'input'`, `depth = 0` (leave it) |
| `toZod(schema, zod, depth)` | `zod`: your `z` | `depth = 0` (leave it); deeper than 32 levels throws `RangeError` |
| `compilePattern(pattern)` | | patterns over 500 characters, invalid in JavaScript or able to backtrack give `null` |

## Type generator

| Function | Parameters | Defaults |
|---|---|---|
| `tronToolTypes(tools, header)` | `header`: the comment at the top | `Written by exponential-tron-types from tron tools/list. Do not edit.` |
| `schemaToType(schema, indent, depth)` | `indent`: of nested lines | `''`, `0`; deeper than 24 levels gives `unknown` |
| `typedTronCaller<TInputs>(connection)` | `TInputs`: the generated `TronToolInputs` | |

## The command `exponential-tron-types`

| Argument / variable | Default | Description |
|---|---|---|
| `--url <end point>` | `TRON_URL` | tron's end point; required one way or the other |
| `--token-file <file>` | none | the token, read from the file and trimmed |
| `TRON_TOKEN` | none | the token when there is no `--token-file` |
| `--token` | refused | a token on the command line would be visible in the process list |
| `--help`, `-h` | | prints the usage line |

Output: the module on standard output. Errors: a message on standard error, exit status 1.

## Limits that are not options

| Limit | Value |
|---|---|
| `nodeId`, `parentId`, `subtree` items | 1 to 2 147 483 647 |
| `urlAlias` | at most 500 characters |
| `remoteId` | at most 100 characters of letters, digits, `_ . : -` |
| `classes` | at most 20 identifiers of letters, digits and `_`, each at most 100 characters |
| `depth` | 1 to 5 |
| `offset` | 0 to 10 000 |
| search `text` | 1 to 200 characters, not only spaces |
| `identifiers` of `exp_content_classes` | at most 50 |
| pages of `tools/list` | at most 100 |
| schema nesting checked by `checkInput()` | 32 levels |
| strings matched against a pattern | at most 10 000 characters |

## Environment variables

The package reads none, except the command (`TRON_URL`, `TRON_TOKEN`). The examples and these pages use
`EXP_READ_KEY` and `TRON_TOKEN` by convention.
