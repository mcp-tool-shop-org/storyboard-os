// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { spawn, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport, ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/server';
import { attachStdioLifecycle, parseMcpCliArgs } from './cli';
import { VERSION, createStoryboardMcpServer } from './index';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI_DIST_PATH = join(HERE, '../dist/cli.js');
const README_PATH = join(HERE, '../README.md');

const READ_ONLY_TOOLS = new Set([
  'storyboard_inspect',
  'storyboard_inspect_subgraph',
  'storyboard_validate',
  'storyboard_signals',
  'storyboard_diff',
  'storyboard_list_templates',
]);

const WRITE_CAPABLE_TOOLS = new Set([
  'storyboard_handoff',
  'storyboard_compile',
  'storyboard_init_pack',
  'storyboard_propose_patch',
]);

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-mcp-hardening-'));
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(workDir, { recursive: true, force: true });
});

async function connectClientServer(options: { allowWrite?: boolean; allowOverwrite?: boolean } = {}) {
  const server = createStoryboardMcpServer({
    workspaceDir: workDir,
    allowWrite: options.allowWrite,
    allowOverwrite: options.allowOverwrite,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'hardening-client', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    server,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

describe('@storyboard-os/mcp CLI parsing, stdio lifecycle, annotations, and error hardening', () => {
  it('parses valid MCP CLI flags including -V/-v/--version and rejects invalid flags/positionals with exit code 2', () => {
    expect(parseMcpCliArgs(['--version'], workDir)).toEqual({
      ok: true,
      args: {
        workspaceDir: workDir,
        allowWrite: false,
        allowOverwrite: false,
        showVersion: true,
        showHelp: false,
      },
    });
    expect(parseMcpCliArgs(['-v'], workDir)).toMatchObject({ ok: true, args: { showVersion: true } });
    expect(parseMcpCliArgs(['-V'], workDir)).toMatchObject({ ok: true, args: { showVersion: true } });
    expect(parseMcpCliArgs(['--help'], workDir)).toMatchObject({ ok: true, args: { showHelp: true } });
    expect(parseMcpCliArgs(['-h'], workDir)).toMatchObject({ ok: true, args: { showHelp: true } });
    expect(
      parseMcpCliArgs(['--workspace', workDir, '--allow-write', '--allow-overwrite'], '/fallback'),
    ).toEqual({
      ok: true,
      args: {
        workspaceDir: workDir,
        allowWrite: true,
        allowOverwrite: true,
        showVersion: false,
        showHelp: false,
      },
    });

    const badFlag = parseMcpCliArgs(['--bogus-flag'], workDir);
    expect(badFlag).toMatchObject({ ok: false, exitCode: 2 });

    const missingWorkspaceVal = parseMcpCliArgs(['--workspace'], workDir);
    expect(missingWorkspaceVal).toMatchObject({ ok: false, exitCode: 2 });

    const blankWorkspace = parseMcpCliArgs(['--workspace', '   '], workDir);
    expect(blankWorkspace).toMatchObject({ ok: false, exitCode: 2 });

    const extraPositional = parseMcpCliArgs(['unexpected-positional'], workDir);
    expect(extraPositional).toMatchObject({ ok: false, exitCode: 2 });
  });

  it('spawns real dist/cli.js: rejects bad flags with exit 2 and clean stderr, supports -V, and exits 0 cleanly on stdio EOF', async () => {
    expect(existsSync(CLI_DIST_PATH)).toBe(true);

    // 1. Unknown flag -> exit 2, zero stdout, concise stderr with zero stack trace
    const badFlag = spawnSync(process.execPath, [CLI_DIST_PATH, '--not-a-valid-option'], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(badFlag.status).toBe(2);
    expect(badFlag.stdout).toBe('');
    expect(badFlag.stderr).toContain('CLI_INVALID_OPTION');
    expect(badFlag.stderr).not.toMatch(/^\s+at\s/m);

    // 2. Missing option value -> exit 2, zero stdout, zero stack trace
    const missingVal = spawnSync(process.execPath, [CLI_DIST_PATH, '--workspace'], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(missingVal.status).toBe(2);
    expect(missingVal.stdout).toBe('');
    expect(missingVal.stderr).toContain('CLI_INVALID_OPTION');
    expect(missingVal.stderr).not.toMatch(/^\s+at\s/m);

    // 3. Unexpected positional -> exit 2, zero stdout, zero stack trace
    const positional = spawnSync(process.execPath, [CLI_DIST_PATH, 'stray-arg'], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(positional.status).toBe(2);
    expect(positional.stdout).toBe('');
    expect(positional.stderr).toContain('CLI_INVALID_OPTION');
    expect(positional.stderr).not.toMatch(/^\s+at\s/m);

    // 4. -V prints VERSION and exits 0
    const verUpper = spawnSync(process.execPath, [CLI_DIST_PATH, '-V'], {
      cwd: workDir,
      encoding: 'utf8',
      timeout: 10_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    expect(verUpper.status).toBe(0);
    expect(verUpper.stdout.trim()).toBe(VERSION);
    expect(verUpper.stderr).toBe('');

    // 5. Real stdio EOF closes server cleanly with exit code 0
    const exitResult = await new Promise<{ code: number | null; stderr: string }>((resolve, reject) => {
      const child = spawn(process.execPath, [CLI_DIST_PATH, '--workspace', workDir], {
        cwd: workDir,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stderr = '';
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`dist/cli.js did not exit cleanly on stdio EOF. stderr=${stderr}`));
      }, 10_000);
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => {
        stderr += chunk;
      });
      child.on('error', err => {
        clearTimeout(timer);
        reject(err);
      });
      child.once('exit', code => {
        clearTimeout(timer);
        resolve({ code, stderr });
      });
      // End stdin immediately to simulate parent client closing pipe
      child.stdin.end();
    });
    expect(exitResult.code).toBe(0);
    expect(exitResult.stderr).toBe('');
  });

  it('attaches idempotent stdio lifecycle teardown across onclose, stdin end/close, SIGINT, SIGTERM, and 4000ms unref hard-exit timer', async () => {
    // Trigger via transport.onclose first (verifies wrapped prevOnClose + re-entrancy guard)
    let transportCloseCalls = 0;
    const prevOnClose = vi.fn();
    const transport: { onclose?: () => void } = { onclose: prevOnClose };
    const transportFirstServer = {
      async close() {
        transportCloseCalls++;
      },
    };
    const fakeStdin1 = new EventEmitter();
    const fakeProcess1 = new EventEmitter();
    const exitSpy1 = vi.fn();
    const handle1 = attachStdioLifecycle({
      server: transportFirstServer,
      transport,
      stdin: fakeStdin1,
      signalSource: fakeProcess1,
      exit: exitSpy1,
    });
    expect(handle1.isClosing()).toBe(false);
    transport.onclose?.();
    fakeStdin1.emit('end');
    fakeStdin1.emit('close');
    fakeProcess1.emit('SIGINT');
    fakeProcess1.emit('SIGTERM');
    await handle1.shutdown();
    expect(handle1.isClosing()).toBe(true);
    expect(transportCloseCalls).toBe(1);
    expect(prevOnClose).toHaveBeenCalledTimes(1);
    expect(exitSpy1).not.toHaveBeenCalled();

    // Trigger via stdin end + close + SIGINT + SIGTERM + re-entrant transport.onclose inside server.close()
    let closeCalls = 0;
    const fakeStdin = new EventEmitter();
    const fakeProcess = new EventEmitter();
    const reentrantTransport: { onclose?: () => void } = {};
    const exitSpy = vi.fn();
    const reentrantServer = {
      async close() {
        closeCalls++;
        reentrantTransport.onclose?.();
      },
    };

    const handle = attachStdioLifecycle({
      server: reentrantServer,
      transport: reentrantTransport,
      stdin: fakeStdin,
      signalSource: fakeProcess,
      exit: exitSpy,
    });

    expect(handle.isClosing()).toBe(false);

    // Fire all teardown triggers repeatedly
    fakeStdin.emit('end');
    fakeStdin.emit('close');
    fakeProcess.emit('SIGINT');
    fakeProcess.emit('SIGTERM');
    reentrantTransport.onclose?.();
    await handle.shutdown();

    expect(handle.isClosing()).toBe(true);
    expect(closeCalls).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();

    // Verify 4000ms .unref() hard-exit timer fires when server.close() hangs
    vi.useFakeTimers();
    const hangingStdin = new EventEmitter();
    const hangingSignals = new EventEmitter();
    const hangingTransport: { onclose?: () => void } = {};
    const hangingExit = vi.fn();
    const hangingServer = {
      close: vi.fn(() => new Promise<void>(() => {})),
    };

    const unrefSpy = vi.fn();
    const origSetTimeout = globalThis.setTimeout;
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: (...args: unknown[]) => void,
      ms?: number,
    ) => {
      const handleTimer = origSetTimeout(fn, ms);
      const origUnref = typeof handleTimer.unref === 'function' ? handleTimer.unref.bind(handleTimer) : undefined;
      handleTimer.unref = () => {
        unrefSpy();
        return origUnref ? origUnref() : handleTimer;
      };
      return handleTimer;
    }) as typeof setTimeout);

    try {
      const hangingHandle = attachStdioLifecycle({
        server: hangingServer,
        transport: hangingTransport,
        stdin: hangingStdin,
        signalSource: hangingSignals,
        exit: hangingExit,
      });

      hangingSignals.emit('SIGTERM');
      expect(hangingServer.close).toHaveBeenCalledTimes(1);
      expect(unrefSpy).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(3999);
      expect(hangingExit).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(hangingExit).toHaveBeenCalledWith(0);
      hangingHandle.detach();
    } finally {
      setTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('publishes accurate readOnlyHint and destructiveHint annotations across all allowWrite/allowOverwrite modes', async () => {
    const modes: Array<{ allowWrite: boolean; allowOverwrite: boolean }> = [
      { allowWrite: false, allowOverwrite: false },
      { allowWrite: false, allowOverwrite: true },
      { allowWrite: true, allowOverwrite: false },
      { allowWrite: true, allowOverwrite: true },
    ];

    for (const mode of modes) {
      const { client, close } = await connectClientServer(mode);
      try {
        const { tools } = await client.listTools();
        expect(tools).toHaveLength(10);

        for (const tool of tools) {
          expect(tool.annotations?.openWorldHint).toBe(false);

          if (READ_ONLY_TOOLS.has(tool.name)) {
            expect(tool.annotations?.readOnlyHint).toBe(true);
            expect(tool.annotations?.destructiveHint).toBe(false);
          } else if (WRITE_CAPABLE_TOOLS.has(tool.name)) {
            const expectedDestructive = mode.allowWrite && mode.allowOverwrite;
            expect(tool.annotations?.destructiveHint).toBe(expectedDestructive);
            if (tool.name === 'storyboard_init_pack') {
              // storyboard_init_pack is NEVER read-only
              expect(tool.annotations?.readOnlyHint).toBe(false);
            } else {
              expect(tool.annotations?.readOnlyHint).toBe(!mode.allowWrite);
            }
          } else {
            throw new Error(`Unexpected tool registered: ${tool.name}`);
          }
        }
      } finally {
        await close();
      }
    }
  });

  it('redacts URL credentials, auth/API-key headers, Bearer tokens, and token shapes in MCP toolFailure output', async () => {
    const { client, close } = await connectClientServer({ allowWrite: false });
    try {
      const secretBearingPath = [
        'missing',
        'https://alice:hunter2@api.example.com/v1',
        'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
        'x-api-key: sk_live_supersecret999',
        'ghp_1234567890abcdef',
        'github_pat_11ABCDEF1234567890',
        'npm_secretToken999',
        'AIzaSyDummyGoogleApiKey1234567890',
      ].join(' ');

      const res = await client.callTool({
        name: 'storyboard_inspect',
        arguments: { packPath: secretBearingPath },
      });

      expect(res.isError).toBe(true);
      const rawText = (res.content as Array<{ text?: string }>)[0]?.text ?? '';
      const structured = res.structuredContent as {
        ok: boolean;
        error: { code: string; message: string; hint: string };
      };
      expect(structured.ok).toBe(false);

      for (const leaked of [
        'alice:hunter2',
        'hunter2',
        'eyJhbGciOiJIUzI1NiJ9',
        'sk_live_supersecret999',
        'ghp_1234567890abcdef',
        'github_pat_11ABCDEF1234567890',
        'npm_secretToken999',
        'AIzaSyDummyGoogleApiKey1234567890',
      ]) {
        expect(rawText).not.toContain(leaked);
        expect(structured.error.message).not.toContain(leaked);
        expect(structured.error.hint).not.toContain(leaked);
      }

      expect(structured.error.message).toContain('https://[REDACTED]@api.example.com/v1');
      expect(structured.error.message).toContain('Authorization: [REDACTED]');
      expect(structured.error.message).toContain('x-api-key: [REDACTED]');
      expect(structured.error.message).toContain('[REDACTED_TOKEN]');
    } finally {
      await close();
    }
  });

  it('throws MCP ProtocolError (InvalidParams, not InternalError) for unknown storyboard://schemas/{artifact} and keeps README parity', async () => {
    const { client, close } = await connectClientServer({ allowWrite: false });
    try {
      let caught: unknown;
      try {
        await client.readResource({ uri: 'storyboard://schemas/does-not-exist' });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ProtocolError);
      const protoErr = caught as ProtocolError;
      expect(protoErr.code).toBe(ProtocolErrorCode.InvalidParams);
      expect(protoErr.code).not.toBe(ProtocolErrorCode.InternalError);
      expect(protoErr.message).toContain('Unknown schema artifact "does-not-exist"');
    } finally {
      await close();
    }

    const readme = readFileSync(README_PATH, 'utf8');
    expect(readme).toContain('## Tools (10)');
    expect(readme).toContain('`storyboard_inspect_subgraph`');
    expect(readme).toContain('## Prompts (4)');
    expect(readme).toContain('`storyboard_audit_readiness`');
    expect(readme).toContain('`storyboard_unblock_gates`');
    expect(readme).toContain('`storyboard_branch_contrast`');
    expect(readme).toContain('`storyboard_table_read_prep`');
  });
});
