#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Verify that every publishable (non-private) package under `packages/*`:
 *   1. Declares `export const VERSION = '<pkg.version>';` in `src/version.ts`
 *   2. Exports `VERSION === pkg.version` from its built ESM entrypoint (`dist/index.js`) when built
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const packagesDir = join(root, 'packages');

const failures = [];
let checked = 0;

for (const entry of readdirSync(packagesDir).sort()) {
  const pkgDir = join(packagesDir, entry);
  const pkgJsonPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgJsonPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  if (pkg.private) continue;

  checked++;
  const expected = pkg.version;
  const versionTsPath = join(pkgDir, 'src', 'version.ts');
  if (!existsSync(versionTsPath)) {
    failures.push(`${pkg.name}: missing src/version.ts`);
    continue;
  }
  const srcText = readFileSync(versionTsPath, 'utf8');
  const match = srcText.match(/export\s+const\s+VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (!match || match[1] !== expected) {
    failures.push(
      `${pkg.name}: src/version.ts VERSION="${match ? match[1] : '(missing)'}" !== package.json "${expected}"`,
    );
  }

  const distEntry = join(pkgDir, 'dist', 'index.js');
  if (existsSync(distEntry)) {
    const distUrl = pathToFileURL(distEntry).href;
    const actual = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'const mod = await import(process.argv[1]); process.stdout.write(String(mod.VERSION ?? ""));',
        distUrl,
      ],
      { encoding: 'utf8' },
    );
    if (actual !== expected) {
      failures.push(
        `${pkg.name}: dist/index.js VERSION="${actual}" !== package.json "${expected}"`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error('ERROR: check-versions failed:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`ok    check-versions: ${checked}/${checked} publishable packages export matching runtime VERSION.`);
