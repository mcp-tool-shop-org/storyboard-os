#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { redactSecrets, toCliError } from '@storyboard-os/sidecar';
import { createStoryboardMcpServer } from './server';
import { VERSION } from './version';

export const DEFAULT_HARD_EXIT_TIMEOUT_MS = 4000;

export interface ParsedMcpCliArgs {
  readonly workspaceDir: string;
  readonly allowWrite: boolean;
  readonly allowOverwrite: boolean;
  readonly showVersion: boolean;
  readonly showHelp: boolean;
}

export type ParseMcpCliResult =
  | { readonly ok: true; readonly args: ParsedMcpCliArgs }
  | { readonly ok: false; readonly exitCode: 2; readonly message: string; readonly hint: string };

export interface StdioInputLike {
  once(event: 'end' | 'close', listener: () => void): unknown;
  off(event: 'end' | 'close', listener: () => void): unknown;
  readonly readableEnded?: boolean;
  readonly destroyed?: boolean;
}

export interface SignalSourceLike {
  once(event: 'SIGINT' | 'SIGTERM', listener: () => void): unknown;
  off(event: 'SIGINT' | 'SIGTERM', listener: () => void): unknown;
}

export interface StdioLifecycleTarget {
  readonly server: { close(): Promise<void> };
  readonly transport: { onclose?: (() => void) | undefined };
  readonly stdin?: StdioInputLike;
  readonly signalSource?: SignalSourceLike;
  readonly exit?: (code: number) => void;
  readonly hardExitTimeoutMs?: number;
}

export interface StdioLifecycleHandle {
  readonly shutdown: () => Promise<void>;
  readonly detach: () => void;
  readonly isClosing: () => boolean;
}

export function formatMcpCliHelp(): string {
  return (
    `storyboard-os-mcp v${VERSION} — Stdio-only MCP v2 server for Storyboard OS\n\n` +
    `Options:\n` +
    `  --workspace <dir>    Confine all file operations inside <dir> (default: cwd)\n` +
    `  --allow-write        Permit tools to write files inside --workspace (read-only by default)\n` +
    `  --allow-overwrite    Permit overwriting existing files when --allow-write is set\n` +
    `  --version, -v, -V    Print version and exit 0\n` +
    `  --help, -h           Print help and exit 0\n`
  );
}

function normalizeMcpArgv(argv: readonly string[]): string[] {
  const normalized: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--') {
      normalized.push(...argv.slice(i));
      break;
    }
    if (token === '--workspace') {
      normalized.push(token);
      if (i + 1 < argv.length) {
        normalized.push(argv[i + 1]);
        i++;
      }
      continue;
    }
    if (token === '-V') {
      normalized.push('--version');
      continue;
    }
    normalized.push(token);
  }
  return normalized;
}

/**
 * Strictly parse CLI arguments for `storyboard-os-mcp` without throwing.
 * Rejects unknown flags, missing option values, blank `--workspace`, and
 * unexpected positional arguments with exit code `2`.
 */
