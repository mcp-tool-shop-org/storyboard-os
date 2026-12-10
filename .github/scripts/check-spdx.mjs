#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Verify (or with --write, prepend) SPDX license and copyright headers on all
 * tracked source files (.ts, .tsx, .astro) under packages/, apps/, and site/src/.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const writeMode = process.argv.includes('--write');

const SCAN_ROOTS = ['packages', 'apps', 'site/src'];
const EXTS = new Set(['.ts', '.tsx', '.astro']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.astro', 'coverage', '.git']);

const SPDX_LINE = '// SPDX-License-Identifier: MIT';
const COPY_LINE = '// Copyright (c) 2026 mcp-tool-shop';

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, out);
    } else if (EXTS.has(extname(entry))) {
      out.push(full);
    }
  }
  return out;
}

const files = [];
for (const sub of SCAN_ROOTS) {
  walk(join(root, sub), files);
}

const missing = [];
let fixed = 0;

for (const file of files) {
  const raw = readFileSync(file, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const head = raw.split(/\r?\n/).slice(0, 6).join('\n');
  const hasSpdx = head.includes('SPDX-License-Identifier: MIT');
  const hasCopy = head.includes('Copyright (c)');

  if (hasSpdx && hasCopy) continue;

  if (!writeMode) {
    missing.push(relative(root, file).replace(/\\/g, '/'));
    continue;
  }

  let updated;
  if (extname(file) === '.astro') {
    if (raw.startsWith('---')) {
      const firstBreak = raw.indexOf('\n');
      const firstLine = firstBreak === -1 ? raw : raw.slice(0, firstBreak);
      const rest = firstBreak === -1 ? '' : raw.slice(firstBreak + 1);
      updated = `${firstLine}\n${SPDX_LINE}${eol}${COPY_LINE}${eol}${rest}`;
    } else {
      updated = `---${eol}${SPDX_LINE}${eol}${COPY_LINE}${eol}---${eol}${raw}`;
    }
  } else {
    updated = `${SPDX_LINE}${eol}${COPY_LINE}${eol}${eol}${raw}`;
  }
  writeFileSync(file, updated, 'utf8');
  fixed++;
}

if (writeMode) {
  console.log(`check-spdx: stamped ${fixed} file(s) (${files.length} total scanned).`);
  process.exit(0);
}

if (missing.length > 0) {
  console.error(`ERROR: ${missing.length} source file(s) missing SPDX/copyright header:`);
  for (const m of missing.slice(0, 20)) console.error(`  - ${m}`);
  if (missing.length > 20) console.error(`  ... and ${missing.length - 20} more`);
  console.error('Run: node .github/scripts/check-spdx.mjs --write');
  process.exit(1);
}

console.log(`ok    check-spdx: ${files.length}/${files.length} source files carry SPDX + copyright headers.`);
