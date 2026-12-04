/**
 * Exponential Tron is the MCP server of Exponential: its tools run as a real user of the site, under that user's
 * roles and policies, through a token of its own, and every call is audited. This module talks to tron's HTTP
 * transport (stateless JSON-RPC over POST) and turns the tools tron offers into the tools of this package, so an
 * agent of the Vercel AI SDK, LangChain.js or Mastra uses them like the read tools of createContentTools().
 *
 *   const tron = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env.TRON_TOKEN! });
 *   const tools = await tronTools(tron);                       // read tools only, unless allowWrite
 *
 * Server side only: the token is a credential of a user. Never send it to a browser.
 */

import type { JsonSchema } from './schema.js';
import { defineTool, type ExponentialTool } from './tools.js';
import { VERSION } from './version.js';

export const TRON_PROTOCOL_VERSION = '2025-11-25';

/** The protocol versions this client speaks, newest first (tron negotiates one of them in initialize). */
export const TRON_PROTOCOL_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18', '2025-03-26'];

/** A tool as tron lists it (MCP tools/list). */
export interface TronToolInfo {
  name: string;
  title?: string;
  description?: string;
  inputSchema: JsonSchema;
  outputSchema?: JsonSchema;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean; title?: string };
}

/** The answer of a tool (MCP tools/call). */
export interface TronCallResult {
  content: { type: string; text?: string; [key: string]: unknown }[];
  structuredContent?: unknown;
  isError?: boolean;
}

export class TronError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    readonly code: number | undefined,
  ) {
    super(message);
    this.name = 'TronError';
  }
}

export interface TronConnectionOptions {
  /** The end point, e.g. https://www.example.com/tron/mcp (or /mcp with tron's URL alias). https only, except localhost. */
  url: string;
  /** The tron token of the agent (Bearer); a function to read it when needed. */
  token: string | (() => string | Promise<string>);
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
  /** Milliseconds a call may take (default 60 000). */
  timeoutMs?: number;
  /** The client name tron's audit log shows (default exponentialcms-ai-tools). */
  clientName?: string;
}

export interface TronConnection {
  initialize(): Promise<{ protocolVersion: string; serverInfo?: { name: string; version: string } }>;
  listTools(signal?: AbortSignal): Promise<TronToolInfo[]>;
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<TronCallResult>;
}

const MAX_TOOL_PAGES = 100;

function checkUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TypeError('the tron URL is not a URL');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new TypeError('the tron URL must be https (http only for localhost): the token travels with every call');
  }
  if (url.username || url.password) {
    throw new TypeError('the tron URL may not carry credentials; use the token option');
  }
  return url.toString();
}

