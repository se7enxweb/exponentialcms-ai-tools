# 06: The tron connection

**Shows:** `createTronConnection()`, `TronConnectionOptions`, `TronConnection` (`initialize`, `listTools`,
`callTool`), `TRON_PROTOCOL_VERSION`, `TRON_PROTOCOL_VERSIONS`, `TronError`.

```bash
npm run build && npm run examples -- 06
```

Tron is the MCP server of Exponential. Its HTTP transport takes JSON-RPC over `POST`, with the agent's token as a
bearer token. The connection:

- initializes once (and again after a failed attempt), negotiating one of `2025-11-25`, `2025-06-18`, `2025-03-26`,
  and sends `MCP-Protocol-Version` on every later request;
- follows the cursors of `tools/list` (at most 100 pages);
- calls read-only tools only, unless it was created with `allowWrite: true`: `callTool()` refuses a tool that
  changes something, or that tron does not list, with a `TronError` before anything is sent;
- refuses a URL that is not `https` (except `localhost`, `127.0.0.1`, `[::1]`) or carries credentials, a token with a
  line break, redirects, answers that are not JSON-RPC, and answers to another request id.

| `TronError` | `status` | `code` |
|---|---|---|
| tron could not be reached (network, timeout) | `undefined` | `undefined` |
| 401: the token is missing, unknown, expired or revoked | 401 | `undefined` |
| 403: the user may not use tron, or the origin is foreign | 403 | `undefined` |
| another HTTP status (404: the transport is off) | the status | `undefined` |
| a JSON-RPC error (unknown tool, invalid params) | 200 | the JSON-RPC code |
| an answer that is not JSON, not JSON-RPC, for another id, or without a result | the status | `undefined` |
| a protocol version this client does not speak | `undefined` | `undefined` |
| a write tool (or one tron does not list) called without `allowWrite: true` | `undefined` | `undefined` |
