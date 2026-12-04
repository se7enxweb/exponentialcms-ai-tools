# 05: Zod and patterns

**Shows:** `toZod()`, `ZodLike`, `compilePattern()`.

```bash
npm run build && npm run examples -- 05
```

- `toZod(schema, z)` builds a Zod schema from the JSON schema subset this package uses: objects (strict with
  `additionalProperties: false`, else passthrough), strings with lengths and patterns, integers and numbers with
  ranges, booleans, null, arrays with item counts, enums, `const`, `oneOf`/`anyOf`, type lists and descriptions.
  Unknown types become `z.unknown()`. It works with Zod 3 and 4: you pass `z`, the package imports none.
- `compilePattern()` decides whether a schema pattern is checked on this side. A pattern that does not compile in
  JavaScript (tron writes patterns for PHP), is longer than 500 characters, or nests unbounded quantifiers is left to
  the server, which checks every input again. When a pattern is checked here, `checkInput()` never runs it on a
  string longer than 10 000 characters: such a string is reported as not matching.
