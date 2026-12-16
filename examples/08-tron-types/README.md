# 08: Typed tool definitions of tron

**Shows:** `schemaToType()`, `tronToolTypes()`, `typedTronCaller()`.

```bash
npm run build && npm run examples -- 08
```

`tronToolTypes(tools)` writes a module with `interface TronToolInputs` (one key per tool, its input type, its
description as a doc comment, "Changes something" on writes) and `TRON_WRITE_TOOLS`. `typedTronCaller<TronToolInputs>()` (a write tool only on a connection made with `allowWrite: true`)
then checks every call at compile time. It returns tron's raw `TronCallResult`; pass it through `tronAnswer()` for
the model.

Texts from tron cannot break the generated code: descriptions are put into doc comments with `*/` escaped and line
breaks removed, names and literal values are quoted, and tool names that are not `^[a-z][a-z0-9_]{1,63}$` are left
out. Example 09 runs the command that writes the file.
