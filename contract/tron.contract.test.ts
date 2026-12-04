/**
 * tron's HTTP transport: TRON_CONTRACT_URL (…/tron/mcp of a test site) and TRON_CONTRACT_TOKEN_FILE (a file with an
 * agent token). Only tools/list is called: nothing runs on the site.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTronConnection, tronTools, tronToolTypes } from '../src/index.js';

const url = process.env['TRON_CONTRACT_URL'];
const tokenFile = process.env['TRON_CONTRACT_TOKEN_FILE'];
const skip = url && tokenFile ? false : 'TRON_CONTRACT_URL and TRON_CONTRACT_TOKEN_FILE are not set';

test('tron lists its tools, and the read tools and their types are made from them', { skip }, async () => {
  const token = (await readFile(tokenFile ?? '', 'utf8')).trim();
  const connection = createTronConnection({ url: url ?? '', token });
  const listed = await connection.listTools();
  assert.ok(listed.length > 0);
  const read = await tronTools(connection);
  assert.ok(read.length > 0 && read.length <= listed.length);
  assert.ok(read.every((t) => !t.write));
  const source = tronToolTypes(listed);
  assert.match(source, /export interface TronToolInputs \{/);
});
