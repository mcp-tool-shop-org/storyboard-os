// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import {
  PATCH_PROPOSAL_KIND,
  PATCH_PROPOSAL_SCHEMA_VERSION,
  canonicalBoardDigest,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type Storyboard,
} from '@storyboard-os/core';
import { preparePatchReview } from './patchReview';
import {
  createWorkspaceFolderWatcher,
  isDirectoryAccessSupported,
  isFileSystemAccessSupported,
  pickLocalJsonFileWithFsa,
  pickWorkspaceDirectoryWithFsa,
  saveLocalJsonFile,
  type FileSystemDirectoryHandleLike,
  type FileSystemFileHandleLike,
  type FsaPermissionState,
  type FsaWindowLike,
  type WorkspaceWatchSnapshot,
} from './fsaBridge';

function makeBoard(): Storyboard<AnyStoryboardFrame, AnyStoryboardConnection> {
  return {
    id: 'b1',
    title: 'Board',
    frames: [
      {
        id: 'f1',
        type: 'scene',
        title: 'Opening',
        summary: 'Start',
        position: { x: 0, y: 0 },
        size: { width: 220, height: 140 },
        content: {},
        annotations: [],
      },
      {
        id: 'f2',
        type: 'scene',
        title: 'Turn',
        summary: 'Middle',
        position: { x: 300, y: 0 },
        size: { width: 220, height: 140 },
        content: {},
        annotations: [],
      },
    ],
    connections: [{ id: 'c1', fromFrameId: 'f1', toFrameId: 'f2', type: 'sequence' }],
  };
}

describe('patchReview (Feature Pass C3 browser simulator)', () => {
  it('simulates contrastive variants, computes diffs, and detects stale basePackDigest', () => {
    const board = makeBoard();
    const digest = canonicalBoardDigest(board);

    const proposal = {
      kind: PATCH_PROPOSAL_KIND,
      schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
      domain: 'screenplay',
      projectId: 'p1',
      basePackDigest: digest,
      baseUpdatedAt: '2026-12-10T00:00:00Z',
      createdAt: '2026-12-10T00:01:00Z',
      variants: [
        {
          variantId: 'var-a',
          label: 'Edit Opening',
          rationale: 'Tighter title',
          tradeOffs: 'Shorter',
          operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Revised Opening' }],
        },
        {
          variantId: 'var-b',
          label: 'Remove f2 and Duplicate f1',
          rationale: 'Simplify flow',
          tradeOffs: 'Drops edge',
          operations: [
            { op: 'duplicate_frame', sourceId: 'f1', newId: 'f3' },
            { op: 'remove_frame', frameId: 'f2' },
          ],
        },
      ],
    };

    const fresh = preparePatchReview(JSON.stringify(proposal), board, 'screenplay');
    expect(fresh.ok).toBe(true);
    if (!fresh.ok) return;
    expect(fresh.stale).toBe(false);
    expect(fresh.variants).toHaveLength(2);
    expect(fresh.variants[0].modifiedFrameIds).toEqual(['f1']);
    expect(fresh.variants[1].addedFrameIds).toEqual(['f3']);
    expect(fresh.variants[1].removedFrameIds).toEqual(['f2']);

    // Stale digest flagged when basePackDigest differs
    const stale = preparePatchReview({ ...proposal, basePackDigest: 'deadbeef00001111' }, board, 'screenplay');
    expect(stale.ok).toBe(true);
    if (stale.ok) expect(stale.stale).toBe(true);

    // Domain mismatch rejected cleanly
    expect(preparePatchReview(proposal, board, 'rpg')).toMatchObject({
      ok: false,
      code: 'PATCH_DOMAIN_MISMATCH',
    });

    // Target storyboard mismatch rejected cleanly (multi-sequence Cinematic protection)
    expect(
      preparePatchReview({ ...proposal, targetStoryboardId: 'seq-2' }, board, 'screenplay', 'seq-1'),
    ).toMatchObject({
      ok: false,
      code: 'PATCH_STORYBOARD_MISMATCH',
    });
    expect(
      preparePatchReview({ ...proposal, targetStoryboardId: 'seq-1' }, board, 'screenplay', 'seq-1'),
    ).toMatchObject({ ok: true });

    // Invalid proposal rejected cleanly
    expect(preparePatchReview('{bad json', board, 'screenplay')).toMatchObject({
      ok: false,
      code: 'PATCH_INVALID_JSON',
    });

    // Variant whose operation fails surfaces ok: false per-variant without crashing
    const partialFail = preparePatchReview(
      {
        ...proposal,
        variants: [
          proposal.variants[0],
          {
            variantId: 'bad-var',
            label: 'Bad',
            rationale: 'R',
            tradeOffs: 'T',
            operations: [{ op: 'remove_frame', frameId: 'nonexistent' }],
          },
        ],
      },
      board,
      'screenplay',
    );
    expect(partialFail.ok).toBe(true);
    if (partialFail.ok) {
      expect(partialFail.variants[0].ok).toBe(true);
      expect(partialFail.variants[1].ok).toBe(false);
    }
  });
});

