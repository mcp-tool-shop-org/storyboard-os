// @vitest-environment happy-dom
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  canonicalBoardDigest,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import type { ViewportHandle } from '@storyboard-os/canvas';
import { createBoardViewStorage, type BoardViewState, type BoardViewStorage } from './boardViewStorage';
import { useProjectHistory } from './useProjectHistory';
import { useWorkspaceFolderWatch } from './useWorkspaceFolderWatch';
import { useEditPanelSession, useRevisionResync } from './useEditPanelSession';
import { useBoardShortcuts } from './useBoardShortcuts';
import { usePersistedBoardView } from './usePersistedBoardView';
import type { FileSystemDirectoryHandleLike, FsaPermissionState } from './fsaBridge';

interface DemoProject {
  readonly title: string;
  readonly count: number;
}

function makeBoard(title = 'Opening'): Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> {
  return {
    id: 'b1',
    title: 'Demo Board',
    frames: [
      {
        id: 'f1',
        type: 'scene',
        title,
        summary: 'Start',
        position: { x: 0, y: 0 },
        size: { width: 220, height: 140 },
        content: {},
        annotations: [],
      },
    ],
    connections: [],
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  sessionStorage.clear();
  delete (window as unknown as Record<string, unknown>).showDirectoryPicker;
});

describe('useProjectHistory (happy-dom)', () => {
  it('commits, undoes, redoes, resets, updates refs synchronously, and invokes onChange', () => {
    const events: Array<{ project: DemoProject; scope: string; source: 'commit' | 'undo' | 'redo' }> = [];

    const { result } = renderHook(() =>
      useProjectHistory<DemoProject, string>(
        { title: 'v0', count: 0 },
        {
          limit: 10,
          initialScope: 'seq-1',
          onChange: (project, scope, source) => events.push({ project, scope, source }),
        },
      ),
    );

    expect(result.current.project).toEqual({ title: 'v0', count: 0 });
    expect(result.current.scope).toBe('seq-1');
    expect(result.current.projectRef.current).toEqual({ title: 'v0', count: 0 });
    expect(result.current.revision).toBe(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    // Undo / redo on empty stacks return null without firing onChange or bumping revision
    let emptyUndo: DemoProject | null = { title: 'x', count: 99 };
    let emptyRedo: DemoProject | null = { title: 'x', count: 99 };
    act(() => {
      emptyUndo = result.current.undo();
      emptyRedo = result.current.redo();
    });
    expect(emptyUndo).toBeNull();
    expect(emptyRedo).toBeNull();
    expect(result.current.revision).toBe(0);
    expect(events).toHaveLength(0);

    // Commit two steps (second changing scope) -> revision increments monotonically to 2
    act(() => {
      result.current.commit({ title: 'v1', count: 1 });
      expect(result.current.projectRef.current).toEqual({ title: 'v1', count: 1 });
      result.current.commit({ title: 'v2', count: 2 }, undefined, 'seq-2');
      expect(result.current.projectRef.current).toEqual({ title: 'v2', count: 2 });
    });

    expect(result.current.project).toEqual({ title: 'v2', count: 2 });
    expect(result.current.scope).toBe('seq-2');
    expect(result.current.revision).toBe(2);
    expect(result.current.canUndo).toBe(true);
    expect(result.current.undoDepth).toBe(2);
    expect(result.current.redoDepth).toBe(0);

    // Undo and redo -> revision increments to 3 then 4
    let undone: DemoProject | null = null;
    act(() => {
      undone = result.current.undo();
    });
    expect(undone).toEqual({ title: 'v1', count: 1 });
    expect(result.current.project).toEqual({ title: 'v1', count: 1 });
    expect(result.current.scope).toBe('seq-1');
    expect(result.current.revision).toBe(3);
    expect(result.current.canRedo).toBe(true);
    expect(result.current.redoDepth).toBe(1);

    let redone: DemoProject | null = null;
    act(() => {
      redone = result.current.redo();
    });
    expect(redone).toEqual({ title: 'v2', count: 2 });
    expect(result.current.project).toEqual({ title: 'v2', count: 2 });
    expect(result.current.scope).toBe('seq-2');
    expect(result.current.revision).toBe(4);

    // No-op redo when future is empty does NOT increment revision
    act(() => {
      expect(result.current.redo()).toBeNull();
    });
    expect(result.current.revision).toBe(4);

    expect(events.map((e) => e.source)).toEqual(['commit', 'commit', 'undo', 'redo']);

    // Reset with explicit scope, then reset falling back to initialScope -> monotonic revision 5, 6
    act(() => {
      result.current.reset({ title: 'fresh', count: 10 }, 'seq-9');
    });
    expect(result.current.project).toEqual({ title: 'fresh', count: 10 });
    expect(result.current.scope).toBe('seq-9');
    expect(result.current.revision).toBe(5);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    act(() => {
      result.current.reset({ title: 'fresh-default', count: 11 });
    });
    expect(result.current.scope).toBe('seq-1');
    expect(result.current.revision).toBe(6);
  });

  it('blocks global Ctrl+Z / Cmd+Z / Ctrl+Y while a modal dialog is open', () => {
    const { result } = renderHook(() =>
      useProjectHistory<DemoProject>({ title: 'v0', count: 0 }),
    );
    act(() => {
      result.current.commit({ title: 'v1', count: 1 });
    });
    expect(result.current.revision).toBe(1);

    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);

    const blockedUndo = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true });
    act(() => {
      window.dispatchEvent(blockedUndo);
    });
    expect(blockedUndo.defaultPrevented).toBe(false);
    expect(result.current.project.title).toBe('v1');
    expect(result.current.revision).toBe(1);

    modal.remove();

    const allowedUndo = new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true });
    act(() => {
      window.dispatchEvent(allowedUndo);
    });
    expect(allowedUndo.defaultPrevented).toBe(true);
    expect(result.current.project.title).toBe('v0');
    expect(result.current.revision).toBe(2);

    const allowedRedo = new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, cancelable: true });
    act(() => {
      window.dispatchEvent(allowedRedo);
    });
    expect(allowedRedo.defaultPrevented).toBe(true);
    expect(result.current.project.title).toBe('v1');
    expect(result.current.revision).toBe(3);
  });

  it('handles Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y keyboard shortcuts while yielding in editable inputs', () => {
    const { result, unmount } = renderHook(() =>
      useProjectHistory<DemoProject>({ title: 'v0', count: 0 }),
    );

    act(() => {
      result.current.commit({ title: 'v1', count: 1 });
    });
    expect(result.current.project.title).toBe('v1');

    // Focus an <input> — Ctrl+Z must yield to native text editing
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const blockedEvent = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    act(() => {
      window.dispatchEvent(blockedEvent);
    });
    expect(result.current.project.title).toBe('v1');
    expect(blockedEvent.defaultPrevented).toBe(false);

    // Blur input — Ctrl+Z undoes and calls preventDefault()
    input.blur();
    const undoEvent = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    act(() => {
      window.dispatchEvent(undoEvent);
    });
    expect(result.current.project.title).toBe('v0');
    expect(undoEvent.defaultPrevented).toBe(true);

    // Ctrl+Shift+Z redoes and calls preventDefault()
    const redoEvent = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      shiftKey: true,
      cancelable: true,
      bubbles: true,
    });
    act(() => {
      window.dispatchEvent(redoEvent);
    });
    expect(result.current.project.title).toBe('v1');
    expect(redoEvent.defaultPrevented).toBe(true);

    // Unmount detaches listener cleanly
    unmount();
    const afterUnmount = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    window.dispatchEvent(afterUnmount);
    expect(afterUnmount.defaultPrevented).toBe(false);
  });

  it('respects bindKeyboardShortcuts: false', () => {
    const { result } = renderHook(() =>
      useProjectHistory<DemoProject>(
        { title: 'v0', count: 0 },
        { bindKeyboardShortcuts: false },
      ),
    );
    act(() => {
      result.current.commit({ title: 'v1', count: 1 });
    });

    const ev = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(ev);
    });
    expect(result.current.project.title).toBe('v1');
    expect(ev.defaultPrevented).toBe(false);
  });
});

