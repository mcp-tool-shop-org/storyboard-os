// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createCinematicStoryboard } from './templates';
import { generateProductionBrief } from './handoff';
import { gateProductionBrief } from './compileGate';
import { compileToUnrealSequencerJson } from './compileUnrealSequencer';
import { VERSION } from './version';

describe('Cinematic Post-C4 compileGate & compileToUnrealSequencerJson', () => {
  it('compiles all 3 Gold templates into contiguous integer-tick Unreal Sequencer manifests', () => {
    for (const tid of ['trailer_flow', 'cutscene_sequence', 'explainer_video'] as const) {
      const board = createCinematicStoryboard(tid);
      const brief = generateProductionBrief(board);
      const res = compileToUnrealSequencerJson(JSON.stringify(brief), { fps: 24 });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.artifact.kind).toBe('unreal-sequencer-manifest');
        expect(res.artifact.sourceFormatVersion).toBe(3);
        expect(res.artifact.fps).toBe(24);
        expect(res.artifact.cameraCuts.length).toBe(brief.shots.length);
        // Contiguous integer tick continuity: endTickExclusive[i] === startTick[i+1]
        for (let i = 0; i < res.artifact.cameraCuts.length; i++) {
          const cut = res.artifact.cameraCuts[i];
          expect(Number.isInteger(cut.startFrame)).toBe(true);
          expect(Number.isInteger(cut.endFrameExclusive)).toBe(true);
          expect(Number.isInteger(cut.startTick)).toBe(true);
          expect(Number.isInteger(cut.endTickExclusive)).toBe(true);
          expect(cut.endTickExclusive).toBeGreaterThan(cut.startTick);
          if (i > 0) {
            expect(cut.startTick).toBe(res.artifact.cameraCuts[i - 1].endTickExclusive);
            expect(cut.startFrame).toBe(res.artifact.cameraCuts[i - 1].endFrameExclusive);
          }
        }
        const last = res.artifact.cameraCuts.at(-1);
        expect(res.artifact.totalTicks).toBe(last ? last.endTickExclusive : 0);
      }
    }
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('records DURATION_UNPARSED_DEFAULTED and OPTICS_PARTIAL_NO_COERCE fidelity notices without fabricating focal lengths', () => {
    const board = createCinematicStoryboard('trailer_flow');
    const first = board.frames[0];
    first.content.durationEstimate = 'TBD';
    first.content.shotSize = 'WS';
    delete first.content.lensMm;
    delete first.content.fovDeg;

    const brief = generateProductionBrief(board);
    const res = compileToUnrealSequencerJson(brief, { fps: 30, fallbackShotSeconds: 2 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.fidelity.lossless).toBe(false);
      expect(res.fidelity.notices.some(n => n.code === 'DURATION_UNPARSED_DEFAULTED')).toBe(true);
      expect(res.fidelity.notices.some(n => n.code === 'OPTICS_PARTIAL_NO_COERCE')).toBe(true);
      const firstCut = res.artifact.cameraCuts.find(c => c.frameId === first.id);
      expect(firstCut?.durationSource).toBe('defaulted');
      expect(firstCut?.endFrameExclusive! - firstCut?.startFrame!).toBe(60);
      expect(firstCut?.camera.focalLengthMm).toBeNull();
      expect(firstCut?.camera.fieldOfViewDeg).toBeNull();
    }
  });

  it('rejects Project Packs, raw Storyboards, formatVersion 1/2 legacy briefs, foreign $schema, invalid shapes, and strict blocked shots', () => {
    const packRes = gateProductionBrief({ kind: 'storyboard-project-pack', schemaVersion: 1, domain: 'cinematic' });
    expect(packRes.ok).toBe(false);
    if (!packRes.ok) expect(packRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const rawBoard = createCinematicStoryboard('trailer_flow');
    const boardRes = gateProductionBrief(rawBoard);
    expect(boardRes.ok).toBe(false);
    if (!boardRes.ok) expect(boardRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const badJson = compileToUnrealSequencerJson('{bad');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.issues[0].code).toBe('COMPILE_INVALID_JSON');

    const foreign = gateProductionBrief({
      $schema: 'https://storyboard-os.dev/schemas/rpg/quest-handoff.json',
      formatVersion: 3,
    });
    expect(foreign.ok).toBe(false);
    if (!foreign.ok) expect(foreign.issues[0].code).toBe('COMPILE_SCHEMA_ID_MISMATCH');

    for (const legacyVer of [1, 2, '3', undefined]) {
      const legacyRes = gateProductionBrief({ formatVersion: legacyVer });
      expect(legacyRes.ok).toBe(false);
      if (!legacyRes.ok) expect(legacyRes.issues[0].code).toBe('COMPILE_UNSUPPORTED_FORMAT_VERSION');
    }

    const badShape = compileToUnrealSequencerJson({ formatVersion: 3, title: '' });
    expect(badShape.ok).toBe(false);
    if (!badShape.ok) expect(badShape.issues[0].code).toBe('COMPILE_SCHEMA_INVALID');

    const blockedBoard = createCinematicStoryboard('trailer_flow');
    const baseBrief = generateProductionBrief(blockedBoard);
    const blockedBrief = {
      ...baseBrief,
      shots: [{ ...baseBrief.shots[0], status: 'blocked' }, ...baseBrief.shots.slice(1)],
      readySummary: { ...baseBrief.readySummary, blocked: 1 },
    };
    const strictRes = gateProductionBrief(blockedBrief, { strict: true });
    expect(strictRes.ok).toBe(false);
    if (!strictRes.ok) expect(strictRes.issues[0].code).toBe('COMPILE_BLOCKED_FRAMES');
  });

  it('never throws on arbitrary untrusted inputs', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const res = compileToUnrealSequencerJson(raw);
        expect(typeof res.ok).toBe('boolean');
      }),
      { numRuns: 150 },
    );
  });
});
