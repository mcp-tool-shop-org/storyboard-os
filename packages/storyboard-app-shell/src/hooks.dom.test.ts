// @vitest-environment happy-dom
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  canonicalBoardDigest,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import { useProjectHistory } from './useProjectHistory';
import { useWorkspaceFolderWatch } from './useWorkspaceFolderWatch';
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
  vi.restoreAllMocks();
  document.body.innerHTML = '';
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
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    // Undo / redo on empty stacks return null without firing onChange
    let emptyUndo: DemoProject | null = { title: 'x', count: 99 };
    let emptyRedo: DemoProject | null = { title: 'x', count: 99 };
    act(() => {
      emptyUndo = result.current.undo();
      emptyRedo = result.current.redo();
    });
    expect(emptyUndo).toBeNull();
    expect(emptyRedo).toBeNull();
    expect(events).toHaveLength(0);

    // Commit two steps (second changing scope)
    act(() => {
      result.current.commit({ title: 'v1', count: 1 });
      expect(result.current.projectRef.current).toEqual({ title: 'v1', count: 1 });
      result.current.commit({ title: 'v2', count: 2 }, undefined, 'seq-2');
      expect(result.current.projectRef.current).toEqual({ title: 'v2', count: 2 });
    });

    expect(result.current.project).toEqual({ title: 'v2', count: 2 });
    expect(result.current.scope).toBe('seq-2');
    expect(result.current.canUndo).toBe(true);
    expect(result.current.undoDepth).toBe(2);
    expect(result.current.redoDepth).toBe(0);

    // Undo and redo
    let undone: DemoProject | null = null;
    act(() => {
      undone = result.current.undo();
    });
    expect(undone).toEqual({ title: 'v1', count: 1 });
    expect(result.current.project).toEqual({ title: 'v1', count: 1 });
    expect(result.current.scope).toBe('seq-1');
    expect(result.current.canRedo).toBe(true);
    expect(result.current.redoDepth).toBe(1);

    let redone: DemoProject | null = null;
    act(() => {
      redone = result.current.redo();
    });
    expect(redone).toEqual({ title: 'v2', count: 2 });
    expect(result.current.project).toEqual({ title: 'v2', count: 2 });
    expect(result.current.scope).toBe('seq-2');

    expect(events.map((e) => e.source)).toEqual(['commit', 'commit', 'undo', 'redo']);

    // Reset with explicit scope, then reset falling back to initialScope
    act(() => {
      result.current.reset({ title: 'fresh', count: 10 }, 'seq-9');
    });
    expect(result.current.project).toEqual({ title: 'fresh', count: 10 });
    expect(result.current.scope).toBe('seq-9');
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);

    act(() => {
      result.current.reset({ title: 'fresh-default', count: 11 });
    });
    expect(result.current.scope).toBe('seq-1');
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