describe('useWorkspaceFolderWatch (happy-dom)', () => {
  it('returns unsupported and no-ops safely when showDirectoryPicker or projectId is absent', async () => {
    const { result } = renderHook(() =>
      useWorkspaceFolderWatch({
        domain: 'screenplay',
        projectId: null,
        activeBoardDigest: null,
        packFilename: null,
        serializePack: () => null,
      }),
    );

    expect(result.current.supported).toBe(false);
    expect(result.current.snapshot.state).toBe('UNLINKED');
    expect(await result.current.linkFolder()).toBe(false);
    expect(await result.current.reauthorizeFolder()).toBe(false);
    act(() => {
      result.current.unlinkFolder();
      result.current.markConsumed('p-none');
    });
  });

  it('links folder, discovers patches, auto-saves on digest change, consumes proposals, reauthorizes, and unlinks', async () => {
    const boardA = makeBoard('Act 1');
    const digestA = canonicalBoardDigest(boardA);
    const boardB = makeBoard('Act 2');
    const digestB = canonicalBoardDigest(boardB);

    const writtenFiles = new Map<string, string>();
    let perm: FsaPermissionState = 'granted';

    const makeProposalText = (proposalId: string) =>
      JSON.stringify({
        kind: PATCH_PROPOSAL_KIND,
        schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
        proposalId,
        projectId: 'proj-1',
        domain: 'screenplay',
        basePackDigest: digestA,
        baseUpdatedAt: '2026-12-20T00:00:00Z',
        createdAt: '2026-12-20T00:01:00Z',
        variants: [
          {
            variantId: 'v1',
            label: 'Tighter',
            rationale: 'R1',
            tradeOffs: 'T1',
            operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Tighter Act 1' }],
          },
          {
            variantId: 'v2',
            label: 'Wider',
            rationale: 'R2',
            tradeOffs: 'T2',
            operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Wider Act 1' }],
          },
        ],
      });

    const patchEntries = [
      { name: 'p1.storyboard-patch.json', text: makeProposalText('prop-1'), mtime: 1000 },
      { name: 'p2.storyboard-patch.json', text: makeProposalText('prop-2'), mtime: 2000 },
    ];

    const mockDir: FileSystemDirectoryHandleLike = {
      kind: 'directory',
      name: 'storyboards',
      async queryPermission() {
        return perm;
      },
      async requestPermission() {
        perm = 'granted';
        return perm;
      },
      async *values() {
        for (const entry of patchEntries) {
          yield {
            kind: 'file',
            name: entry.name,
            async getFile() {
              return {
                lastModified: entry.mtime,
                size: entry.text.length,
                text: async () => entry.text,
              };
            },
            async createWritable() {
              return { write: async () => {}, close: async () => {} };
            },
          };
        }
      },
      async getFileHandle(name: string) {
        let pending = '';
        return {
          kind: 'file',
          name,
          async getFile() {
            const text = writtenFiles.get(name) ?? '';
            return { lastModified: Date.now(), size: text.length, text: async () => text };
          },
          async createWritable() {
            return {
              write: async (data) => {
                pending = typeof data === 'string' ? data : new TextDecoder().decode(data);
              },
              close: async () => {
                writtenFiles.set(name, pending);
              },
            };
          },
        };
      },
    };

    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    (window as unknown as Record<string, unknown>).showDirectoryPicker = vi.fn(async () => mockDir);

    let serialized = '{"rev":1}';
    const { result, rerender, unmount } = renderHook(
      ({ digest }: { digest: string }) =>
        useWorkspaceFolderWatch({
          domain: 'screenplay',
          projectId: 'proj-1',
          activeBoardDigest: digest,
          packFilename: 'demo.storyboard.json',
          serializePack: () => serialized,
        }),
      { initialProps: { digest: digestA } },
    );

    await waitFor(() => expect(result.current.supported).toBe(true));

    let linked = false;
    await act(async () => {
      linked = await result.current.linkFolder();
    });
    expect(linked).toBe(true);
    expect(result.current.snapshot.state).toBe('WATCHING');
    expect(result.current.snapshot.folderName).toBe('storyboards');
    expect(result.current.snapshot.pendingProposals.map((p) => p.proposalId)).toEqual([
      'prop-2',
      'prop-1',
    ]);
    expect(writtenFiles.get('demo.storyboard.json')).toBe('{"rev":1}');

    // Select index 1, then mark prop-1 consumed -> index clamps back to 0
    act(() => {
      result.current.setActiveProposalIndex(1);
    });
    expect(result.current.activeProposalIndex).toBe(1);

    act(() => {
      result.current.markConsumed('prop-1');
    });
    expect(result.current.snapshot.pendingProposals.map((p) => p.proposalId)).toEqual(['prop-2']);
    expect(result.current.activeProposalIndex).toBe(0);

    // Advance digest -> auto-writes updated pack to linked folder
    serialized = '{"rev":2}';
    rerender({ digest: digestB });
    await waitFor(() => expect(writtenFiles.get('demo.storyboard.json')).toBe('{"rev":2}'));

    // Reauthorize succeeds when handle is linked
    expect(await result.current.reauthorizeFolder()).toBe(true);

    // Unlink resets state to UNLINKED
    act(() => {
      result.current.unlinkFolder();
    });
    expect(result.current.snapshot.state).toBe('UNLINKED');

    unmount();
  });
});

