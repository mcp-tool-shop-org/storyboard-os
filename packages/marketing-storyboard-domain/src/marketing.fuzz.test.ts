// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  validateMarketingStoryboard,
  getCampaignBeatStatus,
  BLOCKING_REASONS,
  type Storyboard,
  type StoryboardFrame,
} from './index';

const marketingTypeArb = fc.oneof(
  fc.constantFrom('audience', 'message', 'touchpoint', 'asset', 'approval', 'conversion', 'launch_event', 'measurement'),
  fc.constantFrom('toString', 'constructor', '__proto__', ''),
);

const oddScalarArb = fc.oneof(fc.string(), fc.constant(42), fc.constant(true), fc.constant({}), fc.constant(undefined));
const oddArrayArb = fc.oneof(fc.array(fc.string()), fc.constant(42), fc.constant('not-array'), fc.constant(undefined));

const malformedMarketingContentArb = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.constant(42),
  fc.record({
    conversionGoal: oddScalarArb,
    channel: oddScalarArb,
    messageClaim: oddScalarArb,
    objective: oddScalarArb,
    audienceSegment: oddScalarArb,
    requiredAssets: oddArrayArb,
    approvalRequirements: oddArrayArb,
    metrics: oddArrayArb,
    customerStateBefore: oddArrayArb,
    customerStateAfter: oddArrayArb,
    testCriteria: oddArrayArb,
    implementationChecklist: oddArrayArb,
    proofPoints: oddArrayArb,
    launchDependencies: oddArrayArb,
  }),
);

describe('marketing-storyboard-domain property-based fuzz tests', () => {
  it('validateMarketingStoryboard never throws on malformed fields or non-string scalars', () => {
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
                type: marketingTypeArb,
                summary: fc.string({ minLength: 1 }),
                size: fc.constant({ width: 200, height: 120 }),
                position: fc.constant({ x: 0, y: 0 }),
                content: malformedMarketingContentArb,
              }),
            ),
            connections: fc.constant([]),
          }),
        ),
        raw => {
          const result = validateMarketingStoryboard(raw as Storyboard);
          expect(typeof result.valid).toBe('boolean');
          expect(result.valid).toBe(result.errors.length === 0);
        },
      ),
      { numRuns: 150 },
    );
  });

  it('getCampaignBeatStatus never throws and enforces blocked iff BLOCKING_REASONS match', () => {
    fc.assert(
      fc.property(marketingTypeArb, malformedMarketingContentArb, (type, content) => {
        const status = getCampaignBeatStatus({
          id: 'm1',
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
        expect(status.metricsCount).toBeGreaterThanOrEqual(0);
        expect(status.checklistCount).toBeGreaterThanOrEqual(0);
        expect(status.testCriteriaCount).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 150 },
    );
  });
});
