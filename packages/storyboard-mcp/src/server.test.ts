// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { SCHEMA_ARTIFACT_NAMES } from '@storyboard-os/sidecar';
import {
  MCP_PROMPT_NAMES,
  MCP_SERVER_NAME,
  MCP_TOOL_NAMES,
  VERSION,
  buildStoryboardCompassClientConfig,
  buildStoryboardCompassConfig,
  createStoryboardMcpServer,
} from './index';

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-mcp-test-'));
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

async function connectClientServer(options: { allowWrite?: boolean; allowOverwrite?: boolean } = {}) {
  const server = createStoryboardMcpServer({
    workspaceDir: workDir,
    allowWrite: options.allowWrite,
    allowOverwrite: options.allowOverwrite,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return {
    client,
    server,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

describe('@storyboard-os/mcp v2 stdio server (end-to-end Client ↔ Server)', () => {
  it('registers 9 tools with 4-hint annotations, ZERO pack-mutation tool (C3), and read-only defaults', async () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(MCP_SERVER_NAME).toBe('io.github.mcp-tool-shop-org/storyboard-os');

    const { client, close } = await connectClientServer({ allowWrite: false });
    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(10);
      expect(tools.map(t => t.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());

      const { prompts } = await client.listPrompts();
      expect(prompts.map(p => p.name).sort()).toEqual([...MCP_PROMPT_NAMES].sort());
      for (const promptName of MCP_PROMPT_NAMES) {
        const pRes = await client.getPrompt({
          name: promptName,
          arguments: {
            packPath: 'demo.storyboard.json',
            focusFrameId: 'beat-1',
            focusFrameIds: 'beat-1,beat-2',
            sequenceId: 'seq-1',
          },
        });
        expect(pRes.messages.length).toBeGreaterThanOrEqual(1);
      }

      // Feature Pass C3: ZERO pack-mutation tool may exist in the MCP tool registry
      for (const tool of tools) {
        expect(tool.name).not.toMatch(/apply|mutate|write_pack|commit_patch/i);
        expect(tool.inputSchema).toBeDefined();
        expect(tool.outputSchema).toBeDefined();
        expect(tool.annotations).toBeDefined();
        expect(tool.annotations?.openWorldHint).toBe(false);
        expect(tool.annotations?.destructiveHint).toBe(false);
        // In default read-only mode, every tool advertises readOnlyHint: true
        expect(tool.annotations?.readOnlyHint).toBe(true);
      }

      // Read-only server refuses init write cleanly with structured error
      const refused = await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'screenplay',
          templateId: 'short_film_character_study',
          title: 'Refused Draft',
          outPath: 'refused.storyboard.json',
        },
      });
      expect(refused.isError).toBe(true);
      const refusedPayload = refused.structuredContent as { ok: boolean; error: { code: string } };
      expect(refusedPayload.ok).toBe(false);
      expect(refusedPayload.error.code).toBe('CLI_WRITE_DISABLED');

      // Read-only resources: templates & all 7 canonical schemas
      const { resources } = await client.listResources();
      expect(resources.some(r => r.uri === 'storyboard://templates')).toBe(true);

      const tplRes = await client.readResource({ uri: 'storyboard://templates' });
      const tplJson = JSON.parse((tplRes.contents[0] as { text: string }).text);
      expect(Object.keys(tplJson).sort()).toEqual(['cinematic', 'marketing', 'rpg', 'screenplay']);

      for (const artifact of SCHEMA_ARTIFACT_NAMES) {
        const schemaRes = await client.readResource({ uri: `storyboard://schemas/${artifact}` });
        const schemaObj = JSON.parse((schemaRes.contents[0] as { text: string }).text);
        expect(schemaObj.$schema).toContain('json-schema.org');
      }

      await expect(
        client.readResource({ uri: 'storyboard://schemas/nonexistent-artifact' }),
      ).rejects.toThrow(/Unknown schema artifact/);
    } finally {
      await close();
    }
  });

  it('executes full end-to-end workflow across all 9 tools with structuredContent and C3/C4 enforcement', async () => {
    const { client, close } = await connectClientServer({ allowWrite: true, allowOverwrite: true });
    try {
      // 1. list_templates (both unfiltered and filtered by domain)
      const allTpls = await client.callTool({
        name: 'storyboard_list_templates',
        arguments: {},
      });
      expect(allTpls.isError).toBeFalsy();
      const tpls = await client.callTool({
        name: 'storyboard_list_templates',
        arguments: { domain: 'screenplay' },
      });
      expect(tpls.isError).toBeFalsy();
      expect((tpls.structuredContent as { templates: unknown[] }).templates).toHaveLength(3);

      // 2. init_pack (two packs for diff + overwrite branch)
      const initA = await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'screenplay',
          templateId: 'short_film_character_study',
          title: 'Two Notes',
          outPath: 'script-a.storyboard.json',
          overwrite: true,
        },
      });
      expect(initA.isError).toBeFalsy();

      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'screenplay',
          templateId: 'tv_pilot_cold_open',
          title: 'Pilot',
          outPath: 'script-b.storyboard.json',
        },
      });

      // 3. inspect
      const insp = await client.callTool({
        name: 'storyboard_inspect',
        arguments: { packPath: 'script-a.storyboard.json' },
      });
      expect(insp.isError).toBeFalsy();
      const inspBody = insp.structuredContent as { ok: boolean; domain: string; digest: string };
      expect(inspBody.domain).toBe('screenplay');

      // 4. validate
      const val = await client.callTool({
        name: 'storyboard_validate',
        arguments: { packPath: 'script-a.storyboard.json' },
      });
      expect(val.isError).toBeFalsy();
      expect((val.structuredContent as { valid: boolean }).valid).toBe(true);

      // 5. signals
      const sig = await client.callTool({
        name: 'storyboard_signals',
        arguments: { packPath: 'script-a.storyboard.json' },
      });
      expect(sig.isError).toBeFalsy();
      expect((sig.structuredContent as { signals: { tableRead: { level: string } } }).signals.tableRead.level).toBe('ready');

      // 6. diff
      const diff = await client.callTool({
        name: 'storyboard_diff',
        arguments: { packPathA: 'script-a.storyboard.json', packPathB: 'script-b.storyboard.json' },
      });
      expect(diff.isError).toBeFalsy();
      expect((diff.structuredContent as { identical: boolean }).identical).toBe(false);

      // 7. handoff
      const ho = await client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'script-a.storyboard.json',
          format: 'json',
          outPath: 'script-a.handoff.json',
          overwrite: true,
        },
      });
      expect(ho.isError).toBeFalsy();

      // 8. compile (rejects Project Pack per C4; succeeds on Handoff JSON -> Fountain)
      const c4Fail = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'script-a.storyboard.json',
          domain: 'screenplay',
          target: 'fountain',
        },
      });
      expect(c4Fail.isError).toBe(true);
      expect((c4Fail.structuredContent as { error: { code: string } }).error.code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

      const compiled = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'script-a.handoff.json',
          domain: 'screenplay',
          target: 'fountain',
          outPath: 'script-a.fountain',
          overwrite: true,
        },
      });
      expect(compiled.isError).toBeFalsy();
      expect(readFileSync(join(workDir, 'script-a.fountain'), 'utf8')).toContain('Title: Two Notes');

      // 9. inspect_subgraph + propose_patch (with omitted position/size auto-layout + personaId/stanceLabel; source pack untouched!)
      const packBefore = readFileSync(join(workDir, 'script-a.storyboard.json'), 'utf8');
      const parsedPack = JSON.parse(packBefore) as { project: { storyboard: { frames: Array<{ id: string }> } } };
      const f0 = parsedPack.project.storyboard.frames[0].id;

      const subInsp = await client.callTool({
        name: 'storyboard_inspect_subgraph',
        arguments: {
          packPath: 'script-a.storyboard.json',
          focusFrameIds: [f0],
          hopRadius: 2,
          traversalMode: 'causal_cone',
        },
      });
      expect(subInsp.isError).toBeFalsy();
      const subBody = subInsp.structuredContent as { canonicalBoardDigest: string; frames: unknown[] };
      expect(subBody.canonicalBoardDigest).toBe(inspBody.digest);
      expect(subBody.frames.length).toBeGreaterThan(0);

      const proposed = await client.callTool({
        name: 'storyboard_propose_patch',
        arguments: {
          packPath: 'script-a.storyboard.json',
          proposalId: 'prop-showrunner-1',
          outPath: 'script-a.storyboard-patch.json',
          overwrite: true,
          variants: [
            {
              variantId: 'opt-a',
              label: 'Tighter Opening Title',
              rationale: 'Sharpens beat glance label.',
              tradeOffs: 'Shorter title text.',
              personaId: 'showrunner-doctor',
              stanceLabel: 'Glance Polish',
              operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Opening: Flat C' }],
            },
            {
              variantId: 'opt-b',
              label: 'Add Unpositioned Establishing Beat',
              rationale: 'Slows Act 1 tempo before dialogue with auto-layout.',
              tradeOffs: 'Adds 1 beat to page count.',
              personaId: 'dialogue-punchup',
              stanceLabel: 'Cold Open Expansion',
              operations: [
                {
                  op: 'add_frame',
                  frame: {
                    id: 'scn-auto-layout',
                    type: 'scene',
                    title: 'Corridor Waiting Room',
                    summary: 'Silence before the audition bell.',
                    content: { slugline: 'INT. CORRIDOR - DAY' },
                  },
                },
              ],
            },
          ],
        },
      });
      expect(proposed.isError).toBeFalsy();
      const propBody = proposed.structuredContent as { proposal: { basePackDigest: string; variants: unknown[] } };
      expect(propBody.proposal.basePackDigest).toBe(inspBody.digest);
      expect(propBody.proposal.variants).toHaveLength(2);

      // Source .storyboard.json Project Pack MUST remain byte-identical!
      expect(readFileSync(join(workDir, 'script-a.storyboard.json'), 'utf8')).toBe(packBefore);

      // Error handling branches on sandbox escape & invalid pack
      const escaped = await client.callTool({
        name: 'storyboard_inspect',
        arguments: { packPath: '../outside.json' },
      });
      expect(escaped.isError).toBe(true);
      expect((await client.callTool({ name: 'storyboard_validate', arguments: { packPath: 'missing.json' } })).isError).toBe(true);
      expect((await client.callTool({ name: 'storyboard_signals', arguments: { packPath: 'missing.json' } })).isError).toBe(true);
      expect((await client.callTool({ name: 'storyboard_diff', arguments: { packPathA: 'missing.json', packPathB: 'script-a.storyboard.json' } })).isError).toBe(true);
      expect((await client.callTool({ name: 'storyboard_handoff', arguments: { packPath: 'missing.json', format: 'json' } })).isError).toBe(true);
      expect((await client.callTool({
        name: 'storyboard_propose_patch',
        arguments: {
          packPath: 'script-a.storyboard.json',
          variants: [
            { variantId: 'x', label: 'X', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Same' }] },
            { variantId: 'y', label: 'Y', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'update_frame_meta', frameId: f0, title: 'Same' }] },
          ],
        },
      })).isError).toBe(true);
    } finally {
      await close();
    }
  });

  it('re-exports Tool Compass v2.6+ progressive gateway & client generators cleanly', () => {
    const cfg = buildStoryboardCompassConfig({ mode: 'creative-worlds', embedder: 'npu' });
    expect(cfg.embedding_provider).toBe('ollama');
    expect(cfg.ollama_url).toBe('http://127.0.0.1:11491');
    expect(Object.keys(cfg.backends)).toContain('storyboard');

    const snippet = buildStoryboardCompassClientConfig({ client: 'antigravity', runner: 'npx' });
    expect((snippet.mcpServers as Record<string, unknown>)['tool-compass']).toBeDefined();
  });
});
