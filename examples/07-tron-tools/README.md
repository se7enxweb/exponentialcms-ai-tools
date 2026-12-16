# 07: tron's tools

**Shows:** `tronTools()`, `TronToolsOptions` (`allowWrite`, `include`, `maxAnswerLength`), `isTronWriteTool()`,
`TronToolInfo`, `tronAnswer()`, `TronCallResult`.

```bash
npm run build && npm run examples -- 07
```

- A tool counts as a **write** unless tron marks it read-only (`annotations.readOnlyHint: true`). Writes are neither
  offered nor called unless `allowWrite: true` is set on the connection and on `tronTools()`; `allowWrite` on
  `tronTools()` with a connection without it throws a `TypeError`. Narrow them down with `include`: an agent should get the fewest tools that do its job.
- Tools whose names are not `^[a-z][a-z0-9_]{1,63}$` are left out.
- Each tool checks its input against the JSON schema tron gave before it calls tron (tron checks it again).
- `tronAnswer()` gives the model the structured content, else the text parts joined; anything longer than
  `maxAnswerLength` (20 000) characters is cut with a note. An answer with `isError` throws a `TronError`.
