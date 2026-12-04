# Where agents run: servers, edge, build steps

**What this is.** Where the tools of this package may run (servers, edge functions, build steps, CLIs) and where they
must not (browsers), with a set-up for each. The usual SSR/SSG/edge page of the `@exponentialcms/*` packages, adapted
to agents. **When to use it.** Deciding where your agent lives.

Quick example, an agent route on a server:

```ts
import { generateText, tool, jsonSchema } from 'ai';
import { toVercelAiTools } from '@exponentialcms/ai-tools';

export async function POST(incoming: Request): Promise<Response> {
  const { question } = (await incoming.json()) as { question: string };
  const { text } = await generateText({
    model,
    tools: toVercelAiTools(tools, { tool, jsonSchema }),
    prompt: question,
    abortSignal: incoming.signal,
  });
  return Response.json({ answer: text });
}
```

## Where the tools may run

| Place | Read tools | tron | Notes |
|---|---|---|---|
| a server route (Next.js, Nuxt, Express, Fastify, Hono ...) | yes | yes | the usual place; keys and tokens from the environment |
| an edge function (Cloudflare Workers, Vercel/Netlify edge, Deno Deploy) | yes | yes | only `fetch` and `AbortSignal` are used; secrets from the platform |
| a build step or a script | yes | yes | e.g. a nightly agent that checks content and files tickets |
| a CLI on a developer machine | yes | yes | tokens from files with mode 0600, never on the command line |
| a browser | **no** | **no** | a browser cannot keep a key or a tron token secret, and an agent in a browser runs with whatever the visitor changes |

A browser front end talks to **your** agent route; the route holds the credentials and calls the tools.

## Per request or per process

- **Read tools**: create them once per process (they hold no state beyond the client and options) and share them
  between requests, as long as every request may read the same things. For per-visitor rights, create them per
  request with a client that carries the visitor's token.
- **The tron connection**: once per process and token. It initializes once and keeps the negotiated protocol version.
- **`tronTools()`**: once at start-up, or per conversation if tron's programs change often.

## Edge runtimes

```ts
// a Cloudflare Worker
import { apiKey, createClient } from '@exponentialcms/client';
import { createContentTools } from '@exponentialcms/ai-tools';

interface Env { EXP_URL: string; EXP_READ_KEY: string }

export default {
  async fetch(incoming: Request, env: Env): Promise<Response> {
    const site = createClient({ url: env.EXP_URL, auth: apiKey(env.EXP_READ_KEY) });
    const readTools = createContentTools(site);
    const q = new URL(incoming.url).searchParams.get('q') ?? '';
    return Response.json(await readTools.search.execute({ text: q || 'news', limit: 5 }));
  },
};
```

Mind the platform's limits on run time: an agent loop with several model calls can take longer than an edge function
may run. Stream the answer, or run long agents on a server.

## Build steps

An agent that runs at build time (content audits, generated summaries) uses a read key whose owner sees only
published content, so nothing unpublished ends up in a build. Writes go through tron with a dedicated user, and are
audited like an editor's.

## Cancelling

Pass the request's signal through: the Vercel AI SDK hands `abortSignal` to every tool, LangChain its config's
`signal`, Mastra its `abortSignal`. The read tools pass it to the client; the tron connection combines it with its
own timeout. A visitor who leaves then stops the work on the site too.
