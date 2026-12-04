// The content classes of the site for the model, and more fields per node with extraSelection.
import assert from 'node:assert/strict';
import { apiKey, createClient, ExponentialGraphQLError } from '@exponentialcms/client';
import { createContentTools, type ContentClassesInput } from '@exponentialcms/ai-tools';
import { contentSite } from '../_mock/content.js';
import { show } from '../_mock/site.js';

const site = contentSite();
const client = createClient({ url: 'https://www.example.com', auth: apiKey('expk_1_read'), fetch: site.fetch });

// extraSelection: fields of your classes, written by you (never by the model), checked with checkSelection()
const tools = createContentTools(client, { extraSelection: '... on ng_recipe { intro { text } }' });
const { node } = await tools.get_node.execute({ nodeId: 70 });
show(node?.['intro']);
assert.deepEqual(node?.['intro'], { text: 'Twenty minutes, one pan.' });
assert.match(site.requests[0]?.query ?? '', /\.\.\. on ng_recipe \{ intro \{ text \} \}/);

// a selection that would change the query's structure is refused when the tools are created
assert.throws(() => createContentTools(client, { extraSelection: 'id } mutation { deleteContent(id: 1) { status' }));

// the content classes, for a model that should know what it can ask for
const input: ContentClassesInput = { identifiers: ['ng_recipe'] };
const { classes } = await tools.content_classes.execute(input);
show(classes);
assert.equal(classes.length, 1);

// contentClasses needs a signed-in key: an anonymous or public key gets INTROSPECTION_DISABLED
const anonymous = createClient({ url: 'https://www.example.com', fetch: contentSite({ signedIn: false }).fetch, retry: false });
await assert.rejects(createContentTools(anonymous).content_classes.execute({}), (e) => e instanceof ExponentialGraphQLError && e.hasCode('INTROSPECTION_DISABLED'));