describe('useEditPanelSession & useRevisionResync (happy-dom)', () => {
  it('supports clean open/close, dirty guard cancel/discard/save flows, dirty target switch, and frame deletion', () => {
    const { result } = renderHook(() => useEditPanelSession());

    expect(result.current.editingFrameId).toBeNull();
    expect(result.current.isDirty).toBe(false);
    expect(result.current.pendingAction).toBeNull();

    // setDirty is a safe no-op when nothing is being edited
    act(() => {
      result.current.setDirty(true);
    });
    expect(result.current.isDirty).toBe(false);

    // Clean requestCloseOrAction runs immediately even when not editing
    const immediateAction = vi.fn();
    let ranImmediately = false;
    act(() => {
      ranImmediately = result.current.requestCloseOrAction(immediateAction, 'Navigate');
    });
    expect(ranImmediately).toBe(true);
    expect(immediateAction).toHaveBeenCalledTimes(1);

    // Open f1 (clean) and close via requestCloseOrAction -> clears editingFrameId and runs immediately
    act(() => {
      result.current.openEdit('f1');
    });
    expect(result.current.editingFrameId).toBe('f1');

    const closeAction = vi.fn();
    act(() => {
      ranImmediately = result.current.requestCloseOrAction(closeAction, 'Close');
    });
    expect(ranImmediately).toBe(true);
    expect(result.current.editingFrameId).toBeNull();
    expect(closeAction).toHaveBeenCalledTimes(1);

    // Open f1, mark dirty, attempt action -> deferred into pendingAction without losing edits
    act(() => {
      result.current.openEdit('f1');
      result.current.setDirty(true);
    });
    expect(result.current.isDirty).toBe(true);

    // Re-opening the same frame is a no-op
    act(() => {
      result.current.openEdit('f1');
    });
    expect(result.current.pendingAction).toBeNull();

    const deferredAction = vi.fn();
    act(() => {
      ranImmediately = result.current.requestCloseOrAction(deferredAction, 'Select beat f2');
    });
    expect(ranImmediately).toBe(false);
    expect(deferredAction).not.toHaveBeenCalled();
    expect(result.current.editingFrameId).toBe('f1');
    expect(result.current.isDirty).toBe(true);
    expect(result.current.pendingAction?.label).toBe('Select beat f2');

    // cancelPendingAction clears prompt while preserving editingFrameId and dirty edits
    act(() => {
      result.current.cancelPendingAction();
    });
    expect(result.current.pendingAction).toBeNull();
    expect(result.current.editingFrameId).toBe('f1');
    expect(result.current.isDirty).toBe(true);

    // Queue again and test confirmSave returning false (validation failure keeps prompt open)
    act(() => {
      result.current.requestCloseOrAction(deferredAction, 'Select beat f2');
    });
    let saveOk = true;
    act(() => {
      saveOk = result.current.confirmSave(() => false);
    });
    expect(saveOk).toBe(false);
    expect(deferredAction).not.toHaveBeenCalled();
    expect(result.current.editingFrameId).toBe('f1');
    expect(result.current.pendingAction).not.toBeNull();

    // confirmSave returning true clears state and executes pending action
    const saveSpy = vi.fn(() => true);
    act(() => {
      saveOk = result.current.confirmSave(saveSpy);
    });
    expect(saveOk).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(deferredAction).toHaveBeenCalledTimes(1);
    expect(result.current.editingFrameId).toBeNull();
    expect(result.current.isDirty).toBe(false);
    expect(result.current.pendingAction).toBeNull();

    // Dirty target switch via openEdit('f2') -> confirmDiscard switches cleanly to f2
    act(() => {
      result.current.openEdit('f1');
      result.current.setDirty(true);
      result.current.openEdit('f2');
    });
    expect(result.current.editingFrameId).toBe('f1');
    expect(result.current.pendingAction?.label).toBe('Switch edited frame');

    act(() => {
      result.current.confirmDiscard();
    });
    expect(result.current.editingFrameId).toBe('f2');
    expect(result.current.isDirty).toBe(false);
    expect(result.current.pendingAction).toBeNull();

    // handleFrameDeleted ignores other frames, resets when active edited frame is deleted
    act(() => {
      result.current.setDirty(true);
      result.current.requestCloseOrAction(vi.fn(), 'Close');
      result.current.handleFrameDeleted('other-frame');
    });
    expect(result.current.editingFrameId).toBe('f2');
    expect(result.current.isDirty).toBe(true);
    expect(result.current.pendingAction).not.toBeNull();

    act(() => {
      result.current.handleFrameDeleted('f2');
    });
    expect(result.current.editingFrameId).toBeNull();
    expect(result.current.isDirty).toBe(false);
    expect(result.current.pendingAction).toBeNull();

    // finishEdit closes active session cleanly
    act(() => {
      result.current.openEdit('f3');
      result.current.setDirty(true);
      result.current.finishEdit();
    });
    expect(result.current.editingFrameId).toBeNull();
    expect(result.current.isDirty).toBe(false);
  });

  it('distinguishes clean revision auto-resync vs dirty external revision conflict', () => {
    const onResync = vi.fn();
    const { result, rerender } = renderHook(
      ({ revision, isDirty, resetKey }: { revision?: number; isDirty: boolean; resetKey: string }) =>
        useRevisionResync({ revision, isDirty, onResync, resetKey }),
      { initialProps: { revision: 1, isDirty: false, resetKey: 'f1' } },
    );

    expect(result.current.hasExternalRevisionConflict).toBe(false);
    expect(result.current.syncedRevision).toBe(1);
    expect(onResync).toHaveBeenCalledTimes(0);

    // Clean revision bump -> auto-resyncs without conflict
    rerender({ revision: 2, isDirty: false, resetKey: 'f1' });
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(result.current.hasExternalRevisionConflict).toBe(false);
    expect(result.current.syncedRevision).toBe(2);

    // Dirty revision bump -> preserves local draft and flags conflict
    rerender({ revision: 3, isDirty: true, resetKey: 'f1' });
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(result.current.hasExternalRevisionConflict).toBe(true);
    expect(result.current.syncedRevision).toBe(2);

    // keepLocalDraft clears conflict without overwriting local draft
    act(() => {
      result.current.keepLocalDraft();
    });
    expect(result.current.hasExternalRevisionConflict).toBe(false);
    expect(result.current.syncedRevision).toBe(3);
    expect(onResync).toHaveBeenCalledTimes(1);

    // Another dirty revision bump re-flags conflict; acceptExternalRevision resyncs
    rerender({ revision: 4, isDirty: true, resetKey: 'f1' });
    expect(result.current.hasExternalRevisionConflict).toBe(true);
    act(() => {
      result.current.acceptExternalRevision();
    });
    expect(result.current.hasExternalRevisionConflict).toBe(false);
    expect(result.current.syncedRevision).toBe(4);
    expect(onResync).toHaveBeenCalledTimes(2);

    // Switching resetKey forces clean resync
    rerender({ revision: 4, isDirty: false, resetKey: 'f2' });
    expect(onResync).toHaveBeenCalledTimes(3);
    expect(result.current.hasExternalRevisionConflict).toBe(false);
  });
});

