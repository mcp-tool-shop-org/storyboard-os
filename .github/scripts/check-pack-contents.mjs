#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Packed-tarball contents proof for all published @storyboard-os/* packages.
 *
 * npm/pnpm silently drop `files` entries that are missing on disk, so a
 * files field is not proof the tarball carries README, LICENSE, dist outputs,
 * or declared `bin` CLI entrypoints.
 *
 * After build:packages: fail if any required path (including every declared
 * `package.json#bin` target and its Node shebang) is missing on disk, then
 * run `pnpm pack --dry-run` and require those same paths in the printed listing.
 *
 * Pass `--self-test` to verify negative bin-check behavior in memory.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const PACKAGES = [
  'packages/storyboard-core',
  'packages/storyboard-routing',
  'packages/storyboard-storage',
  'packages/storyboard-canvas',
  'packages/rpg-storyboard-domain',
  'packages/marketing-storyboard-domain',
  'packages/cinematic-storyboard-domain',
  'packages/screenplay-storyboard-domain',
  'packages/storyboard-sidecar',
  'packages/storyboard-mcp',
];

const BASE_REQUIRED = [
  'README.md',
  'LICENSE',
  'dist/index.js',
  'dist/index.cjs',
  'dist/index.d.ts',
];

const PACK_TIMEOUT_MS = 60_000;

