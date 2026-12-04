# Installation

**What this is.** How to add `@exponentialcms/ai-tools` to a project with each package manager and runtime, its peers,
and the command it ships. **When to use it.** Setting up a project.

Quick example:

```bash
npm install @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client
```

## Package managers

| Tool | Command |
|---|---|
| npm | `npm install @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client` |
| pnpm | `pnpm add @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client` |
| Yarn | `yarn add @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client` |
| Bun | `bun add @exponentialcms/ai-tools @exponentialcms/query @exponentialcms/client` |
| Deno | `deno add npm:@exponentialcms/ai-tools npm:@exponentialcms/query npm:@exponentialcms/client` |

## What depends on what

| Package | Role | Needed for |
|---|---|---|
| `@exponentialcms/ai-tools` | this package; no runtime dependency | everything |
| `@exponentialcms/query` | **peer** (`^1.0.0`): the read tools build their queries with it | `createContentTools()` (installed with the package by npm 7+, but list it yourself) |
| `@exponentialcms/client` | the client the read tools call (any object with `request()` works) | the read tools |
| `ai` | the Vercel AI SDK | `toVercelAiTools()` (you pass its `tool` and `jsonSchema`) |
| `@langchain/core` | LangChain.js | `toLangChainTools()` (you pass its `tool`) |
| `@mastra/core`, `zod` | Mastra | `toMastraTools()` (you pass `createTool` and `z`) |

The adapters take the framework's helpers as arguments, so this package imports none of the frameworks and works with
the version you have. Tron needs nothing installed: the connection uses `fetch`.

### Before the first npm release

Until 1.0.0 is on the npm registry, install from GitHub. The package builds itself on install (its `prepare` script
runs `npm run build`):

```bash
npm install github:se7enxweb/exponentialcms-ai-tools github:se7enxweb/exponentialcms-query github:se7enxweb/exponentialcms-client
```

Pin commits for reproducible builds: `github:se7enxweb/exponentialcms-ai-tools#<commit>`.

## Runtimes

| Runtime | Version | Tested in CI | Notes |
|---|---|---|---|
| Node.js | 20.3 and later (20, 22, 24 in CI) | yes, every push | 20.3 is the first with `AbortSignal.any`, which the tron connection uses |
| Bun | current | no | standard Web APIs only |
| Deno | 2.x | no | `npm:` specifiers |
| Cloudflare Workers, Vercel / Netlify edge, Deno Deploy | current | no | the tools and the tron connection use only `fetch` and `AbortSignal`; keep keys and tokens in the platform's secrets |
| Browsers | | not supported on purpose | keys and tron tokens must never reach a browser; run agents on a server |

"No" means: only standard APIs are used, but CI does not run there. The command `exponential-tron-types` needs
Node.js.

## The command

The package ships `exponential-tron-types` (`bin`), which writes the input types of tron's tools:

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
```

See [tron-types.md](tron-types.md).

## Module formats

ESM (`import`) and CommonJS (`require`), both typed, `sideEffects: false`. A bundle that imports only
`createContentTools` leaves out tron, the type generator and the adapters.

## TypeScript

Types work with `moduleResolution` `node16`, `nodenext` or `bundler`; `strict` recommended. `lib` should include
`DOM` (for `Request`, `Response`, `AbortSignal` types) or your runtime's equivalent.
