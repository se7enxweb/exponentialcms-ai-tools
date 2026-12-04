# The read tools (deep dive)

**What this is.** Everything about `createContentTools()`: the four tools, their exact inputs and answers, the queries
they send, their limits and edge cases. **When to use it.** Building an agent that answers from the site's content.

Quick example:

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { maxResults: 20 });
const { node } = await readTools.get_node.execute({ urlAlias: 'about' });
const { totalCount, nodes } = await readTools.list_children.execute({ parentId: 2, depth: 2, sort: 'published' });
```

## The four tools

| Key | Name (default prefix) | Does | GraphQL |
|---|---|---|---|
| `get_node` | `exp_get_node` | reads one node | `node(id or urlAlias or remoteId, language)` (operation `ExponentialNode`) |
| `list_children` | `exp_list_children` | lists below a node | `children(parentId, classes, depth, limit, offset, sortField, sortOrder, language)` (`ExponentialChildren`) |
| `search` | `exp_search` | searches by words | `search(text, classes, subtree, publishedAfter, limit, offset, language)` (`ExponentialSearch`) |
| `content_classes` | `exp_content_classes` | lists classes and fields | `contentClasses(identifiers)` (`ExponentialAiContentClasses`) |

All are `write: false`. The queries are built by `@exponentialcms/query`; every model value is a variable.

## `exp_get_node`

| Input | Type | Limits |
|---|---|---|
| `nodeId` | integer | 1 to 2 147 483 647 |
| `urlAlias` | string | at most 500 characters; `""` is the home page of the siteaccess |
| `remoteId` | string | at most 100 characters of letters, digits, `_ . : -` (the remote id of the **location**) |

Exactly one of them, else `ToolInputError` ("give exactly one of nodeId, urlAlias, remoteId"). Answer:
`{ node: NodeSummary | null }`; `null` when there is no such node or the key may not read it.

## `exp_list_children`

| Input | Type | Default | Limits |
|---|---|---|---|
| `parentId` | integer | (required) | 1 to 2 147 483 647 |
| `classes` | string[] | all | at most 20 identifiers (letters, digits, `_`) |
| `depth` | integer | 1 | 1 to 5; more than 1 lists the subtree |
| `limit` | integer | `min(10, maxResults)` | 1 to `maxResults` |
| `offset` | integer | 0 | 0 to 10 000 |
| `sort` | `priority`, `published`, `modified`, `name` | `priority` | `published` and `modified` are newest first, the others ascending |

Answer: `{ totalCount, nodes }`. `totalCount` counts what the key may read.

## `exp_search`

| Input | Type | Default | Limits |
|---|---|---|---|
| `text` | string | (required) | 1 to 200 characters, not only spaces |
| `classes` | string[] | all | at most 20 |
| `subtree` | integer[] | everywhere | at most 20 node ids |
| `publishedAfter` | string | none | `YYYY-MM-DD`, optionally `THH:MM[:SS]` and `Z` or `+HH:MM` |
| `limit`, `offset` | integer | as above | as above |

The order is the search engine's. Answer: `{ totalCount, nodes }`. A search is tagged `dq` on the server: anything can
change what it finds.

## `exp_content_classes`

| Input | Type | Limits |
|---|---|---|
| `identifiers` | string[] | at most 50 |

Answer: `{ classes }`, each with `identifier`, `name`, `description`, `container` and `fields` (`identifier`, `name`,
`datatype`, `required`, `translatable`). Needs a signed-in key: introspection is refused for anonymous and public
keys (`INTROSPECTION_DISABLED`). Useful once per conversation so the model knows which `classes` exist.

## The node fields

Every node (`NodeSummary`) has: `id` (the content object id), `remoteId` (of the object), `name`, `classIdentifier`,
`className`, `published`, `modified` (ISO 8601), `url`, `urlAlias`, `language` (the translation read), and
`location { id parentId }` (the node). Note the two ids: `id` is the **object**, `location.id` the **node** that
`nodeId`, `parentId` and `subtree` take.

## extraSelection

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, {
  extraSelection: '... on ng_recipe { intro { text } cooking_time } ... on ng_article { intro { text } }',
});
```

- Inline fragments on class identifiers (or the `pascal` names, depending on the site's naming style).
- Ask for `text` or `excerpt(length: 300)` of rich text, not `html`.
- Checked with `checkSelection()` when the tools are created: it must not close the selection or add operations.
- Written by you, never by the model: it is part of the query text.

## Edge cases

- A `limit` above `maxResults` is refused, not lowered: the model learns the limit from the error.
- `maxResults` is rounded down and kept between 1 and 100 (`maxResults: 500` gives 100).
- Classes the schema does not show are left out silently by the server; a misspelt class gives an empty list.
- The tools pass the framework's abort signal to the client.
- `language` applies to every call; one set of tools per language, with prefixes, lets the model choose.
