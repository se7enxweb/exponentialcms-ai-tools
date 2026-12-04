# Changelog

## 1.0.0 (not released yet)

- Added: `createContentTools()`: the read tools `exp_get_node`, `exp_list_children`, `exp_search` and
  `exp_content_classes` on the GraphQL client, input checked against each tool's JSON schema, values as variables.
- Added: `createTronConnection()` and `tronTools()`: the tools of Exponential Tron over its HTTP transport, writes left
  out unless asked; `tronAnswer()`.
- Added: `exponential-tron-types` and `tronToolTypes()`, `typedTronCaller()`: TypeScript input types of tron's tools.
- Added: `toVercelAiTools()`, `toLangChainTools()`, `toMastraTools()` (with `callStyle`); `toZod()`, `checkInput()` and
  `compilePattern()` for the JSON schema subset (const, patterns that cannot backtrack or that compile only in PHP left
  to the server); the tron protocol version negotiated.
