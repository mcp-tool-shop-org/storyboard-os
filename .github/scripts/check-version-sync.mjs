#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Verify MCP Registry manifest (`packages/storyboard-mcp/server.json`) stays in
 * strict lockstep with `packages/storyboard-mcp/package.json`:
 *   1. `server.json` root `version` === `package.json` `version`
 *   2. Every `packages[].version` === `package.json` `version`
 *   3. `server.json` `name` === `package.json` `mcpName`
 *   4. `server.json` `description.length` <= 100 (Official MCP Registry cap)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const mcpDir = join(root, 'packages', 'storyboard-mcp');

const pkg = JSON.parse(readFileSync(join(mcpDir, 'package.json'), 'utf8'));
const serverJson = JSON.parse(readFileSync(join(mcpDir, 'server.json'), 'utf8'));

const failures = [];

if (serverJson.version !== pkg.version) {
  failures.push(`server.json version (${serverJson.version}) !== package.json version (${pkg.version})`);
}
if (serverJson.name !== pkg.mcpName) {
  failures.push(`server.json name (${serverJson.name}) !== package.json mcpName (${pkg.mcpName})`);
}
if (typeof serverJson.description !== 'string' || serverJson.description.length === 0 || serverJson.description.length > 100) {
  failures.push(`server.json description length (${String(serverJson.description ?? '').length}) must be 1..100 chars`);
}
if (!Array.isArray(serverJson.packages) || serverJson.packages.length === 0) {
  failures.push('server.json packages[] must contain at least one package entry');
} else {
  serverJson.packages.forEach((p, idx) => {
    if (p.version !== pkg.version) {
      failures.push(`server.json packages[${idx}].version (${p.version}) !== package.json version (${pkg.version})`);
    }
    if (p.identifier !== pkg.name) {
      failures.push(`server.json packages[${idx}].identifier (${p.identifier}) !== package.json name (${pkg.name})`);
    }
  });
}

if (failures.length > 0) {
  console.error('ERROR: check-version-sync failed:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(
  `ok    check-version-sync: server.json (${serverJson.name}@${serverJson.version}, ${serverJson.description.length}/100 chars) matches package.json.`,
);
