// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  validateRpgStoryboard,
  getBeatStatus,
  BLOCKING_REASONS,
  type Storyboard,
  type StoryboardFrame,
} from './index';

const rpgTypeArb = fc.oneof(
  fc.constantFrom('hook', 'scene', 'choice', 'consequence', 'reveal', 'encounter', 'npc_beat'),
  fc.constantFrom('toString', 'constructor', '__proto__', ''),
);

const malformedContentArb = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.constant(42),
  fc.constant('bad-string'),
  fc.record({
    designerNotes: fc.oneof(fc.string(), fc.constant(42), fc.constant(undefined)),
    stateChanges: fc.oneof(fc.array(fc.string()), fc.constant(42), fc.constant('not-array')),
    entryConditions: fc.oneof(fc.array(fc.string()), fc.constant(123), fc.constant(undefined)),
    requiredAssets: fc.oneof(fc.array(fc.string()), fc.constant('abc'), fc.constant(undefined)),
    testCriteria: fc.oneof(fc.array(fc.string()), fc.constant({}), fc.constant(undefined)),
    implementationChecklist: fc.oneof(fc.array(fc.string()), fc.constant(false), fc.constant(undefined)),
    stakes: fc.oneof(fc.string(), fc.constant(99), fc.constant(undefined)),
    possibleOutcomes: fc.oneof(fc.array(fc.string()), fc.constant(null)),
  }),
);

describe('rpg-storyboard-domain property-based fuzz tests', () => {
  it('validateRpgStoryboard never throws on malformed or untrusted storyboards', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.anything(),
          fc.record({
            id: fc.string({ minLength: 1 }),
            title: fc.string({ minLength: 1 }),
            frames: fc.array(
              fc.record({
                id: fc.string({ minLength: 1 }),
                title: fc.string({ minLength: 1 }),
                type: rpgTypeArb,
                summary: fc.string({ minLength: 1 }),
                size: fc.constant({ width: 200, height: 120 }),
                position: fc.constant({ x: 0, y: 0 }),
                content: malformedContentArb,
              }),
            ),
            connections: fc.constant([]),
          }),
        ),
        raw => {
          const result = validateRpgStoryboard(raw as Storyboard);
          expect(typeof result.valid).toBe('boolean');
          expect(result.valid).toBe(result.errors.length === 0);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('getBeatStatus never throws and enforces blocked iff BLOCKING_REASONS match', () => {
    fc.assert(
      fc.property(rpgTypeArb, malformedContentArb, (type, content) => {
        const status = getBeatStatus({
          id: 'f1',
          title: 'Beat',
          type,
          summary: 'Summary',
          size: { width: 200, height: 120 },
          position: { x: 0, y: 0 },
          content,
        } as unknown as StoryboardFrame);
        expect(['ready', 'partial', 'draft', 'blocked']).toContain(status.level);
        const hasBlocker = status.missing.some(r => BLOCKING_REASONS.has(r));
        expect(status.level === 'blocked').toBe(hasBlocker);
        expect(status.assetCount).toBeGreaterThanOrEqual(0);
        expect(status.testCriteriaCount).toBeGreaterThanOrEqual(0);
        expect(status.checklistCount).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 150 },
    );
  });
});
