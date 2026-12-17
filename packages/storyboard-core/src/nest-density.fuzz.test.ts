// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-core / nest-density.fuzz.test.ts ─────────────────────────────
//
// Property-based `fast-check` invariants for one-level/chained nest collapse
// (`collapseFan`, `expandFan`, `visibleFrames`, `childIds`) and Yoghourdjian
// board density cliff boundaries (`measureBoardDensity`).
//
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { childIds, collapseFan, expandFan, visibleFrames } from './nest';
import { DENSITY_HARD_CAP, DENSITY_SOFT_CAP, measureBoardDensity } from './density';
import type { AnyStoryboardConnection, AnyStoryboardFrame, Storyboard } from './schema';

interface MinimalFrame extends AnyStoryboardFrame {
  id: string;
  parentFrameId?: string;
}

const nestedBoardArb: fc.Arbitrary<{
  board: Storyboard<MinimalFrame, AnyStoryboardConnection>;
  candidateId: string;
}> = fc
  .integer({ min: 1, max: 32 })
  .chain(count =>
    fc.tuple(
      fc.array(fc.integer({ min: -1, max: count - 1 }), { minLength: count, maxLength: count }),
      fc.subarray(
        Array.from({ length: count }, (_, idx) => `f-${idx}`),
        { minLength: 0, maxLength: Math.min(8, count) },
      ),
      fc.integer({ min: 0, max: count - 1 }),
    ),
  )
  .map(([parentIndices, initialCollapsed, targetIdx]) => {
    const frames: MinimalFrame[] = parentIndices.map((pIdx, idx) => ({
      id: `f-${idx}`,
      type: 'scene',
      title: `Frame ${idx}`,
      summary: '',
      position: { x: idx * 240, y: 0 },
      size: { width: 200, height: 120 },
      content: {},
      annotations: [],
      ...(pIdx >= 0 ? { parentFrameId: `f-${pIdx}` } : {}),
    }));
    const board: Storyboard<MinimalFrame, AnyStoryboardConnection> = {
      id: 'fuzz-nest-board',
      title: 'Fuzz Nest Board',
      frames,
      connections: [],
      ...(initialCollapsed.length > 0 ? { collapsedIds: initialCollapsed } : {}),
    };
    return { board, candidateId: `f-${targetIdx}` };
  });

describe('storyboard-core nest & density property-based invariants (#74)', () => {
  it('collapseFan(collapseFan(b, id), id) is idempotent and does not mutate input', () => {
    fc.assert(
      fc.property(nestedBoardArb, ({ board, candidateId }) => {
        const snapshot = JSON.stringify(board);
        const once = collapseFan(board, candidateId);
        const twice = collapseFan(once, candidateId);

        expect(JSON.stringify(board)).toBe(snapshot);
        expect(twice).toEqual(once);
        expect(visibleFrames(twice)).toEqual(visibleFrames(once));
      }),
      { numRuns: 250 },
    );
  });

  it('expandFan(collapseFan(b, id), id) restores visible frame counts when id starts expanded', () => {
    fc.assert(
      fc.property(nestedBoardArb, ({ board, candidateId }) => {
        const startedExpanded = expandFan(board, candidateId);
        const baselineVisible = visibleFrames(startedExpanded);

        const collapsed = collapseFan(startedExpanded, candidateId);
        expect(visibleFrames(collapsed).length).toBeLessThanOrEqual(baselineVisible.length);

        const restored = expandFan(collapsed, candidateId);
        const restoredVisible = visibleFrames(restored);
        expect(restoredVisible.length).toBe(baselineVisible.length);
        expect(restoredVisible.map(f => f.id)).toEqual(baselineVisible.map(f => f.id));
      }),
      { numRuns: 250 },
    );
  });

  it('visibleFrames(b).length <= b.frames.length and childIds stays bounded across arbitrary/cyclic nests', () => {
    fc.assert(
      fc.property(nestedBoardArb, ({ board, candidateId }) => {
        const vis = visibleFrames(board);
        expect(vis.length).toBeLessThanOrEqual(board.frames.length);

        const allIds = new Set(board.frames.map(f => f.id));
        for (const frame of vis) {
          expect(allIds.has(frame.id)).toBe(true);
        }

        const directChildren = childIds(board, candidateId);
        expect(directChildren.length).toBeLessThanOrEqual(board.frames.length);
        for (const cid of directChildren) {
          expect(allIds.has(cid)).toBe(true);
        }
      }),
      { numRuns: 250 },
    );
  });

  it('measureBoardDensity transitions cleanly at 50 (warn) and 100 (over) across arbitrary counts', () => {
    expect(DENSITY_SOFT_CAP).toBe(50);
    expect(DENSITY_HARD_CAP).toBe(100);

    // Exact boundary cliff checks: 0, 49, 50, 99, 100
    expect(measureBoardDensity({ frames: [], connections: [] })).toEqual({
      frameCount: 0,
      connectionCount: 0,
      edgeRatio: 0,
      level: 'ok',
    });
    expect(measureBoardDensity({ frames: new Array(49).fill({}), connections: [] }).level).toBe('ok');
    expect(measureBoardDensity({ frames: new Array(50).fill({}), connections: [] }).level).toBe('warn');
    expect(measureBoardDensity({ frames: new Array(99).fill({}), connections: [] }).level).toBe('warn');
    expect(measureBoardDensity({ frames: new Array(100).fill({}), connections: [] }).level).toBe('over');

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 220 }),
        fc.integer({ min: 0, max: 350 }),
        (frameLen, connLen) => {
          const res = measureBoardDensity({
            frames: Array.from({ length: frameLen }),
            connections: Array.from({ length: connLen }),
          });
          expect(res.frameCount).toBe(frameLen);
          expect(res.connectionCount).toBe(connLen);
          if (frameLen === 0) {
            expect(res.edgeRatio).toBe(0);
            expect(res.level).toBe('ok');
          } else {
            expect(res.edgeRatio).toBeCloseTo(connLen / frameLen, 10);
            if (frameLen >= DENSITY_HARD_CAP) {
              expect(res.level).toBe('over');
            } else if (frameLen >= DENSITY_SOFT_CAP) {
              expect(res.level).toBe('warn');
            } else {
              expect(res.level).toBe('ok');
            }
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
