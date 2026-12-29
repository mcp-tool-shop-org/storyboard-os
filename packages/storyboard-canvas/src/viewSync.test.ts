// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / viewSync.test.ts ─────────────────────────────────────
//
// Regression & performance verification suite for insight 64d9b1d0:
//   - rAF coalescing of high-frequency wheel `onViewStateChange` callbacks
//   - Deferred `sessionStorage` view persistence with board-swap & unload flush
//   - `accessibleConnectionName` Map vs Array parity + O(F + C) scaling proof
//   - React.memo boundary verification on StoryboardCanvas, FrameCard,
//     AccessibleFrameList, and ConnectionLayer
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  AccessibleFrameList,
  ConnectionLayer,
  FrameCard,
  StoryboardCanvas,
  accessibleConnectionName,
  createDeferredViewSaver,
  createRafViewStateNotifier,
  type ViewState,
} from './index';

afterEach(() => {
  vi.useRealTimers();
});

describe('64d9b1d0 — createRafViewStateNotifier', () => {
  it('coalesces 60 rapid wheel ticks within one animation frame into a single emit of the latest ViewState', () => {
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    const emitted: ViewState[] = [];

    const notifier = createRafViewStateNotifier(
      (v) => emitted.push(v),
      {
        requestFrame: (cb) => {
          const id = nextId++;
          rafQueue.set(id, cb);
          return id;
        },
        cancelFrame: (id) => {
          rafQueue.delete(id);
        },
      },
    );

    for (let i = 1; i <= 60; i++) {
      notifier.schedule({ scale: 1 + i * 0.01, x: -i * 10, y: -i * 5 });
    }

    expect(notifier.hasPending()).toBe(true);
    expect(rafQueue.size).toBe(1);
    expect(emitted).toHaveLength(0);

    // Fire the single scheduled animation frame.
    const cb = rafQueue.values().next().value!;
    rafQueue.clear();
    cb(16.67);

    expect(notifier.hasPending()).toBe(false);
    expect(emitted).toEqual([{ scale: 1.6, x: -600, y: -300 }]);
  });

  it('cancels pending rAF without emitting on cancel() (unmount cleanup)', () => {
    const cancelled: number[] = [];
    const emitted: ViewState[] = [];
    const rafQueue = new Map<number, FrameRequestCallback>();

    const notifier = createRafViewStateNotifier(
      (v) => emitted.push(v),
      {
        requestFrame: (cb) => {
          rafQueue.set(7, cb);
          return 7;
        },
        cancelFrame: (id) => {
          cancelled.push(id);
          rafQueue.delete(id);
        },
      },
    );

    notifier.schedule({ scale: 1.2, x: 10, y: 20 });
    expect(notifier.hasPending()).toBe(true);

    notifier.cancel();
    expect(notifier.hasPending()).toBe(false);
    expect(cancelled).toEqual([7]);
    expect(rafQueue.size).toBe(0);
    expect(emitted).toEqual([]);
  });

  it('flushes pending rAF synchronously on flush() and cancels stale rAF on emitNow()', () => {
    const cancelled: number[] = [];
    const emitted: ViewState[] = [];

    const notifier = createRafViewStateNotifier(
      (v) => emitted.push(v),
      {
        requestFrame: () => 42,
        cancelFrame: (id) => cancelled.push(id),
      },
    );

    // flush() with nothing pending is a no-op.
    notifier.flush();
    expect(emitted).toEqual([]);

    // schedule() followed by flush() emits latest synchronously and cancels the rAF.
    notifier.schedule({ scale: 1.1, x: 1, y: 2 });
    notifier.schedule({ scale: 1.25, x: 5, y: 6 });
    notifier.flush();
    expect(cancelled).toEqual([42]);
    expect(emitted).toEqual([{ scale: 1.25, x: 5, y: 6 }]);
    expect(notifier.hasPending()).toBe(false);

    // emitNow() cancels stale pending rAF and emits discrete view immediately.
    notifier.schedule({ scale: 1.3, x: 9, y: 9 });
    notifier.emitNow({ scale: 1, x: 0, y: 0 });
    expect(cancelled).toEqual([42, 42]);
    expect(emitted).toEqual([
      { scale: 1.25, x: 5, y: 6 },
      { scale: 1, x: 0, y: 0 },
    ]);
  });

  it('falls back to synchronous emit when requestAnimationFrame is unavailable, and uses globalThis rAF when present', () => {
    const emitted: ViewState[] = [];
    const origRaf = globalThis.requestAnimationFrame;
    const origCaf = globalThis.cancelAnimationFrame;

    try {
      // Non-DOM path (undefined requestAnimationFrame)
      (globalThis as Record<string, unknown>).requestAnimationFrame = undefined;
      (globalThis as Record<string, unknown>).cancelAnimationFrame = undefined;

      const fallbackNotifier = createRafViewStateNotifier((v) => emitted.push(v));
      fallbackNotifier.schedule({ scale: 1.5, x: 20, y: 30 });
      expect(emitted).toEqual([{ scale: 1.5, x: 20, y: 30 }]);

      // Global rAF path
      let storedCb: FrameRequestCallback | null = null;
      const cancelSpy = vi.fn();
      (globalThis as Record<string, unknown>).requestAnimationFrame = (cb: FrameRequestCallback) => {
        storedCb = cb;
        return 99;
      };
      (globalThis as Record<string, unknown>).cancelAnimationFrame = cancelSpy;

      const globalNotifier = createRafViewStateNotifier((v) => emitted.push(v));
      globalNotifier.schedule({ scale: 2, x: 40, y: 50 });
      expect(globalNotifier.hasPending()).toBe(true);
      globalNotifier.cancel();
      expect(cancelSpy).toHaveBeenCalledWith(99);

      globalNotifier.schedule({ scale: 2.2, x: 60, y: 70 });
      expect(storedCb).not.toBeNull();
      (storedCb as unknown as FrameRequestCallback)(33.3);
      expect(emitted[emitted.length - 1]).toEqual({ scale: 2.2, x: 60, y: 70 });
    } finally {
      (globalThis as Record<string, unknown>).requestAnimationFrame = origRaf;
      (globalThis as Record<string, unknown>).cancelAnimationFrame = origCaf;
    }
  });
});