export function normalizePackPath(raw) {
  if (typeof raw !== 'string') return null;
  const path = raw
    .replace(/\r$/, '')
    .replace(/\\/g, '/')
    .replace(/^npm notice\s+/i, '')
    .replace(/^\d+(?:\.\d+)?[kKmMgGtT]?[iI]?[bB]\s+/, '')
    .replace(/^\.\//, '')
    .replace(/^package\//, '')
    .trim();
  if (!path || path === '.') return null;
  return path;
}

/** Extract normalized relative paths declared under `package.json#bin`. */
export function extractBinPaths(pkg) {
  if (!pkg || !pkg.bin) return [];
  const rawTargets =
    typeof pkg.bin === 'string'
      ? [pkg.bin]
      : typeof pkg.bin === 'object'
        ? Object.values(pkg.bin)
        : [];
  const unique = new Set();
  for (const target of rawTargets) {
    const normalized = normalizePackPath(target);
    if (normalized) unique.add(normalized);
  }
  return [...unique];
}

export function requiredPathsForPackage(pkg) {
  const all = new Set(BASE_REQUIRED);
  for (const binPath of extractBinPaths(pkg)) {
    all.add(binPath);
  }
  return [...all];
}

/** Paths between "Tarball Contents" and "Tarball Details" in pack --dry-run output. */
export function packedPathsFromListing(listing) {
  const paths = new Set();
  let inContents = false;
  for (const raw of String(listing).split(/\r?\n/)) {
    const stripped = raw.replace(/^npm notice\s+/i, '').trim();
    if (/^Tarball Contents\b/i.test(stripped)) {
      inContents = true;
      continue;
    }
    if (/^Tarball Details\b/i.test(stripped)) {
      inContents = false;
      continue;
    }
    if (!inContents) continue;
    const path = normalizePackPath(stripped);
    if (path && !path.includes(' ')) paths.add(path);
  }
  return paths;
}

export function inTarball(fileSet, path) {
  return fileSet.has(path) || fileSet.has(`package/${path}`);
}

export function verifyPackageContents({ pkg, fileExists, readText, listing }) {
  const required = requiredPathsForPackage(pkg);
  const binPaths = extractBinPaths(pkg);
  const missing = [];

  for (const f of required) {
    if (!fileExists(f)) {
      missing.push(`${f} (on disk)`);
    }
  }

  for (const binPath of binPaths) {
    if (fileExists(binPath)) {
      const content = readText(binPath);
      if (!content.startsWith('#!/usr/bin/env node')) {
        missing.push(`${binPath} (missing #!/usr/bin/env node shebang)`);
      }
    }
  }

  const fileSet = packedPathsFromListing(listing);
  if (fileSet.size === 0) {
    missing.push('could not parse Tarball Contents from pnpm pack --dry-run');
    return { required, binPaths, missing, fileSet };
  }

  for (const f of required) {
    if (!inTarball(fileSet, f)) {
      missing.push(`${f} (tarball)`);
    }
  }

  return { required, binPaths, missing, fileSet };
}

function runPackDryRun(dir) {
  const result = spawnSync('pnpm pack --dry-run', {
    cwd: dir,
    encoding: 'utf8',
    timeout: PACK_TIMEOUT_MS,
    shell: true,
  });
  const listing = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  if (result.error) {
    const timedOut = result.error.code === 'ETIMEDOUT';
    throw new Error(
      timedOut
        ? `pnpm pack --dry-run timed out after ${PACK_TIMEOUT_MS}ms`
        : `pnpm pack --dry-run failed: ${result.error.message}`,
    );
  }
  if (result.status !== 0) {
    throw new Error(
      listing.trim() || `pnpm pack --dry-run exited ${result.status}`,
    );
  }
  return listing;
}

function runSelfTest() {
  const pkg = { name: '@storyboard-os/sidecar', bin: { 'storyboard-os': './dist/cli.js' } };
  const listingWithoutCli = [
    'Tarball Contents',
    '1.0kB README.md',
    '1.0kB LICENSE',
    '2.0kB dist/index.js',
    '2.0kB dist/index.cjs',
    '1.0kB dist/index.d.ts',
    'Tarball Details',
  ].join('\n');

  const missingBoth = verifyPackageContents({
    pkg,
    fileExists: (f) => f !== 'dist/cli.js',
    readText: () => '',
    listing: listingWithoutCli,
  });
  if (
    !missingBoth.missing.includes('dist/cli.js (on disk)') ||
    !missingBoth.missing.includes('dist/cli.js (tarball)')
  ) {
    console.error('check-pack-contents --self-test FAILED (missing cli):', missingBoth.missing);
    process.exit(1);
  }

  const listingWithCli = [
    'Tarball Contents',
    '1.0kB README.md',
    '1.0kB LICENSE',
    '2.0kB dist/index.js',
    '2.0kB dist/index.cjs',
    '1.0kB dist/index.d.ts',
    '1.5kB dist/cli.js',
    'Tarball Details',
  ].join('\n');

  const badShebang = verifyPackageContents({
    pkg,
    fileExists: () => true,
    readText: () => 'console.log("no shebang");',
    listing: listingWithCli,
  });
  if (!badShebang.missing.some((m) => m.includes('shebang'))) {
    console.error('check-pack-contents --self-test FAILED (shebang):', badShebang.missing);
    process.exit(1);
  }

  const good = verifyPackageContents({
    pkg,
    fileExists: () => true,
    readText: () => '#!/usr/bin/env node\nconsole.log("ok");',
    listing: listingWithCli,
  });
  if (good.missing.length > 0) {
    console.error('check-pack-contents --self-test FAILED (good fixture):', good.missing);
    process.exit(1);
  }

  console.log('ok    check-pack-contents --self-test: 3/3 bin & tarball assertions passed.');
  process.exit(0);
}

if (process.argv.includes('--self-test')) {
  runSelfTest();
}

const failures = [];
let binPackagesChecked = 0;

for (const rel of PACKAGES) {
  const dir = join(root, rel);
  const pkgJsonPath = join(dir, 'package.json');
  if (!existsSync(pkgJsonPath)) {
    failures.push({ name: rel, missing: [`package.json not found at ${rel}`] });
    console.log(`FAIL  ${rel} — package.json not found`);
    continue;
  }

  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  const name = pkg.name ?? rel;

  let listing;
  try {
    listing = runPackDryRun(dir);
  } catch (err) {
    const msg = String(err.message ?? err).split('\n')[0];
    failures.push({ name, missing: [msg] });
    console.log(`FAIL  ${name} — ${msg}`);
    continue;
  }

  const res = verifyPackageContents({
    pkg,
    fileExists: (f) => existsSync(join(dir, f)),
    readText: (f) => readFileSync(join(dir, f), 'utf8'),
    listing,
  });

  if (res.binPaths.length > 0) binPackagesChecked += 1;

  if (res.missing.length > 0) {
    failures.push({ name, missing: res.missing });
    console.log(`FAIL  ${name} — ${res.missing.join(', ')}`);
    if (res.fileSet.size === 0 || res.missing.some((m) => m.includes('(tarball)'))) {
      console.log(listing.trim());
    }
    continue;
  }

  console.log(`ok    ${name} — ${res.required.join(', ')} on disk and in tarball`);
}

if (binPackagesChecked < 2) {
  failures.push({
    name: 'bin-check',
    missing: [`expected >=2 packages with bin targets, checked ${binPackagesChecked}`],
  });
}

if (failures.length > 0) {
  console.error(
    `\n${failures.length} package(s) failed packed-tarball contents proof:`,
  );
  for (const f of failures) {
    console.error(`  - ${f.name}: ${f.missing.join(', ')}`);
  }
  console.error(
    '\nHint: npm/pnpm silently drop `files` entries that do not exist on disk.\n' +
      'Run `pnpm run build:packages` first; each published @storyboard-os/*\n' +
      'package dir must contain README.md, LICENSE, dist/index.js,\n' +
      'dist/index.cjs, dist/index.d.ts, and any declared `bin` targets (with\n' +
      '#!/usr/bin/env node shebang), and `pnpm pack --dry-run` must list them.',
  );
  process.exit(1);
}

console.log(
  `\nALL ${PACKAGES.length} @storyboard-os/* packages (${binPackagesChecked} with CLI/MCP bin targets) verified on disk and in packed tarballs.`,
);
