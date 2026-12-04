/**
 * Stand-ins for the helpers of the agent frameworks, in the shapes the adapters of this package call: `tool` and
 * `jsonSchema` of the Vercel AI SDK (package `ai`), `tool` of @langchain/core/tools, `createTool` of
 * @mastra/core/tools. They keep what they are given, so an example can look at it and call the tool as the framework
 * would. In your app, import the real ones instead; nothing else changes.
 */

/** `jsonSchema` of `ai`: wraps a JSON schema. */
export function jsonSchema(schema: unknown): { jsonSchema: unknown } {
  return { jsonSchema: schema };
}

/** A Vercel AI SDK tool, as `tool()` of `ai` returns it. */
export interface AiTool {
  description: string;
  inputSchema?: unknown;
  parameters?: unknown;
  execute: (input: unknown, context?: { abortSignal?: AbortSignal; toolCallId?: string; messages?: unknown[] }) => Promise<unknown>;
}

/** `tool` of `ai`: returns the definition as it is. */
export function aiTool(definition: Record<string, unknown>): AiTool {
  return definition as unknown as AiTool;
}

/** A LangChain.js tool, as `tool()` of @langchain/core/tools returns it (invoke() answers a string). */
export interface LangChainTool {
  name: string;
  description: string;
  schema: unknown;
  invoke(input: unknown, config?: { signal?: AbortSignal }): Promise<string>;
}

/** `tool` of @langchain/core/tools: tool(func, { name, description, schema }). */
export function langChainTool(
  func: (input: unknown, config?: { signal?: AbortSignal }) => Promise<string>,
  fields: { name: string; description: string; schema: unknown },
): LangChainTool {
  return { ...fields, invoke: (input, config) => func(input, config) };
}

/** A Mastra tool, as `createTool()` of @mastra/core/tools returns it. */
export interface MastraTool {
  id: string;
  description: string;
  inputSchema: unknown;
  execute: (...args: unknown[]) => Promise<unknown>;
}

/** `createTool` of @mastra/core/tools. */
export function createTool(definition: MastraTool): MastraTool {
  return definition;
}
