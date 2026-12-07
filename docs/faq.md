# FAQ

**What this is.** Short answers to common questions about `@exponentialcms/ai-tools`. **When to use it.** Before
opening an issue.

Quick example: *Can I use the tools without an agent framework?* Yes, call `execute()`:

```ts
const answer = await tools.search.execute({ text: 'lentil soup', limit: 3 });
```

**Is there a separate MCP package?**
No. Tron is the MCP server of Exponential; this package is a client of it (and of the GraphQL API). An MCP client of
your own can talk to tron directly.

**Why are the read tools read-only?**
Reading published content through the GraphQL API is cheap and safe with a read key. Writes need an audit trail and
a decision by the site's administrators about which tools exist; tron provides both.

**Which framework versions are supported?**
The adapters take the framework's helpers as arguments, so they work with the version you have: the Vercel AI SDK 4
and 5 (`version`), LangChain.js with JSON schemas or Zod, Mastra with both call styles. CI tests them with stand-ins
of the helpers, not with the frameworks themselves.

**Can I add my own tools to the same set?**
Yes: `defineTool()` gives them the same input check; put them in the list with the others.

**Can two sites share one agent?**
Yes: two sets of read tools with different prefixes (`blog_`, `shop_`).

**Does the model see my keys or tokens?**
No. They live in the client and the connection; tool answers carry content only.

**Can the model write arbitrary GraphQL?**
Not through the read tools: they send fixed queries with the model's values as variables. A tron tool such as
`api_graphql` may run a query as the token's user; it only appears when tron offers it.

**Why does `tronTools()` hide tools?**
Tools not marked read-only are left out unless `allowWrite: true` (on `tronTools()` and on the connection); tools
with invalid names are always left out.

**Does it stream?**
Tool answers are returned whole. Streaming the model's answer is the framework's job.

**Does the tron connection support SSE answers?**
It asks for `application/json, text/event-stream` but reads JSON answers only: a tron that answers a request with an event stream fails with "not
JSON". The tron contract test (`contract/tron.contract.test.ts`, run when `TRON_CONTRACT_URL` and
`TRON_CONTRACT_TOKEN_FILE` name a test tron) checks `initialize` and `tools/list` against a real tron.

**Is it free?**
Yes: MIT, GNU LGPL v2.1 or later, or GNU GPL v2.0 or later, at your choice (see [LICENSING.md](../LICENSING.md)).
