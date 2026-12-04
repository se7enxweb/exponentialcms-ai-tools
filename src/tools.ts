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

/**
 * The part of a client the read tools call: `request(document, variables, { signal })`. The `ExponentialClient` of
 * `@exponentialcms/client` fits; so does any object of your own with that method (a cache in front of the client, a
 * test double).
 *
 * @example
 * ```ts
 * import { createContentTools, type ToolClient } from '@exponentialcms/ai-tools';
 *
 * const logged: ToolClient = {
 *   request<TData>(document: string, variables?: Record<string, unknown>, options?: { signal?: AbortSignal }) {
 *     console.log('query', variables);
 *     return client.request<TData>(document, variables, options ?? {});
 *   },
 * };
 * const readTools = createContentTools(logged);
 * ```
 */
export interface ToolClient {
  request<TData = unknown>(document: string, variables?: Record<string, unknown>, options?: { signal?: AbortSignal }): Promise<TData>;
}

/**
 * A tool, framework-neutral: a name, a description, the JSON schema of its input, whether it changes something, and
 * `execute()`. `toVercelAiTools()`, `toLangChainTools()` and `toMastraTools()` turn it into the framework's shape.
 *
 * @example
 * ```ts
 * import type { ExponentialTool } from '@exponentialcms/ai-tools';
 *
 * function describe(tool: ExponentialTool<never, unknown>): string {
 *   return `${tool.name}${tool.write ? ' (changes something)' : ''}: ${tool.description}`;
 * }
 * ```
 */
export interface ExponentialTool<TInput = Record<string, unknown>, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  /** true: the tool changes something (only tron tools can be writes; the default lists leave them out). */
  write: boolean;
  execute(input: TInput, options?: { signal?: AbortSignal }): Promise<TOutput>;
}

/**
 * The input of a tool was refused by its schema, before anything was sent. `tool` is the tool's name, `problems`
 * every problem; the message lists them all, so the model can correct its call.
 *
 * @example
 * ```ts
 * import { ToolInputError } from '@exponentialcms/ai-tools';
 *
 * try {
 *   await tools.get_node.execute({ nodeId: -1 });
 * } catch (error) {
 *   if (error instanceof ToolInputError) console.log(error.tool, error.problems); // exp_get_node ['input.nodeId: at least 1']
 * }
 * ```
 */
export class ToolInputError extends Error {
  constructor(
    readonly tool: string,
    readonly problems: string[],
  ) {
    super(`${tool}: ${problems.join('; ')}`);
    this.name = 'ToolInputError';
  }
}

/**
 * Wraps a tool's `execute()` with the check of its input schema (`checkInput()`): input the schema refuses throws a
 * `ToolInputError` and never reaches your code. Use it for tools of your own that sit next to the Exponential tools.
 *
 * @param tool - The tool.
 *
 * @example
 * ```ts
 * import { defineTool } from '@exponentialcms/ai-tools';
 *
 * const echo = defineTool<{ text: string }, string>({
 *   name: 'echo',
 *   description: 'Answers the text.',
 *   inputSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 100 } }, required: ['text'], additionalProperties: false },
 *   write: false,
 *   execute: async (input) => input.text,
 * });
 * ```
 */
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

/**
 * The options of `createContentTools()`.
 *
 * @example
 * ```ts
 * import { createContentTools, type ContentToolsOptions } from '@exponentialcms/ai-tools';
 *
 * const options: ContentToolsOptions = {
 *   language: 'eng-GB',
 *   maxResults: 20,
 *   extraSelection: '... on ng_recipe { intro { text } }',
 *   prefix: 'site_',
 * };
 * const readTools = createContentTools(client, options);
 * ```
 */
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

/**
 * One content as the read tools answer it: the base fields, and any fields of `extraSelection` (as extra keys).
 *
 * @example
 * ```ts
 * import type { NodeSummary } from '@exponentialcms/ai-tools';
 *
 * const { node } = await tools.get_node.execute({ urlAlias: 'about' });
 * const summary: NodeSummary | null = node;
 * console.log(summary?.name, summary?.url, summary?.location?.parentId);
 * ```
 */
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

/**
 * The input of `exp_get_node`: exactly one of `nodeId`, `urlAlias` (`""` for the home page) or `remoteId` (of the
 * location).
 *
 * @example
 * ```ts
 * import type { GetNodeInput } from '@exponentialcms/ai-tools';
 *
 * const input: GetNodeInput = { urlAlias: 'about/company' };
 * await tools.get_node.execute(input);
 * ```
 */
