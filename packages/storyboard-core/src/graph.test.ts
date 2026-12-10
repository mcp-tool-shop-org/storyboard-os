// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import type { Storyboard, AnyStoryboardFrame, AnyStoryboardConnection } from './schema';
import { validateStoryboard } from './validate';
import {
  addConnection,
  addFrame,
  duplicateFrame,
  findStronglyConnectedComponents,
  removeConnection,
  removeFrameCascade,
  setFrameParent,
  topologicalOrderCycleSafe,
  updateConnection,
} from './graph';

function makeFrame(id: string, x = 0, y = 0, parentFrameId?: string): AnyStoryboardFrame {
  return {
    id,
    type: 'scene',
    title: `Title ${id}`,
    summary: `Summary ${id}`,
    position: { x, y },
    size: { width: 220, height: 140 },
    content: { tags: ['a'] },
    annotations: [{ id: `${id}-a1`, type: 'note', text: 'hello' }],
    ...(parentFrameId ? { parentFrameId } : {}),
  };
}

function makeBoard(): Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> {
  return {
    id: 'b1',
    title: 'Board 1',
    frames: [makeFrame('f1', 0, 0), makeFrame('f2', 300, 0), makeFrame('f3', 600, 0)],
    connections: [
      { id: 'c1', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' },
      { id: 'c2', fromFrameId: 'f2', toFrameId: 'f3', type: 'sequence' },
    ],
  };
}

describe('Tier-0 graph primitives (graph.ts)', () => {
  it('adds frames cleanly and rejects invalid / duplicate / deep-nested frames', () => {
    const b = makeBoard();
    const ok = addFrame(b, makeFrame('f4', 900, 0, 'f1'));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.storyboard.frames).toHaveLength(4);
      expect(b.frames).toHaveLength(3); // immutable
      expect(validateStoryboard(ok.storyboard).valid).toBe(true);

      // Cannot nest under already-nested f4
      const deep = addFrame(ok.storyboard, makeFrame('f5', 1000, 0, 'f4'));
      expect(deep.ok).toBe(false);
      if (!deep.ok) expect(deep.code).toBe('NEST_DEPTH_EXCEEDED');
    }

    expect(addFrame(b, { ...makeFrame(''), id: '' })).toMatchObject({ ok: false, code: 'INVALID_FRAME_ID' });
    expect(addFrame(b, makeFrame('f1'))).toMatchObject({ ok: false, code: 'DUPLICATE_FRAME_ID' });
    expect(addFrame(b, { ...makeFrame('fx'), type: '' })).toMatchObject({ ok: false, code: 'MISSING_TYPE' });
    expect(addFrame(b, { ...makeFrame('fx'), title: '' })).toMatchObject({ ok: false, code: 'MISSING_TITLE' });
    expect(addFrame(b, { ...makeFrame('fx'), summary: null as unknown as string })).toMatchObject({ ok: false, code: 'MISSING_SUMMARY' });
    expect(addFrame(b, { ...makeFrame('fx'), position: { x: Number.NaN, y: 0 } })).toMatchObject({ ok: false, code: 'INVALID_FRAME_POSITION' });
    expect(addFrame(b, { ...makeFrame('fx'), size: { width: 20, height: 100 } })).toMatchObject({ ok: false, code: 'INVALID_FRAME_DIMENSION' });
    expect(addFrame(b, makeFrame('fx', 0, 0, 'fx'))).toMatchObject({ ok: false, code: 'SELF_PARENT_FRAME' });
    expect(addFrame(b, makeFrame('fx', 0, 0, 'ghost'))).toMatchObject({ ok: false, code: 'UNKNOWN_PARENT_FRAME_ID' });
  });

  it('cascades frame removal (incident edges, children, collapsedIds) and protects last frame', () => {
    const b = makeBoard();
    const nested = setFrameParent(b, 'f3', 'f2');
    expect(nested.ok).toBe(true);
    if (!nested.ok) return;
    const withCollapse = { ...nested.storyboard, collapsedIds: ['f2'] };

    const rem = removeFrameCascade(withCollapse, 'f2');
    expect(rem.ok).toBe(true);
    if (rem.ok) {
      expect(rem.meta.removedConnectionIds).toEqual(['c1', 'c2']);
      expect(rem.meta.unparentedFrameIds).toEqual(['f3']);
      expect(rem.storyboard.collapsedIds).toBeUndefined();
      expect(rem.storyboard.frames.find(f => f.id === 'f3')?.parentFrameId).toBeUndefined();
      expect(validateStoryboard(rem.storyboard).valid).toBe(true);

      const rem2 = removeFrameCascade(rem.storyboard, 'f3');
      expect(rem2.ok).toBe(true);
      if (rem2.ok) {
        const last = removeFrameCascade(rem2.storyboard, 'f1');
        expect(last).toMatchObject({ ok: false, code: 'LAST_FRAME_PROTECTED' });
      }
    }
    expect(removeFrameCascade(b, 'missing')).toMatchObject({ ok: false, code: 'UNKNOWN_FRAME_ID' });
  });

  it('duplicates frame with re-keyed annotations, offset position, and zero automatic edges (C3)', () => {
    const b = makeBoard();
    const dup = duplicateFrame(b, 'f1', 'f1-copy', { dx: 50, dy: 60 });
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.storyboard.connections).toHaveLength(2);
      const copy = dup.storyboard.frames.find(f => f.id === 'f1-copy')!;
      expect(copy.position).toEqual({ x: 50, y: 60 });
      expect(copy.title).toBe('Title f1 (Copy)');
      expect(copy.annotations[0].id).toBe('f1-copy-ann-1');
      expect(validateStoryboard(dup.storyboard).valid).toBe(true);
    }
    expect(duplicateFrame(b, 'missing', 'x')).toMatchObject({ ok: false, code: 'UNKNOWN_FRAME_ID' });
    expect(duplicateFrame(b, 'f1', '')).toMatchObject({ ok: false, code: 'INVALID_FRAME_ID' });
    expect(duplicateFrame(b, 'f1', 'f2')).toMatchObject({ ok: false, code: 'DUPLICATE_FRAME_ID' });
  });

  it('handles addConnection, updateConnection, removeConnection, and forbidCycles cleanly', () => {
    const b = makeBoard();
    expect(
      addConnection(b, { id: 'c3', fromFrameId: 'f3', toFrameId: 'f1', type: 'fallback' }, { forbidCycles: true }),
    ).toMatchObject({ ok: false, code: 'CYCLE_DETECTED' });

    const cyclic = addConnection(b, { id: 'c3', fromFrameId: 'f3', toFrameId: 'f1', type: 'fallback' });
    expect(cyclic.ok).toBe(true);
    if (cyclic.ok) {
      const upd = updateConnection(cyclic.storyboard, 'c3', { label: 'Retry', type: 'optional' });
      expect(upd.ok).toBe(true);
      if (upd.ok) {
        expect(upd.storyboard.connections.find(c => c.id === 'c3')?.label).toBe('Retry');
        const rem = removeConnection(upd.storyboard, 'c3');
        expect(rem.ok).toBe(true);
        if (rem.ok) expect(rem.storyboard.connections).toHaveLength(2);
      }
    }

    expect(addConnection(b, { id: '', fromFrameId: 'f1', toFrameId: 'f3', type: 'sequence' })).toMatchObject({ ok: false, code: 'INVALID_CONNECTION_ID' });
    expect(addConnection(b, { id: 'c1', fromFrameId: 'f1', toFrameId: 'f3', type: 'sequence' })).toMatchObject({ ok: false, code: 'DUPLICATE_CONNECTION_ID' });
    expect(addConnection(b, { id: 'cx', fromFrameId: 'no', toFrameId: 'f3', type: 'sequence' })).toMatchObject({ ok: false, code: 'BROKEN_CONNECTION_FROM' });
    expect(addConnection(b, { id: 'cx', fromFrameId: 'f1', toFrameId: 'no', type: 'sequence' })).toMatchObject({ ok: false, code: 'BROKEN_CONNECTION_TO' });
    expect(addConnection(b, { id: 'cx', fromFrameId: 'f1', toFrameId: 'f1', type: 'sequence' })).toMatchObject({ ok: false, code: 'SELF_LOOP_CONNECTION' });
    expect(addConnection(b, { id: 'cx', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' })).toMatchObject({ ok: false, code: 'DUPLICATE_CONNECTION_EDGE' });

    expect(updateConnection(b, 'missing', { label: 'x' })).toMatchObject({ ok: false, code: 'UNKNOWN_CONNECTION_ID' });
    expect(updateConnection(b, 'c1', { fromFrameId: 'no' })).toMatchObject({ ok: false, code: 'BROKEN_CONNECTION_FROM' });
    expect(updateConnection(b, 'c1', { toFrameId: 'no' })).toMatchObject({ ok: false, code: 'BROKEN_CONNECTION_TO' });
    expect(updateConnection(b, 'c1', { toFrameId: 'f1' })).toMatchObject({ ok: false, code: 'SELF_LOOP_CONNECTION' });
    expect(updateConnection(b, 'c1', { fromFrameId: 'f2', toFrameId: 'f3' })).toMatchObject({ ok: false, code: 'DUPLICATE_CONNECTION_EDGE' });
    expect(removeConnection(b, 'missing')).toMatchObject({ ok: false, code: 'UNKNOWN_CONNECTION_ID' });
  });

  it('enforces strict 1-level fan nesting in setFrameParent', () => {
    const b = makeBoard();
    const r1 = setFrameParent(b, 'f2', 'f1');
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    // Cannot nest under f2 (already nested) and cannot nest f1 (already a parent)
    expect(setFrameParent(r1.storyboard, 'f3', 'f2')).toMatchObject({ ok: false, code: 'NEST_DEPTH_EXCEEDED' });
    expect(setFrameParent(r1.storyboard, 'f1', 'f3')).toMatchObject({ ok: false, code: 'NEST_DEPTH_EXCEEDED' });
    expect(setFrameParent(r1.storyboard, 'f2', 'f2')).toMatchObject({ ok: false, code: 'SELF_PARENT_FRAME' });
    expect(setFrameParent(r1.storyboard, 'f2', 'ghost')).toMatchObject({ ok: false, code: 'UNKNOWN_PARENT_FRAME_ID' });
    expect(setFrameParent(r1.storyboard, 'ghost', 'f1')).toMatchObject({ ok: false, code: 'UNKNOWN_FRAME_ID' });

    const withCollapsed = { ...r1.storyboard, collapsedIds: ['f1'] };
    const unparented = setFrameParent(withCollapsed, 'f2', undefined);
    expect(unparented.ok).toBe(true);
    if (unparented.ok) {
      expect(unparented.storyboard.collapsedIds).toBeUndefined();
    }
  });

  it('finds SCCs via iterative Tarjan and computes deterministic cycle-safe topological order with edgeFilter', () => {
    const b = makeBoard();
    expect(findStronglyConnectedComponents(b)).toEqual({ sccs: [], cyclicFrameIds: [] });
    expect(topologicalOrderCycleSafe(b)).toEqual({ orderedIds: ['f1', 'f2', 'f3'], hadCycles: false });

    const cyc = addConnection(b, { id: 'c3', fromFrameId: 'f3', toFrameId: 'f2', type: 'fallback' });
    expect(cyc.ok).toBe(true);
    if (!cyc.ok) return;

    const sccAll = findStronglyConnectedComponents(cyc.storyboard);
    expect(sccAll.sccs).toEqual([['f2', 'f3']]);
    expect(sccAll.cyclicFrameIds).toEqual(['f2', 'f3']);

    // Excluding fallback edges recovers clean DAG
    const sccFiltered = findStronglyConnectedComponents(cyc.storyboard, {
      edgeFilter: c => c.type !== 'fallback',
    });
    expect(sccFiltered.sccs).toEqual([]);

    const orderAll = topologicalOrderCycleSafe(cyc.storyboard);
    expect(orderAll.hadCycles).toBe(true);
    expect(orderAll.orderedIds).toEqual(['f1', 'f2', 'f3']);
  });
});
