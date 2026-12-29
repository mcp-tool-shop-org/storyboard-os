// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  DEFAULT_UNDO_LIMIT,
  createHistoryState,
  isEditableKeyboardTarget,
  isModalDialogOpen,
  matchHistoryShortcut,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from './history';

describe('history (50-step structural-sharing Undo/Redo ring)', () => {
  it('supports commit, undo, redo, scope restoration, and future clearing', () => {
    const p0 = { id: 'p1', count: 0 };
    const p1 = { id: 'p1', count: 1 };
    const p2 = { id: 'p1', count: 2 };
    const p3 = { id: 'p1', count: 3 };

    let s = createHistoryState(p0, { activeSequenceId: 'seq-a' });
    expect(undoHistory(s).changed).toBe(false);
    expect(redoHistory(s).changed).toBe(false);

    s = pushHistory(s, p1, undefined, { activeSequenceId: 'seq-a' }, 1000);
    s = pushHistory(s, p2, undefined, { activeSequenceId: 'seq-b' }, 2000);
    expect(s.past).toHaveLength(2);
    expect(s.present).toEqual({ project: p2, scope: { activeSequenceId: 'seq-b' } });

    const u1 = undoHistory(s);
    expect(u1.changed).toBe(true);
    expect(u1.state.present).toEqual({ project: p1, scope: { activeSequenceId: 'seq-a' } });
    expect(u1.state.future).toHaveLength(1);

    const r1 = redoHistory(u1.state);
    expect(r1.changed).toBe(true);
    expect(r1.state.present).toEqual({ project: p2, scope: { activeSequenceId: 'seq-b' } });

    // Committing after undo drops future
    const branched = pushHistory(u1.state, p3, undefined, undefined, 3000);
    expect(branched.future).toEqual([]);
    expect(branched.present.project).toBe(p3);
    expect(branched.present.scope).toEqual({ activeSequenceId: 'seq-a' });

    // Reset flushes past & future
    const reset = resetHistory(p0, { activeSequenceId: 'seq-z' });
    expect(reset.past).toEqual([]);
    expect(reset.future).toEqual([]);
    expect(reset.present.scope).toEqual({ activeSequenceId: 'seq-z' });
  });

  it('enforces the 50-step ring cap and coalesces rapid keyed edits within window', () => {
    expect(DEFAULT_UNDO_LIMIT).toBe(50);
    let s = createHistoryState({ n: 0 });
    for (let i = 1; i <= 65; i++) {
      s = pushHistory(s, { n: i }, undefined, undefined, i * 1000);
    }
    expect(s.past).toHaveLength(50);
    expect(s.past[0].project).toEqual({ n: 15 });
    expect(s.present.project).toEqual({ n: 65 });

    // Coalesce rapid edits sharing coalesceKey within 750ms
    let c = createHistoryState({ text: '' });
    c = pushHistory(c, { text: 'a' }, { coalesceKey: 'title:f1' }, undefined, 1000);
    c = pushHistory(c, { text: 'ab' }, { coalesceKey: 'title:f1' }, undefined, 1200);
    c = pushHistory(c, { text: 'abc' }, { coalesceKey: 'title:f1', coalesceWindowMs: 500 }, undefined, 1500);
    expect(c.past).toHaveLength(1);
    expect(c.present.project).toEqual({ text: 'abc' });

    // Outside window starts a fresh history entry
    c = pushHistory(c, { text: 'abcd' }, { coalesceKey: 'title:f1', coalesceWindowMs: 500 }, undefined, 2500);
    expect(c.past).toHaveLength(2);

    // Invalid limit falls back to DEFAULT_UNDO_LIMIT
    expect(createHistoryState({ n: 0 }, undefined, 0).limit).toBe(50);
  });

  it('guards editable keyboard targets so Ctrl+Z yields inside forms', () => {
    expect(isEditableKeyboardTarget(null)).toBe(false);
    expect(isEditableKeyboardTarget({ tagName: 'div' })).toBe(false);
    expect(isEditableKeyboardTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'textarea' })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'DIV', getAttribute: () => 'true' })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'SPAN', closest: () => ({}) })).toBe(true);
    expect(isEditableKeyboardTarget({ tagName: 'SPAN', closest: () => null })).toBe(false);

    expect(matchHistoryShortcut({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(matchHistoryShortcut({ key: 'Z', metaKey: true, shiftKey: true })).toBe('redo');
    expect(matchHistoryShortcut({ key: 'y', ctrlKey: true })).toBe('redo');
    expect(matchHistoryShortcut({ key: 'z', ctrlKey: true, altKey: true })).toBeNull();
    expect(matchHistoryShortcut({ key: 'a', ctrlKey: true })).toBeNull();
    expect(matchHistoryShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'INPUT' } })).toBeNull();
    expect(matchHistoryShortcut({ key: 'z', ctrlKey: true }, { tagName: 'TEXTAREA' })).toBeNull();
  });

  it('detects active modal dialogs via isModalDialogOpen', () => {
    expect(isModalDialogOpen(null)).toBe(false);
    expect(isModalDialogOpen(undefined)).toBe(false);
    expect(
      isModalDialogOpen({
        querySelector: (selector: string) =>
          selector === '[role="dialog"][aria-modal="true"]' ? ({} as Element) : null,
      }),
    ).toBe(true);
    expect(isModalDialogOpen({ querySelector: () => null })).toBe(false);
  });

  it('fuzz: arbitrary sequences of push/undo/redo always respect limit and never lose present', () => {
    const opArb = fc.oneof(
      fc.record({ kind: fc.constant('push' as const), v: fc.integer({ min: 0, max: 1000 }) }),
      fc.record({ kind: fc.constant('undo' as const) }),
      fc.record({ kind: fc.constant('redo' as const) }),
    );
    fc.assert(
      fc.property(fc.array(opArb, { minLength: 1, maxLength: 80 }), (ops) => {
        let s = createHistoryState(0, undefined, 10);
        let t = 1000;
        for (const op of ops) {
          t += 1000;
          if (op.kind === 'push') {
            s = pushHistory(s, op.v, undefined, undefined, t);
          } else if (op.kind === 'undo') {
            s = undoHistory(s).state;
          } else {
            s = redoHistory(s).state;
          }
          expect(s.past.length).toBeLessThanOrEqual(10);
          expect(typeof s.present.project).toBe('number');
        }
      }),
      { numRuns: 150 },
    );
  });
});
