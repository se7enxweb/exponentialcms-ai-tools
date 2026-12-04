#!/usr/bin/env node
import { main } from '../dist/esm/cli.js';

main(process.argv.slice(2), process.env).then(
  (out) => process.stdout.write(out),
  (error) => {
    process.stderr.write(`exponential-tron-types: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);