describe('fsaBridge (progressive File System Access API)', () => {
  it('detects secure context support, opens/saves via FileSystemFileHandle, and falls back cleanly', async () => {
    expect(isFileSystemAccessSupported(undefined)).toBe(false);
    expect(isFileSystemAccessSupported({ isSecureContext: false })).toBe(false);

    const written: string[] = [];
    const mockHandle: FileSystemFileHandleLike = {
      name: 'demo.storyboard.json',
      async getFile() {
        return { text: async () => '{"ok":true}' };
      },
      async createWritable() {
        return {
          write: async data => {
            written.push(typeof data === 'string' ? data : new TextDecoder().decode(data));
          },
          close: async () => {},
        };
      },
    };

    let capturedAccept: unknown;
    const mockWin: FsaWindowLike = {
      isSecureContext: true,
      showOpenFilePicker: async opts => {
        capturedAccept = opts;
        return [mockHandle];
      },
      showSaveFilePicker: async () => mockHandle,
    };

    expect(isFileSystemAccessSupported(mockWin)).toBe(true);

    // Multi-dot extensions are filtered out to avoid Chromium TypeError, falling back to ['.json']
    const picked = await pickLocalJsonFileWithFsa({
      extensions: ['.storyboard-patch.json'],
      win: mockWin,
    });
    expect(picked).toMatchObject({
      ok: true,
      mode: 'fsa-picker',
      filename: 'demo.storyboard.json',
      text: '{"ok":true}',
    });
    expect(JSON.stringify(capturedAccept)).toContain('[".json"]');
    expect(JSON.stringify(capturedAccept)).not.toContain('.storyboard-patch.json');

    // Save via existing handle writes in-place
    const savedInPlace = await saveLocalJsonFile('demo.storyboard.json', '{"v":1}', {
      existingHandle: mockHandle,
      win: mockWin,
    });
    expect(savedInPlace).toMatchObject({ ok: true, mode: 'fsa-handle' });
    expect(written[0]).toBe('{"v":1}');

    // Save via picker when no existing handle
    const savedPicker = await saveLocalJsonFile('demo.storyboard.json', '{"v":2}', { win: mockWin });
    expect(savedPicker).toMatchObject({ ok: true, mode: 'fsa-picker' });

    // AbortError cancels cleanly (distinguished from unsupported so callers don't pop a fallback picker)
    const abortWin: FsaWindowLike = {
      isSecureContext: true,
      showOpenFilePicker: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      },
      showSaveFilePicker: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      },
    };
    expect(await pickLocalJsonFileWithFsa({ win: abortWin })).toEqual({ ok: false, mode: 'cancelled' });
    expect(await saveLocalJsonFile('demo.json', '{}', { win: abortWin })).toMatchObject({
      ok: false,
      mode: 'cancelled',
    });

    // Broken handle falls back cleanly (unsupported in headless Node without document)
    const brokenHandle: FileSystemFileHandleLike = {
      name: 'x.json',
      async getFile() {
        throw new Error('denied');
      },
      async createWritable() {
        throw new Error('denied');
      },
    };
    expect(
      await saveLocalJsonFile('demo.json', '{}', { existingHandle: brokenHandle, win: undefined }),
    ).toMatchObject({ ok: false, mode: 'unsupported' });
    expect(await pickLocalJsonFileWithFsa({ win: undefined })).toEqual({
      ok: false,
      mode: 'unsupported',
    });

    // Non-AbortError rejection from picker degrades to unsupported
    const failingPickerWin: FsaWindowLike = {
      isSecureContext: true,
      showOpenFilePicker: async () => {
        throw new TypeError('picker failed');
      },
      showSaveFilePicker: async () => {
        throw new TypeError('save failed');
      },
    };
    expect(await pickLocalJsonFileWithFsa({ win: failingPickerWin })).toEqual({
      ok: false,
      mode: 'unsupported',
    });
    expect(await saveLocalJsonFile('demo.json', '{}', { win: failingPickerWin })).toMatchObject({
      ok: false,
      mode: 'unsupported',
    });
  });

  it('drives the Link Workspace Folder polling state machine, selfWriteLedger, mtime cache, visibility pause, and permission recovery', async () => {
    const board = makeBoard();
    const digestA = canonicalBoardDigest(board);
    const digestB = '1111222233334444';

    expect(isDirectoryAccessSupported(undefined)).toBe(false);
    expect(isDirectoryAccessSupported({ isSecureContext: false })).toBe(false);
    expect(await pickWorkspaceDirectoryWithFsa(undefined)).toEqual({ ok: false, mode: 'unsupported' });

    const files = new Map<
      string,
      { text: string; lastModified: number; size: number }
    >();

    function setDiskFile(name: string, text: string, lastModified: number, sizeOverride?: number) {
      files.set(name, {
        text,
        lastModified,
        size: sizeOverride ?? Buffer.byteLength(text, 'utf8'),
      });
    }

    let currentPerm: FsaPermissionState = 'granted';
    let throwOnValues: Error | null = null;
    let activeWritableCount = 0;
    let maxConcurrentWritables = 0;
    let totalWritableCommits = 0;

    const mockDir: FileSystemDirectoryHandleLike = {
      kind: 'directory',
      name: 'my-storyboards',
      async queryPermission() {
        return currentPerm;
      },
      async requestPermission() {
        currentPerm = 'granted';
        return currentPerm;
      },
      async *values() {
        if (throwOnValues) throw throwOnValues;
        for (const [name, entry] of files.entries()) {
          yield {
            kind: 'file',
            name,
            async getFile() {
              return {
                lastModified: entry.lastModified,
                size: entry.size,
                text: async () => entry.text,
              };
            },
            async createWritable() {
              return {
                write: async () => {},
                close: async () => {},
              };
            },
          };
        }
      },
      async getFileHandle(name: string) {
        let pendingBytes = '';
        return {
          kind: 'file',
          name,
          async getFile() {
            const entry = files.get(name) ?? { text: '', lastModified: 9999, size: 0 };
            return {
              lastModified: entry.lastModified,
              size: entry.size,
              text: async () => entry.text,
            };
          },
          async createWritable() {
            activeWritableCount += 1;
            maxConcurrentWritables = Math.max(maxConcurrentWritables, activeWritableCount);
            return {
              write: async data => {
                await new Promise(resolve => setTimeout(resolve, 5));
                pendingBytes =
                  typeof data === 'string' ? data : new TextDecoder().decode(data);
              },
              close: async () => {
                totalWritableCommits += 1;
                activeWritableCount -= 1;
                setDiskFile(name, pendingBytes, 77777 + totalWritableCommits);
              },
            };
          },
        };
      },
    };

    const dirWin: FsaWindowLike = {
      isSecureContext: true,
      showDirectoryPicker: async () => mockDir,
    };
    expect(isDirectoryAccessSupported(dirWin)).toBe(true);

    // Seed workspace folder with fast-gate decoys (.tmp, dotfile, 0-byte, wrong project, stale digest, and 2 valid matching patches)
    setDiskFile('.hidden.storyboard-patch.json', '{}', 100);
    setDiskFile('draft.storyboard-patch.json.tmp', '{}', 100);
    setDiskFile('midwrite.storyboard-patch.json', '', 100, 0);
    setDiskFile('corrupt.storyboard-patch.json', '{not-json', 100);
    setDiskFile(
      'wrong-proj.storyboard-patch.json',
      JSON.stringify({
        kind: PATCH_PROPOSAL_KIND,
        proposalId: 'prop-wrong',
        projectId: 'other-proj',
        domain: 'screenplay',
        basePackDigest: digestA,
        createdAt: '2026-12-17T01:00:00Z',
      }),
      200,
    );
    setDiskFile(
      'stale.storyboard-patch.json',
      JSON.stringify({
        kind: PATCH_PROPOSAL_KIND,
        proposalId: 'prop-stale',
        projectId: 'proj-1',
        domain: 'screenplay',
        basePackDigest: digestB,
        createdAt: '2026-12-17T01:00:00Z',
      }),
      250,
    );
    const validPatchOlder = JSON.stringify({
      kind: PATCH_PROPOSAL_KIND,
      schemaVersion: PATCH_PROPOSAL_SCHEMA_VERSION,
      proposalId: 'prop-older',
      projectId: 'proj-1',
      domain: 'screenplay',
      basePackDigest: digestA,
      baseUpdatedAt: '2026-12-17T01:00:00Z',
      createdAt: '2026-12-17T01:02:00Z',
      variants: [
        {
          variantId: 'v1',
          label: 'Showrunner Escalation',
          rationale: 'Tighter hook',
          tradeOffs: 'Faster turn',
          personaId: 'showrunner-doctor',
          stanceLabel: 'Act 1 Hook',
          operations: [{ op: 'update_frame_meta', frameId: 'f1', title: 'Hook A' }],
        },
        {
          variantId: 'v2',
          label: 'Dialogue Trim',
          rationale: 'Sharper turn',
          tradeOffs: 'Shorter scene',
          personaId: 'dialogue-punchup',
          stanceLabel: 'Subtext Cut',
          operations: [{ op: 'update_frame_meta', frameId: 'f2', title: 'Turn B' }],
        },
      ],
    });
    const validPatchNewer = JSON.stringify({
      ...JSON.parse(validPatchOlder),
      proposalId: 'prop-newer',
      createdAt: '2026-12-17T01:05:00Z',
    });
    setDiskFile('a-older.storyboard-patch.json', validPatchOlder, 1000);
    setDiskFile('b-newer.storyboard-patch.json', validPatchNewer, 2000);

    let visState: 'visible' | 'hidden' = 'visible';
    const visListeners: Array<() => void> = [];
    const mockDoc = {
      get visibilityState() {
        return visState;
      },
      addEventListener(_t: 'visibilitychange', fn: () => void) {
        visListeners.push(fn);
      },
      removeEventListener(_t: 'visibilitychange', fn: () => void) {
        const idx = visListeners.indexOf(fn);
        if (idx >= 0) visListeners.splice(idx, 1);
      },
    };

    const snapshots: WorkspaceWatchSnapshot[] = [];
    const watcher = createWorkspaceFolderWatcher({
      projectId: 'proj-1',
      domain: 'screenplay',
      activeBoardDigest: digestA,
      pollIntervalMs: 5000,
      win: dirWin,
      doc: mockDoc,
      onSnapshotChange: s => snapshots.push(s),
    });

    expect(await watcher.linkDirectory()).toBe(true);
    const snap1 = watcher.getSnapshot();
    expect(snap1.state).toBe('WATCHING');
    expect(snap1.folderName).toBe('my-storyboards');
    // Newer mtime surfaces first!
    expect(snap1.pendingProposals.map(p => p.proposalId)).toEqual(['prop-newer', 'prop-older']);
    expect(snap1.staleDigestCount).toBe(1);
    expect(snap1.wrongProjectCount).toBe(1);

    // Verify queued proposals carry personaId & stanceLabel through preparePatchReview cleanly
    const queuedReview = preparePatchReview(snap1.pendingProposals[0].rawText, board, 'screenplay');
    expect(queuedReview.ok).toBe(true);
    if (queuedReview.ok) {
      expect(queuedReview.variants[0].variant.personaId).toBe('showrunner-doctor');
      expect(queuedReview.variants[0].variant.stanceLabel).toBe('Act 1 Hook');
    }

    // Consuming a proposal suppresses it permanently in session; saving board advances digest and flips remaining to stale, whileUndo back to digestA re-activates prop-older!
    watcher.markProposalConsumed('prop-newer');
    expect(watcher.getSnapshot().pendingProposals.map(p => p.proposalId)).toEqual(['prop-older']);

    expect(await watcher.saveBoardToWorkspace('board.storyboard.json', '{"pack":true}', digestB)).toBe(true);
    expect(files.get('board.storyboard.json')?.lastModified).toBe(77778);
    // On digestB, prop-stale becomes active and prop-older becomes stale!
    expect(watcher.getSnapshot().pendingProposals.map(p => p.proposalId)).toEqual(['prop-stale']);
    expect(watcher.getSnapshot().staleDigestCount).toBe(1);

    // Rapid concurrent Undo burst (5 saves fired simultaneously): single-flight coalescer serializes
    // createWritable() (maxConcurrentWritables === 1), drops intermediate states, and settles on final digestA!
    totalWritableCommits = 0;
    maxConcurrentWritables = 0;
    const burstResults = await Promise.all([
      watcher.saveBoardToWorkspace('board.storyboard.json', '{"step":1}', 'digest-step-1'),
      watcher.saveBoardToWorkspace('board.storyboard.json', '{"step":2}', 'digest-step-2'),
      watcher.saveBoardToWorkspace('board.storyboard.json', '{"step":3}', 'digest-step-3'),
      watcher.saveBoardToWorkspace('board.storyboard.json', '{"step":4}', 'digest-step-4'),
      watcher.saveBoardToWorkspace('board.storyboard.json', '{"step":5}', digestA),
    ]);
    expect(burstResults).toEqual([true, true, true, true, true]);
    expect(maxConcurrentWritables).toBe(1);
    expect(totalWritableCommits).toBe(2); // in-flight step 1 + coalesced final step 5
    expect(files.get('board.storyboard.json')?.text).toBe('{"step":5}');
    expect(watcher.getSnapshot().pendingProposals.map(p => p.proposalId)).toEqual(['prop-older']);

    // Simulate Undo restoring digestA -> prop-older re-activates immediately from cache!
    watcher.setActiveBoard('proj-1', digestA);
    expect(watcher.getSnapshot().pendingProposals.map(p => p.proposalId)).toEqual(['prop-older']);

    // Visibility hidden -> PAUSED_HIDDEN; visible -> WATCHING
    visState = 'hidden';
    visListeners.forEach(fn => fn());
    expect(watcher.getSnapshot().state).toBe('PAUSED_HIDDEN');
    visState = 'visible';
    visListeners.forEach(fn => fn());
    expect(watcher.getSnapshot().state).toBe('WATCHING');

    // Permission revocation -> PERMISSION_PROMPT_REQUIRED -> reauthorize -> WATCHING
    currentPerm = 'prompt';
    await watcher.scanNow();
    expect(watcher.getSnapshot().state).toBe('PERMISSION_PROMPT_REQUIRED');
    expect(await watcher.reauthorize()).toBe(true);
    expect(watcher.getSnapshot().state).toBe('WATCHING');

    // 5x NotFoundError unlinks directory cleanly
    const nf = new Error('folder deleted');
    nf.name = 'NotFoundError';
    throwOnValues = nf;
    for (let i = 0; i < 5; i++) {
      await watcher.scanNow();
    }
    expect(watcher.getSnapshot().state).toBe('UNLINKED');

    watcher.unlink();
    watcher.dispose();
    expect(snapshots.length).toBeGreaterThan(4);

    // Cover pickWorkspaceDirectoryWithFsa abort, denied, and generic error branches + saveBoardToWorkspace error branches
    const abortDirWin: FsaWindowLike = {
      isSecureContext: true,
      showDirectoryPicker: async () => {
        const e = new Error('abort');
        e.name = 'AbortError';
        throw e;
      },
    };
    expect(await pickWorkspaceDirectoryWithFsa(abortDirWin)).toEqual({ ok: false, mode: 'cancelled' });

    const secDirWin: FsaWindowLike = {
      isSecureContext: true,
      showDirectoryPicker: async () => {
        const e = new Error('denied');
        e.name = 'SecurityError';
        throw e;
      },
    };
    expect(await pickWorkspaceDirectoryWithFsa(secDirWin)).toEqual({ ok: false, mode: 'denied' });

    const errDirWin: FsaWindowLike = {
      isSecureContext: true,
      showDirectoryPicker: async () => {
        throw new Error('unexpected');
      },
    };
    expect(await pickWorkspaceDirectoryWithFsa(errDirWin)).toEqual({ ok: false, mode: 'unsupported' });

    // Watcher denied link, transient error recovery, file eviction, and saveBoardToWorkspace permission/IO errors
    const watcher2 = createWorkspaceFolderWatcher({
      projectId: 'proj-1',
      domain: 'screenplay',
      activeBoardDigest: digestA,
      win: secDirWin,
    });
    expect(await watcher2.linkDirectory()).toBe(false);
    expect(watcher2.getSnapshot().state).toBe('PERMISSION_PROMPT_REQUIRED');
    expect(await watcher2.reauthorize()).toBe(false);

    // Link with explicit handle, delete a patch file from disk to trigger cache eviction, test transient error + recovery, and save failure
    throwOnValues = null;
    currentPerm = 'granted';
    expect(await watcher2.linkDirectory(mockDir)).toBe(true);
    files.delete('a-older.storyboard-patch.json');
    await watcher2.scanNow();

    throwOnValues = new Error('transient disk busy');
    await watcher2.scanNow();
    expect(watcher2.getSnapshot().state).toBe('ERROR_BACKOFF');
    throwOnValues = null;
    await watcher2.scanNow();
    expect(watcher2.getSnapshot().state).toBe('WATCHING');

    // Failing getFileHandle during saveBoardToWorkspace
    const failingSaveDir: FileSystemDirectoryHandleLike = {
      ...mockDir,
      async getFileHandle() {
        const e = new Error('write revoked');
        e.name = 'NotAllowedError';
        throw e;
      },
    };
    const watcher3 = createWorkspaceFolderWatcher({
      projectId: 'proj-1',
      domain: 'screenplay',
      activeBoardDigest: digestA,
    });
    await watcher3.linkDirectory(failingSaveDir);
    expect(await watcher3.saveBoardToWorkspace('x.json', '{}', digestB)).toBe(false);
    expect(watcher3.getSnapshot().state).toBe('PERMISSION_PROMPT_REQUIRED');

    // Non-permission IO failure during saveBoardToWorkspace -> ERROR_BACKOFF
    const ioErrorSaveDir: FileSystemDirectoryHandleLike = {
      ...mockDir,
      async getFileHandle() {
        throw new Error('disk full');
      },
    };
    const watcher4 = createWorkspaceFolderWatcher({
      projectId: 'proj-1',
      domain: 'screenplay',
      activeBoardDigest: digestA,
    });
    await watcher4.linkDirectory(ioErrorSaveDir);
    expect(await watcher4.saveBoardToWorkspace('x.json', '{}', digestB)).toBe(false);
    expect(watcher4.getSnapshot().state).toBe('ERROR_BACKOFF');
    expect(watcher4.getSnapshot().lastError).toBe('disk full');

    watcher2.dispose();
    watcher3.dispose();
    watcher4.dispose();
  });
});
