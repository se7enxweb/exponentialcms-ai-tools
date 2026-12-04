// The command exponential-tron-types against a tron on localhost: the token from a file or TRON_TOKEN, never argv.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mockTron } from '../_mock/tron.js';
import { show } from '../_mock/site.js';

// a local HTTP server in front of the mock tron (http is allowed for localhost only)
const tron = mockTron({ tokens: ['tron_cli_token'] });
const server = createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k.replace(/(^|-)\w/g, (m) => m.toUpperCase())] = v;
    void tron.fetch('http://localhost/tron/mcp', { method: 'POST', headers, body: Buffer.concat(chunks).toString('utf8') }).then(async (answer) => {
      res.writeHead(answer.status, { 'Content-Type': 'application/json' });
      res.end(await answer.text());
    });
  });
});
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const address = server.address();
const port = typeof address === 'object' && address ? address.port : 0;
const url = `http://127.0.0.1:${port}/tron/mcp`;
const bin = resolve('bin/exponential-tron-types.mjs');
const run = promisify(execFile);

try {
  // 1. the token in a file (0600 in real life)
  const dir = mkdtempSync(join(tmpdir(), 'tron-types-'));
  const tokenFile = join(dir, 'agent.token');
  writeFileSync(tokenFile, 'tron_cli_token\n', { mode: 0o600 });
  const fromFile = await run(process.execPath, [bin, '--url', url, '--token-file', tokenFile]);
  show(fromFile.stdout);
  assert.match(fromFile.stdout, /^\/\* Written by exponential-tron-types/);
  assert.match(fromFile.stdout, /"ticket_create": \{/);

  // 2. TRON_URL and TRON_TOKEN from the environment
  const fromEnv = await run(process.execPath, [bin], { env: { ...process.env, TRON_URL: url, TRON_TOKEN: 'tron_cli_token' } });
  assert.equal(fromEnv.stdout, fromFile.stdout);

  // 3. what the command refuses (exit 1, a message on stderr)
  await assert.rejects(run(process.execPath, [bin, '--url', url, '--token', 'tron_cli_token']), (e: { stderr: string }) => /never on the command line/.test(e.stderr));
  await assert.rejects(run(process.execPath, [bin, '--url', url], { env: { ...process.env, TRON_TOKEN: '' } }), (e: { stderr: string }) => /--token-file \(or TRON_TOKEN\) is needed/.test(e.stderr));
  await assert.rejects(run(process.execPath, [bin, '--url', url, '--token-file', tokenFile, '--watch']), (e: { stderr: string }) => /unknown argument --watch/.test(e.stderr));
  const help = await run(process.execPath, [bin, '--help']);
  assert.match(help.stdout, /--url <tron end point>/);
} finally {
  server.close();
}
