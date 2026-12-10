// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  validateCinematicStoryboard,
  getCinematicBeatStatus,
  parseDurationRange,
  parseDurationSeconds,
  getPublishedSequence,
  indexCinematicNest,
  visibleCinematicBoard,
  AUTHORED_SEQUENCE_IDS,
  type Storyboard,
  type StoryboardFrame,
} from './index';

const cinematicTypeArb = fc.oneof(
  fc.constantFrom(
    'sequence',
    'shot',
    'camera_move',
    'action',
    'dialogue',
    'transition',
    'vfx',
    'audio',
    'edit_beat',
  ),
  fc.constantFrom('toString', 'constructor', 'valueOf', '__proto__', ''),
);

const oddContentArb = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.constant(42),
  fc.record({
    visualDescription: fc.oneof(fc.string(), fc.constant(42), fc.constant(undefined)),
    cameraMovement: fc.oneof(fc.string(), fc.constant(true), fc.constant(undefined)),
    actionNotes: fc.oneof(fc.string(), fc.constant({}), fc.constant(undefined)),
    dialogue: fc.oneof(fc.array(fc.string()), fc.constant(42), fc.constant(undefined)),
    editNotes: fc.oneof(fc.string(), fc.constant([]), fc.constant(undefined)),
    vfxRequirements: fc.oneof(fc.array(fc.string()), fc.constant(123), fc.constant(undefined)),
    audioRequirements: fc.oneof(fc.array(fc.string()), fc.constant('bad'), fc.constant(undefined)),
    durationEstimate: fc.oneof(fc.string(), fc.constant(42), fc.constant(true), fc.constant(undefined)),
    requiredAssets: fc.oneof(fc.array(fc.string()), fc.constant('abc'), fc.constant(undefined)),
    implementationChecklist: fc.oneof(fc.array(fc.string()), fc.constant(99), fc.constant(undefined)),
    testCriteria: fc.oneof(fc.array(fc.string()), fc.constant(null)),
  }),
);

describe('cinematic-storyboard-domain property-based fuzz tests', () => {
  it('validateCinematicStoryboard never throws on prototype frame types or malformed durationEstimate', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.anything(),
          fc.record({
            id: fc.string({ minLength: 1 }),
            title: fc.string({ minLength: 1 }),
            frames: fc.array(
              fc.oneof(
                fc.constant(null),
                fc.record({
                  id: fc.string({ minLength: 1 }),
                  title: fc.string({ minLength: 1 }),
                  type: cinematicTypeArb,
                  summary: fc.string({ minLength: 1 }),
                  size: fc.constant({ width: 200, height: 120 }),
                  position: fc.constant({ x: 0, y: 0 }),
                  content: oddContentArb,
                }),
              ),
            ),
            connections: fc.constant([]),
          }),
        ),
        raw => {
          const result = validateCinematicStoryboard(raw as Storyboard);
          expect(typeof result.valid).toBe('boolean');
          expect(result.valid).toBe(result.errors.length === 0);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('getCinematicBeatStatus tolerates prototype types and malformed content', () => {
    fc.assert(
      fc.property(cinematicTypeArb, oddContentArb, (type, content) => {
        const status = getCinematicBeatStatus({
          id: 'c1',
          title: 'Shot',
          type,
          summary: 'Summary',
          size: { width: 200, height: 120 },
          position: { x: 0, y: 0 },
          content,
        } as unknown as StoryboardFrame);
        expect(['ready', 'partial', 'draft', 'blocked']).toContain(status.level);
        expect(status.assetCount).toBeGreaterThanOrEqual(0);
        expect(status.checklistCount).toBeGreaterThanOrEqual(0);
        expect(status.testCriteriaCount).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 150 },
    );
  });

  it('parseDurationRange and parseDurationSeconds never throw on arbitrary values', () => {
    fc.assert(
      fc.property(fc.anything(), raw => {
        const range = parseDurationRange(raw as string | undefined);
        const secs = parseDurationSeconds(raw as string | undefined);
        if (range === null) {
          expect(secs).toBeNull();
        } else {
          expect(Number.isFinite(range[0])).toBe(true);
          expect(Number.isFinite(range[1])).toBe(true);
          expect(range[0]).toBeGreaterThanOrEqual(0);
          expect(range[1]).toBeGreaterThanOrEqual(0);
          expect(secs).toBe((range[0] + range[1]) / 2);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('getPublishedSequence ignores Object.prototype keys and returns authored boards only', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.constantFrom('toString', 'constructor', 'valueOf', '__proto__', ...AUTHORED_SEQUENCE_IDS),
        ),
        seqId => {
          const board = getPublishedSequence(seqId);
          if ((AUTHORED_SEQUENCE_IDS as readonly string[]).includes(seqId)) {
            expect(board).toBeDefined();
            expect(board?.id).toBe(seqId);
          } else {
            expect(board).toBeUndefined();
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('indexCinematicNest and visibleCinematicBoard handle null/sparse frame entries cleanly', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.constant(null),
            fc.record({
              id: fc.string({ minLength: 1, maxLength: 8 }),
              title: fc.constant('Shot'),
              type: fc.constantFrom('sequence' as const, 'shot' as const),
              summary: fc.constant('Summary'),
              size: fc.constant({ width: 200, height: 120 }),
              position: fc.constant({ x: 0, y: 0 }),
              content: fc.constant({}),
            }),
          ),
          { maxLength: 8 },
        ),
        frames => {
          const board = {
            id: 'nest-seq',
            title: 'Seq',
            frames,
            connections: [],
          } as unknown as Storyboard;
          const idx = indexCinematicNest(board);
          expect(idx.parentByChild instanceof Map).toBe(true);
          const vis = visibleCinematicBoard(board);
          expect(Array.isArray(vis.frames)).toBe(true);
          expect(Array.isArray(vis.connections)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});
