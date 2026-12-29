#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

/**
 * Real subprocess smoke tests for the built published CLI and MCP binaries:
 *   - packages/storyboard-sidecar/dist/cli.js (`storyboard-os`)
 *   - packages/storyboard-mcp/dist/cli.js (`storyboard-os-mcp`)
 *
 * Spawns Node directly against the compiled `dist/cli.js` artifacts inside a
 * temporary sandbox directory and asserts exit codes, stdout/stderr, read-only
 * policy enforcement, and a live stdio MCP JSON-RPC `initialize` -> `tools/list`
 * -> `tools/call` round trip.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sidecarCli = join(root, 'packages', 'storyboard-sidecar', 'dist', 'cli.js');
const mcpCli = join(root, 'packages', 'storyboard-mcp', 'dist', 'cli.js');
const sidecarPkg = JSON.parse(
  readFileSync(join(root, 'packages', 'storyboard-sidecar', 'package.json'), 'utf8'),
);
const mcpPkg = JSON.parse(
  readFileSync(join(root, 'packages', 'storyboard-mcp', 'package.json'), 'utf8'),
);

const CMD_TIMEOUT_MS = 20_000;

function runNodeCli(scriptPath, args, cwd) {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: CMD_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (res.error) {
    throw new Error(`Failed to spawn ${scriptPath} ${args.join(' ')}: ${res.error.message}`);
  }
  return {
    status: res.status,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
  };
}

function runMcpStdioRoundTrip(workspaceDir, packFilename) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [mcpCli, '--workspace', workspaceDir], {
      cwd: root,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdoutBuf = '';
    let stderrBuf = '';
    const responses = new Map();
    const waiters = new Map();
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGTERM');
        reject(new Error(`MCP stdio smoke timed out after ${CMD_TIMEOUT_MS}ms. stderr=${stderrBuf}`));
      }
    }, CMD_TIMEOUT_MS);

    function finish(err, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    }

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk;
    });

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk;
      let nlIdx = stdoutBuf.indexOf('\n');
      while (nlIdx !== -1) {
        const line = stdoutBuf.slice(0, nlIdx).trim();
        stdoutBuf = stdoutBuf.slice(nlIdx + 1);
        if (line.length > 0) {
          let msg;
          try {
            msg = JSON.parse(line);
          } catch (parseErr) {
            finish(new Error(`Invalid JSON line from MCP stdout: ${line} (${parseErr.message})`));
            return;
          }
          if (msg && typeof msg.id !== 'undefined') {
            responses.set(msg.id, msg);
            const w = waiters.get(msg.id);
            if (w) {
              waiters.delete(msg.id);
              w(msg);
            }
          }
        }
        nlIdx = stdoutBuf.indexOf('\n');
      }
    });

    child.on('error', (err) => finish(err));

    function send(payload) {
      child.stdin.write(`${JSON.stringify(payload)}\n`);
    }

    function awaitResponse(id) {
      if (responses.has(id)) {
        return Promise.resolve(responses.get(id));
      }
      return new Promise((res) => {
        waiters.set(id, res);
      });
    }

    (async () => {
      try {
        send({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'storyboard-ci-smoke', version: '1.0.0' },
          },
        });
        const initRes = await awaitResponse(1);
        assert.equal(initRes.error, undefined, `initialize returned error: ${JSON.stringify(initRes.error)}`);
        assert.ok(initRes.result?.serverInfo?.name, 'initialize missing serverInfo.name');
        assert.ok(initRes.result?.capabilities?.tools, 'initialize missing tools capability');

        send({
          jsonrpc: '2.0',
          method: 'notifications/initialized',
        });

        send({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        });
        const listRes = await awaitResponse(2);
        assert.equal(listRes.error, undefined, `tools/list returned error: ${JSON.stringify(listRes.error)}`);
        const toolNames = (listRes.result?.tools ?? []).map((t) => t.name);
        for (const requiredTool of [
          'storyboard_inspect',
          'storyboard_validate',
          'storyboard_signals',
          'storyboard_propose_patch',
        ]) {
          assert.ok(
            toolNames.includes(requiredTool),
            `tools/list missing ${requiredTool}; got: ${toolNames.join(', ')}`,
          );
        }

        send({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'storyboard_inspect',
            arguments: { packPath: packFilename },
          },
        });
        const callRes = await awaitResponse(3);
        assert.equal(callRes.error, undefined, `tools/call returned error: ${JSON.stringify(callRes.error)}`);
        assert.notEqual(callRes.result?.isError, true, `storyboard_inspect returned tool error: ${JSON.stringify(callRes.result)}`);
        const textContent = (callRes.result?.content ?? [])
          .map((c) => (typeof c.text === 'string' ? c.text : ''))
          .join('\n');
        assert.ok(
          textContent.includes('Smoke Quest'),
          `storyboard_inspect output missing Smoke Quest: ${textContent}`,
        );

        child.stdin.end();
        const exitCode = await new Promise((res) => child.once('exit', res));
        assert.equal(exitCode, 0, `MCP server exited with ${exitCode}; stderr=${stderrBuf}`);

        finish(null, {
          serverName: initRes.result.serverInfo.name,
          serverVersion: initRes.result.serverInfo.version,
          toolCount: toolNames.length,
        });
      } catch (err) {
        child.kill('SIGTERM');
        await new Promise((res) => {
          if (child.exitCode !== null || child.killed) {
            child.once('exit', res);
            setTimeout(res, 500);
          } else {
            res();
          }
        });
        finish(err);
      }
    })();
  });
}

async function main() {
  for (const bin of [sidecarCli, mcpCli]) {
    if (!existsSync(bin)) {
      console.error(`ERROR: built binary missing at ${bin} — run \`pnpm run build:packages\` first`);
      process.exit(1);
    }
  }

  const tmp = mkdtempSync(join(tmpdir(), 'storyboard-cli-smoke-'));
  try {
    // 1. Sidecar CLI: --version, --version --json, --help, invalid flag
    const scVer = runNodeCli(sidecarCli, ['--version'], tmp);
    assert.equal(scVer.status, 0, `sidecar --version failed: ${scVer.stderr}`);
    assert.equal(scVer.stdout.trim(), sidecarPkg.version);

    const scVerJson = runNodeCli(sidecarCli, ['--version', '--json'], tmp);
    assert.equal(scVerJson.status, 0);
    assert.equal(JSON.parse(scVerJson.stdout).version, sidecarPkg.version);

    const scHelp = runNodeCli(sidecarCli, ['--help'], tmp);
    assert.equal(scHelp.status, 0);
    assert.ok(scHelp.stdout.includes('storyboard-os'));
    assert.ok(scHelp.stdout.includes('inspect'));

    const scBadFlag = runNodeCli(sidecarCli, ['--not-a-real-flag'], tmp);
    assert.notEqual(scBadFlag.status, 0, 'sidecar invalid flag must exit non-zero');

    // 2. Sidecar sandboxed read-only guard + init + inspect + validate + signals
    const scDenied = runNodeCli(
      sidecarCli,
      [
        'init',
        '--domain', 'rpg',
        '--template', 'quest_flow',
        '--title', 'Blocked Quest',
        '--out', 'blocked.storyboard.json',
        '--workspace', tmp,
      ],
      tmp,
    );
    assert.notEqual(scDenied.status, 0, 'sidecar init without --allow-write must fail closed');
    assert.equal(existsSync(join(tmp, 'blocked.storyboard.json')), false);

    const scInit = runNodeCli(
      sidecarCli,
      [
        'init',
        '--domain', 'rpg',
        '--template', 'quest_flow',
        '--title', 'Smoke Quest',
        '--out', 'smoke.storyboard.json',
        '--workspace', tmp,
        '--allow-write',
        '--json',
      ],
      tmp,
    );
    assert.equal(scInit.status, 0, `sidecar init failed: ${scInit.stderr}`);
    assert.equal(existsSync(join(tmp, 'smoke.storyboard.json')), true);

    const scInspect = runNodeCli(
      sidecarCli,
      ['inspect', 'smoke.storyboard.json', '--workspace', tmp, '--json'],
      tmp,
    );
    assert.equal(scInspect.status, 0, `sidecar inspect failed: ${scInspect.stderr}`);
    const inspected = JSON.parse(scInspect.stdout);
    assert.equal(inspected.domain, 'rpg');
    assert.equal(inspected.title, 'Smoke Quest');
    assert.ok(inspected.frameCount > 0);
    assert.ok(typeof inspected.digest === 'string' && inspected.digest.length > 0);

    const scValidate = runNodeCli(
      sidecarCli,
      ['validate', 'smoke.storyboard.json', '--workspace', tmp, '--json'],
      tmp,
    );
    assert.equal(scValidate.status, 0, `sidecar validate failed: ${scValidate.stderr}`);
    assert.equal(JSON.parse(scValidate.stdout).valid, true);

    const scSignals = runNodeCli(
      sidecarCli,
      ['signals', 'smoke.storyboard.json', '--workspace', tmp, '--json'],
      tmp,
    );
    assert.equal(scSignals.status, 0, `sidecar signals failed: ${scSignals.stderr}`);
    assert.ok(JSON.parse(scSignals.stdout));

    console.log(
      `ok    @storyboard-os/sidecar dist/cli.js v${sidecarPkg.version} — --version, --help, invalid-flag, read-only guard, init/inspect/validate/signals passed`,
    );

    // 3. MCP CLI: --version, --help, invalid flag, live stdio JSON-RPC round-trip
    const mcpVer = runNodeCli(mcpCli, ['--version'], tmp);
    assert.equal(mcpVer.status, 0, `mcp --version failed: ${mcpVer.stderr}`);
    assert.equal(mcpVer.stdout.trim(), mcpPkg.version);

    const mcpHelp = runNodeCli(mcpCli, ['--help'], tmp);
    assert.equal(mcpHelp.status, 0);
    assert.ok(mcpHelp.stdout.includes('storyboard-os-mcp'));
    assert.ok(mcpHelp.stdout.includes('--workspace'));

    const mcpBadFlag = runNodeCli(mcpCli, ['--not-a-real-flag'], tmp);
    assert.notEqual(mcpBadFlag.status, 0, 'mcp invalid flag must exit non-zero');

    const mcpSummary = await runMcpStdioRoundTrip(tmp, 'smoke.storyboard.json');
    console.log(
      `ok    @storyboard-os/mcp dist/cli.js v${mcpPkg.version} — --version, --help, invalid-flag, stdio initialize + tools/list (${mcpSummary.toolCount} tools) + storyboard_inspect passed`,
    );
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Best-effort temp dir cleanup; never mask test assertion errors.
    }
  }
}

main().catch((err) => {
  console.error('CLI/MCP subprocess smoke test FAILED:', err);
  process.exit(1);
});
