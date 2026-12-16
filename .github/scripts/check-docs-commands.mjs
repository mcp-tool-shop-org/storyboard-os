#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Verify repository documentation references against live workspace manifests:
 *   1. DOCS_UNKNOWN_SCRIPT       — `pnpm run <script>` or `pnpm <script>` cites a missing root script
 *   2. DOCS_UNKNOWN_FILTER_SCRIPT — `pnpm --filter <pkg> <script>` cites a missing workspace or script
 *   3. DOCS_INSTALL_PRIVATE_PKG  — `npm install` / `pnpm add` cites a `"private": true` workspace package
 *   4. DOCS_SCHEMA_DRIFT         — docs/schemas/*.json, site/public/schemas/*.json, and package originals diverge
 *
 * Pass `--self-test` to run built-in negative fixture assertions in memory.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');

const PNPM_BUILTINS = new Set([
  'install', 'i', 'add', 'remove', 'rm', 'uninstall', 'update', 'up', 'outdated',
  'exec', 'dlx', 'create', 'audit', 'why', 'peers', 'publish', 'pack', 'view',
  'ls', 'list', 'run', 'env', 'store', 'setup', 'config', 'patch', 'licenses',
  'prune', 'rebuild', 'link', 'unlink', 'init', 'root', 'bin', 'doctor', 'help',
]);

const SCHEMA_TRIPLETS = [
  ['packages/storyboard-core/schema/storyboard.schema.json', 'docs/schemas/storyboard.schema.json', 'site/public/schemas/storyboard.schema.json'],
  ['packages/storyboard-core/schema/storyboard-patch.schema.json', 'docs/schemas/storyboard-patch.schema.json', 'site/public/schemas/storyboard-patch.schema.json'],
  ['packages/rpg-storyboard-domain/schema/quest-handoff.json', 'docs/schemas/quest-handoff.json', 'site/public/schemas/quest-handoff.json'],
  ['packages/rpg-storyboard-domain/schema/project-handoff.json', 'docs/schemas/project-handoff.json', 'site/public/schemas/project-handoff.json'],
  ['packages/marketing-storyboard-domain/schema/campaign-handoff.schema.json', 'docs/schemas/campaign-handoff.schema.json', 'site/public/schemas/campaign-handoff.schema.json'],
  ['packages/cinematic-storyboard-domain/schema/production-brief.json', 'docs/schemas/production-brief.json', 'site/public/schemas/production-brief.json'],
  ['packages/screenplay-storyboard-domain/schema/screenplay-handoff.json', 'docs/schemas/screenplay-handoff.json', 'site/public/schemas/screenplay-handoff.json'],
];

function loadWorkspaceManifests(repoRoot) {
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const rootScripts = new Set(Object.keys(rootPkg.scripts ?? {}));
  const workspaces = new Map();
  const privateNames = new Set();

  if (rootPkg.private && rootPkg.name) privateNames.add(rootPkg.name);

  for (const parent of ['packages', 'apps']) {
    const dir = join(repoRoot, parent);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      const pkgPath = join(dir, entry, 'package.json');
      if (!existsSync(pkgPath)) continue;
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      if (!pkg.name) continue;
      workspaces.set(pkg.name, {
        private: Boolean(pkg.private),
        scripts: new Set(Object.keys(pkg.scripts ?? {})),
      });
      if (pkg.private) privateNames.add(pkg.name);
    }
  }

  const sitePkgPath = join(repoRoot, 'site', 'package.json');
  if (existsSync(sitePkgPath)) {
    const pkg = JSON.parse(readFileSync(sitePkgPath, 'utf8'));
    if (pkg.name) {
      workspaces.set(pkg.name, {
        private: Boolean(pkg.private),
        scripts: new Set(Object.keys(pkg.scripts ?? {})),
      });
      if (pkg.private) privateNames.add(pkg.name);
    }
  }

  return { rootScripts, workspaces, privateNames };
}

function collectMarkdownFiles(repoRoot) {
  const files = [];
  for (const entry of readdirSync(repoRoot)) {
    if (entry.endsWith('.md')) {
      files.push(join(repoRoot, entry));
    }
  }
  const walkMd = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry === 'dist' || entry === '.astro') continue;
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walkMd(full);
      } else if (entry.endsWith('.md') || entry.endsWith('.mdx')) {
        // Historical phase closeout archives document point-in-time commands.
        if (entry.endsWith('-closeout.md')) continue;
        files.push(full);
      }
    }
  };
  walkMd(join(repoRoot, 'docs'));
  walkMd(join(repoRoot, 'site', 'src', 'content', 'docs'));
  return files;
}

export function scanMarkdownContent(content, fileLabel, manifests) {
  const issues = [];
  const { rootScripts, workspaces, privateNames } = manifests;
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    // Skip template placeholder lines like `<script>` or `<pkg>`
    // 1. Check `pnpm --filter <target> [run] <script>`
    for (const m of line.matchAll(/\bpnpm\s+--filter\s+["']?([^\s"'`]+)["']?\s+(?:run\s+)?([A-Za-z0-9:_-]+)/g)) {
      const target = m[1];
      const cmd = m[2];
      if (target.includes('<') || target.includes('*') || cmd.includes('<')) continue;
      if (PNPM_BUILTINS.has(cmd)) continue;
      const ws = workspaces.get(target);
      if (!ws) {
        issues.push({
          code: 'DOCS_UNKNOWN_FILTER_SCRIPT',
          file: fileLabel,
          line: lineNo,
          message: `Unknown workspace "${target}" in "pnpm --filter ${target} ${cmd}"`,
          hint: 'Use a valid workspace name from packages/*, apps/*, or site.',
          retryable: false,
        });
      } else if (!ws.scripts.has(cmd)) {
        issues.push({
          code: 'DOCS_UNKNOWN_FILTER_SCRIPT',
          file: fileLabel,
          line: lineNo,
          message: `Workspace "${target}" has no script "${cmd}"`,
          hint: `Available scripts on ${target}: ${[...ws.scripts].join(', ') || '(none)'}`,
          retryable: false,
        });
      }
    }

    // 2. Check `pnpm run <script>`
    for (const m of line.matchAll(/\bpnpm\s+run\s+([A-Za-z0-9:_-]+)/g)) {
      const script = m[1];
      if (script.includes('<') || script.startsWith('-')) continue;
      if (!rootScripts.has(script)) {
        issues.push({
          code: 'DOCS_UNKNOWN_SCRIPT',
          file: fileLabel,
          line: lineNo,
          message: `Root package.json has no script "${script}" (referenced via "pnpm run ${script}")`,
          hint: 'Update the doc command or add the script to root package.json.',
          retryable: false,
        });
      }
    }

    // 3. Check bare `pnpm <script>` (excluding flags, builtins, and placeholders)
    for (const m of line.matchAll(/\bpnpm\s+([A-Za-z][A-Za-z0-9:_-]*)/g)) {
      const token = m[1];
      if (PNPM_BUILTINS.has(token) || token.includes('<')) continue;
      // Ignore prose like "pnpm workspace", "pnpm monorepo", "pnpm lockfile", "pnpm audit"
      // Only enforce bare `pnpm <cmd>` inside backticks or shell-like lines
      const before = line.slice(0, m.index ?? 0);
      const inCode = (before.split('`').length % 2 === 0) || /^\s*(\$\s*)?pnpm\s/.test(line);
      if (!inCode) continue;
      if (!rootScripts.has(token)) {
        issues.push({
          code: 'DOCS_UNKNOWN_SCRIPT',
          file: fileLabel,
          line: lineNo,
          message: `Root package.json has no script "${token}" (referenced via "pnpm ${token}")`,
          hint: 'Update the doc command or add the script to root package.json.',
          retryable: false,
        });
      }
    }

    // 4. Reject `npm install <private>` / `npm i <private>` / `pnpm add <private>`
    for (const m of line.matchAll(/\b(?:npm\s+(?:install|i)|pnpm\s+add)\s+(?:-[A-Za-z-]+\s+)*(@?[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)?)/g)) {
      const pkgName = m[1];
      if (privateNames.has(pkgName)) {
        issues.push({
          code: 'DOCS_INSTALL_PRIVATE_PKG',
          file: fileLabel,
          line: lineNo,
          message: `Doc instructs installing private workspace package "${pkgName}"`,
          hint: 'Private workspaces are never published to npm; remove external install snippets.',
          retryable: false,
        });
      }
    }
  }

  return issues;
}

function checkSchemaParity(repoRoot) {
  const issues = [];
  const norm = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

  for (const [origRel, docsRel, siteRel] of SCHEMA_TRIPLETS) {
    const orig = join(repoRoot, origRel);
    const docs = join(repoRoot, docsRel);
    const site = join(repoRoot, siteRel);
    if (!existsSync(orig)) {
      issues.push({
        code: 'DOCS_SCHEMA_DRIFT',
        file: origRel,
        line: 1,
        message: `Canonical schema missing: ${origRel}`,
        hint: 'Restore canonical package schema or update SCHEMA_TRIPLETS.',
        retryable: false,
      });
      continue;
    }
    const origText = norm(orig);
    for (const copyRel of [docsRel, siteRel]) {
      const copyPath = join(repoRoot, copyRel);
      if (!existsSync(copyPath) || norm(copyPath) !== origText) {
        issues.push({
          code: 'DOCS_SCHEMA_DRIFT',
          file: copyRel,
          line: 1,
          message: `Published schema copy "${copyRel}" does not match canonical "${origRel}"`,
          hint: `Copy ${origRel} to ${copyRel} so docs and Pages stay byte-identical.`,
          retryable: false,
        });
      }
    }
  }
  return issues;
}

function runSelfTest() {
  const mockManifests = {
    rootScripts: new Set(['verify', 'test', 'build']),
    workspaces: new Map([
      ['@storyboard-os/core', { private: false, scripts: new Set(['build', 'test']) }],
      ['@storyboard-os/app-shell', { private: true, scripts: new Set(['test']) }],
    ]),
    privateNames: new Set(['storyboard-os', '@storyboard-os/app-shell']),
  };

  const badDoc = [
    '```bash',
    'pnpm run nonexistent-script',
    'pnpm --filter @storyboard-os/core bogus-task',
    'npm install @storyboard-os/app-shell',
    '```',
  ].join('\n');

  const found = scanMarkdownContent(badDoc, 'fixture.md', mockManifests);
  const codes = new Set(found.map((f) => f.code));
  const expected = ['DOCS_UNKNOWN_SCRIPT', 'DOCS_UNKNOWN_FILTER_SCRIPT', 'DOCS_INSTALL_PRIVATE_PKG'];
  const missing = expected.filter((c) => !codes.has(c));
  if (missing.length > 0) {
    console.error(`check-docs-commands self-test FAILED — missing codes: ${missing.join(', ')}`);
    process.exit(1);
  }
  const goodDoc = '```bash\npnpm run verify\npnpm --filter @storyboard-os/core test\nnpm install @storyboard-os/core\n```';
  const falsePos = scanMarkdownContent(goodDoc, 'good.md', mockManifests);
  if (falsePos.length > 0) {
    console.error(`check-docs-commands self-test FAILED — unexpected issues:`, falsePos);
    process.exit(1);
  }
  console.log('ok    check-docs-commands --self-test: 4/4 assertions passed.');
  process.exit(0);
}

if (process.argv.includes('--self-test')) {
  runSelfTest();
}

const manifests = loadWorkspaceManifests(root);
const mdFiles = collectMarkdownFiles(root);
const allIssues = [];

for (const file of mdFiles) {
  const rel = relative(root, file).replace(/\\/g, '/');
  allIssues.push(...scanMarkdownContent(readFileSync(file, 'utf8'), rel, manifests));
}
allIssues.push(...checkSchemaParity(root));

if (allIssues.length > 0) {
  console.error(JSON.stringify({ ok: false, count: allIssues.length, issues: allIssues }, null, 2));
  process.exit(1);
}

console.log(
  `ok    check-docs-commands: ${mdFiles.length} Markdown files + ${SCHEMA_TRIPLETS.length} schema triplets verified.`,
);