export function createTronConnection(options: TronConnectionOptions): TronConnection {
  const url = checkUrl(options.url);
  const fetchFn = options.fetch ?? ((input: string, init: RequestInit) => globalThis.fetch(input, init));
  const timeout = options.timeoutMs ?? 60_000;
  let nextId = 1;
  let initialized: Promise<{ protocolVersion: string }> | undefined;
  let negotiated: string | undefined;

  async function rpc<T>(method: string, params: Record<string, unknown> | undefined, signal?: AbortSignal): Promise<T> {
    const token = typeof options.token === 'function' ? await options.token() : options.token;
    if (!token || /[\r\n]/.test(token)) {
      throw new TypeError('a tron token is needed (one line)');
    }
    const timer = AbortSignal.timeout(timeout);
    const combined = signal ? AbortSignal.any([signal, timer]) : timer;
    const id = nextId++;
    let response: Response;
    try {
      response = await fetchFn(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          // initialize negotiates the version in its body; every later request names the version agreed on
          ...(method === 'initialize' || !negotiated ? {} : { 'MCP-Protocol-Version': negotiated }),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }),
        signal: combined,
        redirect: 'error',
      });
    } catch (error) {
      throw new TronError(`tron could not be reached: ${error instanceof Error ? error.message : String(error)}`, undefined, undefined);
    }
    const text = await response.text();
    if (!response.ok) {
      const reason = response.status === 401 ? 'the token is missing, unknown, expired or revoked' : response.status === 403 ? 'the user may not use tron, or the origin is foreign' : `HTTP ${response.status}`;
      throw new TronError(`tron refused ${method}: ${reason}`, response.status, undefined);
    }
    let body: { jsonrpc?: string; id?: unknown; result?: T; error?: { code: number; message: string } } | null;
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      throw new TronError(`tron answered ${method} with something that is not JSON`, response.status, undefined);
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new TronError(`tron answered ${method} with something that is not a JSON-RPC answer`, response.status, undefined);
    }
    if (body.id !== id) {
      throw new TronError(`tron answered another request than ${method}`, response.status, undefined);
    }
    if (body.error) {
      throw new TronError(`tron: ${body.error.message}`, response.status, body.error.code);
    }
    if (body.result === undefined) {
      throw new TronError(`tron answered ${method} without a result`, response.status, undefined);
    }
    return body.result;
  }

  const connection: TronConnection = {
    initialize() {
      initialized ??= rpc<{ protocolVersion: string; serverInfo?: { name: string; version: string } }>('initialize', {
        protocolVersion: TRON_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: options.clientName ?? 'exponentialcms-ai-tools', version: VERSION },
      })
        .then((result) => {
          if (!result || !TRON_PROTOCOL_VERSIONS.includes(result.protocolVersion)) {
            throw new TronError(`tron speaks protocol ${String(result?.protocolVersion)}, this client ${TRON_PROTOCOL_VERSIONS.join(', ')}`, undefined, undefined);
          }
          negotiated = result.protocolVersion;
          return result;
        })
        .catch((error: unknown) => {
        initialized = undefined;
        throw error;
      });
      return initialized;
    },
    async listTools(signal) {
      await connection.initialize();
      const tools: TronToolInfo[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_TOOL_PAGES; page++) {
        const result = await rpc<{ tools: TronToolInfo[]; nextCursor?: string }>('tools/list', cursor ? { cursor } : undefined, signal);
        tools.push(...(Array.isArray(result.tools) ? result.tools : []));
        if (!result.nextCursor || result.nextCursor === cursor) return tools;
        cursor = result.nextCursor;
      }
      throw new TronError(`tron listed more than ${MAX_TOOL_PAGES} pages of tools`, undefined, undefined);
    },
    async callTool(name, args, signal) {
      await connection.initialize();
      return rpc<TronCallResult>('tools/call', { name, arguments: args }, signal);
    },
  };
  return connection;
}

/** A tool of tron changes something unless tron marks it read-only (MCP annotation readOnlyHint). */
export function isTronWriteTool(tool: TronToolInfo): boolean {
  return tool.annotations?.readOnlyHint !== true;
}

export interface TronToolsOptions {
  /** Include tools that change something (default false: an agent gets read tools only). */
  allowWrite?: boolean;
  /** Only the tools this returns true for (names, programs ...). */
  include?: (tool: TronToolInfo) => boolean;
  /** At most this many characters of a tool's text answer go to the model (default 20 000). */
  maxAnswerLength?: number;
}

/** The answer of a tron tool for the model: its structured content, else its text, cut to a length. */
export function tronAnswer(result: TronCallResult, maxLength = 20_000): unknown {
  const content = result && Array.isArray(result.content) ? result.content : [];
  const textOf = () =>
    content
      .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text as string)
      .join('\n');
  const cut = (text: string) => (text.length > maxLength ? `${text.slice(0, maxLength)}\n[cut at ${maxLength} characters]` : text);
  if (result?.isError) {
    throw new TronError(`the tool answered with an error: ${textOf().slice(0, maxLength)}`, undefined, undefined);
  }
  if (result?.structuredContent !== undefined) {
    // a structured answer that is too long for the model goes as cut text, like any other long answer
    const json = JSON.stringify(result.structuredContent) ?? '';
    return json.length <= maxLength ? result.structuredContent : cut(json);
  }
  return cut(textOf());
}

/** The tools tron offers this token, as tools of this package (input checked against tron's schema before a call). */
export async function tronTools(connection: TronConnection, options: TronToolsOptions = {}): Promise<ExponentialTool[]> {
  const listed = await connection.listTools();
  return listed
    .filter((tool) => typeof tool?.name === 'string' && /^[a-z][a-z0-9_]{1,63}$/.test(tool.name))
    .filter((tool) => options.allowWrite === true || !isTronWriteTool(tool))
    .filter((tool) => (options.include ? options.include(tool) : true))
    .map((tool) =>
      defineTool<Record<string, unknown>, unknown>({
        name: tool.name,
        description: typeof tool.description === 'string' ? tool.description : typeof tool.title === 'string' ? tool.title : tool.name,
        inputSchema:
          tool.inputSchema && typeof tool.inputSchema === 'object' && !Array.isArray(tool.inputSchema) ? tool.inputSchema : { type: 'object' },
        write: isTronWriteTool(tool),
        async execute(input, opts) {
          return tronAnswer(await connection.callTool(tool.name, input, opts?.signal), options.maxAnswerLength);
        },
      }),
    );
}
