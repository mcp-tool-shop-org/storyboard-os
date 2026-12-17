// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/mcp — saltglassC4.test.ts ────────────────────────────────
//
// Project Saltglass Post-C4 verification suite exercising `@storyboard-os/mcp`
// (`createStoryboardMcpServer` over linked Client ↔ Server transport) across
// all 4 Storyboard OS verticals:
//   1. Negative Post-C4 seawall: raw `.storyboard.json` Project Pack and
//      `.storyboard-patch.json` Contrastive Patch Proposal rejected by
//      `storyboard_compile` with `COMPILE_WRONG_ARTIFACT_KIND`.
//   2. RPG `storyboard_handoff` -> `storyboard_compile`:
//      - `godot-tres` (`format=3` `.tres` resource)
//      - `world-forge` (`v1.1.0` pack preserving `flag:sluice_unlocked=true`)
//   3. Screenplay `storyboard_handoff` -> `storyboard_compile`:
//      - `fountain` preserving paired dual dialogue (`^`)
//      - `fdx` Final Draft XML (`Version="5"` + `<DualDialogue>`)
//   4. Cinematic `storyboard_handoff` (`formatVersion: 3`) -> `storyboard_compile`:
//      - `unreal-sequencer` contiguous integer-tick JSON
//      - `otio` OpenTimelineIO `Timeline.1` @ 24 fps
//   5. Marketing `storyboard_handoff` (acyclic after breaking 3-node SCC loop)
//      -> `storyboard_compile`:
//      - `tasks-json` (`marketing-task-manifest`)
//      - `tasks-csv` neutralizing adversarial `=cmd|' /C calc'!A0` per OWASP.
// ─────────────────────────────────────────────────────────────────────────────

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { createStoryboardMcpServer } from './index';

let workDir: string;

beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), 'sb-mcp-saltglass-'));
});

afterEach(() => {
  rmSync(workDir, { recursive: true, force: true });
});

