// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport, ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/server';
import { validatePatchProposalStructure } from '@storyboard-os/core';
import { SCHEMA_ARTIFACT_NAMES } from '@storyboard-os/sidecar';
import {
  MCP_PROMPT_NAMES,
  MCP_SERVER_NAME,
  MCP_TOOL_NAMES,
  PatchOperationSchema,
  PatchVariantInputSchema,
  TOOL_OUTPUT_SCHEMAS,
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
  it('registers 10 tools with 4-hint annotations, ZERO pack-mutation tool (C3), and read-only defaults', async () => {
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
      // and all 10 tools publish typed, non-passthrough outputSchema contracts (af1500cb)
      for (const tool of tools) {
        expect(tool.name).not.toMatch(/apply|mutate|write_pack|commit_patch/i);
        expect(tool.inputSchema).toBeDefined();
        expect(tool.outputSchema).toBeDefined();
        const outSchema = tool.outputSchema as {
          type?: string;
          properties?: Record<string, unknown>;
          additionalProperties?: unknown;
        };
        expect(outSchema.type).toBe('object');
        expect(Object.keys(outSchema.properties ?? {}).length).toBeGreaterThan(1);
        expect(outSchema.additionalProperties).toBe(false);
        expect(tool.annotations).toBeDefined();
        expect(tool.annotations?.openWorldHint).toBe(false);
        expect(tool.annotations?.destructiveHint).toBe(false);
        // storyboard_init_pack is never read-only (always requires write or returns CLI_WRITE_DISABLED);
        // all other 9 tools advertise readOnlyHint: true when allowWrite is false.
        if (tool.name === 'storyboard_init_pack') {
          expect(tool.annotations?.readOnlyHint).toBe(false);
        } else {
          expect(tool.annotations?.readOnlyHint).toBe(true);
        }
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

      let missingSchemaErr: unknown;
      try {
        await client.readResource({ uri: 'storyboard://schemas/nonexistent-artifact' });
      } catch (err) {
        missingSchemaErr = err;
      }
      expect(missingSchemaErr).toBeInstanceOf(ProtocolError);
      expect((missingSchemaErr as ProtocolError).code).toBe(ProtocolErrorCode.InvalidParams);
      expect((missingSchemaErr as Error).message).toMatch(/Unknown schema artifact/);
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
      const inspBody = insp.structuredContent as { ok: boolean; domain: string; digest: string; updatedAt: string };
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
      const parsedPack = JSON.parse(packBefore) as { project: { updatedAt: string; storyboard: { frames: Array<{ id: string }> } } };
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
      const subBody = subInsp.structuredContent as { canonicalBoardDigest: string; updatedAt: string; frames: unknown[] };
      expect(subBody.canonicalBoardDigest).toBe(inspBody.digest);
      expect(subBody.updatedAt).toBe(inspBody.updatedAt);
      expect(subBody.updatedAt).toBe(parsedPack.project.updatedAt);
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

  it('enforces typed MCP patch input schemas, server.json --allow-overwrite, live overwrite gating, and project-campaign-handoff schema resource (77732d7a + af1500cb)', async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const serverJson = JSON.parse(readFileSync(join(here, '../server.json'), 'utf8')) as {
      $schema: string;
      name: string;
      packages: Array<{
        packageArguments: Array<{ type: string; name: string; description: string; isRequired: boolean }>;
      }>;
    };
    expect(serverJson.$schema).toContain('server.schema.json');
    expect(serverJson.name).toBe(MCP_SERVER_NAME);
    const argNames = serverJson.packages[0].packageArguments.map(a => a.name);
    expect(argNames).toEqual(expect.arrayContaining(['--workspace', '--allow-write', '--allow-overwrite']));
    const overwriteArg = serverJson.packages[0].packageArguments.find(a => a.name === '--allow-overwrite')!;
    expect(overwriteArg.isRequired).toBe(false);
    expect(overwriteArg.description).toMatch(/--allow-write/);

    // Parity checks on PatchOperationSchema & PatchVariantInputSchema vs core validatePatchProposalStructure
    const validOps = [
      { op: 'add_frame', frame: { id: 'f-new', type: 'scene', title: 'New Scene', summary: 'Clean summary' } },
      { op: 'remove_frame', frameId: 'f1' },
      { op: 'duplicate_frame', sourceId: 'f1', newId: 'f1-copy', dx: 48, dy: 48 },
      { op: 'update_frame_meta', frameId: 'f1', title: 'Renamed', position: { x: 80, y: 80 } },
      { op: 'update_frame_content', frameId: 'f1', patch: { notes: 'updated' } },
      { op: 'add_connection', connection: { id: 'c2', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' } },
      { op: 'update_connection', connectionId: 'c1', label: 'Next' },
      { op: 'remove_connection', connectionId: 'c1' },
      { op: 'set_frame_parent', childId: 'f2', parentId: 'f1' },
    ];
    for (const op of validOps) {
      expect(PatchOperationSchema.safeParse(op).success).toBe(true);
    }

    const invalidOps = [
      { op: 'add_frame' },
      { op: 'remove_frame' },
      { op: 'duplicate_frame', sourceId: 'f1' },
      { op: 'update_frame_meta', frameId: 'f1', rogue: true },
      { op: 'update_frame_content', frameId: 'f1' },
      { op: 'add_connection', connection: { id: 'c2', toFrameId: 'f2', type: 'sequence' } },
      { op: 'update_connection', label: 'Missing ID' },
      { op: 'remove_connection' },
      { op: 'set_frame_parent', parentId: 'f1' },
    ];
    for (const op of invalidOps) {
      expect(PatchOperationSchema.safeParse(op).success).toBe(false);
    }

    expect(
      PatchVariantInputSchema.safeParse({
        variantId: 'v1',
        label: 'L',
        rationale: 'R',
        tradeOffs: 'T',
        personaId: 'INVALID CAPS!',
        operations: [{ op: 'remove_frame', frameId: 'f1' }],
      }).success,
    ).toBe(false);

    expect(
      PatchVariantInputSchema.safeParse({
        variantId: 'v1',
        label: 'L',
        rationale: 'R',
        tradeOffs: 'T',
        stanceLabel: 'Line 1\nLine 2',
        operations: [{ op: 'remove_frame', frameId: 'f1' }],
      }).success,
    ).toBe(false);

    // Core validator parity on the exact same bad proposal
    const coreBad = validatePatchProposalStructure({
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      domain: 'rpg',
      projectId: 'p1',
      basePackDigest: 'short',
      baseUpdatedAt: '2026-12-28T00:00:00Z',
      createdAt: '2026-12-28T00:01:00Z',
      variants: [
        { variantId: 'v1', label: 'L', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'remove_frame' }] },
        { variantId: 'v2', label: 'L', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'remove_connection' }] },
      ],
    });
    expect(coreBad.ok).toBe(false);

    // Live MCP: allowWrite=true, allowOverwrite=false rejects overwrite with CLI_OVERWRITE_REFUSED
    // AND validates marketing project handoff against storyboard://schemas/project-campaign-handoff
    const noOverwrite = await connectClientServer({ allowWrite: true, allowOverwrite: false });
    try {
      const mktInit = await noOverwrite.client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'marketing',
          templateId: 'product_launch',
          title: 'MCP Launch',
          outPath: 'mkt.storyboard.json',
        },
      });
      expect(mktInit.isError).toBeFalsy();
      expect(TOOL_OUTPUT_SCHEMAS.storyboard_init_pack.safeParse(mktInit.structuredContent).success).toBe(true);

      const mktHandoff = await noOverwrite.client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'mkt.storyboard.json',
          format: 'json',
          outPath: 'mkt.handoff.json',
        },
      });
      expect(mktHandoff.isError).toBeFalsy();
      expect(TOOL_OUTPUT_SCHEMAS.storyboard_handoff.safeParse(mktHandoff.structuredContent).success).toBe(true);

      const schemaRes = await noOverwrite.client.readResource({
        uri: 'storyboard://schemas/project-campaign-handoff',
      });
      const schemaDoc = JSON.parse((schemaRes.contents[0] as { text: string }).text) as { $id: string };
      const handoffPayload = (mktHandoff.structuredContent as { handoff: { $schema: string } }).handoff;
      expect(handoffPayload.$schema).toBe(schemaDoc.$id);

      // Overwrite attempt without allowOverwrite fails with CLI_OVERWRITE_REFUSED
      const refusedOverwrite = await noOverwrite.client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'mkt.storyboard.json',
          format: 'json',
          outPath: 'mkt.handoff.json',
          overwrite: true,
        },
      });
      expect(refusedOverwrite.isError).toBe(true);
      expect((refusedOverwrite.structuredContent as { error: { code: string } }).error.code).toBe(
        'CLI_OVERWRITE_REFUSED',
      );

      // Malformed patch operation rejected at MCP input validation layer
      const badPatchCall = await noOverwrite.client.callTool({
        name: 'storyboard_propose_patch',
        arguments: {
          packPath: 'mkt.storyboard.json',
          variants: [
            { variantId: 'a', label: 'A', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'remove_frame' }] },
            { variantId: 'b', label: 'B', rationale: 'R', tradeOffs: 'T', operations: [{ op: 'remove_frame', frameId: 'f1' }] },
          ],
        },
      });
      expect(badPatchCall.isError).toBe(true);
    } finally {
      await noOverwrite.close();
    }

    // With allowOverwrite=true, overwrite: true succeeds!
    const withOverwrite = await connectClientServer({ allowWrite: true, allowOverwrite: true });
    try {
      const okOverwrite = await withOverwrite.client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'mkt.storyboard.json',
          format: 'json',
          outPath: 'mkt.handoff.json',
          overwrite: true,
        },
      });
      expect(okOverwrite.isError).toBeFalsy();
      expect(TOOL_OUTPUT_SCHEMAS.storyboard_handoff.safeParse(okOverwrite.structuredContent).success).toBe(true);
    } finally {
      await withOverwrite.close();
    }
  });
});
