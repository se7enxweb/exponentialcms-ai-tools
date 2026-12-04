# Maintainer guide

**What this is.** How `@exponentialcms/ai-tools` is built, tested, documented and released: architecture, the build,
CI, how to add a read tool, a field, an adapter or a schema keyword, how to follow tron's and the server's changes,
and the release checklist. **When to use it.** Before your first pull request and before every release.

Quick example, the full local check CI runs:

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples && npm pack --dry-run
```

## Architecture

```text
src/
  index.ts     the public API: every export, nothing else
  tools.ts     createContentTools (the read tools), defineTool, ToolInputError, toolList
  schema.ts    the JSON Schema subset: checkInput, toZod, compilePattern
  tron.ts      createTronConnection (JSON-RPC over POST), tronTools, tronAnswer, isTronWriteTool, TronError
  typegen.ts   schemaToType, tronToolTypes, typedTronCaller
  adapters.ts  toVercelAiTools, toLangChainTools, toMastraTools, mastraInput
  cli.ts       the command exponential-tron-types (bin/exponential-tron-types.mjs runs dist/esm/cli.js)
  version.ts   VERSION (a test keeps it equal to package.json)
test/          unit tests (node:test) with fake clients and a fake tron
contract/      contract tests against a demo site (read tools) and a test tron (when configured)
examples/      runnable examples; _mock/ holds the mock site, demo content, mock tron, framework stand-ins
scripts/       build, tests, docs and examples tooling; doc-globals.d.ts and doc-shims.d.ts for the doc check
docs/          these pages; api-reference.md is generated
```

Design rules:

- **No runtime dependency.** Frameworks are reached through helpers the caller passes; Zod likewise.
- **The model is untrusted.** Every tool checks its input; model values are only GraphQL variables or JSON-RPC
  arguments; answers are bounded.
- **Reads here, writes through tron.** No write tool in `createContentTools()`, ever.
- **Writes are opt-in.** Anything not marked read-only by tron is a write.
- **Server texts are untrusted.** Tron's schemas, names and descriptions are checked or escaped before use.

## Build and scripts

| Script | Does |
|---|---|
| `npm run build` | ESM and CommonJS builds into `dist/` |
| `npm run typecheck`, `npm run lint` | `tsc --noEmit`, ESLint strict |
| `npm test` | unit tests |
| `npm run test:contract` | contract tests (`EXPONENTIAL_CONTRACT_URL`; tron: `TRON_CONTRACT_URL`, `TRON_CONTRACT_TOKEN_FILE`) |
| `npm run docs:api` | regenerates `docs/api-reference.md` from TSDoc |
| `npm run docs:check` | fails on a stale API reference, an export without TSDoc or `@example`, an unclosed fence in an example; type-checks every code block of the README, the docs and the example READMEs against the built package |
| `npm run examples` | compiles and runs every example against the mocks |

`docs:check` and `examples` resolve the package by its own name to `dist/`: build first. On a shared host run
builds niced and one at a time.

## CI

| Job | When | Runs |
|---|---|---|
| `check` (Node 20, 22, 24) | push to `main`, pull requests, weekly, manual | lint, typecheck, test, build, docs:check, examples, pack --dry-run |
| `contract-demo` | push, weekly, manual | a demo site in a container, `test:contract` |
| `live` (`live.yml`) | daily | the live integration job against an Exponential 6 site |

## Documentation rules

- Every export has a TSDoc summary and an `@example` with a ` ```ts ` block. Never write a bare `@word` inside an
  example (TypeScript would start a new tag there); quote it or avoid the `@`.
- `docs/api-reference.md` is generated; never edit it by hand.
- Every Markdown code block names its language; TypeScript blocks compile against the built package with the
  ambient names of `scripts/doc-globals.d.ts` and the framework shims of `scripts/doc-shims.d.ts`.
- Pages open with "What this is / When to use it" and a quick example; terms come from [glossary.md](glossary.md).
- A new feature gets TSDoc, a row in [configuration.md](configuration.md) if it has options, a section in its deep
  dive, an example with assertions, and a `CHANGELOG.md` line.

## Adding things

### A read tool

1. Build its query with `@exponentialcms/query` (or a fixed query with variables only); never interpolate input.
2. Write a strict input schema: `additionalProperties: false`, every string and array bounded.
3. Wrap it with `defineTool()`, `write: false`, name `${prefix}<name>`, and add it to `ContentTools`.
4. Answer compact JSON; cap lists with `max`.
5. Test that model values arrive as variables only; add the operation to `examples/_mock/content.ts`; document it in
   [read-tools.md](read-tools.md).

### A field of the node summary

Add it to `BASE` in `tools.ts` and to `NodeSummary`. It is sent for every node of every call, so it costs context:
prefer `extraSelection` for fields of particular classes.

### A datatype or field of the server

The read tools are schema-agnostic beyond the base fields. A new datatype needs no change here; users select it
through `extraSelection`. Update the shared datatype table of [exponential-background.md](exponential-background.md)
in every `@exponentialcms/*` package.

### An adapter

1. Take the framework's helpers as arguments (never import the framework).
2. Use `list()` (tool check and duplicate names) and `run()` (abort signal) from `adapters.ts`.
3. Add a stand-in of its helpers to `examples/_mock/frameworks.ts`, an example, a shim in `scripts/doc-shims.d.ts`
   for doc blocks, and a section in [frameworks.md](frameworks.md).

### A schema keyword

Implement it in `checkInput()`, `toZod()` and, if it affects types, `schemaToType()`, with tests for refusal and
acceptance; update the table in [schemas.md](schemas.md).

### A tron protocol version

Add it to `TRON_PROTOCOL_VERSIONS` (newest first) and, when it is the new default, to `TRON_PROTOCOL_VERSION`; read
the MCP changelog for changes to `tools/list` and `tools/call`.

## Regenerating from the schema

This package generates no code from the GraphQL schema. Two things follow the server:

- **tron's tools**: users regenerate their `TronToolInputs` with `exponential-tron-types`; the contract test checks
  the generator against a real tron when configured.
- **the read tools' queries** follow `@exponentialcms/query`; the contract test runs them against the demo site.

## Release checklist

**A published version is permanent**: never changed, replaced or withdrawn, on npm or as a git tag.

1. Choose the version by [upgrading.md](upgrading.md); check existing tags (`git tag -l 'v*' --sort=version:refname`)
   and npm versions first.
2. Update `package.json`, `src/version.ts` (the test checks they match) and the `CHANGELOG.md` heading in one commit.
3. Full check on a clean checkout; CI green on `main`.
4. `npm pack` and inspect: `dist/`, `src/`, `bin/`, `docs/`, README, LICENSE, CHANGELOG; nothing from `build-*`.
5. A maintainer tags `v<version>`, publishes, and creates the GitHub release.
6. Never move a tag or re-publish a version.
