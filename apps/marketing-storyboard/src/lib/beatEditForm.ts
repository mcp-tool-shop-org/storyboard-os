// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / lib/beatEditForm.ts ──────────────────────────────
//
// Pure form snapshot, dirty-check, and save-payload builders for
// MarketingBeatEditPanel. Kept outside JSX so baseline vs draft comparison and
// Undo/Redo revision resync semantics are deterministic and directly verifiable.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  FrameBasicsPatch,
  MarketingFrameContent,
  StoryboardFrame,
} from '@storyboard-os/marketing-domain';
import { resolveInspectorContent } from './frameContent';

export interface MarketingBeatFormSnapshot {
  readonly title: string;
  readonly summary: string;
  readonly objective: string;
  readonly audienceSegment: string;
  readonly channel: string;
  readonly messageClaim: string;
  readonly conversionGoal: string;
  readonly customerStateBefore: string;
  readonly customerStateAfter: string;
  readonly proofPoints: string;
  readonly objectionsHandled: string;
  readonly requiredAssets: string;
  readonly approvalRequirements: string;
  readonly launchDependencies: string;
  readonly metrics: string;
  readonly implementationChecklist: string;
  readonly testCriteria: string;
  readonly ownerNotes: string;
}

export function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function arrayToLines(items?: string[]): string {
  return (items ?? []).join('\n');
}

export function buildMarketingBeatFormSnapshot(
  frame: StoryboardFrame,
): MarketingBeatFormSnapshot {
  const initial = resolveInspectorContent(frame);
  return {
    title: frame.title,
    summary: frame.summary ?? '',
    objective: initial.objective ?? '',
    audienceSegment: initial.audienceSegment ?? '',
    channel: initial.channel ?? '',
    messageClaim: initial.messageClaim ?? '',
    conversionGoal: initial.conversionGoal ?? '',
    customerStateBefore: arrayToLines(initial.customerStateBefore),
    customerStateAfter: arrayToLines(initial.customerStateAfter),
    proofPoints: arrayToLines(initial.proofPoints),
    objectionsHandled: arrayToLines(initial.objectionsHandled),
    requiredAssets: arrayToLines(initial.requiredAssets),
    approvalRequirements: arrayToLines(initial.approvalRequirements),
    launchDependencies: arrayToLines(initial.launchDependencies),
    metrics: arrayToLines(initial.metrics),
    implementationChecklist: arrayToLines(initial.implementationChecklist),
    testCriteria: arrayToLines(initial.testCriteria),
    ownerNotes: initial.ownerNotes ?? '',
  };
}

export function marketingBeatSnapshotsEqual(
  a: MarketingBeatFormSnapshot,
  b: MarketingBeatFormSnapshot,
): boolean {
  return (
    a.title === b.title &&
    a.summary === b.summary &&
    a.objective === b.objective &&
    a.audienceSegment === b.audienceSegment &&
    a.channel === b.channel &&
    a.messageClaim === b.messageClaim &&
    a.conversionGoal === b.conversionGoal &&
    a.customerStateBefore === b.customerStateBefore &&
    a.customerStateAfter === b.customerStateAfter &&
    a.proofPoints === b.proofPoints &&
    a.objectionsHandled === b.objectionsHandled &&
    a.requiredAssets === b.requiredAssets &&
    a.approvalRequirements === b.approvalRequirements &&
    a.launchDependencies === b.launchDependencies &&
    a.metrics === b.metrics &&
    a.implementationChecklist === b.implementationChecklist &&
    a.testCriteria === b.testCriteria &&
    a.ownerNotes === b.ownerNotes
  );
}

export interface MarketingBeatSavePayload {
  readonly basics: FrameBasicsPatch;
  readonly content: Partial<MarketingFrameContent>;
}

export function buildMarketingBeatSavePayload(
  draft: MarketingBeatFormSnapshot,
  frame: StoryboardFrame,
): MarketingBeatSavePayload {
  const trimmedTitle = draft.title.trim() || frame.title;
  return {
    basics: {
      title: trimmedTitle,
      summary: draft.summary.trim(),
    },
    content: {
      objective: draft.objective.trim() || undefined,
      audienceSegment: draft.audienceSegment.trim() || undefined,
      channel: draft.channel.trim() || undefined,
      messageClaim: draft.messageClaim.trim() || undefined,
      conversionGoal: draft.conversionGoal.trim() || undefined,
      customerStateBefore: linesToArray(draft.customerStateBefore),
      customerStateAfter: linesToArray(draft.customerStateAfter),
      proofPoints: linesToArray(draft.proofPoints),
      objectionsHandled: linesToArray(draft.objectionsHandled),
      requiredAssets: linesToArray(draft.requiredAssets),
      approvalRequirements: linesToArray(draft.approvalRequirements),
      launchDependencies: linesToArray(draft.launchDependencies),
      metrics: linesToArray(draft.metrics),
      implementationChecklist: linesToArray(draft.implementationChecklist),
      testCriteria: linesToArray(draft.testCriteria),
      ownerNotes: draft.ownerNotes.trim() || undefined,
    },
  };
}
