// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── worldForge.test.ts ──────────────────────────────────────────────────────
//
// F-b82a6045: one-way world-forge pack adapter from schema-valid
// QuestHandoff / ProjectHandoff. Pack layout lives in the adapter.
//
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  compileHandoffToWorldForgePack,
  WORLD_FORGE_PACK_FORMAT,
  WORLD_FORGE_PACK_VERSION,
} from './worldForge';
import { generateHandoff, generateProjectHandoff } from './handoff';
import { HandoffEnvelopeError } from './handoffValidate';
import { createProject, updateFrameContent } from './project';
import { createStoryboardFromTemplate } from './templates';
import type { Storyboard, StoryboardFrame } from './schema';

function makeFrame(
  id: string,
  type: StoryboardFrame['type'],
  content: StoryboardFrame['content'] = {},
): StoryboardFrame {
  return {
    id,
    type,
    title: `Frame ${id}`,
    summary: `Summary for ${id}`,
    position: { x: 0, y: 0 },
    size: { width: 180, height: 140 },
    content,
    annotations: [],
  };
}

function makeBoard(frames: StoryboardFrame[]): Storyboard {
  return { id: 'board-1', title: 'Test Board', frames, connections: [] };
}

describe('compileHandoffToWorldForgePack (F-b82a6045)', () => {
  it('compiles a quest_branch handoff into adapter-owned pack layout', () => {
    const board = createStoryboardFromTemplate('quest_branch', {
      id: 'archive',
      title: 'The Archive Window',
    });
    const pack = compileHandoffToWorldForgePack(generateHandoff(board));
    expect(pack.format).toBe(WORLD_FORGE_PACK_FORMAT);
    expect(pack.version).toBe(WORLD_FORGE_PACK_VERSION);
    expect(pack.source.kind).toBe('quest');
    expect(pack.quest.id).toBe('archive');
    expect(pack.quest.beatOrder).toHaveLength(board.frames.length);
    expect(Object.keys(pack.nodes)).toHaveLength(board.frames.length);
    const decision = pack.nodes['archive-decision-point'];
    expect(decision.type).toBe('choice');
    expect(decision.branches.length).toBeGreaterThanOrEqual(3);
    expect(pack.combat).toEqual({});
    expect(pack.quest).not.toHaveProperty('parentFrameId');
    expect(JSON.stringify(pack)).not.toContain('parentFrameId');
  });

  it('puts combatSpec into pack.combat, not onto node layout', () => {
    const board = makeBoard([
      makeFrame('enc-1', 'encounter', {
        combatSpec: {
          anticipation: 'Wind up',
          ability: { id: 'res://abilities/cleave.tres', ap: 3 },
        },
      }),
    ]);
    const pack = compileHandoffToWorldForgePack(generateHandoff(board));
    expect(pack.nodes['enc-1']).not.toHaveProperty('combatSpec');
    expect(pack.combat['enc-1']).toEqual({
      beatId: 'enc-1',
      anticipation: 'Wind up',
      ability: { resourceId: 'res://abilities/cleave.tres', ap: 3 },
    });
  });

  it('accepts a schema-valid ProjectHandoff', () => {
    let project = createProject({ title: 'P', templateId: 'quest_flow' });
    const encounter = project.storyboard.frames.find(f => f.type === 'encounter')!;
    project = updateFrameContent(project, encounter.id, {
      combatSpec: { recovery: 'Step back' },
    });
    const pack = compileHandoffToWorldForgePack(generateProjectHandoff(project));
    expect(pack.source.kind).toBe('project');
    expect(pack.source.projectId).toBe(project.id);
    expect(pack.combat[encounter.id]?.recovery).toBe('Step back');
  });

  it('throws on schema-invalid JSON', () => {
    expect(() => compileHandoffToWorldForgePack({ format: 'world-forge-pack' })).toThrow(
      HandoffEnvelopeError,
    );
  });

  it('does not export a reverse-import', async () => {
    const mod = await import('./worldForge');
    expect(mod).not.toHaveProperty('importWorldForgePack');
    expect(mod).not.toHaveProperty('packToStoryboard');
  });

  it('emits v1.1.0 spatial zones, 2.5D strata, triggers, engine-fidelity encounters, gates, playerStart, and advisories', () => {
    const frames: StoryboardFrame[] = [
      {
        ...makeFrame('hook-chapel', 'hook', {
          entryConditions: ['quest_started == true'],
          stateChanges: ['chapel_entered = true'],
          involvedCharacters: ['Sister Maren', 'Relic Merchant'],
          requiredAssets: ['zone:chapel-threshold', 'item:iron_seal'],
        }),
        title: 'Chapel Threshold',
        summary: 'Upper balcony overlooking the flooded archive.',
      },
      {
        ...makeFrame('parley-enc', 'encounter', {
          entryConditions: ['item:iron_seal', 'chapel_entered == true'],
          stateChanges: ['warden_persuaded = true'],
          involvedCharacters: ['Vault Warden'],
          involvedFactions: ['Order of the Seal'],
        }),
        title: 'Negotiate with Warden',
        summary: 'Parley at the crypt vault gate to avoid bloodshed.',
        annotations: [{ id: 'a1', type: 'designer_note', text: 'zone: Flooded Crypt Vault' }],
      },
      {
        ...makeFrame('boss-enc', 'encounter', {
          entryConditions: ['warden_persuaded == false'],
          stateChanges: ['archon_defeated = true'],
          combatSpec: {
            anticipation: 'Raise halberd',
            hit: 'Arcing strike',
            ability: { id: 'res://abilities/judgment.tres', ap: 4 },
          },
        }),
        title: 'Archon Boss Clash',
        summary: 'Final boss fight in the deep ruin chamber.',
        annotations: [{ id: 'a2', type: 'danger', text: 'Lethal cleave' }],
      },
      {
        ...makeFrame('npc-epilogue', 'npc_beat', {
          involvedCharacters: ['Sister Maren'],
        }),
        title: 'Epilogue Debrief',
        summary: 'Wilderness road farewell.',
        annotations: [{ id: 'a3', type: 'designer_note', text: 'location: Forest Ridge Trail' }],
      },
    ];
    const board: Storyboard = {
      id: 'q-spatial',
      title: 'Spatial Binding Test',
      frames,
      connections: [
        { id: 'c1', fromFrameId: 'hook-chapel', toFrameId: 'parley-enc', type: 'sequence', label: 'Present Iron Seal' },
        { id: 'c2', fromFrameId: 'parley-enc', toFrameId: 'boss-enc', type: 'fallback', label: 'Talks collapse' },
        { id: 'c3', fromFrameId: 'parley-enc', toFrameId: 'npc-epilogue', type: 'consequence', label: 'Peaceful exit' },
      ],
    };

    const pack = compileHandoffToWorldForgePack(generateHandoff(board));
    expect(pack.schemaVersion).toBe('1.1.0');
    expect(pack.projectId).toBe('q-spatial');
    expect(pack.canonicalBoardDigest).toMatch(/^[0-9a-f]{16}$/);
    expect(pack.playerStart.zoneId).toBe('zone-chapel-threshold');
    expect(pack.zones.length).toBe(3);

    // Spawn + NPC + merchant + item placed cleanly
    const startZone = pack.zones.find(z => z.zoneId === 'zone-chapel-threshold')!;
    expect(startZone.spatial25D.stratumZIndex).toBe(1);
    expect(startZone.entityPlacements.some(p => p.entityKind === 'player_spawn')).toBe(true);
    expect(startZone.entityPlacements.some(p => p.entityKind === 'merchant')).toBe(true);
    expect(startZone.entityPlacements.some(p => p.entityKind === 'item')).toBe(true);

    // Social encounter carries explicit Unreal5 / Godot4 non-drop fidelity + advisory
    const socialEnc = pack.encounters.find(e => e.sourceFrameId === 'parley-enc')!;
    expect(socialEnc.encounterType).toBe('social');
    expect(socialEnc.engineFidelity.unreal5).toBe('dialogue_trigger_volume');
    expect(socialEnc.engineFidelity.godot4).toBe('area2d_interaction_scene');
    expect(socialEnc.defeatFallbackZoneId).toBe('zone-flooded-crypt-vault');
    expect(pack.advisories.some(a => a.code === 'ENCOUNTER_TRANSLATED_FOR_ENGINE')).toBe(true);

    // Boss combat encounter stays native across all 3 engine lanes
    const bossEnc = pack.encounters.find(e => e.sourceFrameId === 'boss-enc')!;
    expect(bossEnc.encounterType).toBe('boss');
    expect(bossEnc.difficultyTier).toBe('boss');
    expect(bossEnc.engineFidelity.unreal5).toBe('native');

    // Cross-zone gates & triggers traced back to source frames
    expect(pack.gates.length).toBeGreaterThanOrEqual(2);
    expect(pack.gates.some(g => g.gateKind === 'key_item')).toBe(true);
    expect(pack.triggers.some(t => t.triggerKind === 'npc_interact' && t.repeatable)).toBe(true);
    expect(pack.traceability['parley-enc'].encounterIds).toContain(socialEnc.encounterId);
    expect(JSON.stringify(pack)).not.toContain('parentFrameId');
  });
});
