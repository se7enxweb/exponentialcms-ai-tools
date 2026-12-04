# Performance

**What this is.** What a tool call costs, on the site and in the model's context, and how to keep both low.
**When to use it.** Agents that feel slow, cost too much, or hit rate limits.

Quick example, a lean tool set:

```ts
import { createContentTools } from '@exponentialcms/ai-tools';

const readTools = createContentTools(client, { maxResults: 10, extraSelection: '... on ng_article { intro { text } }' });
const lean = { get_node: readTools.get_node, search: readTools.search }; // only the tools this agent needs
```

## What a call costs

| Call | On the site | Typical time |
|---|---|---|
| `exp_get_node` | one ad-hoc GraphQL query | tens of milliseconds (not served from the response cache) |
| `exp_list_children` | one query plus a count query (`totalCount` is always asked for) | tens of milliseconds |
| `exp_search` | one search (the site's search engine) plus a count | depends on the engine |
| `exp_content_classes` | one introspection query | small; cache its answer, classes rarely change |
| a tron tool | one `tools/call`; the first call of a connection also sends `initialize` | depends on the tool |
| `tronTools()` | `initialize` (once) and one request per page of `tools/list` | do it once, not per question |

The model's own time usually dominates: each tool call is a round trip through the model.

## The model's context

Everything a tool answers goes into the model's context, and you pay for it on every following step.

- `maxResults` (default 20) caps lists; the model's own `limit` defaults to `min(10, maxResults)`.
- Each node answers about a dozen base fields. `extraSelection` adds more; add only what the agent needs.
- Rich text: ask for `text` or `excerpt(length:)`, not `html` or `xml`.
- Tron answers are cut at `maxAnswerLength` (20 000 characters, roughly 5 000 tokens); lower it for chatty tools.
- Fewer tools in the set means shorter tool descriptions in every request.

## Rate limits

The read tools count against the key's rate limit on the site (600 requests per minute for a personal key, 3000 for
a public read key, 120 per address for anonymous requests). An agent that searches in a loop can reach it: the client
then throws `ExponentialRateLimitError` after its retries. Cap the framework's steps (`maxSteps`, `stopWhen`).

## Complexity limits

`extraSelection` with nested lists multiplies with `limit`: the site refuses queries over its complexity limit
(`COMPLEXITY_LIMIT`). Keep extra lists short (`... on folder { children(limit: 3) { nodes { name } } }`), or lower
`maxResults`.

## Parallel calls

Frameworks may run several tool calls of one step in parallel. The read tools and the tron connection are safe to
call concurrently; the connection's `initialize` runs once even when several calls start together.
