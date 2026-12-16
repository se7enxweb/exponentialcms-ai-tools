/**
 * Exponential Tron is the MCP server of Exponential: its tools run as a real user of the site, under that user's
 * roles and policies, through a token of its own, and every call is audited. This module talks to tron's HTTP
 * transport (stateless JSON-RPC over POST) and turns the tools tron offers into the tools of this package, so an
 * agent of the Vercel AI SDK, LangChain.js or Mastra uses them like the read tools of createContentTools().
 *
 *   const tron = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env.TRON_TOKEN! });
 *   const tools = await tronTools(tron);                       // read tools only, unless allowWrite
 *
 * Writes are off twice over: a connection refuses to call a tool that changes something unless it was created with
 * `allowWrite: true`, and `tronTools()` offers such tools only with its own `allowWrite: true` (which needs the
 * connection's). A tool is a write unless tron marks it read-only (`annotations.readOnlyHint`); a tool tron does not
 * list counts as a write.
 *
 * Server side only: the token is a credential of a user. Never send it to a browser.
 */

import type { JsonSchema } from './schema.js';
import { defineTool, type ExponentialTool } from './tools.js';
import { VERSION } from './version.js';

/**
 * The MCP protocol version this client offers tron first in `initialize`: `2025-11-25`.
 *
 * @example
 * ```ts
 * import { TRON_PROTOCOL_VERSION } from '@exponentialcms/ai-tools';
 *
 * console.log(`speaking MCP ${TRON_PROTOCOL_VERSION}`);
 * ```
 */
export const TRON_PROTOCOL_VERSION = '2025-11-25';

/**
 * The MCP protocol versions this client speaks, newest first: `2025-11-25`, `2025-06-18`, `2025-03-26`. A tron
 * that answers `initialize` with another version is refused.
 *
 * @example
 * ```ts
 * import { TRON_PROTOCOL_VERSIONS } from '@exponentialcms/ai-tools';
 *
 * const hello = await tron.initialize();
 * TRON_PROTOCOL_VERSIONS.includes(hello.protocolVersion); // true
 * ```
 */
export const TRON_PROTOCOL_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18', '2025-03-26'];

/**
 * A tool as tron lists it (MCP `tools/list`): its name, title, description, input schema, output schema and
 * annotations (`readOnlyHint` marks a tool that changes nothing).
 *
 * @example
 * ```ts
 * import type { TronToolInfo } from '@exponentialcms/ai-tools';
 *
 * const onlyContent = (tool: TronToolInfo) => tool.name.startsWith('content_') && tool.annotations?.readOnlyHint === true;
 * ```
 */
export interface TronToolInfo {
  name: string;
  title?: string;
  description?: string;
  inputSchema: JsonSchema;
  outputSchema?: JsonSchema;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean; title?: string };
}

/**
 * The answer of a tron tool (MCP `tools/call`): content parts (text), optional structured content, and `isError`.
 * `tronAnswer()` turns it into what the model should see.
 *
 * @example
 * ```ts
 * import { tronAnswer, type TronCallResult } from '@exponentialcms/ai-tools';
 *
 * const result: TronCallResult = await tron.callTool('content_node_read', { nodeId: 2 });
 * const forModel = tronAnswer(result);
 * ```
 */
export interface TronCallResult {
  content: { type: string; text?: string; [key: string]: unknown }[];
  structuredContent?: unknown;
  isError?: boolean;
}

/**
 * A failure of tron or of the connection to it. `status` is the HTTP status when tron answered (401: the token is
 * missing, unknown, expired or revoked; 403: the user may not use tron or the origin is foreign); `code` is the
 * JSON-RPC error code when tron answered with one.
 *
 * @example
 * ```ts
 * import { TronError } from '@exponentialcms/ai-tools';
 *
 * try {
 *   await tron.listTools();
 * } catch (error) {
 *   if (error instanceof TronError && error.status === 401) console.error('issue a new tron token for the agent');
 * }
 * ```
 */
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

