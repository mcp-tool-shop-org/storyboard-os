// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  COMPASS_CLIENTS,
  COMPASS_EMBEDDERS,
  COMPASS_MODES,
  COMPASS_RUNNERS,
  CREATIVE_STUDIO_SERVER_IDS,
  EXIT_CODES,
  STORYBOARD_COMPASS_KEYWORDS,
  buildStoryboardCompassClientConfig,
  buildStoryboardCompassConfig,
  runCli,
} from './index';

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-compass-test-'));
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('@storyboard-os/sidecar Tool Compass (v2.6+) integration', () => {
  it('builds creative-worlds, solo, and full-creative gateway manifests matching tool-compass v2.6.0', () => {
    expect(COMPASS_MODES).toEqual(['creative-worlds', 'solo', 'full-creative']);
    expect(COMPASS_EMBEDDERS).toContain('npu');

    const creative = buildStoryboardCompassConfig({ mcpWorkspace: '/projects/storyboards' });
    expect(creative.embedding_provider).toBe('ollama');
    expect(creative.ollama_url).toBe('http://localhost:11434');
    expect(creative.embedding_model).toBe('nomic-embed-text');
    expect(creative.hybrid_search).toBe(true);
    expect(creative.progressive_disclosure).toBe(true);
    expect(creative.compass_inline_schemas_top_n).toBe(2);
    expect(Object.keys(creative.backends)).toEqual([
      'storyboard',
      'dramaturg',
      'world',
      'voice',
      'humor',
      'intern',
    ]);
    expect(creative.backends.storyboard.command).toBe('npx');
    expect(creative.backends.storyboard.args).toEqual([
      '-y',
      '@storyboard-os/mcp',
      '--workspace',
      '/projects/storyboards',
    ]);
    expect(creative.backends.world.args).toEqual(['-y', '@world-forge/mcp']);
    expect(creative.backends.storyboard.keywords).toEqual([...STORYBOARD_COMPASS_KEYWORDS]);

    const soloLocalWritable = buildStoryboardCompassConfig({
      mode: 'solo',
      local: true,
      localServerPath: '/repo/packages/storyboard-mcp/dist/cli.js',
      mcpWorkspace: '/projects/storyboards',
      mcpAllowWrite: true,
      inlineSchemasTopN: 4,
    });
    expect(Object.keys(soloLocalWritable.backends)).toEqual(['storyboard']);
    expect(soloLocalWritable.backends.storyboard.command).toBe('node');
    expect(soloLocalWritable.backends.storyboard.args).toEqual([
      '/repo/packages/storyboard-mcp/dist/cli.js',
      '--workspace',
      '/projects/storyboards',
      '--allow-write',
    ]);
    expect(soloLocalWritable.compass_inline_schemas_top_n).toBe(4);

    const defaultLocal = buildStoryboardCompassConfig({ mode: 'solo', local: true });
    expect(defaultLocal.backends.storyboard.args[0]).toMatch(/storyboard-mcp[\\/]dist[\\/]cli\.js$/);

    const full = buildStoryboardCompassConfig({ mode: 'full-creative' });
    expect(Object.keys(full.backends)).toEqual([...CREATIVE_STUDIO_SERVER_IDS]);

    const subset = buildStoryboardCompassConfig({ servers: ['storyboard', 'voice', 'storyboard'] });
    expect(Object.keys(subset.backends)).toEqual(['storyboard', 'voice']);
  });

  it('supports npu, openai-compatible, and hash embedders and rejects invalid options', () => {
    const npu = buildStoryboardCompassConfig({ embedder: 'npu' });
    expect(npu.embedding_provider).toBe('ollama');
    expect(npu.ollama_url).toBe('http://127.0.0.1:11491');
    expect(npu.embedding_model).toBe('bge-base-en-v1.5');
    expect(npu.embedding_query_prefix).toBe('');
    expect(npu.embedding_document_prefix).toBe('');

    const openai = buildStoryboardCompassConfig({
      embedder: 'openai-compatible',
      embedUrl: 'http://127.0.0.1:9999',
      embedModel: 'custom-embed',
    });
    expect(openai.embedding_provider).toBe('openai-compatible');
    expect(openai.embedding_base_url).toBe('http://127.0.0.1:9999');
    expect(openai.embedding_model).toBe('custom-embed');

    const openaiDefault = buildStoryboardCompassConfig({ embedder: 'openai-compatible' });
    expect(openaiDefault.embedding_base_url).toBe('http://127.0.0.1:1234');

    const hash = buildStoryboardCompassConfig({ embedder: 'hash', inlineSchemasTopN: 0 });
    expect(hash.embedding_provider).toBe('hash');
    expect(hash.compass_inline_schemas_top_n).toBe(0);

    expect(() => buildStoryboardCompassConfig({ mode: 'bad' as never })).toThrow(/Unknown compass --mode/);
    expect(() => buildStoryboardCompassConfig({ embedder: 'bad' as never })).toThrow(/Unknown compass --embedder/);
    expect(() => buildStoryboardCompassConfig({ inlineSchemasTopN: -1 })).toThrow(/Invalid --inline-schemas/);
    expect(() => buildStoryboardCompassConfig({ inlineSchemasTopN: 12 })).toThrow(/Invalid --inline-schemas/);
    expect(() => buildStoryboardCompassConfig({ inlineSchemasTopN: 1.5 })).toThrow(/Invalid --inline-schemas/);
    expect(() => buildStoryboardCompassConfig({ servers: ['', '  '] })).toThrow(/at least one server ID/);
    expect(() => buildStoryboardCompassConfig({ servers: ['storyboard', 'bogus'] })).toThrow(/Unknown studio server/);
  });

  it('builds MCP client manifests across claude, antigravity, cursor, and vscode across all 4 runners', () => {
    for (const client of COMPASS_CLIENTS) {
      for (const runner of COMPASS_RUNNERS) {
        const snippet = buildStoryboardCompassClientConfig({
          client,
          runner,
          configPath: '/workspace/compass_config.json',
          serverName: 'sb-compass',
        });
        const root =
          client === 'vscode'
            ? ((snippet.mcp as Record<string, unknown>).servers as Record<string, Record<string, unknown>>)
            : (snippet.mcpServers as Record<string, Record<string, unknown>>);
        const entry = root['sb-compass'];
        expect(entry).toBeDefined();
        if (runner === 'docker') {
          expect(entry.command).toBe('docker');
          expect(entry.args).toContain('ghcr.io/mcp-tool-shop-org/tool-compass:gateway');
        } else {
          expect(entry.args).toContain('serve');
          expect(entry.env).toEqual({ TOOL_COMPASS_CONFIG: '/workspace/compass_config.json' });
        }
      }
    }

    const defaults = buildStoryboardCompassClientConfig();
    expect((defaults.mcpServers as Record<string, unknown>)['tool-compass']).toBeDefined();

    expect(() => buildStoryboardCompassClientConfig({ client: 'vim' as never })).toThrow(/Unknown --client/);
    expect(() => buildStoryboardCompassClientConfig({ runner: 'bunx' as never })).toThrow(/Unknown --runner/);
  });

  it('enforces WorkspaceSandbox --allow-write confinement and emits pure JSON on `storyboard-os compass`', () => {
    // 1. Read-only stdout print works without --allow-write
    const stdoutOnly = runCli(['compass', '--mode', 'solo', '--embedder', 'npu'], workDir);
    expect(stdoutOnly.exitCode).toBe(EXIT_CODES.OK);
    const parsedOut = JSON.parse(stdoutOnly.stdout) as {
      embedding_provider: string;
      ollama_url: string;
      backends: Record<string, { args: string[] }>;
    };
    expect(parsedOut.embedding_provider).toBe('ollama');
    expect(parsedOut.ollama_url).toBe('http://127.0.0.1:11491');
    expect(parsedOut.backends.storyboard.args).toContain('--workspace');

    // 2. Writing --out without --allow-write fails closed with CLI_WRITE_DISABLED (exit code 2)
    const refused = runCli(['compass', '--out', 'compass_config.json', '--json'], workDir);
    expect(refused.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(JSON.parse(refused.stdout).error.code).toBe('CLI_WRITE_DISABLED');
    expect(existsSync(join(workDir, 'compass_config.json'))).toBe(false);

    // 3. Writing --out with --allow-write succeeds and confines inside workspace
    const written = runCli(
      ['compass', '--servers', 'storyboard,voice', '--out', 'compass_config.json', '--allow-write'],
      workDir,
    );
    expect(written.exitCode).toBe(EXIT_CODES.OK);
    expect(written.stdout).toContain('Wrote Tool Compass config (storyboard, voice)');
    const onDisk = JSON.parse(readFileSync(join(workDir, 'compass_config.json'), 'utf8'));
    expect(Object.keys(onDisk.backends)).toEqual(['storyboard', 'voice']);

    // 4. Writing --out + --client antigravity + --allow-overwrite prints client snippet pointing at written path
    const withClient = runCli(
      [
        'compass',
        '--mode',
        'solo',
        '--mcp-allow-write',
        '--out',
        'compass_config.json',
        '--allow-write',
        '--allow-overwrite',
        '--client',
        'antigravity',
      ],
      workDir,
    );
    expect(withClient.exitCode).toBe(EXIT_CODES.OK);
    const clientJson = JSON.parse(withClient.stdout) as {
      mcpServers: Record<string, { args: string[]; env: { TOOL_COMPASS_CONFIG: string } }>;
    };
    expect(clientJson.mcpServers['tool-compass'].args).toContain('serve');
    expect(clientJson.mcpServers['tool-compass'].env.TOOL_COMPASS_CONFIG).toContain('compass_config.json');

    // 5. --json envelope mode and invalid --inline-schemas exit code 2
    const jsonEnv = runCli(['compass', '--mode', 'solo', '--inline-schemas', '3', '--json'], workDir);
    expect(jsonEnv.exitCode).toBe(EXIT_CODES.OK);
    expect(JSON.parse(jsonEnv.stdout).config.compass_inline_schemas_top_n).toBe(3);

    const badInline = runCli(['compass', '--inline-schemas', 'nope', '--json'], workDir);
    expect(badInline.exitCode).toBe(EXIT_CODES.USAGE_OR_POLICY);
    expect(JSON.parse(badInline.stdout).error.code).toBe('CLI_INVALID_OPTION');

    // 6. Opt-in --mcp-allow-overwrite forwarding (af1500cb)
    const withoutOverwrite = buildStoryboardCompassConfig({ mode: 'solo', mcpAllowWrite: true });
    expect(withoutOverwrite.backends.storyboard.args).toContain('--allow-write');
    expect(withoutOverwrite.backends.storyboard.args).not.toContain('--allow-overwrite');

    const withOverwrite = buildStoryboardCompassConfig({
      mode: 'solo',
      mcpAllowWrite: true,
      mcpAllowOverwrite: true,
    });
    expect(withOverwrite.backends.storyboard.args).toContain('--allow-write');
    expect(withOverwrite.backends.storyboard.args).toContain('--allow-overwrite');

    const cliWithOverwrite = runCli(
      ['compass', '--mode', 'solo', '--mcp-allow-write', '--mcp-allow-overwrite'],
      workDir,
    );
    expect(cliWithOverwrite.exitCode).toBe(EXIT_CODES.OK);
    const parsedOverwrite = JSON.parse(cliWithOverwrite.stdout) as {
      backends: { storyboard: { args: string[] } };
    };
    expect(parsedOverwrite.backends.storyboard.args).toContain('--allow-write');
    expect(parsedOverwrite.backends.storyboard.args).toContain('--allow-overwrite');

    const cliWithoutOverwrite = runCli(['compass', '--mode', 'solo', '--mcp-allow-write'], workDir);
    expect(cliWithoutOverwrite.exitCode).toBe(EXIT_CODES.OK);
    const parsedNoOverwrite = JSON.parse(cliWithoutOverwrite.stdout) as {
      backends: { storyboard: { args: string[] } };
    };
    expect(parsedNoOverwrite.backends.storyboard.args).not.toContain('--allow-overwrite');
  });
});
