// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / shotEditDraft.ts ─────────────────────────────────
//
// Pure draft snapshot, dirty-detection, and save-payload helpers for
// CinematicShotEditPanel. Keeps form-to-domain conversion deterministic and
// fully unit-testable without React/Konva.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CinematicCameraMove,
  CinematicFrameBasicsPatch,
  CinematicFrameContent,
  CinematicShotSize,
  StoryboardFrame,
} from '@storyboard-os/cinematic-domain';

export interface CinematicShotDraft {
  readonly title: string;
  readonly summary: string;
  readonly intent: string;
  readonly visualDescription: string;
  readonly shotSize: string;
  readonly move: string;
  readonly lensMm: string;
  readonly fovDeg: string;
  readonly cameraAngle: string;
  readonly cameraMovement: string;
  readonly framing: string;
  readonly durationEstimate: string;
  readonly dialogue: string;
  readonly actionNotes: string;
  readonly editNotes: string;
  readonly continuityRequirements: string;
  readonly requiredAssets: string;
  readonly vfxRequirements: string;
  readonly audioRequirements: string;
  readonly implementationChecklist: string;
  readonly testCriteria: string;
}

const DRAFT_KEYS: ReadonlyArray<keyof CinematicShotDraft> = [
  'title',
  'summary',
  'intent',
  'visualDescription',
  'shotSize',
  'move',
  'lensMm',
  'fovDeg',
  'cameraAngle',
  'cameraMovement',
  'framing',
  'durationEstimate',
  'dialogue',
  'actionNotes',
  'editNotes',
  'continuityRequirements',
  'requiredAssets',
  'vfxRequirements',
  'audioRequirements',
  'implementationChecklist',
  'testCriteria',
];

export function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function arrayToLines(items?: readonly string[]): string {
  return (items ?? []).join('\n');
}

export function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function snapshotCinematicShotDraft(frame: StoryboardFrame): CinematicShotDraft {
  const initial = (frame.content ?? {}) as CinematicFrameContent;
  return {
    title: frame.title,
    summary: frame.summary,
    intent: initial.intent ?? '',
    visualDescription: initial.visualDescription ?? '',
    shotSize: initial.shotSize ?? '',
    move: initial.move ?? '',
    lensMm: initial.lensMm != null ? String(initial.lensMm) : '',
    fovDeg: initial.fovDeg != null ? String(initial.fovDeg) : '',
    cameraAngle: initial.cameraAngle ?? '',
    cameraMovement: initial.cameraMovement ?? '',
    framing: initial.framing ?? '',
    durationEstimate: initial.durationEstimate ?? '',
    dialogue: arrayToLines(initial.dialogue),
    actionNotes: arrayToLines(initial.actionNotes),
    editNotes: initial.editNotes ?? '',
    continuityRequirements: arrayToLines(initial.continuityRequirements),
    requiredAssets: arrayToLines(initial.requiredAssets),
    vfxRequirements: arrayToLines(initial.vfxRequirements),
    audioRequirements: arrayToLines(initial.audioRequirements),
    implementationChecklist: arrayToLines(initial.implementationChecklist),
    testCriteria: arrayToLines(initial.testCriteria),
  };
}

export function isCinematicShotDraftDirty(
  draft: CinematicShotDraft,
  baseline: CinematicShotDraft,
): boolean {
  for (const key of DRAFT_KEYS) {
    if (draft[key] !== baseline[key]) {
      return true;
    }
  }
  return false;
}

export type CinematicShotSaveResult =
  | {
      readonly ok: true;
      readonly basics: CinematicFrameBasicsPatch;
      readonly content: Partial<CinematicFrameContent>;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export function buildCinematicShotSavePayload(
  draft: CinematicShotDraft,
): CinematicShotSaveResult {
  const trimmedTitle = draft.title.trim();
  if (!trimmedTitle) {
    return { ok: false, error: 'Title is required.' };
  }

  return {
    ok: true,
    basics: {
      title: trimmedTitle,
      summary: draft.summary.trim(),
    },
    content: {
      intent: draft.intent.trim() || undefined,
      visualDescription: draft.visualDescription.trim() || undefined,
      shotSize: (draft.shotSize || undefined) as CinematicShotSize | undefined,
      move: (draft.move || undefined) as CinematicCameraMove | undefined,
      lensMm: parseOptionalNumber(draft.lensMm),
      fovDeg: parseOptionalNumber(draft.fovDeg),
      cameraAngle: draft.cameraAngle.trim() || undefined,
      cameraMovement: draft.cameraMovement.trim() || undefined,
      framing: draft.framing.trim() || undefined,
      durationEstimate: draft.durationEstimate.trim() || undefined,
      dialogue: linesToArray(draft.dialogue),
      actionNotes: linesToArray(draft.actionNotes),
      editNotes: draft.editNotes.trim() || undefined,
      continuityRequirements: linesToArray(draft.continuityRequirements),
      requiredAssets: linesToArray(draft.requiredAssets),
      vfxRequirements: linesToArray(draft.vfxRequirements),
      audioRequirements: linesToArray(draft.audioRequirements),
      implementationChecklist: linesToArray(draft.implementationChecklist),
      testCriteria: linesToArray(draft.testCriteria),
    },
  };
}