describe('64d9b1d0 — createDeferredViewSaver', () => {
  it('coalesces 60 pan ticks into 1 trailing write after gesture settle', () => {
    vi.useFakeTimers();
    const writes: Array<{ boardId: string; view: ViewState }> = [];
    const saver = createDeferredViewSaver((boardId, view) => writes.push({ boardId, view }), 150);

    for (let i = 1; i <= 60; i++) {
      saver.schedule('board-a', { scale: 1, x: -i * 8, y: -i * 4 });
      vi.advanceTimersByTime(16);
    }

    // Zero synchronous writes during continuous pan!
    expect(writes).toHaveLength(0);
    expect(saver.hasPending()).toBe(true);

    // After trailing settle window (150 ms), exactly 1 write with the final coordinates.
    vi.advanceTimersByTime(150);
    expect(saver.hasPending()).toBe(false);
    expect(writes).toEqual([{ boardId: 'board-a', view: { scale: 1, x: -480, y: -240 } }]);
  });

  it('flushes previous board automatically on board swap, supports explicit flush/cancel, and handles delayMs <= 0', () => {
    vi.useFakeTimers();
    const writes: Array<{ boardId: string; view: ViewState }> = [];
    const saver = createDeferredViewSaver((boardId, view) => writes.push({ boardId, view }), 150);

    saver.schedule('board-a', { scale: 1.2, x: 10, y: 20 });
    expect(writes).toHaveLength(0);

    // Switching to board-b flushes board-a immediately before scheduling board-b.
    saver.schedule('board-b', { scale: 0.9, x: -30, y: -40 });
    expect(writes).toEqual([{ boardId: 'board-a', view: { scale: 1.2, x: 10, y: 20 } }]);

    // Explicit flush() (e.g. beforeunload / unmount) commits board-b immediately.
    saver.flush();
    expect(writes).toEqual([
      { boardId: 'board-a', view: { scale: 1.2, x: 10, y: 20 } },
      { boardId: 'board-b', view: { scale: 0.9, x: -30, y: -40 } },
    ]);
    expect(saver.hasPending()).toBe(false);

    // cancel() drops pending without writing.
    saver.schedule('board-c', { scale: 1, x: 0, y: 0 });
    saver.cancel();
    vi.advanceTimersByTime(300);
    expect(writes).toHaveLength(2);

    // delayMs <= 0 writes immediately.
    const immediate = createDeferredViewSaver((boardId, view) => writes.push({ boardId, view }), 0);
    immediate.schedule('board-d', { scale: 1.4, x: 5, y: 6 });
    expect(writes[writes.length - 1]).toEqual({
      boardId: 'board-d',
      view: { scale: 1.4, x: 5, y: 6 },
    });
  });
});

