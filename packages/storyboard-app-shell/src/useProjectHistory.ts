// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / useProjectHistory.ts ─────────────────────────────
//
// React hook wrapping the 50-step structural-sharing Undo/Redo ring with
// synchronous `historyRef` and `projectRef` updates so rapid edits and Ctrl+Z
// repeats enqueue exact FIFO IndexedDB writes without stale closures.
//
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_UNDO_LIMIT,
  createHistoryState,
  isModalDialogOpen,
  matchHistoryShortcut,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
  type CommitOptions,
  type HistoryState,
} from './history';

export interface UseProjectHistoryOptions<TProject, TScope = undefined> {
  readonly limit?: number;
  readonly initialScope?: TScope;
  /** Called synchronously on commit, undo, and redo so callers enqueue FIFO storage writes. */
  readonly onChange?: (project: TProject, scope: TScope, source: 'commit' | 'undo' | 'redo') => void;
  /** Bind global Ctrl+Z / Cmd+Z (Undo) and Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y (Redo). Default: true. */
  readonly bindKeyboardShortcuts?: boolean;
}

export interface ProjectHistoryControls<TProject, TScope = undefined> {
  readonly project: TProject;
  readonly scope: TScope;
  readonly projectRef: { readonly current: TProject };
  /**
   * Monotonic counter starting at 0 that increments by +1 on every `commit`,
   * `reset`, and state-changing `undo` / `redo`.
   */
  readonly revision: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoDepth: number;
  readonly redoDepth: number;
  commit(next: TProject, options?: CommitOptions, nextScope?: TScope): void;
  undo(): TProject | null;
  redo(): TProject | null;
  reset(initial: TProject, initialScope?: TScope): void;
}

export function useProjectHistory<TProject, TScope = undefined>(
  initialProject: TProject,
  options?: UseProjectHistoryOptions<TProject, TScope>,
): ProjectHistoryControls<TProject, TScope> {
  const limit = options?.limit ?? DEFAULT_UNDO_LIMIT;
  const initialScope = (options?.initialScope ?? undefined) as TScope;
  const bindShortcuts = options?.bindKeyboardShortcuts ?? true;

  const historyRef = useRef<HistoryState<TProject, TScope> | null>(null);
  if (historyRef.current === null) {
    historyRef.current = createHistoryState(initialProject, initialScope, limit);
  }
  const projectRef = useRef<TProject>(historyRef.current.present.project);
  const revisionRef = useRef<number>(0);
  const onChangeRef = useRef(options?.onChange);
  onChangeRef.current = options?.onChange;

  const [snapshot, setSnapshot] = useState<{
    readonly state: HistoryState<TProject, TScope>;
    readonly revision: number;
  }>(() => ({
    state: historyRef.current!,
    revision: 0,
  }));

  const commit = useCallback(
    (next: TProject, commitOpts?: CommitOptions, nextScope?: TScope) => {
      const updated = pushHistory(historyRef.current!, next, commitOpts, nextScope);
      historyRef.current = updated;
      projectRef.current = updated.present.project;
      revisionRef.current += 1;
      setSnapshot({ state: updated, revision: revisionRef.current });
      onChangeRef.current?.(updated.present.project, updated.present.scope, 'commit');
    },
    [],
  );

  const undo = useCallback((): TProject | null => {
    const res = undoHistory(historyRef.current!);
    if (!res.changed) return null;
    historyRef.current = res.state;
    projectRef.current = res.state.present.project;
    revisionRef.current += 1;
    setSnapshot({ state: res.state, revision: revisionRef.current });
    onChangeRef.current?.(res.state.present.project, res.state.present.scope, 'undo');
    return res.state.present.project;
  }, []);

  const redo = useCallback((): TProject | null => {
    const res = redoHistory(historyRef.current!);
    if (!res.changed) return null;
    historyRef.current = res.state;
    projectRef.current = res.state.present.project;
    revisionRef.current += 1;
    setSnapshot({ state: res.state, revision: revisionRef.current });
    onChangeRef.current?.(res.state.present.project, res.state.present.scope, 'redo');
    return res.state.present.project;
  }, []);

  const reset = useCallback(
    (initial: TProject, nextScope?: TScope) => {
      const fresh = resetHistory(
        initial,
        (nextScope !== undefined ? nextScope : initialScope) as TScope,
        limit,
      );
      historyRef.current = fresh;
      projectRef.current = fresh.present.project;
      revisionRef.current += 1;
      setSnapshot({ state: fresh, revision: revisionRef.current });
    },
    [initialScope, limit],
  );

  useEffect(() => {
    if (!bindShortcuts || typeof window === 'undefined') return;
    function handleKeyDown(e: KeyboardEvent) {
      if (isModalDialogOpen(typeof document !== 'undefined' ? document : null)) {
        return;
      }
      const action = matchHistoryShortcut(
        e,
        typeof document !== 'undefined' ? document.activeElement : undefined,
      );
      if (action === 'undo' && historyRef.current && historyRef.current.past.length > 0) {
        e.preventDefault();
        undo();
      } else if (action === 'redo' && historyRef.current && historyRef.current.future.length > 0) {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bindShortcuts, undo, redo]);

  return {
    project: snapshot.state.present.project,
    scope: snapshot.state.present.scope,
    projectRef,
    revision: snapshot.revision,
    canUndo: snapshot.state.past.length > 0,
    canRedo: snapshot.state.future.length > 0,
    undoDepth: snapshot.state.past.length,
    redoDepth: snapshot.state.future.length,
    commit,
    undo,
    redo,
    reset,
  };
}