export function parseMcpCliArgs(
  argv: readonly string[],
  cwd: string = process.cwd(),
): ParseMcpCliResult {
  try {
    const { values } = parseArgs({
      args: normalizeMcpArgv(argv),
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

    if (values.workspace !== undefined && values.workspace.trim().length === 0) {
      return {
        ok: false,
        exitCode: 2,
        message: "Option '--workspace' requires a non-empty directory path.",
        hint: 'Run `storyboard-os-mcp --help` for valid options.',
      };
    }

    return {
      ok: true,
      args: {
        workspaceDir: values.workspace ?? cwd,
        allowWrite: Boolean(values['allow-write']),
        allowOverwrite: Boolean(values['allow-overwrite']),
        showVersion: Boolean(values.version),
        showHelp: Boolean(values.help),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      exitCode: 2,
      message,
      hint: 'Run `storyboard-os-mcp --help` for valid options.',
    };
  }
}

/**
 * Wire idempotent teardown across `transport.onclose`, `stdin` `end`/`close`,
 * `SIGINT`, and `SIGTERM` with a re-entrancy guard and an `.unref()` hard-exit
 * backstop timer so stdio MCP clients never leave zombie server processes.
 */
export function attachStdioLifecycle(target: StdioLifecycleTarget): StdioLifecycleHandle {
  const {
    server,
    transport,
    stdin = process.stdin,
    signalSource = process,
    exit = (code: number) => process.exit(code),
    hardExitTimeoutMs = DEFAULT_HARD_EXIT_TIMEOUT_MS,
  } = target;

  let closing = false;
  let detached = false;
  let shutdownPromise: Promise<void> | undefined;

  const prevOnClose = transport.onclose;

  const onShutdownEvent = () => {
    void shutdown();
  };

  const detach = () => {
    if (detached) return;
    detached = true;
    stdin.off('end', onShutdownEvent);
    stdin.off('close', onShutdownEvent);
    signalSource.off('SIGINT', onShutdownEvent);
    signalSource.off('SIGTERM', onShutdownEvent);
    if (transport.onclose === wrappedOnClose) {
      transport.onclose = prevOnClose;
    }
  };

  const shutdown = (): Promise<void> => {
    if (closing) {
      return shutdownPromise ?? Promise.resolve();
    }
    closing = true;
    detach();

    const hardExitTimer = setTimeout(() => {
      exit(0);
    }, hardExitTimeoutMs);
    if (typeof hardExitTimer.unref === 'function') {
      hardExitTimer.unref();
    }

    shutdownPromise = (async () => {
      try {
        await server.close();
      } catch {
        // Ignore teardown errors during EOF/signal shutdown so exit stays clean.
      } finally {
        clearTimeout(hardExitTimer);
      }
    })();

    return shutdownPromise;
  };

  const wrappedOnClose = () => {
    prevOnClose?.();
    void shutdown();
  };

  transport.onclose = wrappedOnClose;
  stdin.once('end', onShutdownEvent);
  stdin.once('close', onShutdownEvent);
  signalSource.once('SIGINT', onShutdownEvent);
  signalSource.once('SIGTERM', onShutdownEvent);

  if (stdin.readableEnded || stdin.destroyed) {
    queueMicrotask(() => {
      void shutdown();
    });
  }

  return {
    shutdown,
    detach,
    isClosing: () => closing,
  };
}

function isDirectExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    const selfPath = realpathSync(fileURLToPath(import.meta.url));
    const argvPath = realpathSync(resolve(entry));
    return process.platform === 'win32'
      ? selfPath.toLowerCase() === argvPath.toLowerCase()
      : selfPath === argvPath;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const parsed = parseMcpCliArgs(process.argv.slice(2), process.cwd());
  if (!parsed.ok) {
    process.stderr.write(`Error [CLI_INVALID_OPTION]: ${parsed.message}\nHint: ${parsed.hint}\n`);
    process.exit(parsed.exitCode);
  }

  if (parsed.args.showVersion) {
    process.stdout.write(`${VERSION}\n`);
    process.exit(0);
  }

  if (parsed.args.showHelp) {
    process.stdout.write(formatMcpCliHelp());
    process.exit(0);
  }

  try {
    const server = createStoryboardMcpServer({
      workspaceDir: parsed.args.workspaceDir,
      allowWrite: parsed.args.allowWrite,
      allowOverwrite: parsed.args.allowOverwrite,
    });

    const transport = new StdioServerTransport();
    await server.connect(transport);
    attachStdioLifecycle({ server, transport });
  } catch (err) {
    const cliErr = toCliError(err);
    process.stderr.write(
      `Error [${cliErr.code}]: ${redactSecrets(cliErr.message)}\nHint: ${redactSecrets(cliErr.hint)}\n`,
    );
    process.exit(cliErr.exitCode);
  }
}

if (isDirectExecution()) {
  void main();
}
