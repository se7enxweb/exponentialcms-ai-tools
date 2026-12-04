# 09: The command `exponential-tron-types`

**Shows:** the `exponential-tron-types` command (the package's `bin`), its arguments, environment and errors.

```bash
npm run build && npm run examples -- 09
```

```bash
npx exponential-tron-types --url https://www.example.com/tron/mcp --token-file ~/.config/tron/agent.token > src/tron-tools.ts
TRON_URL=https://www.example.com/tron/mcp TRON_TOKEN="$(cat ~/.config/tron/agent.token)" npx exponential-tron-types > src/tron-tools.ts
```

| Argument / variable | |
|---|---|
| `--url <end point>` or `TRON_URL` | tron's HTTP end point (`https`, or `http` on localhost) |
| `--token-file <file>` | a file holding the token (trimmed) |
| `TRON_TOKEN` | the token, when no `--token-file` is given |
| `--token` | refused: a token on the command line is visible to every user of the machine in the process list |
| `--help`, `-h` | the usage line |

The module goes to standard output; errors go to standard error with exit status 1. The example starts a tron mock
on `127.0.0.1` and runs the command against it.