describe('useBoardShortcuts (happy-dom)', () => {
  function makeMockHandle(): ViewportHandle {
    return {
      fitToFrames: vi.fn(),
      resetView: vi.fn(),
      setView: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      centerOnFrame: vi.fn(),
      focusSubgraph: vi.fn(),
      getScale: vi.fn(() => 1),
    };
  }

  it('keeps the preference on the mounted board when storage is unavailable', () => {
    const handle = makeMockHandle();
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new Error('Storage unavailable'); },
    });
    try {
      const { result } = renderHook(() => useBoardShortcuts({ canvasRef: { current: handle } }));
      expect(result.current.shortcutsEnabled).toBe(true);
      act(() => result.current.onShortcutsChange(false));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F' }));
      expect(handle.fitToFrames).not.toHaveBeenCalled();
      act(() => result.current.onShortcutsChange(true));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F' }));
      expect(handle.fitToFrames).toHaveBeenCalledOnce();
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original);
      else Reflect.deleteProperty(window, 'localStorage');
    }
  });

  it('remembers disabled character shortcuts across mounts and keeps Escape available', () => {
    const handle = makeMockHandle();
    const extra = vi.fn();
    const clear = vi.fn();
    const useKeys = () => useBoardShortcuts({
      canvasRef: { current: handle }, extraShortcuts: { p: extra }, onClearSelection: clear,
    });
    const first = renderHook(useKeys);
    act(() => first.result.current.onShortcutsChange(false));
    first.unmount();
    const second = renderHook(useKeys);
    try {
      expect(second.result.current.shortcutsEnabled).toBe(false);
      for (const key of ['F', '0', '+', '-', 'p', 'Escape']) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key }));
      }
      expect(clear).toHaveBeenCalledOnce();
      for (const fn of [extra, handle.fitToFrames, handle.resetView, handle.zoomIn, handle.zoomOut]) {
        expect(fn).not.toHaveBeenCalled();
      }
      act(() => second.result.current.onShortcutsChange(true));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
      expect(extra).toHaveBeenCalledOnce();
    } finally {
      localStorage.removeItem('storyboard-os.character-shortcuts');
    }
  });

  it('handles F/0/+/=/-/Escape/Delete and case-insensitive extraShortcuts while respecting editable, modifier, modal, editing, and disabled guards', () => {
    const handle = makeMockHandle();
    const canvasRef = { current: handle };
    const onClearSelection = vi.fn();
    const onCancelConnect = vi.fn();
    const onEscape = vi.fn();
    const onDeleteSelected = vi.fn(() => true);
    const onToggleSignals = vi.fn();
    const onToggleExpand = vi.fn();

    const { rerender } = renderHook(
      ({ isEditing, disabled }: { isEditing: boolean; disabled: boolean }) =>
        useBoardShortcuts({
          canvasRef,
          isEditing,
          disabled,
          onClearSelection,
          onCancelConnect,
          onEscape,
          onDeleteSelected,
          extraShortcuts: {
            p: onToggleSignals,
            E: onToggleExpand,
          },
        }),
      { initialProps: { isEditing: false, disabled: false } },
    );

    // Viewport shortcuts
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '+', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '=', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '-', cancelable: true }));
    });
    expect(handle.fitToFrames).toHaveBeenCalledTimes(2);
    expect(handle.resetView).toHaveBeenCalledTimes(1);
    expect(handle.zoomIn).toHaveBeenCalledTimes(2);
    expect(handle.zoomOut).toHaveBeenCalledTimes(1);

    // Escape & Delete & extraShortcuts (case-insensitive)
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'P', cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', cancelable: true }));
    });
    expect(onClearSelection).toHaveBeenCalledTimes(1);
    expect(onCancelConnect).toHaveBeenCalledTimes(1);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
    expect(onToggleSignals).toHaveBeenCalledTimes(1);
    expect(onToggleExpand).toHaveBeenCalledTimes(1);

    // Modifier keys ignored
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', metaKey: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', altKey: true }));
    });
    expect(handle.fitToFrames).toHaveBeenCalledTimes(2);
    expect(handle.resetView).toHaveBeenCalledTimes(1);
    expect(onToggleSignals).toHaveBeenCalledTimes(1);

    // Editable target / activeElement guard
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
    });
    expect(handle.fitToFrames).toHaveBeenCalledTimes(2);
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
    expect(onToggleSignals).toHaveBeenCalledTimes(1);
    input.blur();
    input.remove();

    // Modal open guard blocks EVERY shortcut
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.appendChild(modal);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p' }));
    });
    expect(handle.fitToFrames).toHaveBeenCalledTimes(2);
    expect(onClearSelection).toHaveBeenCalledTimes(1);
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
    expect(onToggleSignals).toHaveBeenCalledTimes(1);
    modal.remove();

    // isEditing blocks Delete ONLY, allowing viewport keys
    rerender({ isEditing: true, disabled: false });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
    });
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
    expect(handle.fitToFrames).toHaveBeenCalledTimes(3);

    // disabled: true suppresses all shortcuts
    rerender({ isEditing: false, disabled: true });
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    });
    expect(handle.fitToFrames).toHaveBeenCalledTimes(3);
    expect(onDeleteSelected).toHaveBeenCalledTimes(1);
  });
});

