# Examples

**What this is.** Runnable programs, one feature each, that together use every export of `@exponentialcms/ai-tools`.
Each runs against mocks in [`_mock/`](_mock/) (a mock site for the read tools, a mock tron, stand-ins for the
framework helpers), asserts what it does, and runs in CI. **When to use it.** Copy the one closest to your need.

Quick example, run them all:

```bash
npm ci && npm run build && npm run examples
```

Run one by its number: `npm run examples -- 07`.

| # | Example | Shows |
|---|---|---|
| 01 | [read-tools-quickstart](01-read-tools-quickstart/) | `createContentTools`, `ToolClient`, `exp_get_node`, `NodeSummary`, `VERSION` |
| 02 | [list-and-search](02-list-and-search/) | `exp_list_children`, `exp_search`, `maxResults`, `language`, `prefix` |
| 03 | [content-classes-and-extra-selection](03-content-classes-and-extra-selection/) | `exp_content_classes`, `extraSelection`, introspection refused for anonymous keys |
| 04 | [input-checking-and-custom-tools](04-input-checking-and-custom-tools/) | `checkInput`, `JsonSchema`, `defineTool`, `ExponentialTool`, `ToolInputError` |
| 05 | [zod-and-patterns](05-zod-and-patterns/) | `toZod`, `ZodLike`, `compilePattern` |
| 06 | [tron-connection](06-tron-connection/) | `createTronConnection`, `TronConnection`, protocol versions, `TronError` |
| 07 | [tron-tools](07-tron-tools/) | `tronTools`, `TronToolsOptions`, `isTronWriteTool`, `tronAnswer` |
| 08 | [tron-types](08-tron-types/) | `schemaToType`, `tronToolTypes`, `typedTronCaller` |
| 09 | [tron-types-cli](09-tron-types-cli/) | the command `exponential-tron-types` |
| 10 | [vercel-ai-sdk](10-vercel-ai-sdk/) | `toVercelAiTools`, versions 4 and 5, abort signals |
| 11 | [langchain](11-langchain/) | `toLangChainTools`, JSON schema or Zod |
| 12 | [mastra](12-mastra/) | `toMastraTools`, `mastraInput`, `callStyle` |
| 13 | [one-agent-toolset](13-one-agent-toolset/) | `toolList`, read tools and tron tools in one set, prefixes |

## Against a real site and a real tron

Replace `fetch: site.fetch` (or `tron.fetch`) by nothing, give a real read key and a real tron token from the
environment, and import the real framework helpers instead of `_mock/frameworks.ts`. Never point an example that
writes (07, 13: `ticket_create`) at a production tron.
