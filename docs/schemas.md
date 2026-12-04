# Schemas: the JSON Schema subset, checking, Zod (deep dive)

**What this is.** The JSON Schema subset the tools describe their input with, how `checkInput()` checks it, how
`toZod()` converts it, and how patterns from tron are handled safely. **When to use it.** Writing tools of your own,
reading a `ToolInputError`, or maintaining this package.

Quick example:

```ts
import { checkInput, type JsonSchema } from '@exponentialcms/ai-tools';

const schema: JsonSchema = { type: 'object', properties: { text: { type: 'string', minLength: 1 } }, required: ['text'] };
checkInput(schema, { text: '' }); // ['input.text: at least 1 characters']
```

## The subset

| Keyword | `checkInput()` | `toZod()` | `schemaToType()` |
|---|---|---|---|
| `type` (one or a list): `object`, `string`, `integer`, `number`, `boolean`, `array`, `null` | yes | yes | yes |
| `properties`, `required` | yes | yes (unlisted optional) | yes |
| `additionalProperties: false` | unknown keys refused | `.strict()` (else `.passthrough()`) | (ignored) |
| `items` | yes | yes | yes |
| `enum`, `const` | yes | `z.enum` / `z.literal` / union | literal types |
| `minimum`, `maximum` | yes | `.min()`, `.max()` | |
| `minLength`, `maxLength` | yes | `.min()`, `.max()` | |
| `minItems`, `maxItems` | yes | `.min()`, `.max()` | |
| `pattern` | when safe (below) | `.regex()` when safe | |
| `oneOf`, `anyOf` | one variant must fit | `z.union` | union |
| `description` | | `.describe()` | doc comment |
| anything else (`format`, `$ref`, `allOf` ...) | ignored | ignored | ignored |

A schema with `properties` or `required` but no `type` counts as an object schema.

## How `checkInput()` reports

- Every problem is one line: `<path>: <reason>`, with paths like `input.tags[2]` or `input.where.nodeId`.
- All problems are collected (up to the structure that fits): the model fixes them in one go.
- `integer` means a whole number; `number` a finite number; `NaN` and `Infinity` are not numbers here.
- A required key whose value is `undefined` counts as missing.
- Deeper than 32 levels: `nested too deeply`.

| Reason | Example |
|---|---|
| `expected <types>` | `input.nodeId: expected integer` |
| `required` | `input.parentId: required` |
| `not allowed` | `input.extra: not allowed` |
| `one of <values>` | `input.sort: one of "priority", "published", "modified", "name"` |
| `must be <value>` | from `const` |
| `at least N`, `at most N` | numbers |
| `at least N characters`, `at most N characters` | strings |
| `at least N items`, `at most N items` | arrays |
| `does not match <pattern>` | patterns |
| `matches none of the allowed forms` | `oneOf`/`anyOf` |

## Patterns

Tron writes its schemas for PHP. `compilePattern()` compiles a pattern for JavaScript (flag `u`) only when it is safe:

| Pattern | Checked here? |
|---|---|
| not a string, or longer than 500 characters | no |
| does not compile in JavaScript (`\A`, `\z`, `(?i)`, possessive quantifiers) | no |
| a group with `+`, `*` or `{n,}` inside, repeated without bound (`(a+)+`, `(x{2,})*`) | no: catastrophic backtracking |
| a group with an alternation, repeated without bound (`(a\|aa)*`) | no |
| anything else | yes |

When a pattern is checked, strings longer than 10 000 characters are not run against it and are reported as not
matching. Unchecked patterns are left to tron, which checks every input again.

## Zod

```ts
import { z } from 'zod';
import { toZod, type ZodLike } from '@exponentialcms/ai-tools';

const schema = toZod({ type: 'array', items: { type: 'integer', minimum: 1 }, maxItems: 20 }, z as unknown as ZodLike) as z.ZodTypeAny;
schema.parse([1, 2, 3]);
```

Zod 3 and 4 both work: `toZod()` calls only methods both have, and skips a method a version lacks rather than fail.
`toZod()` throws `RangeError` beyond 32 levels of nesting.

## Writing schemas for your own tools

- Always `additionalProperties: false` on the top object.
- Bound every string (`maxLength`), array (`maxItems`) and number (`minimum`, `maximum`).
- Prefer `enum` to free strings.
- Write a `description` for every property: it is what the model reads.
