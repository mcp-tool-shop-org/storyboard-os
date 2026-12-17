// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { inspectSubgraph } from './inspectSubgraph';
import { canonicalBoardDigest } from './patchProposal';
import type { AnyStoryboardConnection, AnyStoryboardFrame, Storyboard } from './schema';

function makeFrame(
  id: string,
  overrides: Partial<AnyStoryboardFrame> & { status?: string; parentSequenceId?: string } = {},
): AnyStoryboardFrame {
  return {
    id,
    type: overrides.type ?? 'scene',
    title: overrides.title ?? `Title ${id}`,
    summary: overrides.summary ?? `Summary ${id}`,
    position: overrides.position ?? { x: 0, y: 0 },
    size: overrides.size ?? { width: 240, height: 140 },
    content: overrides.content ?? {},
    annotations: overrides.annotations ?? [],
    ...(overrides.parentFrameId ? { parentFrameId: overrides.parentFrameId } : {}),
    ...(overrides.status ? { status: overrides.status } : {}),
    ...(overrides.parentSequenceId ? { parentSequenceId: overrides.parentSequenceId } : {}),
  } as AnyStoryboardFrame;
}

describe('inspectSubgraph (Steering Governor v1.8.0)', () => {
  it('slices split directed causal_cone + 1-hop branch siblings without zig-zag branch explosion and emits full-board digest', () => {
    const frames: AnyStoryboardFrame[] = [
      makeFrame('root', { content: { stateChanges: ['quest_started'] } }),
      makeFrame('hub', { content: { entryConditions: ['quest_started'] } }),
      makeFrame('focus-beat', {
        parentFrameId: 'container-1',
        content: { entryConditions: ['has_key'], stateChanges: ['gate_opened'] },
      }),
      makeFrame('sibling-choice', { content: {} }),
      makeFrame('sibling-grandchild', { content: {} }), // MUST NOT leak into 1-hop causal cone!
      makeFrame('downstream-payoff', { content: { entryConditions: ['gate_opened'] } }),
      makeFrame('far-horizon', { content: {} }),
      makeFrame('container-1', { type: 'sequence' }),
    ];
    const connections: AnyStoryboardConnection[] = [
      { id: 'c-root-hub', fromFrameId: 'root', toFrameId: 'hub', type: 'sequence' },
      { id: 'c-hub-focus', fromFrameId: 'hub', toFrameId: 'focus-beat', type: 'choice', label: 'Take north door' },
      { id: 'c-hub-sib', fromFrameId: 'hub', toFrameId: 'sibling-choice', type: 'choice', label: 'Take south door' },
      { id: 'c-sib-grand', fromFrameId: 'sibling-choice', toFrameId: 'sibling-grandchild', type: 'sequence' },
      { id: 'c-focus-down', fromFrameId: 'focus-beat', toFrameId: 'downstream-payoff', type: 'consequence' },
      { id: 'c-down-far', fromFrameId: 'downstream-payoff', toFrameId: 'far-horizon', type: 'sequence' },
    ];
    const board: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = { id: 'quest-board', title: 'Quest Board', frames, connections };

    const sub = inspectSubgraph(board, {
      focusFrameIds: ['focus-beat', 'nonexistent-id'],
      projectId: 'proj-1',
      domainId: 'rpg',
      hopRadius: 1,
    });

    expect(sub.canonicalBoardDigest).toBe(canonicalBoardDigest(board));
    expect(sub.subgraphDigest).toHaveLength(16);
    expect(sub.focusFrameIds).toEqual(['focus-beat']);
    expect(sub.missingFocusFrameIds).toEqual(['nonexistent-id']);

    const roles = Object.fromEntries(sub.frames.map(f => [f.frame.id, f.role]));
    expect(roles['focus-beat']).toBe('focus');
    expect(roles['container-1']).toBe('parent_container');
    expect(roles['hub']).toBe('upstream');
    expect(roles['downstream-payoff']).toBe('downstream');
    expect(roles['sibling-choice']).toBe('branch_sibling');
    // Sibling's subtree and 2-hop nodes excluded at hopRadius=1
    expect(roles['sibling-grandchild']).toBeUndefined();
    expect(roles['root']).toBeUndefined();
    expect(roles['far-horizon']).toBeUndefined();

    // Horizon entry conditions & downstream consumers captured cleanly
    expect(sub.upstreamEntryConditions.some(c => c.kind === 'horizon_cut_edge' && c.sourceFrameId === 'root')).toBe(
      true,
    );
    expect(sub.upstreamEntryConditions.some(c => c.kind === 'connection_guard' && c.connectionId === 'c-hub-focus')).toBe(
      true,
    );
    expect(sub.upstreamEntryConditions.some(c => c.kind === 'frame_gate' && c.conditionSummary === 'has_key')).toBe(
      true,
    );
    expect(sub.downstreamStateConsumers.some(c => c.producerFrameId === 'focus-beat' && c.impactSummary === 'gate_opened')).toBe(
      true,
    );
  });

  it('detects bidirectional_loop cycle participants, applies statusFilter post-traversal without severing discovery, and supports undirected & truncation', () => {
    const frames: AnyStoryboardFrame[] = [
      makeFrame('b-up', { content: { status: 'blocked' } }),
      makeFrame('mid-approved', { content: { status: 'ready' } }),
      makeFrame('focus', { content: { status: 'ready' }, parentSequenceId: 'seq-hdr' }),
      makeFrame('loop-node', { content: { status: 'blocked' } }),
      makeFrame('seq-hdr', { content: { status: 'blocked' } }),
    ];
    const connections: AnyStoryboardConnection[] = [
      { id: 'c1', fromFrameId: 'b-up', toFrameId: 'mid-approved', type: 'sequence' },
      { id: 'c2', fromFrameId: 'mid-approved', toFrameId: 'focus', type: 'sequence' },
      { id: 'c3', fromFrameId: 'focus', toFrameId: 'loop-node', type: 'sequence' },
      { id: 'c4', fromFrameId: 'loop-node', toFrameId: 'focus', type: 'sequence' },
    ];
    const board: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = { id: 'b2', title: 'B2', frames, connections };

    // Post-traversal statusFilter: 'b-up' (2 hops upstream through 'mid-approved' which is 'ready') IS discovered!
    const filtered = inspectSubgraph(board, {
      focusFrameIds: ['focus'],
      hopRadius: 2,
      statusFilter: ['blocked'],
    });
    const ids = filtered.frames.map(f => f.frame.id);
    expect(ids).toContain('focus');
    expect(ids).toContain('b-up');
    expect(ids).not.toContain('mid-approved');
    expect(filtered.frames.find(f => f.frame.id === 'focus')!.matchesStatusFilter).toBe(false);
    expect(filtered.frames.find(f => f.frame.id === 'loop-node')!.role).toBe('bidirectional_loop');

    // Undirected mode + maxFrames truncation + custom stateExtractor
    const undir = inspectSubgraph(board, {
      focusFrameIds: ['focus'],
      hopRadius: 3,
      traversalMode: 'undirected',
      maxFrames: 2,
      stateExtractor: {
        extractFrameStatus: () => 'blocked',
        extractFrameGuards: f => [{ key: 'g', summary: `guard-${f.id}` }],
        extractFrameMutations: f => [{ key: 'm', summary: `mut-${f.id}` }],
        extractConnectionGuard: c => ({ key: 'cg', summary: `cguard-${c.id}` }),
      },
    });
    expect(undir.truncated).toBe(true);
    expect(undir.frames).toHaveLength(2);
    expect(undir.omittedFrameIds.length).toBeGreaterThan(0);
  });

  it('never throws and preserves canonicalBoardDigest across arbitrary fuzzed boards', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 25 }),
        fc.integer({ min: 1, max: 3 }),
        (n, hops) => {
          const frames = Array.from({ length: n }, (_, i) => makeFrame(`f-${i}`));
          const connections: AnyStoryboardConnection[] = [];
          for (let i = 0; i + 1 < n; i++) {
            connections.push({ id: `c-${i}`, fromFrameId: `f-${i}`, toFrameId: `f-${i + 1}`, type: 'sequence' });
          }
          const board: Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> = { id: 'fuzz', title: 'Fuzz', frames, connections };
          const sub = inspectSubgraph(board, {
            focusFrameIds: ['f-0', `f-${Math.floor(n / 2)}`],
            hopRadius: hops as 1 | 2 | 3,
            maxFrames: 10,
          });
          expect(sub.canonicalBoardDigest).toBe(canonicalBoardDigest(board));
          expect(sub.frames.length).toBeLessThanOrEqual(10);
        },
      ),
      { numRuns: 100 },
    );
  });
});
