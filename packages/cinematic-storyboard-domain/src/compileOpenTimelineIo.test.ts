// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createCinematicStoryboard } from './templates';
import { generateProductionBrief } from './handoff';
import { compileToOpenTimelineIoJson } from './compileOpenTimelineIo';

describe('Cinematic Post-C4 compileToOpenTimelineIoJson (.otio) (#77)', () => {
  it('compiles all 3 Gold templates into valid Timeline.1 OTIO JSON with integer RationalTime frames', () => {
    for (const tid of ['trailer_flow', 'cutscene_sequence', 'explainer_video'] as const) {
      const board = createCinematicStoryboard(tid);
      const brief = generateProductionBrief(board);
      const res = compileToOpenTimelineIoJson(JSON.stringify(brief), { fps: 24 });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.artifact.OTIO_SCHEMA).toBe('Timeline.1');
        expect(res.artifact.global_start_time).toEqual({
          OTIO_SCHEMA: 'RationalTime.1',
          rate: 24,
          value: 0,
        });
        expect(res.artifact.tracks.OTIO_SCHEMA).toBe('Stack.1');
        expect(res.artifact.tracks.children).toHaveLength(1);

        const track = res.artifact.tracks.children[0];
        expect(track.OTIO_SCHEMA).toBe('Track.1');
        expect(track.kind).toBe('Video');
        expect(track.children).toHaveLength(brief.shots.length);

        let sumFrames = 0;
        for (const clip of track.children) {
          expect(clip.OTIO_SCHEMA).toBe('Clip.1');
          expect(Number.isInteger(clip.source_range.duration.value)).toBe(true);
          expect(clip.source_range.duration.value).toBeGreaterThan(0);
          expect(clip.source_range.duration.rate).toBe(24);
          sumFrames += clip.source_range.duration.value;
        }
        expect(res.artifact.metadata['storyboard-os'].totalFrames).toBe(sumFrames);
        expect(res.artifact.metadata['storyboard-os'].sourceFormatVersion).toBe(3);
      }
    }
  });

  it('emits DURATION_UNPARSED_DEFAULTED, OPTICS_PARTIAL_NO_COERCE, and MISSING_MEDIA_PLACEHOLDER notices accurately', () => {
    const board = createCinematicStoryboard('trailer_flow');
    const first = board.frames[0];
    first.content.durationEstimate = 'TBD';
    first.content.shotSize = 'MCU';
    delete first.content.lensMm;
    delete first.content.fovDeg;
    first.content.requiredAssets = [];
    first.content.continuityRequirements = ['Keep lantern in left hand'];
    first.content.vfxRequirements = ['Ember particles'];
    first.content.audioRequirements = ['Low rumble'];
    first.content.dialogue = ['Hold the gate!'];

    const brief = generateProductionBrief(board);
    // Test invalid fps / fallbackShotSeconds fallbacks + explicit valid options
    const defaultedOpts = compileToOpenTimelineIoJson(brief, { fps: -5, fallbackShotSeconds: Number.NaN });
    expect(defaultedOpts.ok).toBe(true);
    if (defaultedOpts.ok) {
      expect(defaultedOpts.artifact.metadata['storyboard-os'].fps).toBe(24);
    }

    const res = compileToOpenTimelineIoJson(brief, { fps: 30, fallbackShotSeconds: 2.5 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.fidelity.lossless).toBe(false);
      const codes = new Set(res.fidelity.notices.map(n => n.code));
      expect(codes.has('DURATION_UNPARSED_DEFAULTED')).toBe(true);
      expect(codes.has('OPTICS_PARTIAL_NO_COERCE')).toBe(true);
      expect(codes.has('MISSING_MEDIA_PLACEHOLDER')).toBe(true);

      const clip0 = res.artifact.tracks.children[0].children.find(
        c => c.metadata['storyboard-os'].frameId === first.id,
      )!;
      expect(clip0.source_range.duration.value).toBe(75); // 2.5s * 30fps
      expect(clip0.media_reference.OTIO_SCHEMA).toBe('MissingReference.1');
      expect(clip0.metadata['storyboard-os'].camera.focalLengthMm).toBeNull();
      expect(clip0.metadata['storyboard-os'].camera.fieldOfViewDeg).toBeNull();
      expect(clip0.markers.map(m => m.name).sort()).toEqual(['AUDIO', 'CONTINUITY', 'DIALOGUE', 'VFX']);
    }
  });

  it('rejects Project Packs (COMPILE_WRONG_ARTIFACT_KIND), raw Storyboards, legacy versions, and strict blocked shots', () => {
    const packRes = compileToOpenTimelineIoJson({
      kind: 'storyboard-project-pack',
      schemaVersion: 1,
      domain: 'cinematic',
    });
    expect(packRes.ok).toBe(false);
    if (!packRes.ok) expect(packRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const patchRes = compileToOpenTimelineIoJson({
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
    });
    expect(patchRes.ok).toBe(false);
    if (!patchRes.ok) expect(patchRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const rawBoard = createCinematicStoryboard('cutscene_sequence');
    const boardRes = compileToOpenTimelineIoJson(rawBoard);
    expect(boardRes.ok).toBe(false);
    if (!boardRes.ok) expect(boardRes.issues[0].code).toBe('COMPILE_WRONG_ARTIFACT_KIND');

    const badJson = compileToOpenTimelineIoJson('{truncated');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.issues[0].code).toBe('COMPILE_INVALID_JSON');

    const blockedBoard = createCinematicStoryboard('trailer_flow');
    const baseBrief = generateProductionBrief(blockedBoard);
    const blockedBrief = {
      ...baseBrief,
      shots: [{ ...baseBrief.shots[0], status: 'blocked' }, ...baseBrief.shots.slice(1)],
      readySummary: { ...baseBrief.readySummary, blocked: 1 },
    };
    const strictRes = compileToOpenTimelineIoJson(blockedBrief, { strict: true });
    expect(strictRes.ok).toBe(false);
    if (!strictRes.ok) expect(strictRes.issues[0].code).toBe('COMPILE_BLOCKED_FRAMES');
  });

  it('never throws on arbitrary untrusted inputs', () => {
    fc.assert(
      fc.property(fc.anything(), raw => {
        const res = compileToOpenTimelineIoJson(raw);
        expect(typeof res.ok).toBe('boolean');
      }),
      { numRuns: 150 },
    );
  });
});
