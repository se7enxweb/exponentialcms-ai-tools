# 13: One agent, read tools and tron's tools

**Shows:** `toolList()`, combining `createContentTools()` and `tronTools()` in one tool set, duplicate names, and
prefixes for several sites.

```bash
npm run build && npm run examples -- 13
```

- `toolList(tools)` gives a list from the record of `createContentTools()` (a list stays a list).
- The adapters refuse two tools with one name (`TypeError: two tools are named ...`). Give a second site's tools
  another `prefix` (`shop_`).
- Read published content through the client tools (cheap, cached on the server, a read key), and use tron only for
  what the client tools cannot do: writes, administration tools, anything that must be audited.
