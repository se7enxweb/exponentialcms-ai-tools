# 02: Listing and searching

**Shows:** `exp_list_children` (`ListChildrenInput`), `exp_search` (`SearchInput`), and the options of
`ContentToolsOptions`: `maxResults`, `language`, `prefix`.

```bash
npm run build && npm run examples -- 02
```

| Input | `list_children` | `search` |
|---|---|---|
| where | `parentId` (required), `depth` 1 to 5 | `subtree` (node ids), `publishedAfter` (ISO 8601) |
| what | `classes` (at most 20) | `text` (required, 1 to 200 characters), `classes` |
| how many | `limit` (1 to `maxResults`), `offset` (0 to 10 000) | the same |
| order | `sort`: `priority` (default, ascending), `published` and `modified` (newest first), `name` | the search engine's |

Without `limit`, a list answers `min(10, maxResults)` items. A `limit` above `maxResults` is refused with a
`ToolInputError` before any request is sent.
