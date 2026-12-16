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
  isFileSystemAccessSupported,
  pickLocalJsonFileWithFsa,
  saveLocalJsonFile,
  type FileSystemFileHandleLike,
  type FsaWindowLike,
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
          write: async data => { written.push(data); },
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
});
