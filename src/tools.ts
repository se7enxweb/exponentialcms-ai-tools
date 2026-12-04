/**
 * Typed tools for AI agents on the Exponential GraphQL API: read a node, list the content below one, search, list the
 * content classes. Every tool has a JSON schema of its input, checks the input before it runs (a model can send
 * anything), sends the model's values only as GraphQL variables, and answers compact JSON.
 *
 *   const tools = createContentTools(client, { maxResults: 20 });
 *   const answer = await tools.exp_search.execute({ text: 'pasta', limit: 5 });
 *
 * The tools only read. Writes for agents go through tron (see tron.ts): it runs each call as a real user, audits it,
 * and lets the site's administrators decide which tools exist.
 */

import { checkSelection, childrenQuery, nodeQuery, searchQuery, type NodeBy } from '@exponentialcms/query';
import { checkInput, type JsonSchema } from './schema.js';

/** The part of a client the tools call (ExponentialClient of @exponentialcms/client fits). */
export interface ToolClient {
  request<TData = unknown>(document: string, variables?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<TData>;
}

/** A tool, framework-neutral: toVercelAiTools(), toLangChainTools() and toMastraTools() turn it into theirs. */
export interface ExponentialTool<TInput = Record<string, unknown>, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  /** true: the tool changes something (only tron tools can be writes; the default lists leave them out). */
  write: boolean;
  execute(input: TInput, options?: { signal?: AbortSignal }): Promise<TOutput>;
}

/** The input of a tool was refused (the message lists every problem, for the model to correct). */
export class ToolInputError extends Error {
  constructor(
    readonly tool: string,
    readonly problems: string[],
  ) {
    super(`${tool}: ${problems.join('; ')}`);
    this.name = 'ToolInputError';
  }
}

/** Wraps execute() with the input check of its schema. */
export function defineTool<TInput, TOutput>(tool: ExponentialTool<TInput, TOutput>): ExponentialTool<TInput, TOutput> {
  return {
    ...tool,
    async execute(input, options) {
      const problems = checkInput(tool.inputSchema, input);
      if (problems.length > 0) throw new ToolInputError(tool.name, problems);
      return tool.execute(input, options);
    },
  };
}

export interface ContentToolsOptions {
  /** The language to read in (default: the siteaccess's). */
  language?: string;
  /** The most items a list or search answers (default 20, at most 100). */
  maxResults?: number;
  /**
   * More fields per content, written by you (never by the model), e.g. `... on ng_article { intro { text } }`;
   * checked with checkSelection().
   */
  extraSelection?: string;
  /** A prefix for the tool names (default exp_). Letters, digits and _ only. */
  prefix?: string;
}

export interface NodeSummary {
  id: number;
  remoteId: string;
  name: string;
  classIdentifier: string;
  className: string;
  published: string | null;
  modified: string | null;
  url: string | null;
  urlAlias: string | null;
  language: string;
  location: { id: number; parentId: number | null } | null;
  [field: string]: unknown;
}

const BASE = 'id remoteId name classIdentifier className published modified url urlAlias language location { id parentId }';

export interface GetNodeInput {
  nodeId?: number;
  urlAlias?: string;
  remoteId?: string;
}
export interface ListChildrenInput {
  parentId: number;
  classes?: string[];
  depth?: number;
  limit?: number;
  offset?: number;
  sort?: 'priority' | 'published' | 'modified' | 'name';
}
export interface SearchInput {
  text: string;
  classes?: string[];
  subtree?: number[];
  publishedAfter?: string;
  limit?: number;
  offset?: number;
}
export interface ContentClassesInput {
  identifiers?: string[];
}

export interface ContentTools {
  get_node: ExponentialTool<GetNodeInput, { node: NodeSummary | null }>;
  list_children: ExponentialTool<ListChildrenInput, { totalCount: number; nodes: NodeSummary[] }>;
  search: ExponentialTool<SearchInput, { totalCount: number; nodes: NodeSummary[] }>;
  content_classes: ExponentialTool<ContentClassesInput, { classes: unknown[] }>;
}

const IDENTIFIER = { type: 'string', pattern: '^[A-Za-z0-9_]{1,100}$' } as const satisfies JsonSchema;
/** The largest GraphQL Int. */
const INT_MAX = 2_147_483_647;
const SORT = { priority: 'PRIORITY', published: 'PUBLISHED', modified: 'MODIFIED', name: 'NAME' } as const;

/**
 * The read tools on a client. The keys are short (get_node ...); each tool's name carries the prefix (exp_get_node).
 * Use a client with a read key or a public read key: the tools answer what that key may read.
 */
