// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / patchReview.ts ───────────────────────────────────
//
// Pure Feature Pass C3 browser patch-review simulator.
// Parses a `.storyboard-patch.json` proposal, checks domain & `basePackDigest`
// optimistic lock, dry-runs every contrastive variant immutably onto the live
// board, and computes per-variant frame/connection diff summaries so the human
// can compare Variant A/B/C/D side-by-side before committing onto Undo history.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  applyPatchOperations,
  canonicalBoardDigest,
  measureBoardDensity,
  validatePatchProposalStructure,
  type AnyStoryboardConnection,
  type AnyStoryboardFrame,
  type BoardDensity,
  type PatchProposalIssue,
  type PatchVariant,
  type Storyboard,
  type StoryboardPatchProposal,
} from '@storyboard-os/core';

export interface SimulatedPatchVariant<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
> {
  readonly variant: PatchVariant;
  readonly ok: boolean;
  readonly resultBoard?: TBoard;
  readonly resultDigest?: string;
  readonly densityAfter?: BoardDensity;
  readonly addedFrameIds: readonly string[];
  readonly removedFrameIds: readonly string[];
  readonly modifiedFrameIds: readonly string[];
  readonly deltaFrames: number;
  readonly deltaConnections: number;
  readonly issues: readonly PatchProposalIssue[];
}

export type PatchReviewPreparationResult<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
> =
  | {
      readonly ok: true;
      readonly proposal: StoryboardPatchProposal;
      readonly currentDigest: string;
      readonly stale: boolean;
      readonly variants: readonly SimulatedPatchVariant<TBoard>[];
    }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly issues: readonly PatchProposalIssue[];
    };

function diffBoards<TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>>(
  before: TBoard,
  after: TBoard,
): {
  readonly addedFrameIds: readonly string[];
  readonly removedFrameIds: readonly string[];
  readonly modifiedFrameIds: readonly string[];
} {
  const beforeMap = new Map(before.frames.map(f => [f.id, f]));
  const afterMap = new Map(after.frames.map(f => [f.id, f]));
  const addedFrameIds: string[] = [];
  const removedFrameIds: string[] = [];
  const modifiedFrameIds: string[] = [];

  for (const [id, fAfter] of afterMap) {
    const fBefore = beforeMap.get(id);
    if (!fBefore) addedFrameIds.push(id);
    else if (JSON.stringify(fBefore) !== JSON.stringify(fAfter)) modifiedFrameIds.push(id);
  }
  for (const id of beforeMap.keys()) {
    if (!afterMap.has(id)) removedFrameIds.push(id);
  }

  return { addedFrameIds, removedFrameIds, modifiedFrameIds };
}

/**
 * Pure, no-throw preparation of a `.storyboard-patch.json` proposal for side-by-side
 * contrastive review in `PatchReviewDrawer`.
 */
export function preparePatchReview<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
>(
  rawJson: unknown,
  currentBoard: TBoard,
  expectedDomain: string,
  expectedStoryboardId?: string,
): PatchReviewPreparationResult<TBoard> {
  const validated = validatePatchProposalStructure(rawJson);
  if (!validated.ok) {
    return {
      ok: false,
      code: validated.issues[0]?.code ?? 'PATCH_INVALID_ENVELOPE',
      message: validated.issues[0]?.message ?? 'Invalid .storyboard-patch.json file.',
      issues: validated.issues,
    };
  }

  const proposal = validated.proposal;
  if (proposal.domain !== expectedDomain) {
    return {
      ok: false,
      code: 'PATCH_DOMAIN_MISMATCH',
      message: `Patch proposal targets domain "${proposal.domain}", but this board is "${expectedDomain}".`,
      issues: [
        {
          code: 'PATCH_INVALID_ENVELOPE',
          path: '/domain',
          message: `Expected domain "${expectedDomain}", got "${proposal.domain}".`,
        },
      ],
    };
  }

  if (
    expectedStoryboardId &&
    proposal.targetStoryboardId &&
    proposal.targetStoryboardId !== expectedStoryboardId
  ) {
    return {
      ok: false,
      code: 'PATCH_STORYBOARD_MISMATCH',
      message: `Patch proposal targets sequence "${proposal.targetStoryboardId}", but the active board is "${expectedStoryboardId}". Switch to "${proposal.targetStoryboardId}" first.`,
      issues: [
        {
          code: 'PATCH_INVALID_ENVELOPE',
          path: '/targetStoryboardId',
          message: `Expected sequence "${expectedStoryboardId}", got "${proposal.targetStoryboardId}".`,
        },
      ],
    };
  }

  const currentDigest = canonicalBoardDigest(currentBoard);
  const stale = proposal.basePackDigest !== currentDigest;

  const variants: SimulatedPatchVariant<TBoard>[] = proposal.variants.map(variant => {
    const applied = applyPatchOperations(currentBoard, variant.operations);
    if (!applied.ok) {
      return {
        variant,
        ok: false,
        addedFrameIds: [],
        removedFrameIds: [],
        modifiedFrameIds: [],
        deltaFrames: 0,
        deltaConnections: 0,
        issues: applied.issues,
      };
    }

    const diff = diffBoards(currentBoard, applied.storyboard);
    return {
      variant,
      ok: true,
      resultBoard: applied.storyboard,
      resultDigest: applied.digest,
      densityAfter: measureBoardDensity(applied.storyboard),
      addedFrameIds: diff.addedFrameIds,
      removedFrameIds: diff.removedFrameIds,
      modifiedFrameIds: diff.modifiedFrameIds,
      deltaFrames: applied.storyboard.frames.length - currentBoard.frames.length,
      deltaConnections: applied.storyboard.connections.length - currentBoard.connections.length,
      issues: [],
    };
  });

  return {
    ok: true,
    proposal,
    currentDigest,
    stale,
    variants,
  };
}
