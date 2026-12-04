# 12: Mastra

**Shows:** `toMastraTools()`, `MastraHelpers` (`createTool`, `z`, `callStyle`), `mastraInput()`.

```bash
npm run build && npm run examples -- 12
```

```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { createContentTools, toMastraTools } from '@exponentialcms/ai-tools';

const tools = toMastraTools(createContentTools(client), { createTool, z });
```

- Mastra's schemas are Zod: the JSON schema is converted with `toZod()`.
- Mastra changed how a tool gets its input. `callStyle: 'auto'` (default) reads `{ context }` only when the first
  argument also carries one of Mastra's own keys (`runtimeContext`, `mastra`, `tracingContext`, `writer`), and the
  first argument itself otherwise. Set `'context'` or `'input'` to fix the style for your Mastra version.
- The abort signal is read from the first argument (older style) or the second (newer style).
- The example uses a stand-in of `createTool` (`examples/_mock/frameworks.ts`).