async function connectSaltglassMcp() {
  const server = createStoryboardMcpServer({
    workspaceDir: workDir,
    allowWrite: true,
    allowOverwrite: true,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'saltglass-verifier', version: '1.8.1' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    async close() {
      await client.close();
      await server.close();
    },
  };
}

describe('Project Saltglass — @storyboard-os/mcp Post-C4 Cross-Vertical Suite', () => {
  it('1. enforces Negative Post-C4 gate: rejects raw .storyboard.json packs and .storyboard-patch.json proposals with COMPILE_WRONG_ARTIFACT_KIND', async () => {
    const { client, close } = await connectSaltglassMcp();
    try {
      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'rpg',
          templateId: 'quest_flow',
          title: 'Saltglass Sluice',
          outPath: 'saltglass-rpg.storyboard.json',
        },
      });

      const packRaw = JSON.parse(
        readFileSync(join(workDir, 'saltglass-rpg.storyboard.json'), 'utf8'),
      ) as { project: { storyboard: { frames: Array<{ id: string }> } } };
      const firstFrameId = packRaw.project.storyboard.frames[0].id;

      const proposed = await client.callTool({
        name: 'storyboard_propose_patch',
        arguments: {
          packPath: 'saltglass-rpg.storyboard.json',
          proposalId: 'prop-saltglass-c4-check',
          outPath: 'saltglass-rpg.storyboard-patch.json',
          variants: [
            {
              variantId: 'var-a',
              label: 'Belfry Captivity',
              rationale: 'Fail-forward ransom path',
              tradeOffs: 'Adds ransom debt',
              personaId: 'quest-architect',
              stanceLabel: 'Fail-Forward Belfry Captivity',
              operations: [{ op: 'update_frame_meta', frameId: firstFrameId, title: 'Flooded Sluice' }],
            },
            {
              variantId: 'var-b',
              label: 'Civic Tithe Scapegoat',
              rationale: 'Escalates civic warrant',
              tradeOffs: 'Closes watch faction',
              personaId: 'grimdark-lorekeeper',
              stanceLabel: 'Civic Tithe Scapegoat',
              operations: [{ op: 'duplicate_frame', sourceId: firstFrameId, newId: 'rpg-dup-beat' }],
            },
          ],
        },
      });
      expect(proposed.isError).toBeFalsy();

      // Raw .storyboard.json Project Pack -> COMPILE_WRONG_ARTIFACT_KIND
      const packCompile = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'saltglass-rpg.storyboard.json',
          domain: 'rpg',
          target: 'godot-tres',
        },
      });
      expect(packCompile.isError).toBe(true);
      expect((packCompile.structuredContent as { error: { code: string } }).error.code).toBe(
        'COMPILE_WRONG_ARTIFACT_KIND',
      );

      // Raw .storyboard-patch.json Proposal -> COMPILE_WRONG_ARTIFACT_KIND
      const patchCompile = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'saltglass-rpg.storyboard-patch.json',
          domain: 'rpg',
          target: 'world-forge',
        },
      });
      expect(patchCompile.isError).toBe(true);
      expect((patchCompile.structuredContent as { error: { code: string } }).error.code).toBe(
        'COMPILE_WRONG_ARTIFACT_KIND',
      );
    } finally {
      await close();
    }
  });

  it('2. compiles RPG storyboard_handoff into Godot format=3 .tres and World Forge v1.1.0 pack with flag:sluice_unlocked=true', async () => {
    const { client, close } = await connectSaltglassMcp();
    try {
      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'rpg',
          templateId: 'quest_branch',
          title: 'The Saltglass Sluice',
          outPath: 'rpg.storyboard.json',
        },
      });

      // Enrich RPG pack with `flag:sluice_unlocked=true` state transition and encounter combatSpec
      const rpgPackPath = join(workDir, 'rpg.storyboard.json');
      const rpgPack = JSON.parse(readFileSync(rpgPackPath, 'utf8')) as {
        project: {
          storyboard: {
            frames: Array<{
              id: string;
              type: string;
              content: Record<string, unknown>;
            }>;
          };
        };
      };
      rpgPack.project.storyboard.frames[0].content.stateChanges = ['flag:sluice_unlocked=true'];
      const encounterFrame =
        rpgPack.project.storyboard.frames.find((f) => f.type === 'encounter') ??
        rpgPack.project.storyboard.frames[1];
      encounterFrame.type = 'encounter';
      encounterFrame.content.combatSpec = {
        anticipation: 'Sluice chain wind-up (14f)',
        hit: 'Rust-iron gate slam',
        followThrough: 'Brine spray stagger',
        recovery: '22f guard reset',
        ability: { id: 'res://abilities/sluice_breaker.tres', ap: 2 },
      };
      writeFileSync(rpgPackPath, JSON.stringify(rpgPack, null, 2), 'utf8');

      const handoffRes = await client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'rpg.storyboard.json',
          format: 'json',
          outPath: 'rpg.handoff.json',
          overwrite: true,
        },
      });
      expect(handoffRes.isError).toBeFalsy();
      expect((handoffRes.structuredContent as { formatVersion: number }).formatVersion).toBe(1);

      const tresRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'rpg.handoff.json',
          domain: 'rpg',
          target: 'godot-tres',
          outPath: 'saltglass_combat.tres',
          overwrite: true,
        },
      });
      expect(tresRes.isError).toBeFalsy();
      const tresText = (tresRes.structuredContent as { content: string }).content;
      expect(tresText).toContain('[gd_resource type="Resource" script_class="QuestCombatPack"');
      expect(tresText).toContain('format=3]');
      expect(tresText).toContain('res://abilities/sluice_breaker.tres');

      const wfRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'rpg.handoff.json',
          domain: 'rpg',
          target: 'world-forge',
          outPath: 'saltglass.world-forge.json',
          overwrite: true,
        },
      });
      expect(wfRes.isError).toBeFalsy();
      const wfPack = JSON.parse((wfRes.structuredContent as { content: string }).content) as {
        format: string;
        schemaVersion: string;
        nodes: Record<string, { state: string[] }>;
        zones: unknown[];
        triggers: Array<{ emitsFlags: string[] }>;
      };
      expect(wfPack.format).toBe('world-forge-pack');
      expect(wfPack.schemaVersion).toBe('1.1.0');
      expect(wfPack.zones.length).toBeGreaterThan(0);
      const allNodeStates = Object.values(wfPack.nodes).flatMap((n) => n.state);
      expect(allNodeStates).toContain('flag:sluice_unlocked=true');
    } finally {
      await close();
    }
  });

  it('3. compiles Screenplay storyboard_handoff into Fountain (preserving dual dialogue) and Final Draft FDX (Version="5")', async () => {
    const { client, close } = await connectSaltglassMcp();
    try {
      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'screenplay',
          templateId: 'tv_pilot_cold_open',
          title: 'Saltglass Harbour Pilot',
          outPath: 'screenplay.storyboard.json',
        },
      });

      // Inject paired dual dialogue blocks onto the opening scene
      const spPackPath = join(workDir, 'screenplay.storyboard.json');
      const spPack = JSON.parse(readFileSync(spPackPath, 'utf8')) as {
        project: {
          storyboard: {
            frames: Array<{
              content: {
                slugline?: string;
                characters?: string[];
                dialogueBlocks?: Array<{
                  speaker: string;
                  parenthetical?: string;
                  lines: string[];
                  dual?: boolean;
                }>;
              };
            }>;
          };
        };
      };
      spPack.project.storyboard.frames[0].content.slugline = 'INT. SALTGLASS BELFRY - NIGHT';
      spPack.project.storyboard.frames[0].content.characters = ['MARA', 'WARDEN VAYNE'];
      spPack.project.storyboard.frames[0].content.dialogueBlocks = [
        {
          speaker: 'MARA',
          lines: ['Drop the sluice bar before the tide takes the lower ward!'],
        },
        {
          speaker: 'WARDEN VAYNE',
          parenthetical: 'over the bell roar',
          lines: ['The lower ward pays its tithe first!'],
          dual: true,
        },
      ];
      writeFileSync(spPackPath, JSON.stringify(spPack, null, 2), 'utf8');

      const hoRes = await client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'screenplay.storyboard.json',
          format: 'json',
          outPath: 'screenplay.handoff.json',
          overwrite: true,
        },
      });
      expect(hoRes.isError).toBeFalsy();

      const fountainRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'screenplay.handoff.json',
          domain: 'screenplay',
          target: 'fountain',
          outPath: 'saltglass.fountain',
          overwrite: true,
        },
      });
      expect(fountainRes.isError).toBeFalsy();
      const fountainText = (fountainRes.structuredContent as { content: string }).content;
      expect(fountainText).toContain('INT. SALTGLASS BELFRY - NIGHT');
      expect(fountainText).toContain('MARA');
      expect(fountainText).toContain('WARDEN VAYNE ^');

      const fdxRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'screenplay.handoff.json',
          domain: 'screenplay',
          target: 'fdx',
          outPath: 'saltglass.fdx',
          overwrite: true,
        },
      });
      expect(fdxRes.isError).toBeFalsy();
      const fdxXml = (fdxRes.structuredContent as { content: string }).content;
      expect(fdxXml).toContain('<FinalDraft DocumentType="Script" Template="No" Version="5">');
      expect(fdxXml).toContain('<DualDialogue>');
      expect(fdxXml).not.toContain('<!DOCTYPE');
    } finally {
      await close();
    }
  });

  it('4. compiles Cinematic storyboard_handoff (formatVersion: 3) into Unreal Sequencer integer-tick JSON and OpenTimelineIO Timeline.1 @ 24 fps', async () => {
    const { client, close } = await connectSaltglassMcp();
    try {
      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'cinematic',
          templateId: 'trailer_flow',
          title: 'Saltglass Reveal Trailer',
          outPath: 'cinematic.storyboard.json',
        },
      });

      const hoRes = await client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'cinematic.storyboard.json',
          format: 'json',
          outPath: 'cinematic.brief.json',
          overwrite: true,
        },
      });
      expect(hoRes.isError).toBeFalsy();
      expect((hoRes.structuredContent as { formatVersion: number }).formatVersion).toBe(3);

      const unrealRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'cinematic.brief.json',
          domain: 'cinematic',
          target: 'unreal-sequencer',
          outPath: 'saltglass.sequencer.json',
          overwrite: true,
        },
      });
      expect(unrealRes.isError).toBeFalsy();
      const unrealManifest = JSON.parse(
        (unrealRes.structuredContent as { content: string }).content,
      ) as {
        kind: string;
        sourceFormatVersion: number;
        fps: number;
        tickResolution: number;
        totalFrames: number;
        totalTicks: number;
        cameraCuts: Array<{
          startFrame: number;
          endFrameExclusive: number;
          startTick: number;
          endTickExclusive: number;
        }>;
      };
      expect(unrealManifest.kind).toBe('unreal-sequencer-manifest');
      expect(unrealManifest.sourceFormatVersion).toBe(3);
      expect(unrealManifest.fps).toBe(24);
      expect(Number.isInteger(unrealManifest.totalTicks)).toBe(true);
      expect(unrealManifest.cameraCuts.length).toBeGreaterThan(0);
      for (let i = 0; i < unrealManifest.cameraCuts.length; i++) {
        const cut = unrealManifest.cameraCuts[i];
        expect(Number.isInteger(cut.startTick)).toBe(true);
        expect(Number.isInteger(cut.endTickExclusive)).toBe(true);
        expect(cut.endTickExclusive).toBeGreaterThan(cut.startTick);
        if (i > 0) {
          expect(cut.startTick).toBe(unrealManifest.cameraCuts[i - 1].endTickExclusive);
          expect(cut.startFrame).toBe(unrealManifest.cameraCuts[i - 1].endFrameExclusive);
        }
      }

      const otioRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'cinematic.brief.json',
          domain: 'cinematic',
          target: 'otio',
          outPath: 'saltglass.otio',
          overwrite: true,
        },
      });
      expect(otioRes.isError).toBeFalsy();
      const otioDoc = JSON.parse((otioRes.structuredContent as { content: string }).content) as {
        OTIO_SCHEMA: string;
        global_start_time: { OTIO_SCHEMA: string; rate: number; value: number };
        tracks: {
          OTIO_SCHEMA: string;
          children: Array<{
            OTIO_SCHEMA: string;
            children: Array<{
              OTIO_SCHEMA: string;
              source_range: { duration: { rate: number; value: number } };
            }>;
          }>;
        };
      };
      expect(otioDoc.OTIO_SCHEMA).toBe('Timeline.1');
      expect(otioDoc.global_start_time.rate).toBe(24);
      expect(otioDoc.tracks.OTIO_SCHEMA).toBe('Stack.1');
      const videoTrack = otioDoc.tracks.children[0];
      expect(videoTrack.OTIO_SCHEMA).toBe('Track.1');
      expect(videoTrack.children.length).toBe(unrealManifest.cameraCuts.length);
      for (const clip of videoTrack.children) {
        expect(clip.OTIO_SCHEMA).toBe('Clip.1');
        expect(clip.source_range.duration.rate).toBe(24);
        expect(Number.isInteger(clip.source_range.duration.value)).toBe(true);
      }
    } finally {
      await close();
    }
  });

  it("5. detects & breaks a 3-node Marketing SCC loop, then compiles acyclic storyboard_handoff into tasks-json and OWASP-neutralized tasks-csv (=cmd|' /C calc'!A0)", async () => {
    const { client, close } = await connectSaltglassMcp();
    try {
      await client.callTool({
        name: 'storyboard_init_pack',
        arguments: {
          domain: 'marketing',
          templateId: 'product_launch',
          title: 'Saltglass Launch Campaign',
          outPath: 'marketing.storyboard.json',
        },
      });

      const mktPackPath = join(workDir, 'marketing.storyboard.json');
      const mktPack = JSON.parse(readFileSync(mktPackPath, 'utf8')) as {
        project: {
          storyboard: {
            frames: Array<{
              id: string;
              type: string;
              title: string;
              content: {
                implementationChecklist?: string[];
              };
            }>;
            connections: Array<{
              id: string;
              fromFrameId: string;
              toFrameId: string;
              type: string;
            }>;
          };
        };
      };

      // Inject adversarial OWASP CSV formula injection payload + a 3-node pre-launch SCC loop first
      const preLaunchFrames = mktPack.project.storyboard.frames.filter(
        (f) => f.type !== 'measurement' && f.type !== 'follow_up',
      );
      const [nA, nB, nC] = preLaunchFrames;
      nA.content.implementationChecklist = [
        "=cmd|' /C calc'!A0",
        '+SUM(1,1)',
      ];
      mktPack.project.storyboard.connections.push(
        { id: 'scc-1', fromFrameId: nA.id, toFrameId: nB.id, type: 'requires_approval' },
        { id: 'scc-2', fromFrameId: nB.id, toFrameId: nC.id, type: 'requires_approval' },
        { id: 'scc-3-back', fromFrameId: nC.id, toFrameId: nA.id, type: 'requires_approval' },
      );
      writeFileSync(mktPackPath, JSON.stringify(mktPack, null, 2), 'utf8');

      // Verify `storyboard_signals` flags the 3-node Tarjan SCC pre-launch cycle
      const cyclicSignals = await client.callTool({
        name: 'storyboard_signals',
        arguments: { packPath: 'marketing.storyboard.json' },
      });
      expect(cyclicSignals.isError).toBeFalsy();
      const cyclicReadiness = (
        cyclicSignals.structuredContent as {
          signals: { launchReadiness: { dependencyCycleFrameIds: string[] } };
        }
      ).signals.launchReadiness;
      expect(cyclicReadiness.dependencyCycleFrameIds).toEqual(
        expect.arrayContaining([nA.id, nB.id, nC.id]),
      );

      // Break the 3-node SCC back-edge (`scc-3-back`) -> confirm acyclic forward DAG
      mktPack.project.storyboard.connections = mktPack.project.storyboard.connections.filter(
        (c) => c.id !== 'scc-3-back',
      );
      writeFileSync(mktPackPath, JSON.stringify(mktPack, null, 2), 'utf8');

      const acyclicSignals = await client.callTool({
        name: 'storyboard_signals',
        arguments: { packPath: 'marketing.storyboard.json' },
      });
      expect(acyclicSignals.isError).toBeFalsy();
      const acyclicReadiness = (
        acyclicSignals.structuredContent as {
          signals: { launchReadiness: { dependencyCycleFrameIds: string[] } };
        }
      ).signals.launchReadiness;
      expect(acyclicReadiness.dependencyCycleFrameIds).toEqual([]);

      // Export C4 Handoff JSON and compile to `tasks-json` + `tasks-csv`
      const hoRes = await client.callTool({
        name: 'storyboard_handoff',
        arguments: {
          packPath: 'marketing.storyboard.json',
          format: 'json',
          outPath: 'marketing.handoff.json',
          overwrite: true,
        },
      });
      expect(hoRes.isError).toBeFalsy();

      const jsonRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'marketing.handoff.json',
          domain: 'marketing',
          target: 'tasks-json',
          outPath: 'saltglass.tasks.json',
          overwrite: true,
        },
      });
      expect(jsonRes.isError).toBeFalsy();
      const taskManifest = JSON.parse((jsonRes.structuredContent as { content: string }).content) as {
        kind: string;
        sourceFormatVersion: number;
        tasks: Array<{ description: string }>;
      };
      expect(taskManifest.kind).toBe('marketing-task-manifest');
      expect(taskManifest.sourceFormatVersion).toBe(1);
      expect(taskManifest.tasks.some((t) => t.description === "=cmd|' /C calc'!A0")).toBe(true);

      const csvRes = await client.callTool({
        name: 'storyboard_compile',
        arguments: {
          handoffPath: 'marketing.handoff.json',
          domain: 'marketing',
          target: 'tasks-csv',
          outPath: 'saltglass.tasks.csv',
          overwrite: true,
        },
      });
      expect(csvRes.isError).toBeFalsy();
      const csvText = (csvRes.structuredContent as { content: string }).content;
      // Adversarial formula payloads MUST be neutralized with a leading apostrophe inside RFC 4180 quotes
      expect(csvText).toContain('"\'=cmd|\' /C calc\'!A0"');
      expect(csvText).toContain('"\'+SUM(1,1)"');
      expect(csvText).not.toContain('"=cmd|');
    } finally {
      await close();
    }
  });
});
