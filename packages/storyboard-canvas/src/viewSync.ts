// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / viewSync.ts ──────────────────────────────────────────
//
// Pure viewport-notification coalescing and deferred persistence schedulers
// shared by StoryboardCanvas and the four Storyboard OS web app wrappers:
//   - `createRafViewStateNotifier`: coalesces high-frequency wheel pan/zoom
//     `onViewStateChange` callbacks to at most one per animation frame while
//     supporting immediate discrete emits, pagehide/beforeunload flush, and
//     unmount cancellation.
//   - `createDeferredViewSaver`: defers `sessionStorage` viewport JSON writes
//     until a continuous pan/zoom gesture settles, while flushing immediately
//     on board swap, pagehide/beforeunload, or unmount so reloads never lose
//     the user's final viewport coordinates.
// ─────────────────────────────────────────────────────────────────────────────

import type { ViewState } from './viewport';

export const DEFAULT_VIEW_SAVE_DELAY_MS = 150;

export interface RafViewStateNotifier {
  /** Coalesce a high-frequency view update into the next animation frame. */
  schedule(view: ViewState): void;
  /** Cancel any pending rAF and emit `view` immediately (fit, reset, zoom button, mouse-pan end). */
  emitNow(view: ViewState): void;
  /** Synchronously emit the latest pending view (e.g. beforeunload / pagehide). */
  flush(): void;
  /** Cancel any pending rAF without emitting (e.g. component unmount / board swap). */
  cancel(): void;
  /** Whether a coalesced view update is waiting for the next animation frame. */
  hasPending(): boolean;
}

export interface RafViewStateNotifierOptions {
  requestFrame?: (cb: FrameRequestCallback) => number;
  cancelFrame?: (id: number) => void;
}

export function createRafViewStateNotifier(
  emit: (view: ViewState) => void,
  options?: RafViewStateNotifierOptions,
): RafViewStateNotifier {
  let rafId: number | null = null;
  let pendingView: ViewState | null = null;

  function resolveRequestFrame(): ((cb: FrameRequestCallback) => number) | null {
    if (options?.requestFrame) return options.requestFrame;
    if (typeof globalThis.requestAnimationFrame === 'function') {
      return (cb) => globalThis.requestAnimationFrame(cb);
    }
    return null;
  }

  function resolveCancelFrame(): ((id: number) => void) | null {
    if (options?.cancelFrame) return options.cancelFrame;
    if (typeof globalThis.cancelAnimationFrame === 'function') {
      return (id) => globalThis.cancelAnimationFrame(id);
    }
    return null;
  }

  function cancel(): void {
    if (rafId !== null) {
      const cancelFn = resolveCancelFrame();
      cancelFn?.(rafId);
      rafId = null;
    }
    pendingView = null;
  }

  function flush(): void {
    const view = pendingView;
    cancel();
    if (view !== null) {
      emit(view);
    }
  }

  function emitNow(view: ViewState): void {
    cancel();
    emit(view);
  }

  function schedule(view: ViewState): void {
    pendingView = view;
    if (rafId !== null) return;

    const reqFn = resolveRequestFrame();
    if (!reqFn) {
      // Non-DOM fallback: emit immediately without dropping the update.
      pendingView = null;
      emit(view);
      return;
    }

    rafId = reqFn(() => {
      const latest = pendingView;
      rafId = null;
      pendingView = null;
      if (latest !== null) {
        emit(latest);
      }
    });
  }

  return {
    schedule,
    emitNow,
    flush,
    cancel,
    hasPending: () => pendingView !== null,
  };
}

export interface DeferredViewSaver {
  /**
   * Schedule a deferred persistence write for `boardId`.
   * Repeated calls for the same `boardId` reset the trailing timer; switching
   * to a different `boardId` flushes the previous board synchronously first.
   */
  schedule(boardId: string, view: ViewState): void;
  /** Synchronously flush any pending write immediately. */
  flush(): void;
  /** Cancel any pending write without saving. */
  cancel(): void;
  /** Whether a deferred write is currently pending. */
  hasPending(): boolean;
}

export function createDeferredViewSaver(
  save: (boardId: string, view: ViewState) => void,
  delayMs: number = DEFAULT_VIEW_SAVE_DELAY_MS,
): DeferredViewSaver {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let pending: { boardId: string; view: ViewState } | null = null;

  function clearTimer(): void {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function flush(): void {
    clearTimer();
    const item = pending;
    pending = null;
    if (item !== null) {
      save(item.boardId, item.view);
    }
  }

  function cancel(): void {
    clearTimer();
    pending = null;
  }

  function schedule(boardId: string, view: ViewState): void {
    if (pending !== null && pending.boardId !== boardId) {
      flush();
    }
    pending = { boardId, view };
    clearTimer();
    if (delayMs <= 0) {
      flush();
      return;
    }
    timerId = setTimeout(() => {
      timerId = null;
      const item = pending;
      pending = null;
      if (item !== null) {
        save(item.boardId, item.view);
      }
    }, delayMs);
  }

  return {
    schedule,
    flush,
    cancel,
    hasPending: () => pending !== null,
  };
}
