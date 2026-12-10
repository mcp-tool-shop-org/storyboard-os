// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  validateStoryboard,
  collapseFan,
  expandFan,
  visibleFrames,
  childIds,
  measureBoardDensity,
  DENSITY_SOFT_CAP,
  DENSITY_HARD_CAP,
  type Storyboard,
  type AnyStoryboardFrame,
  type AnyStoryboardConnection,
} from './index';

const protoKeyArb = fc.constantFrom('toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty');
const idArb = fc.oneof(
  fc.string({ minLength: 1, maxLength: 20 }),
  protoKeyArb,
  fc.constant('a|b'),
  fc.constant('b|c'),
);

function makeValidFrame(id: string, parentFrameId?: string): AnyStoryboardFrame {
  return {
    id,
    title: `Frame ${id}`,
    type: 'scene',
    summary: 'Summary text',
    size: { width: 200, height: 120 },
    position: { x: 0, y: 0 },
    content: {},
    annotations: [],
    ...(parentFrameId !== undefined ? { parentFrameId } : {}),
  };
}

describe('storyboard-core property-based fuzz tests', () => {
  it('validateStoryboard never throws on arbitrary untrusted inputs and preserves valid === (errors.length === 0)', () => {
    fc.assert(
      fc.property(fc.anything(), raw => {
        const result = validateStoryboard(
          raw as Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
        );
        expect(typeof result.valid).toBe('boolean');
        expect(Array.isArray(result.errors)).toBe(true);
        expect(result.valid).toBe(result.errors.length === 0);
      }),
      { numRuns: 150 },
    );
  });

  it('validateStoryboard distinguishes pipe-containing frame ids without false duplicate-edge collisions', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 8 }).filter(s => s.trim().length > 0 && !s.includes('|')),
        fc.string({ minLength: 1, maxLength: 8 }).filter(s => s.trim().length > 0 && !s.includes('|')),
        fc.string({ minLength: 1, maxLength: 8 }).filter(s => s.trim().length > 0 && !s.includes('|')),
        (a, b, c) => {
          fc.pre(a !== c && `${a}|${b}` !== a && `${b}|${c}` !== c);
          const board: Storyboard = {
            id: 'board-pipe',
            title: 'Pipe test',
            frames: [
              makeValidFrame(`${a}|${b}`),
              makeValidFrame(c),
              makeValidFrame(a),
              makeValidFrame(`${b}|${c}`),
            ],
            connections: [
              { id: 'c1', fromFrameId: `${a}|${b}`, toFrameId: c, type: 'sequence' },
              { id: 'c2', fromFrameId: a, toFrameId: `${b}|${c}`, type: 'sequence' },
            ],
          };
          const res = validateStoryboard(board);
          expect(res.errors.some(e => e.code === 'DUPLICATE_CONNECTION_EDGE')).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('collapseFan / expandFan are immutable and round-trip visibility for non-collapsed ids', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(idArb.filter(s => s.trim().length > 0), { minLength: 2, maxLength: 8 }),
        fc.nat(),
        (ids, seed) => {
          const parentId = ids[0]!;
          const frames = ids.map((id, i) =>
            makeValidFrame(id, i > 0 && (seed + i) % 2 === 0 ? parentId : undefined),
          );
          const board: Storyboard = {
            id: 'nest-board',
            title: 'Nest',
            frames,
            connections: [],
            collapsedIds: [],
          };
          const collapsed = collapseFan(board, parentId);
          expect(board.collapsedIds).toEqual([]);
          const expanded = expandFan(collapsed, parentId);
          expect(visibleFrames(expanded).map(f => f.id)).toEqual(ids);
          expect(childIds(board, parentId).length).toBeLessThan(ids.length);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('measureBoardDensity maintains count, ratio, and cap invariants', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 140 }),
        fc.integer({ min: 0, max: 200 }),
        (fCount, cCount) => {
          const density = measureBoardDensity({
            frames: new Array(fCount).fill(null),
            connections: new Array(cCount).fill(null),
          });
          expect(density.frameCount).toBe(fCount);
          expect(density.connectionCount).toBe(cCount);
          expect(Number.isFinite(density.edgeRatio)).toBe(true);
          expect(density.edgeRatio).toBe(fCount === 0 ? 0 : cCount / fCount);
          if (fCount >= DENSITY_HARD_CAP) expect(density.level).toBe('over');
          else if (fCount >= DENSITY_SOFT_CAP) expect(density.level).toBe('warn');
          else expect(density.level).toBe('ok');
        },
      ),
      { numRuns: 100 },
    );
  });
});