export interface GetNodeInput {
  nodeId?: number;
  urlAlias?: string;
  remoteId?: string;
}
/**
 * The input of `exp_list_children`: `parentId`, and optionally `classes`, `depth` (1 to 5), `limit` (1 to
 * `maxResults`), `offset` (0 to 10 000) and `sort` (`priority`, `published`, `modified`, `name`).
 *
 * @example
 * ```ts
 * import type { ListChildrenInput } from '@exponentialcms/ai-tools';
 *
 * const input: ListChildrenInput = { parentId: 60, classes: ['ng_recipe'], depth: 2, sort: 'published', limit: 5 };
 * const { totalCount, nodes } = await tools.list_children.execute(input);
 * ```
 */
export interface ListChildrenInput {
  parentId: number;
  classes?: string[];
  depth?: number;
  limit?: number;
  offset?: number;
  sort?: 'priority' | 'published' | 'modified' | 'name';
}
/**
 * The input of `exp_search`: `text` (1 to 200 characters), and optionally `classes`, `subtree` (node ids),
 * `publishedAfter` (ISO 8601), `limit` and `offset`.
 *
 * @example
 * ```ts
 * import type { SearchInput } from '@exponentialcms/ai-tools';
 *
 * const input: SearchInput = { text: 'pasta', classes: ['ng_recipe'], publishedAfter: '2026-01-01' };
 * const { totalCount, nodes } = await tools.search.execute(input);
 * ```
 */
export interface SearchInput {
  text: string;
  classes?: string[];
  subtree?: number[];
  publishedAfter?: string;
  limit?: number;
  offset?: number;
}
/**
 * The input of `exp_content_classes`: optionally the class identifiers to list (at most 50).
 *
 * @example
 * ```ts
 * import type { ContentClassesInput } from '@exponentialcms/ai-tools';
 *
 * const input: ContentClassesInput = { identifiers: ['ng_article', 'ng_recipe'] };
 * const { classes } = await tools.content_classes.execute(input);
 * ```
 */
export interface ContentClassesInput {
  identifiers?: string[];
}

/**
 * The read tools of `createContentTools()`, keyed by short names. Each tool's `name` carries the prefix
 * (`exp_get_node`): that is the name the model sees.
 *
 * @example
 * ```ts
 * import type { ContentTools } from '@exponentialcms/ai-tools';
 *
 * function names(readTools: ContentTools): string[] {
 *   return Object.values(readTools).map((t) => t.name); // ['exp_get_node', 'exp_list_children', 'exp_search', 'exp_content_classes']
 * }
 * ```
 */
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
 * The read tools on a client: `exp_get_node`, `exp_list_children`, `exp_search` and `exp_content_classes`. Each
 * checks its input, sends the model's values only as GraphQL variables, and answers compact JSON. The tools answer
 * what the client's key may read: give it a read key (`graphql:read`) or a public read key; `exp_content_classes`
 * needs a signed-in key.
 *
 * @param client - A client (`ToolClient`).
 * @param options - See `ContentToolsOptions`.
 * @throws TypeError for a prefix that is not letters, digits and `_` (at most 20), or a `maxResults` that is not a number.
 * @throws Error from `checkSelection()` for an `extraSelection` that could change the query.
 *
 * @example
 * ```ts
 * import { apiKey, createClient } from '@exponentialcms/client';
 * import { createContentTools } from '@exponentialcms/ai-tools';
 *
 * const site = createClient({ url: 'https://www.example.com', auth: apiKey(process.env['EXP_READ_KEY'] ?? 'expk_missing') });
 * const readTools = createContentTools(site, { maxResults: 20 });
 * const answer = await readTools.search.execute({ text: 'pasta', limit: 5 });
 * ```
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

/**
 * The tools of a record (`createContentTools()`) as a list; a list is copied. Use it to put read tools and tron's
 * tools into one list.
 *
 * @param tools - A record or a list of tools.
 *
 * @example
 * ```ts
 * import { toolList, tronTools } from '@exponentialcms/ai-tools';
 *
 * const all = [...toolList(tools), ...(await tronTools(tron))];
 * ```
 */
export function toolList(tools: readonly ExponentialTool<never, unknown>[] | object): ExponentialTool<never, unknown>[] {
  // a record of tools (createContentTools(): an interface without an index signature) or a list (tronTools())
  return (Array.isArray(tools) ? [...(tools as readonly ExponentialTool<never, unknown>[])] : Object.values(tools)) as ExponentialTool<never, unknown>[];
}
