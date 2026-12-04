/**
 * tron's tool catalogue as the server publishes it: the export of `./console exp:tron:catalogue:export`
 * (`tron-catalogue.json`) or the answer of the contract operation `tron.tools` (`GET /api/content/v1/tron/tools`).
 * Every tool carries a hash, and so does the catalogue; both are recomputed here from the JSON alone, so a client
 * knows the file is whole and which tools changed.
 *
 *   const catalogue = parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8')));
 *   await verifyTronCatalogue(catalogue);                // throws on a changed or broken entry
 *   const tools = catalogue.tools.map(catalogueToolInfo); // as tools/list would give them
 */

import type { JsonSchema } from './schema.js';
import type { TronToolInfo } from './tron.js';

/**
 * The format name of an exported catalogue (its `format` field).
 *
 * @example
 * ```ts
 * import { TRON_CATALOGUE_FORMAT } from '@exponentialcms/ai-tools';
 *
 * const isExport = (file: { format?: string }) => file.format === TRON_CATALOGUE_FORMAT;
 * ```
 */
export const TRON_CATALOGUE_FORMAT = 'exponential-tron-catalogue';

/**
 * One tool of the catalogue, exactly as the server writes it.
 *
 * @example
 * ```ts
 * import type { TronCatalogueTool } from '@exponentialcms/ai-tools';
 *
 * const writes = (tools: TronCatalogueTool[]) => tools.filter((t) => t.write).map((t) => t.name);
 * ```
 */
export interface TronCatalogueTool {
  name: string;
  title: string;
  description: string;
  /** The tron program that registers the tool. */
  program: string;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema | null;
  /** The tool changes something. */
  write: boolean;
  destructive: boolean;
  idempotent: boolean;
  /** A policy with limitations is enough to run it. */
  limitedOk: boolean;
  /** A write tool that can run as a dry run. */
  dryRun: boolean;
  /** The Exponential policy a caller needs; null for none. */
  policy: { module: string; function: string } | null;
  /** 16 hexadecimal digits of the SHA-256 of the entry without `hash`, as canonical JSON. */
  hash: string;
}

/**
 * The catalogue: the export file (with `format` and `version`) or the `tron.tools` answer (without).
 *
 * @example
 * ```ts
 * import type { TronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const summary = (c: TronCatalogue) => `${c.count} tools of ${c.programs.join(', ')}, ${c.hash}`;
 * ```
 */
