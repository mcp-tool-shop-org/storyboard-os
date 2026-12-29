// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / useEditPanelSession.ts ───────────────────────────
//
// Shared edit-panel session & external-revision resync hooks:
//   - `useEditPanelSession`: tracks the active edited frame, dirty state, and
//     unsaved-edit confirmation guard (`pendingAction`) across close, switch,
//     discard, save, cancel, and frame deletion.
//   - `useRevisionResync`: distinguishes clean board revision changes (auto-
//     resync local form fields from props) from dirty revision changes
//     (preserve local draft and surface an explicit conflict banner with
//     `acceptExternalRevision` / `keepLocalDraft` resolution).
//
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';

export interface PendingEditSessionAction {
  readonly label: string;
  readonly run: () => void;
}

interface EditSessionState {
  readonly editingFrameId: string | null;
  readonly isDirty: boolean;
  readonly pendingAction: PendingEditSessionAction | null;
}

const INITIAL_SESSION_STATE: EditSessionState = {
  editingFrameId: null,
  isDirty: false,
  pendingAction: null,
};

export interface EditPanelSessionControls {
  readonly editingFrameId: string | null;
  readonly isDirty: boolean;
  readonly pendingAction: PendingEditSessionAction | null;
  /**
   * Open editing for `frameId`, or prompt via `pendingAction` when switching
   * away from a different frame that currently has unsaved edits.
   */
  openEdit(frameId: string): void;
  /** Mark the active edit session dirty or clean. No-op when no frame is being edited. */
  setDirty(dirty: boolean): void;
  /**
   * Run `action()` immediately (closing any clean active edit panel first) when
   * not dirty; when dirty, defer `action` into `pendingAction` without
   * discarding unsaved edits. Returns `true` if executed immediately.
   */
  requestCloseOrAction(action: () => void, label?: string): boolean;
  /** Clear dirty state, close the active edit panel, and run any queued `pendingAction`. */
  confirmDiscard(): void;
  /**
   * Invoke `saveFn()`. When it returns `false`, keep the edit panel and pending
   * prompt open (e.g. validation failure). Otherwise close cleanly, clear
   * `isDirty` & `pendingAction`, and run any queued `pendingAction`.
   */
  confirmSave(saveFn: () => boolean | void): boolean;
  /** Dismiss the queued `pendingAction` and remain in the edit panel with edits intact. */
  cancelPendingAction(): void;
  /** Close the active edit session cleanly after a normal save completes. */
  finishEdit(): void;
  /** Clear edit session state if the frame currently being edited was deleted. */
  handleFrameDeleted(deletedFrameId: string): void;
}

