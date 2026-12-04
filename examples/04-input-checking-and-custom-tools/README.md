# 04: Input checking and tools of your own

**Shows:** `checkInput()`, `JsonSchema`, `defineTool()`, `ExponentialTool`, `ToolInputError` (`tool`, `problems`).

```bash
npm run build && npm run examples -- 04
```

A model can send anything. Every tool of this package runs `checkInput()` on its input before it runs, whatever
framework called it. Refused input throws `ToolInputError`, whose message lists every problem
(`input.nodeId: at least 1; input.extra: not allowed`), so the model can fix all of them in one more call.

`defineTool()` gives a tool of your own the same check, so it can sit next to the Exponential tools in one tool set
and pass through the same adapters.