/**
 * The options of `createTronConnection()`.
 *
 * @example
 * ```ts
 * import { createTronConnection, type TronConnectionOptions } from '@exponentialcms/ai-tools';
 *
 * const options: TronConnectionOptions = {
 *   url: 'https://www.example.com/tron/mcp',
 *   token: async () => process.env['TRON_TOKEN'] ?? '',
 *   timeoutMs: 30_000,
 *   clientName: 'support-agent',
 * };
 * const connection = createTronConnection(options);
 * ```
 */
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
  /**
   * Let `callTool()` run tools that change something (default false). Without it a call of a write tool (any tool
   * tron does not mark read-only, or does not list) is refused with a `TronError` before anything is sent to it.
   */
  allowWrite?: boolean;
}

/**
 * A connection to tron's HTTP transport: `initialize()` (once; again after a failure), `listTools()` (every page)
 * and `callTool()`. `callTool()` runs a tool that changes something only when the connection was created with
 * `allowWrite: true`; `allowWrite` tells which.
 *
 * @example
 * ```ts
 * import type { TronConnection } from '@exponentialcms/ai-tools';
 *
 * async function readNode(connection: TronConnection, nodeId: number) {
 *   return connection.callTool('content_node_read', { nodeId });
 * }
 * ```
 */
export interface TronConnection {
  initialize(): Promise<{ protocolVersion: string; serverInfo?: { name: string; version: string } }>;
  listTools(signal?: AbortSignal): Promise<TronToolInfo[]>;
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<TronCallResult>;
  /** Whether `callTool()` may run tools that change something (`TronConnectionOptions.allowWrite`). */
  readonly allowWrite?: boolean;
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

/**
 * A connection to Exponential Tron, the MCP server of Exponential, over its HTTP transport (stateless JSON-RPC over
 * `POST`). Every call runs as the user of the token, under that user's roles and policies, and is audited by tron.
 * Server side only: the token is a credential of a user.
 *
 * Without `allowWrite: true` the connection calls read-only tools only: `callTool()` looks the tool up in tron's
 * list (listing the tools once when it has not seen them yet) and refuses a tool that changes something, or that
 * tron does not list, with a `TronError` before the call is sent.
 *
 * @param options - See `TronConnectionOptions`.
 * @throws TypeError for a URL that is not `https` (except localhost) or that carries credentials.
 *
 * @example
 * ```ts
 * import { createTronConnection } from '@exponentialcms/ai-tools';
 *
 * const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
 * const list = await connection.listTools();
 * ```
 */
export function createTronConnection(options: TronConnectionOptions): TronConnection {
  const url = checkUrl(options.url);
  const fetchFn = options.fetch ?? ((input: string, init: RequestInit) => globalThis.fetch(input, init));
  const timeout = options.timeoutMs ?? 60_000;
  let nextId = 1;
  let initialized: Promise<{ protocolVersion: string }> | undefined;
  let negotiated: string | undefined;
  const allowWrite = options.allowWrite === true;
  // what tron listed last, by name: callTool() looks up here whether a tool changes something
  const listed = new Map<string, TronToolInfo>();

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
        // never followed: a redirect would carry the token to another address. 'manual' (not 'error', which workerd
        // refuses) answers the redirect itself, refused below
        redirect: 'manual',
      });
    } catch (error) {
      throw new TronError(`tron could not be reached: ${error instanceof Error ? error.message : String(error)}`, undefined, undefined);
    }
    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
      throw new TronError(`tron could not be reached: ${method} was answered with a redirect, which is refused (use the final URL)`, undefined, undefined);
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
        if (!result.nextCursor || result.nextCursor === cursor) {
          listed.clear();
          for (const tool of tools) if (tool && typeof tool.name === 'string') listed.set(tool.name, tool);
          return tools;
        }
        cursor = result.nextCursor;
      }
      throw new TronError(`tron listed more than ${MAX_TOOL_PAGES} pages of tools`, undefined, undefined);
    },
    async callTool(name, args, signal) {
      await connection.initialize();
      if (!allowWrite) {
        if (!listed.has(name)) await connection.listTools(signal);
        const tool = listed.get(name);
        if (!tool || isTronWriteTool(tool)) {
          throw new TronError(
            tool
              ? `${name} changes something: create the connection with allowWrite: true to call it`
              : `${name} is not a tool tron lists for this token, so it counts as a write: create the connection with allowWrite: true to call it`,
            undefined,
            undefined,
          );
        }
      }
      return rpc<TronCallResult>('tools/call', { name, arguments: args }, signal);
    },
    allowWrite,
  };
  return connection;
}