export function useEditPanelSession(): EditPanelSessionControls {
  const stateRef = useRef<EditSessionState>(INITIAL_SESSION_STATE);
  const [state, setState] = useState<EditSessionState>(INITIAL_SESSION_STATE);

  const commitState = useCallback((next: EditSessionState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const openEdit = useCallback(
    (frameId: string) => {
      const cur = stateRef.current;
      if (cur.editingFrameId === frameId) return;

      if (cur.editingFrameId !== null && cur.isDirty) {
        commitState({
          ...cur,
          pendingAction: {
            label: 'Switch edited frame',
            run: () => {
              commitState({
                editingFrameId: frameId,
                isDirty: false,
                pendingAction: null,
              });
            },
          },
        });
        return;
      }

      commitState({
        editingFrameId: frameId,
        isDirty: false,
        pendingAction: null,
      });
    },
    [commitState],
  );

  const setDirty = useCallback(
    (dirty: boolean) => {
      const cur = stateRef.current;
      if (cur.editingFrameId === null) return;
      const nextDirty = Boolean(dirty);
      if (cur.isDirty === nextDirty) return;
      commitState({ ...cur, isDirty: nextDirty });
    },
    [commitState],
  );

  const requestCloseOrAction = useCallback(
    (action: () => void, label = 'Discard unsaved edits'): boolean => {
      const cur = stateRef.current;
      if (cur.editingFrameId !== null && cur.isDirty) {
        commitState({
          ...cur,
          pendingAction: { label, run: action },
        });
        return false;
      }

      if (cur.editingFrameId !== null || cur.pendingAction !== null || cur.isDirty) {
        commitState(INITIAL_SESSION_STATE);
      }
      action();
      return true;
    },
    [commitState],
  );

  const confirmDiscard = useCallback(() => {
    const pending = stateRef.current.pendingAction;
    commitState(INITIAL_SESSION_STATE);
    pending?.run();
  }, [commitState]);

  const confirmSave = useCallback(
    (saveFn: () => boolean | void): boolean => {
      const pending = stateRef.current.pendingAction;
      const saved = saveFn();
      if (saved === false) {
        return false;
      }
      commitState(INITIAL_SESSION_STATE);
      pending?.run();
      return true;
    },
    [commitState],
  );

  const cancelPendingAction = useCallback(() => {
    const cur = stateRef.current;
    if (cur.pendingAction === null) return;
    commitState({ ...cur, pendingAction: null });
  }, [commitState]);

  const finishEdit = useCallback(() => {
    commitState(INITIAL_SESSION_STATE);
  }, [commitState]);

  const handleFrameDeleted = useCallback(
    (deletedFrameId: string) => {
      if (stateRef.current.editingFrameId !== deletedFrameId) return;
      commitState(INITIAL_SESSION_STATE);
    },
    [commitState],
  );

  return {
    editingFrameId: state.editingFrameId,
    isDirty: state.isDirty,
    pendingAction: state.pendingAction,
    openEdit,
    setDirty,
    requestCloseOrAction,
    confirmDiscard,
    confirmSave,
    cancelPendingAction,
    finishEdit,
    handleFrameDeleted,
  };
}

export interface UseRevisionResyncOptions {
  /** Monotonic board revision from `useProjectHistory().revision`. */
  readonly revision: number | undefined;
  /** Whether the edit panel currently holds unsaved local edits. */
  readonly isDirty: boolean;
  /** Callback that reloads local form state from the latest frame props. */
  readonly onResync: () => void;
  /** Optional identity key (e.g. `frame.id`) that forces a clean resync when changed. */
  readonly resetKey?: string | number | null;
}

export interface RevisionResyncControls {
  readonly hasExternalRevisionConflict: boolean;
  readonly syncedRevision: number | undefined;
  /** Accept the external board revision: clear conflict and invoke `onResync()`. */
  acceptExternalRevision(): void;
  /** Acknowledge the external revision without overwriting the local form draft. */
  keepLocalDraft(): void;
}

export function useRevisionResync({
  revision,
  isDirty,
  onResync,
  resetKey,
}: UseRevisionResyncOptions): RevisionResyncControls {
  const [syncedRevision, setSyncedRevision] = useState<number | undefined>(revision);
  const [hasExternalRevisionConflict, setHasExternalRevisionConflict] = useState(false);

  const syncedRevisionRef = useRef<number | undefined>(revision);
  const latestRevisionRef = useRef<number | undefined>(revision);
  latestRevisionRef.current = revision;

  const lastResetKeyRef = useRef<string | number | null | undefined>(resetKey);
  const onResyncRef = useRef(onResync);
  onResyncRef.current = onResync;

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      syncedRevisionRef.current = revision;
      setSyncedRevision(revision);
      setHasExternalRevisionConflict(false);
      onResyncRef.current();
      return;
    }

    if (revision === undefined || revision === syncedRevisionRef.current) {
      return;
    }

    if (isDirty) {
      setHasExternalRevisionConflict(true);
      return;
    }

    syncedRevisionRef.current = revision;
    setSyncedRevision(revision);
    setHasExternalRevisionConflict(false);
    onResyncRef.current();
  }, [revision, isDirty, resetKey]);

  const acceptExternalRevision = useCallback(() => {
    const latest = latestRevisionRef.current;
    syncedRevisionRef.current = latest;
    setSyncedRevision(latest);
    setHasExternalRevisionConflict(false);
    onResyncRef.current();
  }, []);

  const keepLocalDraft = useCallback(() => {
    const latest = latestRevisionRef.current;
    syncedRevisionRef.current = latest;
    setSyncedRevision(latest);
    setHasExternalRevisionConflict(false);
  }, []);

  return {
    hasExternalRevisionConflict,
    syncedRevision,
    acceptExternalRevision,
    keepLocalDraft,
  };
}
