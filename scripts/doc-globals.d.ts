// Ambient names the documentation's code blocks may use without setting them up first (scripts/check-doc-blocks.mjs
// type-checks every block with every scripts/doc-*.d.ts). Each stands for something your own application has.
import type { ExponentialClient } from '@exponentialcms/client';
import type { ContentTools, TronConnection } from '@exponentialcms/ai-tools';

declare global {
  /** A client of your site with a read key, as `createClient({ url, auth: apiKey(...) })` makes it. */
  const client: ExponentialClient;
  /** The read tools, as `createContentTools(client)` makes them. */
  const tools: ContentTools;
  /** A connection to tron, as `createTronConnection({ url, token })` makes it. */
  const tron: TronConnection;
  /** The language model of your agent framework. */
  const model: unknown;
  /** The instructions of your agent. */
  const instructions: string;
}

export {};
