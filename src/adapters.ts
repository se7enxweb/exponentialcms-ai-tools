/**
 * The tools of this package in the shapes of the agent frameworks. Each adapter takes the framework's own helper as
 * an argument, so this package imports none of them and works with the version you have:
 *
 *   import { tool, jsonSchema } from 'ai';                                  // Vercel AI SDK 5
 *   const aiTools = toVercelAiTools(createContentTools(client), { tool, jsonSchema });
 *
 *   import { tool } from '@langchain/core/tools';
 *   const lcTools = toLangChainTools(createContentTools(client), { tool });
 *
 *   import { createTool } from '@mastra/core/tools';
 *   import { z } from 'zod';
 *   const mastraTools = toMastraTools(createContentTools(client), { createTool, z });
 */

import { toZod, type JsonSchema, type ZodLike } from './schema.js';
import type { ExponentialTool } from './tools.js';

type AnyTool = ExponentialTool<never, unknown>;
/** A record of tools (createContentTools()) or a list (tronTools()). */
export type ToolSet = readonly AnyTool[] | object;

function list(tools: ToolSet): AnyTool[] {
  const out = (Array.isArray(tools) ? [...(tools as readonly unknown[])] : Object.values(tools)) as unknown[];
  for (const t of out) {
    if (!t || typeof t !== 'object' || typeof (t as AnyTool).execute !== 'function' || typeof (t as AnyTool).name !== 'string') {
      throw new TypeError('not a tool of @exponentialcms/ai-tools');
    }
  }
  const checked = out as AnyTool[];
  const names = new Set<string>();
  for (const t of checked) {
    if (names.has(t.name)) throw new TypeError(`two tools are named ${t.name}`);
    names.add(t.name);
  }
  return checked;
}

function run(t: AnyTool, input: unknown, signal?: AbortSignal): Promise<unknown> {
  return (t as unknown as ExponentialTool<unknown, unknown>).execute(input, signal ? { signal } : {});
}

export interface VercelAiHelpers<TTool> {
  /** `tool` of the package `ai`. */
  tool: (definition: Record<string, unknown>) => TTool;
  /** `jsonSchema` of the package `ai`. */
  jsonSchema: (schema: JsonSchema) => unknown;
  /** 5 (default): the definition says inputSchema; 4: parameters. */
  version?: 4 | 5;
}

/** A tool set of the Vercel AI SDK (generateText({ tools })), keyed by tool name. */
export function toVercelAiTools<TTool>(tools: ToolSet, helpers: VercelAiHelpers<TTool>): Record<string, TTool> {
  const out: Record<string, TTool> = {};
  for (const t of list(tools)) {
    const schema = helpers.jsonSchema(t.inputSchema);
    out[t.name] = helpers.tool({
      description: t.description,
      ...(helpers.version === 4 ? { parameters: schema } : { inputSchema: schema }),
      execute: (input: unknown, context?: { abortSignal?: AbortSignal }) => run(t, input, context?.abortSignal),
    });
  }
  return out;
}

export interface LangChainHelpers<TTool> {
  /** `tool` of @langchain/core/tools: tool(func, { name, description, schema }). */
  tool: (func: (input: unknown, config?: { signal?: AbortSignal }) => Promise<string>, fields: { name: string; description: string; schema: unknown }) => TTool;
  /** A Zod to pass the schema as Zod (older @langchain/core); default: the JSON schema itself. */
  z?: ZodLike;
}

/** LangChain.js tools; their answer is the JSON text of the tool's answer (LangChain tools answer strings). */
export function toLangChainTools<TTool>(tools: ToolSet, helpers: LangChainHelpers<TTool>): TTool[] {
  return list(tools).map((t) =>
    helpers.tool(async (input, config) => JSON.stringify(await run(t, input, config?.signal)), {
      name: t.name,
      description: t.description,
      schema: helpers.z ? toZod(t.inputSchema, helpers.z) : t.inputSchema,
    }),
  );
}

export interface MastraHelpers<TTool> {
  /** `createTool` of @mastra/core/tools. */
  createTool: (definition: { id: string; description: string; inputSchema: unknown; execute: (...args: unknown[]) => Promise<unknown> }) => TTool;
  /** Zod (Mastra's schemas are Zod). */
  z: ZodLike;
  /**
   * How Mastra hands over the input: `context` (older Mastra: execute({ context, runtimeContext, ... })), `input`
   * (newer Mastra: execute(inputData, context)), or `auto` (default): `context` only when the first argument carries
   * one of Mastra's own keys (runtimeContext, mastra, tracingContext, writer) next to it.
   */
  callStyle?: 'auto' | 'context' | 'input';
}

const MASTRA_KEYS = ['runtimeContext', 'mastra', 'tracingContext', 'writer'];

/** The input and abort signal of a Mastra tool call. */
export function mastraInput(args: unknown[], style: 'auto' | 'context' | 'input' = 'auto'): { input: unknown; signal: AbortSignal | undefined } {
  const first = args[0] as { context?: unknown; abortSignal?: AbortSignal } | undefined;
  const second = args[1] as { abortSignal?: AbortSignal } | undefined;
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const contextStyle =
    style === 'context' || (style === 'auto' && isObject(first) && isObject(first.context) && MASTRA_KEYS.some((k) => k in first));
  if (contextStyle && isObject(first)) {
    return { input: first.context, signal: first.abortSignal ?? second?.abortSignal };
  }
  return { input: first, signal: second?.abortSignal };
}

/** Mastra tools, keyed by tool name (new Agent({ tools })). */
export function toMastraTools<TTool>(tools: ToolSet, helpers: MastraHelpers<TTool>): Record<string, TTool> {
  const out: Record<string, TTool> = {};
  for (const t of list(tools)) {
    out[t.name] = helpers.createTool({
      id: t.name,
      description: t.description,
      inputSchema: toZod(t.inputSchema, helpers.z),
      execute: async (...args: unknown[]) => {
        const { input, signal } = mastraInput(args, helpers.callStyle);
        return run(t, input, signal);
      },
    });
  }
  return out;
}
