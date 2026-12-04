import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  canonicalJson,
  catalogueToolInfo,
  diffTronCatalogues,
  parseTronCatalogue,
  tronCatalogueHash,
  tronCatalogueTypes,
  tronToolHash,
  verifyTronCatalogue,
  type TronCatalogue,
} from '../src/index.js';
import { main } from '../src/cli.js';

// The fixture of the kernel's expApiTronOperationsTest: the hashes below are pinned there too, so the server (PHP)
// and this package compute them alike.
const FIXTURE = [
  { name: 'tron_whoami', title: 'Who am I', description: 'The user tron acts as.', program: 'tron', inputSchema: { type: 'object', properties: {} }, outputSchema: { type: 'object', properties: { login: { type: 'string' } } }, write: false, destructive: false, idempotent: true, limitedOk: false, dryRun: false, policy: null },
  { name: 'content_node_read', title: 'Read a node', description: 'One node with its fields: ä/ö.', program: 'content', inputSchema: { type: 'object', required: ['nodeId'], properties: { nodeId: { type: 'integer', minimum: 1 } } }, outputSchema: null, write: false, destructive: false, idempotent: true, limitedOk: true, dryRun: false, policy: { module: 'content', function: 'read' } },
  { name: 'content_node_remove', title: 'Remove a node', description: 'Moves a node to the trash.', program: 'content', inputSchema: { type: 'object', required: ['nodeId'], properties: { nodeId: { type: 'integer' } } }, outputSchema: { type: 'object', properties: { removed: { type: 'boolean' } } }, write: true, destructive: true, idempotent: false, limitedOk: false, dryRun: true, policy: { module: 'content', function: 'remove' } },
] as const;

const PINNED = { content_node_read: 'e0197be71ef1b617', content_node_remove: '64d0046cb68ff50b', tron_whoami: '1d5c374d8bfe67fd' };

async function fixtureCatalogue(): Promise<TronCatalogue> {
  const tools = await Promise.all(FIXTURE.map(async (t) => ({ ...t, hash: await tronToolHash(t as never) })));
  tools.sort((a, b) => (a.name < b.name ? -1 : 1));
  return parseTronCatalogue({ format: 'exponential-tron-catalogue', version: 1, hash: await tronCatalogueHash(tools), count: tools.length, programs: ['content', 'tron'], tools });
}

test('the hashes are those the server computes', async () => {
  const catalogue = await fixtureCatalogue();
  assert.deepEqual(Object.fromEntries(catalogue.tools.map((t) => [t.name, t.hash])), PINNED);
  assert.equal(catalogue.hash, 'ded0be33c176df0c');
  assert.equal(canonicalJson({ z: {}, a: [{ c: '/ä', b: 1 }] }), '{"a":[{"b":1,"c":"/ä"}],"z":{}}');
  await verifyTronCatalogue(catalogue);
});

test('a changed entry or a missing tool fails the check', async () => {
  const catalogue = await fixtureCatalogue();
  const changed = structuredClone(catalogue);
  (changed.tools[0] as { description: string }).description = 'Something else.';
  await assert.rejects(verifyTronCatalogue(changed), /content_node_read hashes to/);
  const short = { ...structuredClone(catalogue), tools: catalogue.tools.slice(1) };
  await assert.rejects(verifyTronCatalogue(short), /the tools hash to/);
  assert.throws(() => parseTronCatalogue({ format: 'other', hash: catalogue.hash, tools: [] }), /not a tron catalogue/);
  assert.throws(() => parseTronCatalogue({ hash: catalogue.hash, tools: [{ name: 'x' }] }), /title is not a string/);
});

test('catalogue tools become tools/list entries and types', async () => {
  const catalogue = await fixtureCatalogue();
  const info = catalogue.tools.map(catalogueToolInfo);
  assert.equal(info[1]?.annotations?.readOnlyHint, false);
  assert.equal(info[1]?.annotations?.destructiveHint, true);
  assert.equal('outputSchema' in (info[0] ?? {}), false, 'a null outputSchema is left out');
  const source = tronCatalogueTypes(catalogue);
  assert.match(source, /"content_node_read": \{\n {4}"nodeId": number;\n {2}\};/);
  assert.match(source, /TRON_WRITE_TOOLS = \["content_node_remove"\] as const;/);
  assert.match(source, /export const TRON_CATALOGUE_HASH = "ded0be33c176df0c";/);
  const after = structuredClone(catalogue);
  after.tools = after.tools.slice(0, 2);
  (after.tools[0] as { hash: string }).hash = '0000000000000000';
  assert.deepEqual(diffTronCatalogues(catalogue, after), { added: [], removed: ['tron_whoami'], changed: ['content_node_read'] });
});

test('the CLI reads a catalogue from a URL with the key as a bearer token', async () => {
  const catalogue = await fixtureCatalogue();
  const answer: Record<string, unknown> = { ...catalogue };
  delete answer['format'];
  delete answer['version'];
  let auth = '';
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    auth = (init.headers as Record<string, string>)['authorization'] ?? '';
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as unknown as typeof fetch;
  const out = await main(['--catalogue', 'https://www.example.com/api/content/v1/tron/tools'], { TRON_TOKEN: 'expk_test' }, fetchImpl);
  assert.equal(auth, 'Bearer expk_test');
  assert.match(out, /TRON_CATALOGUE_HASH = "ded0be33c176df0c"/);
});

test('the committed reference catalogue is whole and the committed types are generated from it', async () => {
  const text = await readFile(new URL('../../catalogue/tron-catalogue.json', import.meta.url), 'utf8');
  const catalogue = await verifyTronCatalogue(parseTronCatalogue(JSON.parse(text)));
  const sha = (await readFile(new URL('../../catalogue/tron-catalogue.json.sha', import.meta.url), 'utf8')).trim();
  assert.equal(catalogue.hash, sha);
  const committed = await readFile(new URL('../../src/generated/tron-tools.ts', import.meta.url), 'utf8');
  assert.equal(committed, tronCatalogueTypes(catalogue), 'run npm run catalogue:types after updating catalogue/tron-catalogue.json');
});
