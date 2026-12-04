# Documentation of @exponentialcms/ai-tools

**What this is.** The map of every page about `@exponentialcms/ai-tools`: typed tools for AI agents on Exponential
(read tools on the GraphQL client, the audited tools of Exponential Tron, their input types, and adapters for the
Vercel AI SDK, LangChain.js and Mastra), with reading paths for each kind of reader. **When to use it.** Start here.

Quick example:

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { maxResults: 20 });
console.log(await readTools.search.execute({ text: 'pasta', limit: 5 }));
```

## Start here

| You are | Read, in this order |
|---|---|
| **new to agents on Exponential** | [getting-started.md](getting-started.md), [exponential-background.md](exponential-background.md), [examples 01 to 04](../examples/README.md), [glossary.md](glossary.md) |
| **a framework developer** (Vercel AI SDK, LangChain.js, Mastra) | [frameworks.md](frameworks.md), [read-tools.md](read-tools.md), [tron.md](tron.md), [testing.md](testing.md), [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) |
| **operations** (keys, tokens, the CMS side, monitoring) | [authentication.md](authentication.md), [security.md](security.md), [performance.md](performance.md), [troubleshooting.md](troubleshooting.md), [errors-and-retries.md](errors-and-retries.md) |
| **a maintainer** of this package | [maintainers.md](maintainers.md), [api-reference.md](api-reference.md), [schemas.md](schemas.md), [upgrading.md](upgrading.md) |

## All pages

### Guides

| Page | What it covers |
|---|---|
| [getting-started.md](getting-started.md) | from an empty project to an agent that reads the site and files a ticket |
| [guide.md](guide.md) | the whole package on one page |
| [installation.md](installation.md) | npm, pnpm, Yarn, Bun, Deno; runtimes; peers |
| [configuration.md](configuration.md) | every option of every function and the command, with type, default and example |
| [authentication.md](authentication.md) | read keys, public read keys, tron tokens: which where |
| [errors-and-retries.md](errors-and-retries.md) | every error, where it comes from, what the model and you should do |
| [caching.md](caching.md) | what can be cached around tools, and what must not be |
| [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) | where agents run: servers, edge functions, never browsers |
| [i18n.md](i18n.md) | languages of content, of tool descriptions and of errors |
| [testing.md](testing.md) | the mock site, the mock tron, framework stand-ins, testing agents |
| [security.md](security.md) | the model, prompt injection, writes, tokens |
| [performance.md](performance.md) | cost per tool call, limits, keeping the model's context small |

### Deep dives

| Page | What it covers |
|---|---|
| [read-tools.md](read-tools.md) | the four read tools: inputs, answers, queries, limits |
| [tron.md](tron.md) | the connection, tron's tools, writes, answers, the protocol |
| [tron-types.md](tron-types.md) | typed tool definitions: the command, the generated module, the typed caller |
| [frameworks.md](frameworks.md) | the Vercel AI SDK, LangChain.js and Mastra adapters in detail |
| [schemas.md](schemas.md) | the JSON Schema subset, `checkInput()`, `toZod()`, patterns |

### Reference

| Page | What it covers |
|---|---|
| [api-reference.md](api-reference.md) | every export, generated from the source's TSDoc |
| [exponential-background.md](exponential-background.md) | the server: end point, keys, siteaccesses, content model, datatypes, cache tags, events |
| [glossary.md](glossary.md) | the terms these pages use |
| [troubleshooting.md](troubleshooting.md) | symptom, cause, fix |
| [faq.md](faq.md) | short answers |
| [upgrading.md](upgrading.md) | versions, deprecation policy, upgrading |
| [maintainers.md](maintainers.md) | architecture, build, CI, adding tools and adapters, releasing |

## Conventions of these pages

- Every TypeScript block is compiled in CI against the built package. Short blocks use ambient names declared in
  `scripts/doc-globals.d.ts`: `client` (a client with a read key), `tools` (the read tools), `tron` (a tron
  connection), `model`, `instructions`. The frameworks (`ai`, `@langchain/core`, `@mastra/core`) are declared in
  `scripts/doc-shims.d.ts`, since they are not dependencies of this package.
- Examples use `https://www.example.com` for a site, `expk_...` placeholders for keys and environment variables for
  tron tokens. Never paste a real key or token into an issue or a document.
