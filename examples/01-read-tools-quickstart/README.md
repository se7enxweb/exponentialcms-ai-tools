# 01: Read tools, quick start

**Shows:** `createContentTools()`, `ToolClient`, the tool `exp_get_node` (`GetNodeInput`), `NodeSummary`, `VERSION`.

```bash
npm run build && npm run examples -- 01
```

- `createContentTools(client)` returns four tools keyed `get_node`, `list_children`, `search` and
  `content_classes`. Each tool's `name` carries the prefix (`exp_get_node`): that name is what the model sees.
- `get_node` takes exactly one of `nodeId`, `urlAlias` or `remoteId`. A node that is not there, or that the key may
  not read, answers `{ node: null }`.
- The model's values are sent as GraphQL variables only. The example checks that the query text holds none of them.

To read a real site, drop `fetch: site.fetch` and give a real read key (`graphql:read`, or a public read key).
