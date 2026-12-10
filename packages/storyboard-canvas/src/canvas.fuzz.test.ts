// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  clampScale,
  fitViewToFrames,
  centerOnFrame,
  zoomAtPoint,
  zoomFromCenter,
  MIN_SCALE,
  MAX_SCALE,
  applyCanvasVisibility,
  reconcilePositions,
  nextFrameIndex,
  cardBeatLine,
  type CanvasBadge,
  type CanvasFrame,
  type PositionMap,
} from './index';
import {
  frameDisplayTitle,
  accessibleFrameName,
  accessibleConnectionName,
} from './frameText';

const anyNumArb = fc.oneof(
  fc.double({ min: -1e6, max: 1e6 }),
  fc.constantFrom(0, -0, 5e-324, 1e308, -1e308, NaN, Infinity, -Infinity),
);

const rectArb = fc.record({
  position: fc.record({ x: anyNumArb, y: anyNumArb }),
  size: fc.record({ width: anyNumArb, height: anyNumArb }),
});

const protoIdArb = fc.oneof(
  fc.string({ minLength: 1, maxLength: 12 }).filter(s => s.trim().length > 0),
  fc.constantFrom('toString', 'constructor', 'valueOf', '__proto__'),
);

describe('storyboard-canvas property-based fuzz tests', () => {
  it('viewport math always produces finite ViewState even with poisoned numbers', () => {
    fc.assert(
      fc.property(
        fc.array(rectArb, { maxLength: 12 }),
        anyNumArb,
        anyNumArb,
        anyNumArb,
        anyNumArb,
        anyNumArb,
        (frames, width, height, scale, px, py) => {
          const clamped = clampScale(scale);
          expect(Number.isFinite(clamped)).toBe(true);
          expect(clamped).toBeGreaterThanOrEqual(MIN_SCALE);
          expect(clamped).toBeLessThanOrEqual(MAX_SCALE);

          const fit = fitViewToFrames(frames, width, height);
          expect(Number.isFinite(fit.view.scale)).toBe(true);
          expect(Number.isFinite(fit.view.x)).toBe(true);
          expect(Number.isFinite(fit.view.y)).toBe(true);

          if (frames[0]) {
            const centered = centerOnFrame(frames[0], width, height, scale);
            expect(Number.isFinite(centered.scale)).toBe(true);
            expect(Number.isFinite(centered.x)).toBe(true);
            expect(Number.isFinite(centered.y)).toBe(true);
          }

          const zoomedPt = zoomAtPoint({ scale, x: px, y: py }, px, py, scale);
          expect(Number.isFinite(zoomedPt.scale)).toBe(true);
          expect(Number.isFinite(zoomedPt.x)).toBe(true);
          expect(Number.isFinite(zoomedPt.y)).toBe(true);

          const zoomedCtr = zoomFromCenter({ scale, x: px, y: py }, width, height, scale);
          expect(Number.isFinite(zoomedCtr.scale)).toBe(true);
          expect(Number.isFinite(zoomedCtr.x)).toBe(true);
          expect(Number.isFinite(zoomedCtr.y)).toBe(true);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('reconcilePositions and applyCanvasVisibility handle prototype-key ids safely', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(protoIdArb, { minLength: 1, maxLength: 6 }),
        fc.array(protoIdArb, { maxLength: 4 }),
        (ids, hiddenList) => {
          const frames: CanvasFrame[] = ids.map((id, i) => ({
            id,
            title: `T-${id}`,
            type: 'shot',
            summary: 'Line one. Line two.',
            position: { x: i * 10, y: i * 20 },
            size: { width: 200, height: 120 },
            parentFrameId: i > 0 ? ids[0] : undefined,
          }));

          const prev: PositionMap = {};
          const res = reconcilePositions(prev, frames, {});
          for (const id of ids) {
            const entry = Object.getOwnPropertyDescriptor(res.positions, id)?.value;
            expect(Number.isFinite(entry?.x)).toBe(true);
            expect(Number.isFinite(entry?.y)).toBe(true);
          }

          const vis = applyCanvasVisibility({
            frames,
            connections: [
              { id: 'e1', fromFrameId: ids[0]!, toFrameId: ids[ids.length - 1]!, type: 'flow' },
            ],
            collapsedIds: hiddenList,
            hiddenFrameIds: hiddenList,
          });

          for (const key of Object.keys(vis.childCountById)) {
            const count = Object.getOwnPropertyDescriptor(vis.childCountById, key)?.value;
            expect(typeof count).toBe('number');
            expect(Number.isInteger(count)).toBe(true);
          }
          for (const c of vis.connections) {
            expect(vis.visibleIds.has(c.fromFrameId)).toBe(true);
            expect(vis.visibleIds.has(c.toFrameId)).toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('nextFrameIndex always returns an integer in [0, count-1] for positive int count, and -1 otherwise', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constantFrom('ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End', 'Enter'),
          fc.string({ maxLength: 10 }),
        ),
        anyNumArb,
        fc.oneof(fc.integer({ min: -5, max: 50 }), fc.constantFrom(1.5, NaN, Infinity)),
        (key, cur, count) => {
          const next = nextFrameIndex(key, cur, count);
          if (!Number.isInteger(count) || count <= 0) {
            expect(next).toBe(-1);
          } else {
            expect(Number.isInteger(next)).toBe(true);
            expect(next).toBeGreaterThanOrEqual(0);
            expect(next).toBeLessThan(count);
          }
        },
      ),
      { numRuns: 150 },
    );
  });

  it('display text helpers never throw on arbitrary values', () => {
    fc.assert(
      fc.property(fc.anything(), fc.anything(), (title, summary) => {
        expect(typeof frameDisplayTitle(title)).toBe('string');
        expect(typeof cardBeatLine(summary)).toBe('string');
        expect(
          typeof accessibleFrameName(
            {
              title: title as string,
              type: title as string,
              badges: summary as CanvasBadge[],
            },
            type => {
              const map: Record<string, string> = { scene: 'SCENE' };
              return map[type] ?? '';
            },
          ),
        ).toBe('string');
        expect(
          typeof accessibleConnectionName(
            {
              fromFrameId: title as string,
              toFrameId: summary as string,
              label: summary as string,
              type: title as string,
            },
            [],
          ),
        ).toBe('string');
      }),
      { numRuns: 500 },
    );
  });
});
