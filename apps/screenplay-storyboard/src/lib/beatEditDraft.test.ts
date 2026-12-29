// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, expect, it } from 'vitest';
import type { StoryboardFrame } from '@storyboard-os/screenplay-domain';
import {
  buildScreenplayBeatSavePayload,
  isScreenplayBeatDraftDirty,
  snapshotScreenplayBeatDraft,
  splitCsv,
  splitLines,
} from './beatEditDraft';

function makeFrame(overrides: Partial<StoryboardFrame> = {}): StoryboardFrame {
  return {
    id: 'beat-1',
    type: 'scene',
    title: 'Pier Confrontation',
    summary: 'Maya confronts Ellis before the ferry departs',
    position: { x: 0, y: 0 },
    size: { width: 220, height: 140 },
    content: {
      slugline: 'EXT. FERRY PIER - NIGHT',
      act: 2,
      pageEighths: 12,
      sceneNumber: '14A',
      dramaticGoal: 'Force a confession',
      conflict: 'Ellis holds the manifest',
      turn: 'Ferry horn cuts him off',
      characters: ['MAYA', 'ELLIS'],
      actionLines: ['Rain lashes the pilings.'],
      dialogueBlocks: [
        { speaker: 'MAYA', parenthetical: 'quietly', lines: ['Show me the ledger.'] },
        { speaker: 'ELLIS', lines: ['Not here.'], dual: true },
      ],
      setupTag: 'manifest-key',
      payoffTags: ['harbor-debt'],
      transitionOut: 'CUT TO:',
      implementationChecklist: ['Check pacing'],
      testCriteria: ['Subtext lands on cold read'],
    },
    annotations: [],
    ...overrides,
  };
}

describe('beatEditDraft helpers', () => {
  it('splits multiline and CSV inputs cleanly', () => {
    expect(splitLines('a\r\n\n  b  ')).toEqual(['a', 'b']);
    expect(splitCsv(' MAYA , , ELLIS ')).toEqual(['MAYA', 'ELLIS']);
  });

  it('snapshots full and null/empty frames and detects scalar & dialogue dirty states', () => {
    const full = snapshotScreenplayBeatDraft(makeFrame());
    expect(full.slugline).toBe('EXT. FERRY PIER - NIGHT');
    expect(full.act).toBe('2');
    expect(full.pageEighths).toBe('12');
    expect(full.characters).toBe('MAYA, ELLIS');
    expect(full.dialogueBlocks).toHaveLength(2);

    expect(isScreenplayBeatDraftDirty(full, snapshotScreenplayBeatDraft(makeFrame()))).toBe(false);
    expect(isScreenplayBeatDraftDirty({ ...full, title: 'Updated' }, full)).toBe(true);
    expect(
      isScreenplayBeatDraftDirty(
        { ...full, dialogueBlocks: full.dialogueBlocks.slice(0, 1) },
        full,
      ),
    ).toBe(true);
    expect(
      isScreenplayBeatDraftDirty(
        {
          ...full,
          dialogueBlocks: [
            { ...full.dialogueBlocks[0], speaker: 'OTHER' },
            full.dialogueBlocks[1],
          ],
        },
        full,
      ),
    ).toBe(true);
    expect(
      isScreenplayBeatDraftDirty(
        {
          ...full,
          dialogueBlocks: [
            { ...full.dialogueBlocks[0], lines: ['Changed line'] },
            full.dialogueBlocks[1],
          ],
        },
        full,
      ),
    ).toBe(true);
    expect(
      isScreenplayBeatDraftDirty(
        {
          ...full,
          dialogueBlocks: [
            { ...full.dialogueBlocks[0], lines: ['Show me the ledger.', 'Second line'] },
            full.dialogueBlocks[1],
          ],
        },
        full,
      ),
    ).toBe(true);
    expect(
      isScreenplayBeatDraftDirty(
        {
          ...full,
          dialogueBlocks: [
            full.dialogueBlocks[0],
            { ...full.dialogueBlocks[1], dual: false },
          ],
        },
        full,
      ),
    ).toBe(true);

    const nullFrame = makeFrame({
      content: null as unknown as StoryboardFrame['content'],
    });
    const empty = snapshotScreenplayBeatDraft(nullFrame);
    expect(empty.slugline).toBe('');
    expect(empty.act).toBe('');
    expect(empty.pageEighths).toBe('');
    expect(empty.dialogueBlocks).toEqual([]);
  });

  it('builds a clean save payload and rejects blank titles', () => {
    const base = snapshotScreenplayBeatDraft(makeFrame());
    expect(buildScreenplayBeatSavePayload({ ...base, title: '  ' })).toEqual({
      ok: false,
      error: 'Title is required.',
    });

    const valid = buildScreenplayBeatSavePayload({
      ...base,
      title: '  Dockside Turn  ',
      summary: '  Updated summary  ',
      dialogueBlocks: [
        { speaker: ' MAYA ', parenthetical: ' tense ', lines: [' Give it up. ', ''] },
        { speaker: '   ', lines: ['Ignored empty speaker'] },
        { speaker: 'ELLIS', lines: ['  '], dual: true },
        { speaker: 'ELLIS', lines: ['Never.'], dual: true },
      ],
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.basics).toEqual({ title: 'Dockside Turn', summary: 'Updated summary' });
      expect(valid.content.act).toBe(2);
      expect(valid.content.pageEighths).toBe(12);
      expect(valid.content.characters).toEqual(['MAYA', 'ELLIS']);
      expect(valid.content.dialogueBlocks).toEqual([
        { speaker: 'MAYA', parenthetical: 'tense', lines: ['Give it up.'] },
        { speaker: 'ELLIS', lines: ['Never.'], dual: true },
      ]);
    }

    const cleared = buildScreenplayBeatSavePayload({
      ...base,
      slugline: '',
      act: '9',
      pageEighths: '0',
      sceneNumber: '',
      dramaticGoal: '',
      conflict: '',
      turn: '',
      setupTag: '',
      transitionOut: '',
      dialogueBlocks: [],
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.content.slugline).toBeUndefined();
      expect(cleared.content.act).toBeUndefined();
      expect(cleared.content.pageEighths).toBeUndefined();
      expect(cleared.content.sceneNumber).toBeUndefined();
      expect(cleared.content.dramaticGoal).toBeUndefined();
      expect(cleared.content.conflict).toBeUndefined();
      expect(cleared.content.turn).toBeUndefined();
      expect(cleared.content.setupTag).toBeUndefined();
      expect(cleared.content.transitionOut).toBeUndefined();
      expect(cleared.content.dialogueBlocks).toEqual([]);
    }
  });
});
