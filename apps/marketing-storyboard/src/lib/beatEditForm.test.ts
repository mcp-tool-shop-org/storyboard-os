// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import type { StoryboardFrame } from '@storyboard-os/marketing-domain';
import {
  arrayToLines,
  buildMarketingBeatFormSnapshot,
  buildMarketingBeatSavePayload,
  linesToArray,
  marketingBeatSnapshotsEqual,
  type MarketingBeatFormSnapshot,
} from './beatEditForm';

function makeFrame(overrides?: Partial<StoryboardFrame>): StoryboardFrame {
  return {
    id: 'm-1',
    type: 'message',
    title: 'Launch Positioning',
    summary: 'Core value prop beat.',
    position: { x: 0, y: 0 },
    size: { width: 220, height: 140 },
    content: {
      objective: 'Clarify local-first advantage.',
      audienceSegment: 'Indie studio leads',
      channel: 'Landing page',
      messageClaim: 'Ship storyboards with zero cloud lock-in.',
      conversionGoal: 'Download desktop pack',
      customerStateBefore: ['Scattered docs'],
      customerStateAfter: ['Single visual spec'],
      proofPoints: ['Zero network egress'],
      objectionsHandled: ['Works offline'],
      requiredAssets: ['hero.png'],
      approvalRequirements: ['Legal sign-off'],
      launchDependencies: ['Docs live'],
      metrics: ['CTR >= 4%'],
      implementationChecklist: ['Publish hero copy'],
      testCriteria: ['Verify CTA link'],
      ownerNotes: 'Review with PMM.',
    },
    annotations: [],
    ...overrides,
  };
}

describe('Marketing beatEditForm helpers', () => {
  it('converts line lists cleanly across CRLF and LF', () => {
    expect(arrayToLines(undefined)).toBe('');
    expect(arrayToLines(['one', 'two'])).toBe('one\ntwo');
    expect(linesToArray('  alpha \r\n\r\n  beta  \n  ')).toEqual(['alpha', 'beta']);
  });

  it('builds snapshots safely for full and sparse frames', () => {
    const full = buildMarketingBeatFormSnapshot(makeFrame());
    expect(full.title).toBe('Launch Positioning');
    expect(full.metrics).toBe('CTR >= 4%');
    expect(full.ownerNotes).toBe('Review with PMM.');

    const sparse = buildMarketingBeatFormSnapshot(
      makeFrame({
        summary: undefined as unknown as string,
        content: null as unknown as StoryboardFrame['content'],
      }),
    );
    expect(sparse.summary).toBe('');
    expect(sparse.objective).toBe('');
    expect(sparse.metrics).toBe('');
  });

  it('detects equality and detects changes on every snapshot field', () => {
    const base = buildMarketingBeatFormSnapshot(makeFrame());
    expect(marketingBeatSnapshotsEqual(base, { ...base })).toBe(true);

    const keys = Object.keys(base) as Array<keyof MarketingBeatFormSnapshot>;
    for (const key of keys) {
      expect(
        marketingBeatSnapshotsEqual(base, { ...base, [key]: `${base[key]}_changed` }),
      ).toBe(false);
    }
  });

  it('builds save payloads with trimmed values and falls back to frame.title when blank', () => {
    const frame = makeFrame();
    const snap = buildMarketingBeatFormSnapshot(frame);
    const updated = buildMarketingBeatSavePayload(
      {
        ...snap,
        title: '  Updated Title  ',
        summary: '  Updated summary ',
        objective: '   ',
        audienceSegment: '',
        channel: '',
        messageClaim: '',
        conversionGoal: '',
        ownerNotes: '',
        metrics: 'Signups\nActivation',
      },
      frame,
    );
    expect(updated.basics).toEqual({
      title: 'Updated Title',
      summary: 'Updated summary',
    });
    expect(updated.content.objective).toBeUndefined();
    expect(updated.content.audienceSegment).toBeUndefined();
    expect(updated.content.channel).toBeUndefined();
    expect(updated.content.messageClaim).toBeUndefined();
    expect(updated.content.conversionGoal).toBeUndefined();
    expect(updated.content.ownerNotes).toBeUndefined();
    expect(updated.content.metrics).toEqual(['Signups', 'Activation']);

    const blankTitle = buildMarketingBeatSavePayload({ ...snap, title: '   ' }, frame);
    expect(blankTitle.basics.title).toBe(frame.title);
    expect(blankTitle.content.objective).toBe('Clarify local-first advantage.');
  });
});
