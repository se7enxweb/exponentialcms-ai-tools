# 11: LangChain.js

**Shows:** `toLangChainTools()`, `LangChainHelpers` (`tool`, `z`).

```bash
npm run build && npm run examples -- 11
```

```ts
import { tool } from '@langchain/core/tools';
import { createContentTools, toLangChainTools } from '@exponentialcms/ai-tools';

const tools = toLangChainTools(createContentTools(client), { tool });
```

- The result is a list (LangChain's agents take arrays of tools).
- The schema is the JSON schema; pass `z` for a version of `@langchain/core` that wants Zod.
- Each tool answers the JSON text of the tool's answer, since LangChain tools answer strings. Input errors are
  thrown as `ToolInputError`, which LangChain hands back to the model as the tool's error.
- The abort `signal` of LangChain's config reaches the request.
- The example uses a stand-in of `tool` (`examples/_mock/frameworks.ts`).
