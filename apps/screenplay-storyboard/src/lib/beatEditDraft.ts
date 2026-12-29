// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard / beatEditDraft.ts ────────────────────────────────
//
// Pure draft snapshot, dirty-detection, and save-payload helpers for
// ScreenplayBeatEditPanel. Keeps form-to-domain conversion deterministic and
// fully unit-testable without React/Konva.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  ScreenplayActNumber,
  ScreenplayDialogueBlock,
  ScreenplayFrameBasicsPatch,
  ScreenplayFrameContent,
  StoryboardFrame,
} from '@storyboard-os/screenplay-domain';

export interface ScreenplayBeatDraft {
  readonly title: string;
  readonly summary: string;
  readonly slugline: string;
  readonly act: string;
  readonly pageEighths: string;
  readonly sceneNumber: string;
  readonly dramaticGoal: string;
  readonly conflict: string;
  readonly turn: string;
  readonly characters: string;
  readonly actionLines: string;
  readonly dialogueBlocks: ScreenplayDialogueBlock[];
  readonly setupTag: string;
  readonly payoffTags: string;
  readonly transitionOut: string;
  readonly checklist: string;
  readonly testCriteria: string;
}

const SCALAR_KEYS: ReadonlyArray<Exclude<keyof ScreenplayBeatDraft, 'dialogueBlocks'>> = [
  'title',
  'summary',
  'slugline',
  'act',
  'pageEighths',
  'sceneNumber',
  'dramaticGoal',
  'conflict',
  'turn',
  'characters',
  'actionLines',
  'setupTag',
  'payoffTags',
  'transitionOut',
  'checklist',
  'testCriteria',
];

export function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function splitCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function cloneDialogueBlocks(
  blocks: readonly ScreenplayDialogueBlock[] | undefined,
): ScreenplayDialogueBlock[] {
  return Array.isArray(blocks)
    ? blocks.map((b) => ({ ...b, lines: [...b.lines] }))
    : [];
}

export function snapshotScreenplayBeatDraft(frame: StoryboardFrame): ScreenplayBeatDraft {
  const c = (frame.content ?? {}) as ScreenplayFrameContent;
  return {
    title: frame.title,
    summary: frame.summary,
    slugline: c.slugline ?? '',
    act: c.act ? String(c.act) : '',
    pageEighths: c.pageEighths ? String(c.pageEighths) : '',
    sceneNumber: c.sceneNumber ?? '',
    dramaticGoal: c.dramaticGoal ?? '',
    conflict: c.conflict ?? '',
    turn: c.turn ?? '',
    characters: (c.characters ?? []).join(', '),
    actionLines: (c.actionLines ?? []).join('\n'),
    dialogueBlocks: cloneDialogueBlocks(c.dialogueBlocks),
    setupTag: c.setupTag ?? '',
    payoffTags: (c.payoffTags ?? []).join(', '),
    transitionOut: c.transitionOut ?? '',
    checklist: (c.implementationChecklist ?? []).join('\n'),
    testCriteria: (c.testCriteria ?? []).join('\n'),
  };
}

function areDialogueBlocksEqual(
  a: readonly ScreenplayDialogueBlock[],
  b: readonly ScreenplayDialogueBlock[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ba = a[i];
    const bb = b[i];
    if (
      ba.speaker !== bb.speaker ||
      (ba.parenthetical ?? '') !== (bb.parenthetical ?? '') ||
      Boolean(ba.dual) !== Boolean(bb.dual) ||
      ba.lines.length !== bb.lines.length
    ) {
      return false;
    }
    for (let j = 0; j < ba.lines.length; j++) {
      if (ba.lines[j] !== bb.lines[j]) return false;
    }
  }
  return true;
}

export function isScreenplayBeatDraftDirty(
  draft: ScreenplayBeatDraft,
  baseline: ScreenplayBeatDraft,
): boolean {
  for (const key of SCALAR_KEYS) {
    if (draft[key] !== baseline[key]) {
      return true;
    }
  }
  return !areDialogueBlocksEqual(draft.dialogueBlocks, baseline.dialogueBlocks);
}

export type ScreenplayBeatSaveResult =
  | {
      readonly ok: true;
      readonly basics: ScreenplayFrameBasicsPatch;
      readonly content: Partial<ScreenplayFrameContent>;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export function buildScreenplayBeatSavePayload(
  draft: ScreenplayBeatDraft,
): ScreenplayBeatSaveResult {
  const trimmedTitle = draft.title.trim();
  if (!trimmedTitle) {
    return { ok: false, error: 'Title is required.' };
  }

  const parsedEighths = Number.parseInt(draft.pageEighths, 10);
  const parsedAct = Number.parseInt(draft.act, 10);
  const cleanBlocks = draft.dialogueBlocks
    .map((b) => ({
      speaker: b.speaker.trim(),
      ...(b.parenthetical?.trim() ? { parenthetical: b.parenthetical.trim() } : {}),
      lines: b.lines.map((l) => l.trim()).filter(Boolean),
      ...(b.dual ? { dual: true } : {}),
    }))
    .filter((b) => b.speaker.length > 0 && b.lines.length > 0);

  return {
    ok: true,
    basics: {
      title: trimmedTitle,
      summary: draft.summary.trim(),
    },
    content: {
      slugline: draft.slugline.trim() || undefined,
      act:
        Number.isInteger(parsedAct) && parsedAct >= 1 && parsedAct <= 5
          ? (parsedAct as ScreenplayActNumber)
          : undefined,
      pageEighths:
        Number.isInteger(parsedEighths) && parsedEighths >= 1
          ? parsedEighths
          : undefined,
      sceneNumber: draft.sceneNumber.trim() || undefined,
      dramaticGoal: draft.dramaticGoal.trim() || undefined,
      conflict: draft.conflict.trim() || undefined,
      turn: draft.turn.trim() || undefined,
      characters: splitCsv(draft.characters),
      actionLines: splitLines(draft.actionLines),
      dialogueBlocks: cleanBlocks,
      setupTag: draft.setupTag.trim() || undefined,
      payoffTags: splitCsv(draft.payoffTags),
      transitionOut: draft.transitionOut.trim() || undefined,
      implementationChecklist: splitLines(draft.checklist),
      testCriteria: splitLines(draft.testCriteria),
    },
  };
}
