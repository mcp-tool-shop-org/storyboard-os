#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createStoryboardMcpServer } from './server';
import { VERSION } from './version';

const { values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: false,
  strict: true,
  options: {
    workspace: { type: 'string' },
    'allow-write': { type: 'boolean', default: false },
    'allow-overwrite': { type: 'boolean', default: false },
    version: { type: 'boolean', short: 'v', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.version) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

if (values.help) {
  process.stdout.write(
    `storyboard-os-mcp v${VERSION} — Stdio-only MCP v2 server for Storyboard OS\n\n` +
      `Options:\n` +
      `  --workspace <dir>    Confine all file operations inside <dir> (default: cwd)\n` +
      `  --allow-write        Permit tools to write files inside --workspace (read-only by default)\n` +
      `  --allow-overwrite    Permit overwriting existing files when --allow-write is set\n` +
      `  --version, -v        Print version and exit 0\n` +
      `  --help, -h           Print help and exit 0\n`,
  );
  process.exit(0);
}

const server = createStoryboardMcpServer({
  workspaceDir: values.workspace ?? process.cwd(),
  allowWrite: Boolean(values['allow-write']),
  allowOverwrite: Boolean(values['allow-overwrite']),
});

const transport = new StdioServerTransport();
await server.connect(transport);