describe('64d9b1d0 — accessibleConnectionName Map lookup parity & O(F + C) scaling', () => {
  it('returns byte-identical labels for Array and ReadonlyMap inputs across valid, missing, blank, and poisoned entries', () => {
    const frames = [
      { id: 'f1', title: 'Opening Hook' },
      { id: 'f2', title: '   ' },
      { id: 'f3', title: 'Climax Reveal' },
      { id: '', title: 'Empty ID Frame' },
    ];
    const frameMap = new Map(frames.map((f) => [f.id, f]));
    const typeLabel = (t: string) => (t === 'choice' ? 'CHOICE BRANCH' : t);

    const testCases = [
      { fromFrameId: 'f1', toFrameId: 'f3', label: 'then', type: 'sequence' },
      { fromFrameId: 'f1', toFrameId: 'f2', type: 'choice' },
      { fromFrameId: 'missing', toFrameId: 'f3' },
      { fromFrameId: 'f1', toFrameId: 'missing', label: '  ' },
      { fromFrameId: '', toFrameId: 'f1', type: 'match_cut' },
      { fromFrameId: null as unknown as string, toFrameId: undefined as unknown as string },
    ];

    for (const conn of testCases) {
      expect(accessibleConnectionName(conn, frameMap, typeLabel)).toBe(
        accessibleConnectionName(conn, frames, typeLabel),
      );
    }

    // Non-array / non-Map safety
    expect(
      accessibleConnectionName({ fromFrameId: 'a', toFrameId: 'b' }, null as unknown as typeof frames),
    ).toBe('a to b');
  });

  it('beats linear Array scans on 200 frames and 300 connections across 60 data-change passes', () => {
    const frames = Array.from({ length: 200 }, (_, i) => ({
      id: `f-${i}`,
      title: `Beat ${i}`,
    }));
    const connections = Array.from({ length: 300 }, (_, i) => ({
      id: `c-${i}`,
      fromFrameId: `f-${(i * 7) % 200}`,
      toFrameId: `f-${(i * 11 + 13) % 200}`,
      type: i % 3 === 0 ? 'choice' : 'sequence',
      label: i % 5 === 0 ? `Branch ${i}` : undefined,
    }));

    // Warmup
    const warmMap = new Map(frames.map((f) => [f.id, f]));
    for (const c of connections) {
      accessibleConnectionName(c, frames);
      accessibleConnectionName(c, warmMap);
    }

    const tArray0 = performance.now();
    const arrayLabels: string[] = [];
    for (let tick = 0; tick < 60; tick++) {
      for (const c of connections) {
        const label = accessibleConnectionName(c, frames);
        if (tick === 0) arrayLabels.push(label);
      }
    }
    const arrayMs = performance.now() - tArray0;

    const tMap0 = performance.now();
    const mapLabels: string[] = [];
    for (let tick = 0; tick < 60; tick++) {
      const frameMap = new Map(frames.map((f) => [f.id, f]));
      for (const c of connections) {
        const label = accessibleConnectionName(c, frameMap);
        if (tick === 0) mapLabels.push(label);
      }
    }
    const mapMs = performance.now() - tMap0;

    console.info(
      '[64d9b1d0-map-bench]',
      JSON.stringify({
        frames: frames.length,
        connections: connections.length,
        ticks: 60,
        arrayMs: Number(arrayMs.toFixed(3)),
        mapMs: Number(mapMs.toFixed(3)),
        speedup: Number((arrayMs / Math.max(0.001, mapMs)).toFixed(2)),
      }),
    );

    expect(mapLabels).toEqual(arrayLabels);
    expect(mapMs).toBeLessThan(arrayMs);
  });
});

describe('64d9b1d0 — React.memo boundaries on canvas components', () => {
  it('exports StoryboardCanvas, FrameCard, AccessibleFrameList, and ConnectionLayer wrapped in React.memo', () => {
    const REACT_MEMO_TYPE = Symbol.for('react.memo');
    expect((StoryboardCanvas as unknown as { $$typeof?: symbol }).$$typeof).toBe(REACT_MEMO_TYPE);
    expect((FrameCard as unknown as { $$typeof?: symbol }).$$typeof).toBe(REACT_MEMO_TYPE);
    expect((AccessibleFrameList as unknown as { $$typeof?: symbol }).$$typeof).toBe(REACT_MEMO_TYPE);
    expect((ConnectionLayer as unknown as { $$typeof?: symbol }).$$typeof).toBe(REACT_MEMO_TYPE);
  });
});
