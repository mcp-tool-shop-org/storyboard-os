// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  autoLayoutFrames,
  hydratePatchProposalLayout,
  type FrameRect,
  type MinimalLayoutConnection,
  type MinimalLayoutFrame,
} from './autoLayout';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  applyPatchOperations,
  canonicalBoardDigest,
  validatePatchProposalStructure,
} from './patchProposal';
import type { Storyboard } from './schema';

function nonOverlapping(rects: readonly FrameRect[]): boolean {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const disjoint =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      if (!disjoint) return false;
    }
  }
  return true;
}

describe('autoLayoutFrames & hydratePatchProposalLayout (Steering Governor v1.8.0)', () => {
  it('lays out full DAGs, Tarjan SCC feedback loops, parentFrameId fans, and accidental parent cycles deterministically on an 8px grid', () => {
    const frames: MinimalLayoutFrame[] = [
      { id: 'start' },
      { id: 'hub' },
      { id: 'fan-a', parentFrameId: 'hub' },
      { id: 'fan-b', parentFrameId: 'hub' },
      { id: 'cycle-1' },
      { id: 'cycle-2' },
      // Accidental 2-node parent cycle broken deterministically without hanging
      { id: 'pcyc-a', parentFrameId: 'pcyc-b' },
      { id: 'pcyc-b', parentFrameId: 'pcyc-a' },
    ];
    const conns: MinimalLayoutConnection[] = [
      { id: 'e1', fromFrameId: 'start', toFrameId: 'hub' },
      { id: 'e2', fromFrameId: 'hub', toFrameId: 'cycle-1' },
      { id: 'e3', fromFrameId: 'cycle-1', toFrameId: 'cycle-2' },
      { id: 'e4-back', fromFrameId: 'cycle-2', toFrameId: 'cycle-1' },
    ];

    const run1 = autoLayoutFrames(frames, conns, { mode: 'full' });
    const run2 = autoLayoutFrames(frames, conns, { mode: 'full' });

    expect([...run1.placements.entries()]).toEqual([...run2.placements.entries()]);
    expect(run1.feedbackConnectionIds).toEqual(['e4-back']);

    const rects = [...run1.placements.values()];
    expect(rects).toHaveLength(frames.length);
    expect(nonOverlapping(rects)).toBe(true);
    for (const r of rects) {
      expect(r.x % 8).toBe(0);
      expect(r.y % 8).toBe(0);
    }
    expect(run1.placements.get('hub')!.x).toBeGreaterThan(run1.placements.get('start')!.x);
  });

  it('hydrates omitted position & size on add_frame operations in C3 proposals and validates personaId / stanceLabel', () => {
    const board: Storyboard = {
      id: 'b-main',
      title: 'Main Board',
      frames: [
        {
          id: 'f-open',
          type: 'scene',
          title: 'Opening Scene',
          summary: 'Hero arrives at harbour.',
          position: { x: 80, y: 80 },
          size: { width: 280, height: 168 },
          content: {},
          annotations: [],
        },
      ],
      connections: [],
    };

    const rawProposal = {
      kind: PATCH_PROPOSAL_KIND,
      schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
      proposalId: 'prop-dramaturg-01',
      domain: 'screenplay',
      projectId: 'proj-1',
      basePackDigest: canonicalBoardDigest(board),
      baseUpdatedAt: '2026-12-17T00:00:00Z',
      createdAt: '2026-12-17T00:01:00Z',
      variants: [
        {
          variantId: 'var-showrunner',
          label: 'Raise Act 1 Stakes',
          rationale: 'Inserts immediate harbour inspection obstacle.',
          tradeOffs: 'Adds 1 page eighth.',
          personaId: 'showrunner_doctor',
          stanceLabel: 'Structural Escalation',
          operations: [
            {
              op: 'add_frame' as const,
              // Notice: position & size omitted completely!
              frame: {
                id: 'f-obstacle',
                type: 'scene',
                title: 'Harbour Inspection',
                summary: 'Customs officer demands manifest.',
              },
            },
            {
              op: 'add_connection' as const,
              connection: {
                id: 'c-open-obs',
                fromFrameId: 'f-open',
                toFrameId: 'f-obstacle',
                type: 'sequence',
              },
            },
          ],
        },
        {
          variantId: 'var-punchup',
          label: 'Parallel Character Study',
          rationale: 'Introduces antagonist before confrontation.',
          tradeOffs: 'Slower cold open.',
          personaId: 'dialogue_punchup',
          stanceLabel: 'Character Contrast',
          operations: [
            {
              op: 'add_frame' as const,
              frame: {
                id: 'f-antag',
                type: 'scene',
                title: 'Customs Office',
                summary: 'Inspector reviews forged seal.',
              },
            },
          ],
        },
      ],
    };

    const hydrated = hydratePatchProposalLayout(board, rawProposal);
    const val = validatePatchProposalStructure(hydrated);
    expect(val.ok).toBe(true);

    // Direct applyPatchOperations also hydrates unpositioned add_frame automatically!
    const applied = applyPatchOperations(board, rawProposal.variants[0].operations);
    expect(applied.ok).toBe(true);
    if (applied.ok) {
      const added = applied.storyboard.frames.find(f => f.id === 'f-obstacle')!;
      expect(added.position.x).toBeGreaterThan(80);
      expect(added.position.x % 8).toBe(0);
      expect(added.size).toEqual({ width: 280, height: 168 });
      expect(nonOverlapping(applied.storyboard.frames.map(f => ({ ...f.position, ...f.size })))).toBe(true);
    }

    // Invalid personaId / stanceLabel rejected cleanly
    const badPersona = validatePatchProposalStructure({
      ...hydrated,
      variants: [
        { ...hydrated.variants[0], personaId: 'INVALID CAPS!' },
        { ...hydrated.variants[1], stanceLabel: 'Line 1\nLine 2' },
      ],
    });
    expect(badPersona.ok).toBe(false);
  });

  it('covers incremental successor anchors, parentSequenceId, custom options, collision wrap, and all shadow operation branches', () => {
    // Empty input returns empty placements cleanly
    const empty = autoLayoutFrames([], []);
    expect(empty.placements.size).toBe(0);

    // Incremental mode with explicit pinnedFrameIds, parentSequenceId, successor-only anchor, disconnected island, and vertical wrap
    const manyCollisionSiblings: MinimalLayoutFrame[] = Array.from({ length: 16 }, (_, i) => ({
      id: `sib-${i}`,
    }));
    const frames: MinimalLayoutFrame[] = [
      { id: 'dup-ignore' },
      { id: 'dup-ignore' }, // duplicate ID ignored cleanly
      { id: 'pre-succ' }, // only has edge INTO pinned-target (successor-only anchor)
      { id: 'pinned-target', position: { x: 600, y: 200 }, size: { width: 280, height: 168 } },
      { id: 'seq-child-1', parentSequenceId: 'pinned-target' },
      { id: 'seq-child-2', parentSequenceId: 'pinned-target' },
      { id: 'island-node' },
      ...manyCollisionSiblings,
    ];
    const conns: MinimalLayoutConnection[] = [
      { id: 'self-loop', fromFrameId: 'pinned-target', toFrameId: 'pinned-target' },
      { id: 'dangling', fromFrameId: 'pinned-target', toFrameId: 'non-existent' },
      { id: 'c-pre', fromFrameId: 'pre-succ', toFrameId: 'pinned-target' },
      ...manyCollisionSiblings.map((s, i) => ({
        id: `c-sib-${i}`,
        fromFrameId: 'pinned-target',
        toFrameId: s.id,
      })),
    ];

    const inc = autoLayoutFrames(frames, conns, {
      mode: 'incremental',
      pinnedFrameIds: new Set(['pinned-target']),
      resolveFrameSize: () => ({ width: 260, height: 220 }),
      horizontalGap: 80,
      verticalGap: 32,
      fanVerticalGap: 16,
      parentHeaderOffset: { x: 24, y: 48 },
      componentGap: 100,
      origin: { x: 64, y: 64 },
      gridSnap: 1,
    });

    expect(inc.placements.get('pinned-target')!.x).toBe(600);
    expect(inc.placements.get('pre-succ')!.x).toBeLessThan(600);
    expect(inc.placements.get('seq-child-1')!.x).toBe(624);
    expect(inc.placements.get('seq-child-2')!.y).toBeGreaterThan(inc.placements.get('seq-child-1')!.y);
    expect(nonOverlapping([...inc.placements.values()])).toBe(true);

    // Hydrate variant with remove_frame, duplicate_frame, update_frame_meta, set_frame_parent, update_connection, remove_connection, and explicit positioned add_frame
    const board: Storyboard = {
      id: 'b-ops',
      title: 'Ops Board',
      frames: [
        {
          id: 'f1',
          type: 'scene',
          title: 'F1',
          summary: 'S1',
          position: { x: 80, y: 80 },
          size: { width: 280, height: 168 },
          content: {},
          annotations: [],
        },
        {
          id: 'f2',
          type: 'scene',
          title: 'F2',
          summary: 'S2',
          position: { x: 448, y: 80 },
          size: { width: 280, height: 168 },
          content: {},
          annotations: [],
        },
      ],
      connections: [
        { id: 'c12', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' },
      ],
    };

    const hydrated = hydratePatchProposalLayout(board, {
      variants: [
        {
          variantId: 'v-all-ops',
          label: 'All Shadow Ops',
          rationale: 'Exercises every shadow projection switch branch.',
          tradeOffs: 'None.',
          operations: [
            { op: 'duplicate_frame', sourceId: 'f1', newId: 'f1-copy', dx: 64, dy: 64 },
            { op: 'update_frame_meta', frameId: 'f1-copy', position: { x: 80, y: 320 } },
            { op: 'add_frame', frame: { id: 'f-new-child', type: 'scene', title: 'Child', summary: 'Child sum' } },
            { op: 'set_frame_parent', childId: 'f-new-child', parentId: 'f1-copy' },
            {
              op: 'add_frame',
              frame: {
                id: 'f-pinned-add',
                type: 'scene',
                title: 'Pinned Add',
                summary: 'Explicit coords',
                position: { x: 900, y: 80 },
                size: { width: 300, height: 180 },
              },
            },
            {
              op: 'add_connection',
              connection: { id: 'c-new', fromFrameId: 'f1-copy', toFrameId: 'f-pinned-add', type: 'sequence' },
            },
            { op: 'update_connection', connectionId: 'c-new', toFrameId: 'f-new-child' },
            { op: 'remove_connection', connectionId: 'c12' },
            { op: 'remove_frame', frameId: 'f2' },
          ],
        },
      ],
    });

    const newChildOp = hydrated.variants[0].operations.find(
      o => o.op === 'add_frame' && o.frame.id === 'f-new-child',
    );
    expect(newChildOp && newChildOp.op === 'add_frame' ? newChildOp.frame.position : null).toBeTruthy();

    // Non-array variants fall through safely
    expect(hydratePatchProposalLayout(board, null as unknown as { variants: [] })).toBeNull();
  });

  it('produces zero overlapping AABBs across fuzzed incremental and full graphs', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 18 }),
        fc.boolean(),
        (count, fullMode) => {
          const frames: MinimalLayoutFrame[] = Array.from({ length: count }, (_, i) => ({
            id: `n-${i}`,
            ...(i === 0 && !fullMode ? { position: { x: 80, y: 80 }, size: { width: 280, height: 168 } } : {}),
          }));
          const conns: MinimalLayoutConnection[] = [];
          for (let i = 1; i < count; i++) {
            conns.push({ id: `e-${i}`, fromFrameId: `n-${Math.floor((i - 1) / 2)}`, toFrameId: `n-${i}` });
          }
          const res = autoLayoutFrames(frames, conns, { mode: fullMode ? 'full' : 'incremental' });
          const rects = [...res.placements.values()];
          expect(rects).toHaveLength(count);
          expect(nonOverlapping(rects)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('scales cleanly to 300-frame multi-component and parent-fan graphs in full and incremental modes without overlaps', () => {
    const frames: MinimalLayoutFrame[] = [];
    const conns: MinimalLayoutConnection[] = [];
    // 10 weakly connected components x 30 frames (chains + parent fans + branches)
    for (let comp = 0; comp < 10; comp++) {
      const base = comp * 30;
      for (let i = 0; i < 30; i++) {
        const id = `c${comp}-f${i}`;
        const parentFrameId = i >= 20 ? `c${comp}-f${i - 10}` : undefined;
        frames.push({ id, parentFrameId });
        if (i > 0 && i < 20) {
          conns.push({
            id: `e-${comp}-${i}`,
            fromFrameId: `c${comp}-f${Math.floor((i - 1) / 2)}`,
            toFrameId: id,
          });
        }
      }
      // Exercise negative pinned coordinates + oversized frames in incremental mode
      if (comp === 0) {
        frames[base] = {
          id: `c${comp}-f0`,
          position: { x: -320, y: -160 },
          size: { width: 520, height: 340 },
        };
      }
    }

    const full1 = autoLayoutFrames(frames, conns, { mode: 'full' });
    const full2 = autoLayoutFrames(frames, conns, { mode: 'full' });
    expect([...full1.placements.entries()]).toEqual([...full2.placements.entries()]);
    const fullRects = [...full1.placements.values()];
    expect(fullRects).toHaveLength(300);
    expect(nonOverlapping(fullRects)).toBe(true);
    for (const r of fullRects) {
      expect(r.x % 8).toBe(0);
      expect(r.y % 8).toBe(0);
    }

    const inc = autoLayoutFrames(frames, conns, { mode: 'incremental' });
    const incRects = [...inc.placements.values()];
    expect(incRects).toHaveLength(300);
    expect(inc.placements.get('c0-f0')).toEqual({ x: -320, y: -160, width: 520, height: 340 });
    expect(nonOverlapping(incRects)).toBe(true);
  });
});
