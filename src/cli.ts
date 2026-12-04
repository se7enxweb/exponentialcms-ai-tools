/**
 * exponential-tron-types: writes the input types of tron's tools (TronToolInputs) to standard output.
 *
 *   exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
 *
 * The token is read from --token-file or the environment variable TRON_TOKEN, never from the command line (where
 * every user of the machine could read it in the process list).
 */
import { readFile } from 'node:fs/promises';
import { createTronConnection } from './tron.js';
import { tronToolTypes } from './typegen.js';

export async function main(argv: string[], env: Record<string, string | undefined>): Promise<string> {
  let url = env['TRON_URL'];
  let tokenFile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--url') url = argv[++i];
    else if (arg === '--token-file') tokenFile = argv[++i];
    else if (arg === '--token') throw new Error('give the token with --token-file or TRON_TOKEN, never on the command line');
    else if (arg === '--help' || arg === '-h') return 'exponential-tron-types --url <tron end point> [--token-file <file>] (or TRON_URL, TRON_TOKEN)\n';
    else throw new Error(`unknown argument ${String(arg)}`);
  }
  if (!url) throw new Error('--url (or TRON_URL) is needed');
  const token = tokenFile ? (await readFile(tokenFile, 'utf8')).trim() : env['TRON_TOKEN'];
  if (!token) throw new Error('--token-file (or TRON_TOKEN) is needed');
  const tools = await createTronConnection({ url, token, clientName: 'exponential-tron-types' }).listTools();
  return tronToolTypes(tools);
}