/**
 * Whether a tool of tron changes something: true unless tron marks it read-only (`annotations.readOnlyHint`).
 *
 * @param tool - The tool as tron lists it.
 *
 * @example
 * ```ts
 * import { isTronWriteTool } from '@exponentialcms/ai-tools';
 *
 * const writes = (await tron.listTools()).filter(isTronWriteTool).map((t) => t.name);
 * ```
 */
export function isTronWriteTool(tool: TronToolInfo): boolean {
  return tool.annotations?.readOnlyHint !== true;
}

/**
 * The options of `tronTools()`.
 *
 * @example
 * ```ts
 * import { tronTools, type TronToolsOptions } from '@exponentialcms/ai-tools';
 *
 * const options: TronToolsOptions = { allowWrite: true, include: (t) => t.name.startsWith('ticket_'), maxAnswerLength: 5_000 };
 * const ticketTools = await tronTools(tron, options);
 * ```
 */
export interface TronToolsOptions {
  /**
   * Include tools that change something (default false: an agent gets read tools only). Needs a connection created
   * with `allowWrite: true` as well; with any other connection `tronTools()` throws a `TypeError`.
   */
  allowWrite?: boolean;
  /** Only the tools this returns true for (names, programs ...). */
  include?: (tool: TronToolInfo) => boolean;
  /** At most this many characters of a tool's text answer go to the model (default 20 000). */
  maxAnswerLength?: number;
}

/**
 * What the model gets of a tron answer: the structured content when there is one (as text, cut, when its JSON is
 * longer than `maxLength`), else the text parts joined with newlines, cut to `maxLength` characters with a note.
 *
 * @param result - The answer of `callTool()`.
 * @param maxLength - The most characters (default 20 000).
 * @throws TronError when the answer is an error (`isError`).
 *
 * @example
 * ```ts
 * import { tronAnswer } from '@exponentialcms/ai-tools';
 *
 * tronAnswer({ content: [{ type: 'text', text: 'node 2' }], structuredContent: { id: 2 } }); // { id: 2 }
 * tronAnswer({ content: [{ type: 'text', text: 'a long text' }] }, 6);                     // 'a long\n[cut at 6 characters]'
 * ```
 */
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

/**
 * The tools tron offers this token, as tools of this package: read-only tools by default, writes only with
 * `allowWrite: true` (here and on the connection), narrowed by `include`. Tools with names that are not `^[a-z][a-z0-9_]{1,63}$` are left out.
 * Each checks its input against tron's schema before it calls tron, and answers through `tronAnswer()`.
 *
 * @param connection - The tron connection.
 * @param options - See `TronToolsOptions`.
 * @throws TypeError for `allowWrite: true` with a connection that was not created with `allowWrite: true`.
 *
 * @example
 * ```ts
 * import { createTronConnection, tronTools } from '@exponentialcms/ai-tools';
 *
 * const connection = createTronConnection({ url: 'https://www.example.com/tron/mcp', token: process.env['TRON_TOKEN'] ?? '' });
 * const readOnly = await tronTools(connection);
 * ```
 */
export async function tronTools(connection: TronConnection, options: TronToolsOptions = {}): Promise<ExponentialTool[]> {
  const allowWrite = options.allowWrite === true;
  if (allowWrite && connection.allowWrite !== true) {
    throw new TypeError('tronTools({ allowWrite: true }) needs a connection created with allowWrite: true');
  }
  const listed = await connection.listTools();
  return listed
    .filter((tool) => typeof tool?.name === 'string' && /^[a-z][a-z0-9_]{1,63}$/.test(tool.name))
    .filter((tool) => allowWrite || !isTronWriteTool(tool))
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
