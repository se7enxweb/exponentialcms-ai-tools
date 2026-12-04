/**
 * A mock of Exponential Tron's HTTP transport for the examples: a fetch function that speaks MCP's stateless JSON-RPC
 * over POST (initialize, tools/list with paging, tools/call) the way tron does, checks the bearer token, and records
 * every request. It is part of the examples, not of the package: replace `fetch: tron.fetch` by nothing to talk to a
 * real tron.
 */
import type { TronCallResult, TronToolInfo } from '@exponentialcms/ai-tools';

export interface MockTronOptions {
  /** The tools tron offers (each with a handler that answers tools/call). */
  tools?: (TronToolInfo & { handle?: (args: Record<string, unknown>) => TronCallResult })[];
  /** Tokens tron accepts (default: tron_agent_token). */
  tokens?: string[];
  /** Tools per page of tools/list (default 50). */
  pageSize?: number;
  /** The protocol version tron answers in initialize (default 2025-11-25). */
  protocolVersion?: string;
}

export interface MockTron {
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  requests: { method: string; headers: Record<string, string>; params: Record<string, unknown> | undefined }[];
}

/** The tools of a small tron: two read tools and two writes, as tron's programs describe them. */
export const demoTronTools: NonNullable<MockTronOptions['tools']> = [
  {
    name: 'content_node_read',
    title: 'Read a node',
    description: 'Reads one node with its fields.',
    inputSchema: { type: 'object', properties: { nodeId: { type: 'integer', minimum: 1, description: 'The node id' } }, required: ['nodeId'], additionalProperties: false },
    annotations: { readOnlyHint: true },
    handle: (args) => ({ content: [{ type: 'text', text: `node ${String(args['nodeId'])}` }], structuredContent: { node: { id: args['nodeId'], name: 'Ten minutes of mobility' } } }),
  },
  {
    name: 'api_graphql',
    title: 'GraphQL query',
    description: 'Runs a GraphQL query as the user of the token.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 10000 }, variables: { type: 'object' } }, required: ['query'] },
    annotations: { readOnlyHint: true },
    handle: () => ({ content: [{ type: 'text', text: '{"data":{"siteaccess":{"name":"site"}}}' }] }),
  },
  {
    name: 'content_node_trash',
    title: 'Trash a node',
    description: 'Moves a node to the trash.',
    inputSchema: { type: 'object', properties: { nodeId: { type: 'integer', minimum: 1 } }, required: ['nodeId'] },
    annotations: { destructiveHint: true },
    handle: (args) => ({ content: [{ type: 'text', text: `trashed ${String(args['nodeId'])}` }] }),
  },
  {
    name: 'ticket_create',
    title: 'Create a ticket',
    description: 'Opens a ticket for the site team.',
    inputSchema: { type: 'object', properties: { title: { type: 'string', minLength: 3 }, priority: { type: 'string', enum: ['low', 'normal', 'high'] } }, required: ['title'] },
    handle: (args) => ({ content: [{ type: 'text', text: `ticket "${String(args['title'])}" opened` }] }),
  },
];

/** Creates a mock tron. */
export function mockTron(options: MockTronOptions = {}): MockTron {
  const tools = options.tools ?? demoTronTools;
  const tokens = new Set(options.tokens ?? ['tron_agent_token']);
  const pageSize = options.pageSize ?? 50;
  const requests: MockTron['requests'] = [];
  const fetch = async (_input: string, init: RequestInit): Promise<Response> => {
    const headers = init.headers as Record<string, string>;
    const body = JSON.parse(String(init.body)) as { id: number; method: string; params?: Record<string, unknown> };
    requests.push({ method: body.method, headers, params: body.params });
    const token = (headers['Authorization'] ?? '').replace(/^Bearer /, '');
    if (!tokens.has(token)) return new Response('unauthorized', { status: 401 });
    const answer = (result: unknown) => Response.json({ jsonrpc: '2.0', id: body.id, result });
    const fail = (code: number, message: string) => Response.json({ jsonrpc: '2.0', id: body.id, error: { code, message } });
    switch (body.method) {
      case 'initialize':
        return answer({ protocolVersion: options.protocolVersion ?? '2025-11-25', serverInfo: { name: 'tron', version: '0.0.0.13' }, capabilities: { tools: {} } });
      case 'tools/list': {
        const start = Number(body.params?.['cursor'] ?? 0);
        const page = tools.slice(start, start + pageSize).map((tool) => {
          const info: Record<string, unknown> = { ...tool };
          delete info['handle'];
          return info;
        });
        return answer({ tools: page, ...(start + pageSize < tools.length ? { nextCursor: String(start + pageSize) } : {}) });
      }
      case 'tools/call': {
        const tool = tools.find((t) => t.name === body.params?.['name']);
        if (!tool) return fail(-32602, `Unknown tool: ${String(body.params?.['name'])}`);
        const result = tool.handle?.((body.params?.['arguments'] as Record<string, unknown>) ?? {}) ?? { content: [] };
        return answer(result);
      }
      default:
        return fail(-32601, 'Method not found');
    }
  };
  return { fetch, requests };
}