export interface TronCatalogue {
  format?: typeof TRON_CATALOGUE_FORMAT;
  version?: number;
  /** 16 hexadecimal digits of the SHA-256 of the lines `<name> <hash>`, sorted by name. */
  hash: string;
  count: number;
  programs: string[];
  tools: TronCatalogueTool[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const HASH = /^[0-9a-f]{16}$/;

/**
 * Checks the shape of a parsed catalogue and returns it typed. Throws on anything that is not one (a wrong format or
 * version, a tool without its fields).
 *
 * @param value - The parsed JSON of the export file or of the `tron.tools` answer.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { parseTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const catalogue = parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8')));
 * console.log(catalogue.count);
 * ```
 */
export function parseTronCatalogue(value: unknown): TronCatalogue {
  if (!isObject(value)) throw new Error('a tron catalogue is a JSON object');
  if (value['format'] !== undefined && value['format'] !== TRON_CATALOGUE_FORMAT) throw new Error(`not a tron catalogue (format ${String(value['format'])})`);
  if (value['version'] !== undefined && value['version'] !== 1) throw new Error(`tron catalogue version ${String(value['version'])} is not known here (1 is)`);
  if (typeof value['hash'] !== 'string' || !HASH.test(value['hash'])) throw new Error('the catalogue has no hash');
  if (!Array.isArray(value['tools'])) throw new Error('the catalogue has no tools');
  const tools = value['tools'].map((tool, i) => {
    if (!isObject(tool)) throw new Error(`tool ${i} is not an object`);
    for (const key of ['name', 'title', 'description', 'program', 'hash'] as const) {
      if (typeof tool[key] !== 'string') throw new Error(`tool ${i}: ${key} is not a string`);
    }
    for (const key of ['write', 'destructive', 'idempotent', 'limitedOk', 'dryRun'] as const) {
      if (typeof tool[key] !== 'boolean') throw new Error(`tool ${String(tool['name'])}: ${key} is not a boolean`);
    }
    if (!isObject(tool['inputSchema'])) throw new Error(`tool ${String(tool['name'])}: inputSchema is not an object`);
    if (tool['outputSchema'] !== null && !isObject(tool['outputSchema'])) throw new Error(`tool ${String(tool['name'])}: outputSchema is neither an object nor null`);
    const policy = tool['policy'];
    if (policy !== null && !(isObject(policy) && typeof policy['module'] === 'string' && typeof policy['function'] === 'string')) {
      throw new Error(`tool ${String(tool['name'])}: policy is neither { module, function } nor null`);
    }
    return tool as unknown as TronCatalogueTool;
  });
  return {
    ...(value['format'] !== undefined ? { format: TRON_CATALOGUE_FORMAT } : {}),
    ...(value['version'] !== undefined ? { version: 1 } : {}),
    hash: value['hash'],
    count: typeof value['count'] === 'number' ? value['count'] : tools.length,
    programs: Array.isArray(value['programs']) ? value['programs'].map(String) : [...new Set(tools.map((t) => t.program))].sort(),
    tools,
  };
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (isObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort(byBytes)) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}

/** Orders strings by their UTF-8 bytes, as the server's ksort( SORT_STRING ) does. */
function byBytes(a: string, b: string): number {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
  return x.length - y.length;
}

/**
 * The canonical JSON the hashes are taken of: object keys sorted by byte, no white space.
 *
 * @example
 * ```ts
 * import { canonicalJson } from '@exponentialcms/ai-tools';
 *
 * canonicalJson({ b: 1, a: [true] }); // '{"a":[true],"b":1}'
 * ```
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

async function sha256Hex16(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/**
 * The hash of one tool, recomputed (the entry without `hash`).
 *
 * @param tool - A catalogue tool, with or without its hash.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { parseTronCatalogue, tronToolHash, verifyTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const catalogue = await verifyTronCatalogue(parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8'))));
 *
 * const tool = catalogue.tools[0];
 * if (tool) console.log((await tronToolHash(tool)) === tool.hash);
 * ```
 */
export async function tronToolHash(tool: TronCatalogueTool | Omit<TronCatalogueTool, 'hash'>): Promise<string> {
  const rest: Record<string, unknown> = { ...tool };
  delete rest['hash'];
  return sha256Hex16(canonicalJson(rest));
}

/**
 * The hash of a list of tools with their hashes, recomputed: the SHA-256 (16 digits) of the lines `<name> <hash>`
 * sorted by name.
 *
 * @param tools - The tools, each with its name and hash.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { parseTronCatalogue, tronCatalogueHash, verifyTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const catalogue = await verifyTronCatalogue(parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8'))));
 *
 * const reads = catalogue.tools.filter((t) => !t.write);
 * console.log(await tronCatalogueHash(reads));
 * ```
 */
export async function tronCatalogueHash(tools: Pick<TronCatalogueTool, 'name' | 'hash'>[]): Promise<string> {
  const lines = tools.map((t) => `${t.name} ${t.hash}`);
  const names = tools.map((t) => t.name);
  const order = names.map((_, i) => i).sort((a, b) => byBytes(names[a] as string, names[b] as string));
  return sha256Hex16(order.map((i) => lines[i]).join('\n'));
}

/**
 * Recomputes every tool hash and the catalogue hash; throws naming the first tool (or the catalogue) that does not
 * match. Answers the catalogue for chaining.
 *
 * @param catalogue - The parsed catalogue.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { parseTronCatalogue, verifyTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const catalogue = await verifyTronCatalogue(parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8'))));
 * console.log(catalogue.hash);
 * ```
 */
export async function verifyTronCatalogue(catalogue: TronCatalogue): Promise<TronCatalogue> {
  for (const tool of catalogue.tools) {
    const hash = await tronToolHash(tool);
    if (hash !== tool.hash) throw new Error(`tron catalogue: the tool ${tool.name} hashes to ${hash}, not ${tool.hash}`);
  }
  const hash = await tronCatalogueHash(catalogue.tools);
  if (hash !== catalogue.hash) throw new Error(`tron catalogue: the tools hash to ${hash}, not ${catalogue.hash}`);
  if (catalogue.count !== catalogue.tools.length) throw new Error(`tron catalogue: count ${catalogue.count}, but ${catalogue.tools.length} tools`);
  return catalogue;
}

/**
 * A catalogue tool as tools/list describes it (for `tronToolTypes`, `tronTools` and the adapters).
 *
 * @param tool - A catalogue tool.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { catalogueToolInfo, parseTronCatalogue, verifyTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const catalogue = await verifyTronCatalogue(parseTronCatalogue(JSON.parse(await readFile('tron-catalogue.json', 'utf8'))));
 *
 * const infos = catalogue.tools.map(catalogueToolInfo);
 * ```
 */
export function catalogueToolInfo(tool: TronCatalogueTool): TronToolInfo {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema: tool.inputSchema,
    ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
    annotations: { title: tool.title, readOnlyHint: !tool.write, destructiveHint: tool.destructive, idempotentHint: tool.idempotent, openWorldHint: false },
  };
}

/**
 * The names of tools whose hash differs between two catalogues, and those added or removed: what to look at before
 * regenerating.
 *
 * @param before - The catalogue the code was generated from.
 * @param after - The catalogue the server publishes now.
 *
 * @example
 * ```ts
 * import { readFile } from 'node:fs/promises';
 * import { diffTronCatalogues, parseTronCatalogue } from '@exponentialcms/ai-tools';
 *
 * const read = async (file: string) => parseTronCatalogue(JSON.parse(await readFile(file, 'utf8')));
 * const { added, removed, changed } = diffTronCatalogues(await read('old.json'), await read('tron-catalogue.json'));
 * console.log(added, removed, changed);
 * ```
 */
export function diffTronCatalogues(before: TronCatalogue, after: TronCatalogue): { added: string[]; removed: string[]; changed: string[] } {
  const old = new Map(before.tools.map((t) => [t.name, t.hash]));
  const now = new Map(after.tools.map((t) => [t.name, t.hash]));
  return {
    added: [...now.keys()].filter((n) => !old.has(n)).sort(),
    removed: [...old.keys()].filter((n) => !now.has(n)).sort(),
    changed: [...now.keys()].filter((n) => old.has(n) && old.get(n) !== now.get(n)).sort(),
  };
}
