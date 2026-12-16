// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-sidecar / sandbox.ts ─────────────────────────────────────────
//
// WorkspaceSandbox: strict local filesystem confinement using `fs.realpathSync`.
// Blocks:
//   - NUL bytes & empty paths
//   - Path traversal (`../`) and symlink escapes outside workspace root
//   - Sensitive/build directories: `.git/`, `node_modules/`, `.env`, `.env.*`
//   - Payloads exceeding 10 MiB (`MAX_PAYLOAD_BYTES`)
//   - Implicit writes (requires `allowWrite: true`) and implicit overwrites
//     (requires `allowOverwrite: true`)
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { EXIT_CODES, StoryboardCliError } from './errors';

export const MAX_PAYLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

export interface SandboxWriteOptions {
  readonly allowWrite: boolean;
  readonly allowOverwrite?: boolean;
}

function normalizeForPrefixCheck(p: string): string {
  // Case-insensitive comparison on Windows NTFS/FAT, exact on POSIX
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

function isInsideRoot(rootReal: string, candidateReal: string): boolean {
  const r = normalizeForPrefixCheck(rootReal);
  const c = normalizeForPrefixCheck(candidateReal);
  if (c === r) return true;
  const prefix = r.endsWith(sep) ? r : `${r}${sep}`;
  return c.startsWith(prefix);
}

function checkForbiddenSegments(relPath: string): void {
  const parts = relPath.split(/[\\/]+/).filter(Boolean);
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === '.git' || lower === 'node_modules' || lower === '.env' || lower.startsWith('.env.')) {
      throw new StoryboardCliError({
        code: 'SANDBOX_FORBIDDEN_PATH',
        message: `Access to protected path segment "${part}" is blocked by WorkspaceSandbox.`,
        hint: 'Store storyboard project packs and handoffs outside .git, node_modules, and .env files.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }
  }
}

function assertCleanRawPath(targetPath: string): void {
  if (typeof targetPath !== 'string' || targetPath.trim().length === 0) {
    throw new StoryboardCliError({
      code: 'SANDBOX_INVALID_PATH',
      message: 'File path must be a non-empty string.',
      hint: 'Pass a relative or in-workspace file path.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
  if (targetPath.includes('\0')) {
    throw new StoryboardCliError({
      code: 'SANDBOX_INVALID_PATH',
      message: 'File path contains an illegal NUL byte.',
      hint: 'Pass a clean UTF-8 file path without control characters.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
}

/** Find the deepest existing ancestor directory and verify its realpath stays inside rootReal. */
function assertAncestorsConfined(rootReal: string, candidateAbs: string): void {
  let cursor = candidateAbs;
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  if (!existsSync(cursor)) {
    throw new StoryboardCliError({
      code: 'SANDBOX_PATH_OUTSIDE_WORKSPACE',
      message: `Path "${candidateAbs}" cannot be resolved inside workspace.`,
      hint: 'Ensure the target path resides within the configured --workspace root.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
  const ancestorReal = realpathSync(cursor);
  if (!isInsideRoot(rootReal, ancestorReal)) {
    throw new StoryboardCliError({
      code: 'SANDBOX_SYMLINK_ESCAPE',
      message: `Resolved path "${ancestorReal}" escapes the workspace root.`,
      hint: 'Symlinks and parent traversals pointing outside --workspace are forbidden.',
      exitCode: EXIT_CODES.USAGE_OR_POLICY,
    });
  }
}

export class WorkspaceSandbox {
  readonly rootReal: string;

  constructor(rootDir: string) {
    assertCleanRawPath(rootDir);
    const abs = resolve(rootDir);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) {
      throw new StoryboardCliError({
        code: 'SANDBOX_INVALID_ROOT',
        message: `Workspace root "${rootDir}" does not exist or is not a directory.`,
        hint: 'Pass an existing directory to --workspace.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }
    this.rootReal = realpathSync(abs);
  }

  /** Resolve a readable file inside the workspace, checking realpath, forbidden dirs, and 10 MiB cap. */
  resolveReadPath(targetPath: string): string {
    assertCleanRawPath(targetPath);
    const candidateAbs = isAbsolute(targetPath)
      ? resolve(targetPath)
      : resolve(this.rootReal, targetPath);

    if (!isInsideRoot(this.rootReal, candidateAbs)) {
      throw new StoryboardCliError({
        code: 'SANDBOX_PATH_OUTSIDE_WORKSPACE',
        message: `Path "${targetPath}" resolves outside the workspace root.`,
        hint: 'All paths must stay inside the --workspace directory.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const relLexical = relative(this.rootReal, candidateAbs);
    checkForbiddenSegments(relLexical);

    if (!existsSync(candidateAbs)) {
      throw new StoryboardCliError({
        code: 'SANDBOX_FILE_NOT_FOUND',
        message: `File not found: "${targetPath}".`,
        hint: 'Verify the path exists inside the workspace.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const real = realpathSync(candidateAbs);
    if (!isInsideRoot(this.rootReal, real)) {
      throw new StoryboardCliError({
        code: 'SANDBOX_SYMLINK_ESCAPE',
        message: `Symlink target for "${targetPath}" escapes the workspace root.`,
        hint: 'Symlinks pointing outside --workspace are forbidden.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const relReal = relative(this.rootReal, real);
    checkForbiddenSegments(relReal);

    const st = statSync(real);
    if (!st.isFile()) {
      throw new StoryboardCliError({
        code: 'SANDBOX_NOT_A_FILE',
        message: `Path "${targetPath}" is not a regular file.`,
        hint: 'Pass a file path rather than a directory.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }
    if (st.size > MAX_PAYLOAD_BYTES) {
      throw new StoryboardCliError({
        code: 'SANDBOX_PAYLOAD_TOO_LARGE',
        message: `File "${targetPath}" (${st.size} bytes) exceeds the ${MAX_PAYLOAD_BYTES}-byte (10 MiB) limit.`,
        hint: 'Split oversized boards into multiple sequences or scenes before processing.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    return real;
  }

  readTextFile(targetPath: string): string {
    const resolved = this.resolveReadPath(targetPath);
    return readFileSync(resolved, 'utf8');
  }

  readJsonFile(targetPath: string): unknown {
    const raw = this.readTextFile(targetPath);
    try {
      return JSON.parse(raw);
    } catch (err) {
      throw new StoryboardCliError({
        code: 'CLI_INVALID_JSON',
        message: `File "${targetPath}" is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
        hint: 'Fix the JSON syntax before re-running.',
        exitCode: EXIT_CODES.VALIDATION_ERROR,
        cause: err,
      });
    }
  }

  /** Resolve and guard a write destination inside the workspace. */
  resolveWritePath(targetPath: string, opts: SandboxWriteOptions): string {
    if (!opts.allowWrite) {
      throw new StoryboardCliError({
        code: 'CLI_WRITE_DISABLED',
        message: `Refusing to write "${targetPath}" in read-only mode.`,
        hint: 'Pass --allow-write explicitly to permit writing files inside the workspace.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    assertCleanRawPath(targetPath);
    const candidateAbs = isAbsolute(targetPath)
      ? resolve(targetPath)
      : resolve(this.rootReal, targetPath);

    if (!isInsideRoot(this.rootReal, candidateAbs)) {
      throw new StoryboardCliError({
        code: 'SANDBOX_PATH_OUTSIDE_WORKSPACE',
        message: `Write path "${targetPath}" resolves outside the workspace root.`,
        hint: 'Write destinations must stay inside --workspace.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const relLexical = relative(this.rootReal, candidateAbs);
    checkForbiddenSegments(relLexical);
    assertAncestorsConfined(this.rootReal, candidateAbs);

    // Reject symlinks even when dangling
    let targetExists = false;
    try {
      const lst = lstatSync(candidateAbs);
      targetExists = true;
      if (lst.isSymbolicLink()) {
        throw new StoryboardCliError({
          code: 'SANDBOX_SYMLINK_ESCAPE',
          message: `Refusing to write through symbolic link "${targetPath}".`,
          hint: 'Write to a regular file path inside --workspace instead of a symlink.',
          exitCode: EXIT_CODES.USAGE_OR_POLICY,
        });
      }
    } catch (err) {
      if (err instanceof StoryboardCliError) throw err;
    }

    if (targetExists && !opts.allowOverwrite) {
      throw new StoryboardCliError({
        code: 'CLI_OVERWRITE_REFUSED',
        message: `File "${targetPath}" already exists.`,
        hint: 'Pass --allow-overwrite alongside --allow-write to replace an existing file.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    return candidateAbs;
  }

  writeTextFile(targetPath: string, content: string, opts: SandboxWriteOptions): string {
    const byteLen = Buffer.byteLength(content, 'utf8');
    if (byteLen > MAX_PAYLOAD_BYTES) {
      throw new StoryboardCliError({
        code: 'SANDBOX_PAYLOAD_TOO_LARGE',
        message: `Output payload (${byteLen} bytes) exceeds the ${MAX_PAYLOAD_BYTES}-byte (10 MiB) limit.`,
        hint: 'Reduce output size before writing.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const dest = this.resolveWritePath(targetPath, opts);
    const dir = dirname(dest);
    mkdirSync(dir, { recursive: true });
    // Re-verify parent directory realpath after creation
    const dirReal = realpathSync(dir);
    if (!isInsideRoot(this.rootReal, dirReal)) {
      throw new StoryboardCliError({
        code: 'SANDBOX_SYMLINK_ESCAPE',
        message: `Parent directory for "${targetPath}" escaped the workspace root.`,
        hint: 'Ensure all parent directories stay inside --workspace.',
        exitCode: EXIT_CODES.USAGE_OR_POLICY,
      });
    }

    const tmpFile = join(dirReal, `.sb-tmp-${randomBytes(6).toString('hex')}`);
    try {
      writeFileSync(tmpFile, content, 'utf8');
      renameSync(tmpFile, dest);
    } catch (err) {
      try {
        if (existsSync(tmpFile)) unlinkSync(tmpFile);
      } catch {
        // ignore cleanup failure
      }
      throw new StoryboardCliError({
        code: 'SANDBOX_WRITE_FAILED',
        message: `Failed to write "${targetPath}": ${err instanceof Error ? err.message : String(err)}`,
        hint: 'Check filesystem permissions inside --workspace.',
        exitCode: EXIT_CODES.RUNTIME_ERROR,
        cause: err,
      });
    }

    return dest;
  }
}
