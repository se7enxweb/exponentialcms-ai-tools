# 10: Vercel AI SDK

**Shows:** `toVercelAiTools()`, `VercelAiHelpers` (`tool`, `jsonSchema`, `version`), `ToolSet`.

```bash
npm run build && npm run examples -- 10
```

```ts
import { generateText, tool, jsonSchema } from 'ai';
import { createContentTools, toVercelAiTools } from '@exponentialcms/ai-tools';

const tools = toVercelAiTools(createContentTools(client), { tool, jsonSchema });
const { text } = await generateText({ model, tools, prompt: 'Which recipes with lentils do we have?' });
```

- The result is keyed by tool name (`exp_search` ...), as `generateText({ tools })` expects.
- Version 5 (default) writes `inputSchema`; `version: 4` writes `parameters`.
- The SDK's `abortSignal` reaches the request to the site.
- The example uses stand-ins of `tool` and `jsonSchema` (`examples/_mock/frameworks.ts`) because `ai` is not a
  dependency of this repository; with the real ones nothing else changes.
