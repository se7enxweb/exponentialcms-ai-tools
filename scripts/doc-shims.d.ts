// Declarations of the agent frameworks the documentation shows, for the doc check only: they are not dependencies of
// this package (each adapter takes the framework's helper as an argument). The shapes are reduced to what the
// documentation uses.
declare module 'ai' {
  export function tool(definition: Record<string, unknown>): unknown;
  export function jsonSchema(schema: unknown): unknown;
  export function generateText(options: { model: unknown; tools?: Record<string, unknown>; prompt?: string; system?: string; maxSteps?: number; stopWhen?: unknown; abortSignal?: AbortSignal }): Promise<{ text: string; steps: unknown[] }>;
  export function stepCountIs(count: number): unknown;
}
declare module '@langchain/core/tools' {
  export function tool(func: (input: unknown, config?: { signal?: AbortSignal }) => Promise<string>, fields: { name: string; description: string; schema: unknown }): unknown;
}
declare module '@langchain/langgraph/prebuilt' {
  export function createReactAgent(options: { llm: unknown; tools: unknown[] }): { invoke(input: { messages: { role: string; content: string }[] }): Promise<unknown> };
}
declare module '@mastra/core/tools' {
  export function createTool(definition: { id: string; description: string; inputSchema: unknown; execute: (...args: unknown[]) => Promise<unknown> }): unknown;
}
declare module '@mastra/core/agent' {
  export class Agent {
    constructor(options: { name: string; instructions: string; model: unknown; tools?: Record<string, unknown> });
    generate(prompt: string): Promise<{ text: string }>;
  }
}
