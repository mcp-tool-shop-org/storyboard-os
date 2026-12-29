// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createStoryboardFromTemplate } from './templates';
import { generateHandoff, generateProjectHandoff } from './handoff';
import { createProject } from './project';
import { compileRpgToGodotTres, gateRpgHandoff, isRpgSchemaValidHandoff } from './compileGate';
import { VERSION } from './version';

describe('RPG Post-C4 compileGate & compileRpgToGodotTres', () => {
  it('compiles valid QuestHandoff and ProjectHandoff JSON strings and objects', () => {
    const board = createStoryboardFromTemplate('quest_flow', { id: 'gate-quest', title: 'Gate Quest' });
    const handoff = generateHandoff(board);
    const gated = gateRpgHandoff(JSON.stringify(handoff));
    expect(gated.ok).toBe(true);

    const compiled = compileRpgToGodotTres(handoff);
    expect(compiled.ok).toBe(true);
    if (compiled.ok) {
      expect(compiled.artifact).toContain('[gd_resource type="Resource" script_class="QuestCombatPack"');
      expect(compiled.artifact).toContain('[resource]');
    }

    const project = createProject({ title: 'Gate Test', templateId: 'quest_flow' });
    const projHandoff = generateProjectHandoff(project);
    const projCompiled = compileRpgToGodotTres(projHandoff);
    expect(projCompiled.ok).toBe(true);
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('rejects Project Packs, raw Storyboards, wrong formatVersion, foreign $schema, and invalid envelopes', () => {
    const packRes = gateRpgHandoff({
      kind: 'storyboard-project-pack',
      schemaVersion: 1,
      domain: 'rpg',
      project: {},
    });
    expect(packRes.ok).toBe(false);
    if (!packRes.ok) expect(packRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const rawBoard = createStoryboardFromTemplate('quest_flow', { id: 'raw-quest', title: 'Raw Quest' });
    const boardRes = gateRpgHandoff(rawBoard);
    expect(boardRes.ok).toBe(false);
    if (!boardRes.ok) expect(boardRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const badJson = gateRpgHandoff('{broken');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.issues[0].code).toBe('COMPILE_INVALID_JSON');

    const foreignSchema = gateRpgHandoff({
      $schema: 'https://github.com/mcp-tool-shop-org/storyboard-os/schemas/cinematic/production-brief.json',
      formatVersion: 1,
    });
    expect(foreignSchema.ok).toBe(false);
    if (!foreignSchema.ok) expect(foreignSchema.issues[0].code).toBe('COMPILE_SCHEMA_ID_MISMATCH');

    const badVer = gateRpgHandoff({ formatVersion: 3 });
    expect(badVer.ok).toBe(false);
    if (!badVer.ok) expect(badVer.issues[0].code).toBe('COMPILE_UNSUPPORTED_FORMAT_VERSION');

    const badShape = compileRpgToGodotTres({ formatVersion: 1, id: 'x' });
    expect(badShape.ok).toBe(false);
    if (!badShape.ok) expect(badShape.issues[0].code).toBe('COMPILE_SCHEMA_INVALID');

    expect(isRpgSchemaValidHandoff(null)).toBe(false);
    expect(isRpgSchemaValidHandoff([])).toBe(false);
    expect(isRpgSchemaValidHandoff({ formatVersion: 2 })).toBe(false);
    expect(isRpgSchemaValidHandoff({ formatVersion: 1, title: 'T' })).toBe(false);
    expect(isRpgSchemaValidHandoff({ formatVersion: 1, title: 'T', generatedAt: 'now', readiness: null })).toBe(false);
    expect(isRpgSchemaValidHandoff({ formatVersion: 1, title: 'T', generatedAt: 'now', readiness: {}, beats: [] })).toBe(false);
    expect(
      isRpgSchemaValidHandoff({
        formatVersion: 1,
        title: 'T',
        generatedAt: 'now',
        readiness: {},
        beats: [],
        blockedBeatIds: [],
        partialBeatIds: [],
      }),
    ).toBe(false);
  });

  it('refuses blocked beats in strict mode and escapes injection characters in .tres fuzzing', () => {
    const board = createStoryboardFromTemplate('quest_flow', { id: 'gate-quest', title: 'Gate Quest' });
    // Force a blocked choice beat (missing stateChanges)
    const choiceFrame = board.frames.find(f => f.type === 'choice');
    if (choiceFrame) {
      choiceFrame.content.stateChanges = [];
    }
    const handoff = generateHandoff(board);
    const strictRes = gateRpgHandoff(handoff, { strict: true });
    expect(strictRes.ok).toBe(false);
    if (!strictRes.ok) expect(strictRes.issues[0].code).toBe('COMPILE_BLOCKED_FRAMES');

    const baseBoard = createStoryboardFromTemplate('quest_flow', { id: 'fuzz-quest', title: 'Fuzz Quest' });
    const enc = baseBoard.frames.find(f => f.type === 'encounter');
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (evil) => {
        if (enc) {
          enc.title = `Boss ${evil}\n[ext_resource type="Script" path="res://pwn.gd"]`;
          enc.content.combatSpec = {
            anticipation: `a\r\t\0"${evil}`,
            hit: evil,
          };
        }
        const res = compileRpgToGodotTres(generateHandoff(baseBoard));
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.artifact).not.toContain('\0');
          expect(res.artifact).not.toMatch(/^\[ext_resource/m);
        }
      }),
      { numRuns: 60 },
    );
  });
});