export function createContentTools(client: ToolClient, options: ContentToolsOptions = {}): ContentTools {
  const prefix = options.prefix ?? 'exp_';
  if (!/^[A-Za-z0-9_]{0,20}$/.test(prefix)) {
    throw new TypeError('a tool prefix holds letters, digits and _ only (at most 20)');
  }
  const max = Math.min(100, Math.max(1, Math.floor(options.maxResults ?? 20)));
  if (!Number.isFinite(max)) throw new TypeError('maxResults is a number');
  const selection = options.extraSelection ? `${BASE} ${checkSelection(options.extraSelection)}` : BASE;
  const language = options.language;
  const limitSchema: JsonSchema = { type: 'integer', minimum: 1, maximum: max, description: `How many (default 10, at most ${max})` };

  const get_node = defineTool<GetNodeInput, { node: NodeSummary | null }>({
    name: `${prefix}get_node`,
    description:
      'Read one content of the Exponential site: by its node id, its URL alias (the path of its address, "" for the home page) or the remote id of its location. Give exactly one of them.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'integer', minimum: 1, maximum: INT_MAX, description: 'The node (location) id' },
        urlAlias: { type: 'string', maxLength: 500, description: 'The URL alias, e.g. "about/company"' },
        remoteId: { type: 'string', maxLength: 100, pattern: '^[A-Za-z0-9_.:-]+$', description: 'The remote id of the location' },
      },
      additionalProperties: false,
    },
    write: false,
    async execute(input, opts) {
      const given = [input.nodeId, input.urlAlias, input.remoteId].filter((v) => v !== undefined);
      if (given.length !== 1) throw new ToolInputError(`${prefix}get_node`, ['give exactly one of nodeId, urlAlias, remoteId']);
      const by: NodeBy =
        input.nodeId !== undefined ? { id: input.nodeId } : input.urlAlias !== undefined ? { urlAlias: input.urlAlias } : { remoteId: input.remoteId as string };
      const q = nodeQuery(by, selection, language);
      const data = await client.request<{ node: NodeSummary | null }>(q.document, q.variables, opts?.signal ? { signal: opts.signal } : {});
      return { node: data.node ?? null };
    },
  });

  const list_children = defineTool<ListChildrenInput, { totalCount: number; nodes: NodeSummary[] }>({
    name: `${prefix}list_children`,
    description: 'List the content below a node of the Exponential site (children, or the subtree to a depth), optionally of some content classes only.',
    inputSchema: {
      type: 'object',
      properties: {
        parentId: { type: 'integer', minimum: 1, maximum: INT_MAX, description: 'The node id to list below' },
        classes: { type: 'array', items: IDENTIFIER, maxItems: 20, description: 'Content class identifiers' },
        depth: { type: 'integer', minimum: 1, maximum: 5, description: '1 (default): the children; more: the subtree' },
        limit: limitSchema,
        offset: { type: 'integer', minimum: 0, maximum: 10_000 },
        sort: { type: 'string', enum: ['priority', 'published', 'modified', 'name'] },
      },
      required: ['parentId'],
      additionalProperties: false,
    },
    write: false,
    async execute(input, opts) {
      const q = childrenQuery(
        input.parentId,
        {
          ...(input.classes ? { classes: input.classes } : {}),
          depth: input.depth ?? 1,
          limit: input.limit ?? Math.min(10, max),
          offset: input.offset ?? 0,
          sortField: SORT[input.sort ?? 'priority'],
          sortOrder: input.sort === 'published' || input.sort === 'modified' ? 'DESC' : 'ASC',
          ...(language ? { language } : {}),
        },
        selection,
      );
      const data = await client.request<{ children: { totalCount: number; nodes: NodeSummary[] } }>(q.document, q.variables, opts?.signal ? { signal: opts.signal } : {});
      return { totalCount: data.children.totalCount, nodes: data.children.nodes };
    },
  });

  const search = defineTool<SearchInput, { totalCount: number; nodes: NodeSummary[] }>({
    name: `${prefix}search`,
    description: 'Search the content of the Exponential site by words, optionally of some classes, below some nodes, or published after a date.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', minLength: 1, maxLength: 200, pattern: '\\S', description: 'The words to look for' },
        classes: { type: 'array', items: IDENTIFIER, maxItems: 20 },
        subtree: { type: 'array', items: { type: 'integer', minimum: 1, maximum: INT_MAX }, maxItems: 20, description: 'Only content below these node ids' },
        publishedAfter: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2}(:\\d{2})?(Z|[+-]\\d{2}:\\d{2})?)?$', description: 'ISO 8601 date, e.g. 2026-01-31' },
        limit: limitSchema,
        offset: { type: 'integer', minimum: 0, maximum: 10_000 },
      },
      required: ['text'],
      additionalProperties: false,
    },
    write: false,
    async execute(input, opts) {
      const q = searchQuery(
        {
          text: input.text,
          ...(input.classes ? { classes: input.classes } : {}),
          ...(input.subtree ? { subtree: input.subtree } : {}),
          ...(input.publishedAfter ? { publishedAfter: input.publishedAfter } : {}),
          limit: input.limit ?? Math.min(10, max),
          offset: input.offset ?? 0,
          ...(language ? { language } : {}),
        },
        selection,
      );
      const data = await client.request<{ search: { totalCount: number; nodes: NodeSummary[] } }>(q.document, q.variables, opts?.signal ? { signal: opts.signal } : {});
      return { totalCount: data.search.totalCount, nodes: data.search.nodes };
    },
  });

  const content_classes = defineTool<ContentClassesInput, { classes: unknown[] }>({
    name: `${prefix}content_classes`,
    description: 'List the content classes of the Exponential site with their fields (needs a signed-in key).',
    inputSchema: {
      type: 'object',
      properties: { identifiers: { type: 'array', items: IDENTIFIER, maxItems: 50, description: 'Only these classes' } },
      additionalProperties: false,
    },
    write: false,
    async execute(input, opts) {
      const data = await client.request<{ contentClasses: unknown[] }>(
        'query ExponentialAiContentClasses($identifiers: [String!]) { contentClasses(identifiers: $identifiers) { identifier name description container fields { identifier name datatype required translatable } } }',
        input.identifiers ? { identifiers: input.identifiers } : {},
        opts?.signal ? { signal: opts.signal } : {},
      );
      return { classes: data.contentClasses };
    },
  });

  return { get_node, list_children, search, content_classes };
}

/** The tools of a record as a list (for the adapters). */
export function toolList(tools: readonly ExponentialTool<never, unknown>[] | object): ExponentialTool<never, unknown>[] {
  // a record of tools (createContentTools(): an interface without an index signature) or a list (tronTools())
  return (Array.isArray(tools) ? [...(tools as readonly ExponentialTool<never, unknown>[])] : Object.values(tools)) as ExponentialTool<never, unknown>[];
}
