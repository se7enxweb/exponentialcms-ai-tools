# Changelog

## Unreleased

The first release on npm. The GitHub tag v1.0.0 marks an earlier state of this work and was never published
to npm; everything since the start of the package is listed here.

- Updated: The license expression is `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`, in that order everywhere.
  LICENSING.md explains the choice, the texts are in the root (LICENSE-*) and in LICENSES/ with REUSE.toml, so
  GitHub and npm both detect the licenses.
- Added: CONTRIBUTING.md, and the release workflow: a tag `v<version>` on main publishes the package to npm with
  provenance after the release gates (metadata, license, docs, npm pack contents, publint, Are the types wrong?).
- Added: the tron tool catalogue the server publishes (`exp:tron:catalogue:export`, the contract operation `tron.tools`):
  `exponential-tron-types --catalogue <file or URL>`, `parseTronCatalogue()`, `verifyTronCatalogue()` (every tool hash and
  the catalogue hash recomputed), `tronCatalogueTypes()` with `TRON_CATALOGUE_HASH`, `diffTronCatalogues()`; a reference
  catalogue and its generated types (`@exponentialcms/ai-tools/tron-catalogue.json`, `@exponentialcms/ai-tools/tron-tools`),
  checked for drift by the tests.
- Updated: documentation: a guide per topic, deep dives on the read tools, tron, typed tron tools, the framework
  adapters and schemas, an API reference generated from TSDoc with an example for every export, and 13 runnable
  examples against a mock site and a mock tron; CI type-checks every code block of the docs and runs the examples.
- Added: `createContentTools()`: the read tools `exp_get_node`, `exp_list_children`, `exp_search` and
  `exp_content_classes` on the GraphQL client, input checked against each tool's JSON schema, values as variables.
- Added: `createTronConnection()` and `tronTools()`: the tools of Exponential Tron over its HTTP transport, writes left
  out unless asked; `tronAnswer()`.
- Added: `exponential-tron-types` and `tronToolTypes()`, `typedTronCaller()`: TypeScript input types of tron's tools.
- Added: `toVercelAiTools()`, `toLangChainTools()`, `toMastraTools()` (with `callStyle`); `toZod()`, `checkInput()` and
  `compilePattern()` for the JSON schema subset (const, patterns that cannot backtrack or that compile only in PHP left
  to the server); the tron protocol version negotiated.