describe('usePersistedBoardView (happy-dom)', () => {
  it('skips persisting the first autoFit callback on unsaved boards, persists subsequent user pan/zoom, and restores across boardKey swaps', () => {
    vi.useFakeTimers();
    const storage = createBoardViewStorage('test-sb');
    storage.save('seq-saved', { scale: 1.4, x: -90, y: 35 });

    // 1. Mount unsaved board -> autoFit=true, initialViewState=null
    const { result, rerender, unmount } = renderHook(
      ({ boardKey }: { boardKey: string }) =>
        usePersistedBoardView({ storage, boardKey, defaultScale: 1 }),
      { initialProps: { boardKey: 'seq-fresh' } },
    );

    expect(result.current.initialViewState).toBeNull();
    expect(result.current.autoFit).toBe(true);
    expect(result.current.scale).toBe(1);

    // First callback is automatic autoFit -> updates scale, MUST NOT persist to storage
    act(() => {
      result.current.handleViewStateChange({ scale: 0.72, x: 40, y: 20 });
      vi.advanceTimersByTime(200);
    });
    expect(result.current.scale).toBe(0.72);
    expect(storage.load('seq-fresh')).toBeNull();

    // Subsequent user pan/zoom DOES persist after settle window
    act(() => {
      result.current.handleViewStateChange({ scale: 1.25, x: -60, y: 15 });
    });
    expect(result.current.scale).toBe(1.25);
    expect(storage.load('seq-fresh')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(storage.load('seq-fresh')).toEqual({ scale: 1.25, x: -60, y: 15 });

    // 2. Pending pan on seq-fresh flushes cleanly when switching boardKey to seq-saved
    act(() => {
      result.current.handleViewStateChange({ scale: 1.6, x: -120, y: 40 });
    });
    rerender({ boardKey: 'seq-saved' });

    // Previous board's pending pan was flushed before switching!
    expect(storage.load('seq-fresh')).toEqual({ scale: 1.6, x: -120, y: 40 });
    // Saved board loads synchronously with autoFit=false
    expect(result.current.initialViewState).toEqual({ scale: 1.4, x: -90, y: 35 });
    expect(result.current.autoFit).toBe(false);
    expect(result.current.scale).toBe(1.4);

    // First user view change on a saved board IS persisted (no autoFit skip)
    act(() => {
      result.current.handleViewStateChange({ scale: 1.8, x: -150, y: 10 });
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(storage.load('seq-saved')).toEqual({ scale: 1.8, x: -150, y: 10 });

    // 3. Switch to another never-panned sequence -> autoFit re-arms and skips 1 callback
    rerender({ boardKey: 'seq-unsaved-2' });
    expect(result.current.initialViewState).toBeNull();
    expect(result.current.autoFit).toBe(true);
    expect(result.current.scale).toBe(1);

    act(() => {
      result.current.handleViewStateChange({ scale: 0.65, x: 30, y: 10 });
      vi.advanceTimersByTime(200);
    });
    expect(storage.load('seq-unsaved-2')).toBeNull();

    // 4. resetPersistedView cancels pending writes and clears storage
    rerender({ boardKey: 'seq-saved' });
    act(() => {
      result.current.handleViewStateChange({ scale: 2.2, x: -200, y: -50 });
      result.current.resetPersistedView();
      vi.advanceTimersByTime(200);
    });
    expect(storage.load('seq-saved')).toBeNull();
    expect(result.current.initialViewState).toBeNull();
    expect(result.current.autoFit).toBe(true);
    expect(result.current.scale).toBe(1);

    unmount();
  });

  it('supports immediate persistence when saveDelayMs is 0 and flushes on unmount', () => {
    const map = new Map<string, BoardViewState>();
    const memStorage: BoardViewStorage = {
      load: (id) => map.get(id) ?? null,
      save: (id, v) => {
        map.set(id, v);
      },
      clear: (id) => {
        map.delete(id);
      },
    };
    memStorage.save('b1', { scale: 1.1, x: 5, y: 6 });

    const { result, unmount } = renderHook(() =>
      usePersistedBoardView({ storage: memStorage, boardKey: 'b1', saveDelayMs: 0 }),
    );
    act(() => {
      result.current.handleViewStateChange({ scale: 1.3, x: 12, y: 14 });
    });
    expect(map.get('b1')).toEqual({ scale: 1.3, x: 12, y: 14 });
    act(() => {
      result.current.flushPersistedView();
    });
    unmount();
  });
});
