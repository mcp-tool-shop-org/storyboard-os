// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / usePersistedBoardView.ts ─────────────────────────
//
// Shared per-board viewport restore & deferred persistence hook for all four
// Storyboard OS vertical wrappers:
//   - Loads saved `BoardViewState | null` synchronously on mount and whenever
//     `boardKey` changes in place (e.g. switching Cinematic reel sequences).
//   - Derives `autoFit = initialViewState === null`.
//   - When `autoFit` is `true`, skips persisting the single initial automatic
//     `autoFit` callback so reloading a never-panned board continues auto-
//     fitting cleanly; persists all subsequent user pan/zoom/reset changes via
//     `createDeferredViewSaver` with pagehide/beforeunload/board-swap/unmount
//     flushing.
//
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_VIEW_SAVE_DELAY_MS,
  createDeferredViewSaver,
  type DeferredViewSaver,
  type ViewState,
} from '@storyboard-os/canvas';
import type { BoardViewState, BoardViewStorage } from './boardViewStorage';

export interface UsePersistedBoardViewOptions {
  readonly storage: BoardViewStorage;
  readonly boardKey: string;
  readonly defaultScale?: number;
  /**
   * Trailing debounce delay in ms for deferred persistence writes.
   * Defaults to `DEFAULT_VIEW_SAVE_DELAY_MS` (150 ms). Pass `0` for immediate
   * synchronous writes.
   */
  readonly saveDelayMs?: number;
}

export interface PersistedBoardViewControls {
  readonly initialViewState: BoardViewState | null;
  readonly autoFit: boolean;
  readonly scale: number;
  handleViewStateChange(view: ViewState): void;
  resetPersistedView(): void;
  flushPersistedView(): void;
}

interface LoadedViewSnapshot {
  readonly boardKey: string;
  readonly storage: BoardViewStorage;
  readonly initialViewState: BoardViewState | null;
}

export function usePersistedBoardView({
  storage,
  boardKey,
  defaultScale = 1,
  saveDelayMs = DEFAULT_VIEW_SAVE_DELAY_MS,
}: UsePersistedBoardViewOptions): PersistedBoardViewControls {
  const storageRef = useRef(storage);
  storageRef.current = storage;

  const saverRef = useRef<DeferredViewSaver | null>(null);
  const saverDelayRef = useRef<number>(saveDelayMs);
  if (saverRef.current === null || saverDelayRef.current !== saveDelayMs) {
    saverRef.current?.flush();
    saverDelayRef.current = saveDelayMs;
    saverRef.current = createDeferredViewSaver(
      (id, view) => storageRef.current.save(id, view),
      saveDelayMs,
    );
  }

  const [loaded, setLoaded] = useState<LoadedViewSnapshot>(() => ({
    boardKey,
    storage,
    initialViewState: boardKey ? storage.load(boardKey) : null,
  }));

  const [scale, setScale] = useState<number>(
    () => loaded.initialViewState?.scale ?? defaultScale,
  );

  // Skip persisting the first autoFit callback on a never-panned board.
  const skipPersistCountRef = useRef<number>(
    loaded.initialViewState === null ? 1 : 0,
  );

  let activeInitialView = loaded.initialViewState;
  let activeScale = scale;

  if (loaded.boardKey !== boardKey || loaded.storage !== storage) {
    // Flush any pending deferred write for the previous board before loading the next.
    saverRef.current.flush();
    const nextInitial = boardKey ? storage.load(boardKey) : null;
    activeInitialView = nextInitial;
    activeScale = nextInitial?.scale ?? defaultScale;
    skipPersistCountRef.current = nextInitial === null ? 1 : 0;
    setLoaded({
      boardKey,
      storage,
      initialViewState: nextInitial,
    });
    setScale(activeScale);
  }

  const handleViewStateChange = useCallback(
    (view: ViewState) => {
      if (Number.isFinite(view.scale) && view.scale > 0) {
        setScale(view.scale);
      }
      if (skipPersistCountRef.current > 0) {
        skipPersistCountRef.current -= 1;
        return;
      }
      if (!boardKey) return;
      saverRef.current?.schedule(boardKey, view);
    },
    [boardKey],
  );

  const resetPersistedView = useCallback(() => {
    saverRef.current?.cancel();
    if (boardKey) {
      storageRef.current.clear(boardKey);
    }
    skipPersistCountRef.current = 0;
    setLoaded({
      boardKey,
      storage: storageRef.current,
      initialViewState: null,
    });
    setScale(defaultScale);
  }, [boardKey, defaultScale]);

  const flushPersistedView = useCallback(() => {
    saverRef.current?.flush();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushPending = () => saverRef.current?.flush();
    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      saverRef.current?.flush();
    };
  }, [boardKey]);

  return {
    initialViewState: activeInitialView,
    autoFit: activeInitialView === null,
    scale: activeScale,
    handleViewStateChange,
    resetPersistedView,
    flushPersistedView,
  };
}
