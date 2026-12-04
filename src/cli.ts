/**
 * exponential-tron-types: writes the input types of tron's tools (TronToolInputs) to standard output.
 *
 *   exponential-tron-types --catalogue tron-catalogue.json > src/tron-tools.ts
 *   exponential-tron-types --catalogue https://www.example.com/api/content/v1/tron/tools --token-file key > src/tron-tools.ts
 *   exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
 *
 * --catalogue reads the catalogue the server publishes (the file of `./console exp:tron:catalogue:export`, or the
 * contract operation tron.tools over HTTP with an API key), checks every hash in it, and writes the types with the
 * catalogue hash. --url asks a live tron over MCP (tools/list), which carries no hashes.
 *
 * The token is read from --token-file or the environment variable TRON_TOKEN, never from the command line (where
 * every user of the machine could read it in the process list).
 */
import { readFile } from 'node:fs/promises';
import { parseTronCatalogue, verifyTronCatalogue } from './catalogue.js';
import { createTronConnection } from './tron.js';
import { tronCatalogueTypes, tronToolTypes } from './typegen.js';

const USAGE =
  'exponential-tron-types --catalogue <file or URL> [--token-file <file>]\n' +
  'exponential-tron-types --url <tron end point> [--token-file <file>] (or TRON_URL, TRON_TOKEN)\n';

export async function main(argv: string[], env: Record<string, string | undefined>, fetchImpl: typeof fetch = globalThis.fetch): Promise<string> {
  let url = env['TRON_URL'];
  let catalogue: string | undefined;
  let tokenFile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url') url = argv[++i];
    else if (arg === '--catalogue') catalogue = argv[++i];
    else if (arg === '--token-file') tokenFile = argv[++i];
    else if (arg === '--token') throw new Error('give the token with --token-file or TRON_TOKEN, never on the command line');
    else if (arg === '--help' || arg === '-h') return USAGE;
    else throw new Error(`unknown argument ${String(arg)}`);
  }
  const token = tokenFile ? (await readFile(tokenFile, 'utf8')).trim() : env['TRON_TOKEN'];
  if (catalogue) {
    let text: string;
    if (/^https?:\/\//.test(catalogue)) {
      const response = await fetchImpl(catalogue, { headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
      if (!response.ok) throw new Error(`${catalogue} answered ${response.status}`);
      text = await response.text();
    } else {
      text = await readFile(catalogue, 'utf8');
    }
    return tronCatalogueTypes(await verifyTronCatalogue(parseTronCatalogue(JSON.parse(text))));
  }
  if (!url) throw new Error('--catalogue or --url (or TRON_URL) is needed');
  if (!token) throw new Error('--token-file (or TRON_TOKEN) is needed');
  const tools = await createTronConnection({ url, token, clientName: 'exponential-tron-types' }).listTools();
  return tronToolTypes(tools);
}
