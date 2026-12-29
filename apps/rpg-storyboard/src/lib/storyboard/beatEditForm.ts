// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── rpg-storyboard / lib/storyboard/beatEditForm.ts ─────────────────────────
//
// Pure form snapshot, dirty-check, and save-payload builders for BeatEditPanel.
// Kept outside JSX so baseline vs draft comparison and Undo/Redo revision
// resync semantics are deterministic and directly verifiable.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  FrameAnnotation,
  FrameAnnotationType,
  StoryboardFrame,
} from './schema';
import type { FrameBasicsPatch } from './project';
import type { CombatSpec, FrameContent } from '@storyboard-os/rpg-domain';

export interface RpgBeatFormSnapshot {
  readonly title: string;
  readonly summary: string;
  readonly designerNotes: string;
  readonly playerVisibleText: string;
  readonly stakes: string;
  readonly entryConditions: string;
  readonly exitConditions: string;
  readonly stateChanges: string;
  readonly possibleOutcomes: string;
  readonly involvedCharacters: string;
  readonly involvedFactions: string;
  readonly requiredAssets: string;
  readonly testCriteria: string;
  readonly implementationChecklist: string;
  readonly authorOnlyNotes: string;
  readonly annotationsText: string;
  readonly anticipation: string;
  readonly hit: string;
  readonly followThrough: string;
  readonly recovery: string;
  readonly abilityId: string;
  readonly abilityAp: string;
}

const ANNOTATION_TYPES: readonly FrameAnnotationType[] = [
  'designer_note',
  'player_visible',
  'author_only',
  'danger',
  'timing',
  'branch_note',
];

const ANNOTATION_TYPE_SET = new Set<string>(ANNOTATION_TYPES);

/** Join an array to a one-per-line string for textarea display. */
export function arrToLines(arr: string[] | undefined): string {
  return arr ? arr.join('\n') : '';
}

/** Split a one-per-line textarea string back to a trimmed, non-empty array. */
export function linesToArr(text: string): string[] {
  return text
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
}

export function formatRpgAnnotations(annotations: readonly FrameAnnotation[]): string {
  return annotations.map(a => `${a.type}: ${a.text}`).join('\n');
}

export function parseRpgAnnotations(
  text: string,
  existing: readonly FrameAnnotation[],
): FrameAnnotation[] {
  const lines = linesToArr(text);
  return lines.map((line, i) => {
    const match = line.match(/^([a-z_]+):\s*(.*)$/i);
    const rawType = match ? match[1].toLowerCase() : '';
    const isKnown = ANNOTATION_TYPE_SET.has(rawType);
    const type: FrameAnnotationType = isKnown
      ? (rawType as FrameAnnotationType)
      : 'designer_note';
    const noteText = match && isKnown ? match[2] : line;
    const prev = existing[i];
    return {
      id: prev?.id ?? `ann-${i}-${type}`,
      type,
      text: noteText,
    };
  });
}

export function buildRpgBeatFormSnapshot(frame: StoryboardFrame): RpgBeatFormSnapshot {
  // Null-normalize so NEWER_SCHEMA / corrupt loads with null content do not throw.
  const existing = (frame.content ?? {}) as FrameContent;
  const existingCombat = existing.combatSpec ?? {};
  return {
    title: frame.title,
    summary: frame.summary ?? '',
    designerNotes: existing.designerNotes ?? '',
    playerVisibleText: existing.playerVisibleText ?? '',
    stakes: existing.stakes ?? '',
    entryConditions: arrToLines(existing.entryConditions),
    exitConditions: arrToLines(existing.exitConditions),
    stateChanges: arrToLines(existing.stateChanges),
    possibleOutcomes: arrToLines(existing.possibleOutcomes),
    involvedCharacters: arrToLines(existing.involvedCharacters),
    involvedFactions: arrToLines(existing.involvedFactions),
    requiredAssets: arrToLines(existing.requiredAssets),
    testCriteria: arrToLines(existing.testCriteria),
    implementationChecklist: arrToLines(existing.implementationChecklist),
    authorOnlyNotes: arrToLines(existing.authorOnlyNotes),
    annotationsText: formatRpgAnnotations(frame.annotations ?? []),
    anticipation: existingCombat.anticipation ?? '',
    hit: existingCombat.hit ?? '',
    followThrough: existingCombat.followThrough ?? '',
    recovery: existingCombat.recovery ?? '',
    abilityId: existingCombat.ability?.id ?? '',
    abilityAp:
      existingCombat.ability?.ap !== undefined
        ? String(existingCombat.ability.ap)
        : '',
  };
}

export function rpgBeatSnapshotsEqual(
  a: RpgBeatFormSnapshot,
  b: RpgBeatFormSnapshot,
): boolean {
  return (
    a.title === b.title &&
    a.summary === b.summary &&
    a.designerNotes === b.designerNotes &&
    a.playerVisibleText === b.playerVisibleText &&
    a.stakes === b.stakes &&
    a.entryConditions === b.entryConditions &&
    a.exitConditions === b.exitConditions &&
    a.stateChanges === b.stateChanges &&
    a.possibleOutcomes === b.possibleOutcomes &&
    a.involvedCharacters === b.involvedCharacters &&
    a.involvedFactions === b.involvedFactions &&
    a.requiredAssets === b.requiredAssets &&
    a.testCriteria === b.testCriteria &&
    a.implementationChecklist === b.implementationChecklist &&
    a.authorOnlyNotes === b.authorOnlyNotes &&
    a.annotationsText === b.annotationsText &&
    a.anticipation === b.anticipation &&
    a.hit === b.hit &&
    a.followThrough === b.followThrough &&
    a.recovery === b.recovery &&
    a.abilityId === b.abilityId &&
    a.abilityAp === b.abilityAp
  );
}

export interface RpgBeatSavePayload {
  readonly basics: FrameBasicsPatch;
  readonly content: Partial<FrameContent>;
  readonly annotations: FrameAnnotation[];
}

export function buildRpgBeatSavePayload(
  draft: RpgBeatFormSnapshot,
  frame: StoryboardFrame,
): RpgBeatSavePayload {
  const basics: FrameBasicsPatch = {};
  if (draft.title.trim() !== frame.title) basics.title = draft.title.trim();
  if (draft.summary.trim() !== (frame.summary ?? '')) basics.summary = draft.summary.trim();

  const content: Partial<FrameContent> = {
    designerNotes: draft.designerNotes.trim() || undefined,
    playerVisibleText: draft.playerVisibleText.trim() || undefined,
    stakes: draft.stakes.trim() || undefined,
    entryConditions: linesToArr(draft.entryConditions),
    exitConditions: linesToArr(draft.exitConditions),
    stateChanges: linesToArr(draft.stateChanges),
    possibleOutcomes: linesToArr(draft.possibleOutcomes),
    involvedCharacters: linesToArr(draft.involvedCharacters),
    involvedFactions: linesToArr(draft.involvedFactions),
    requiredAssets: linesToArr(draft.requiredAssets),
    testCriteria: linesToArr(draft.testCriteria),
    implementationChecklist: linesToArr(draft.implementationChecklist),
    authorOnlyNotes: linesToArr(draft.authorOnlyNotes),
  };

  if (frame.type === 'encounter') {
    const apRaw = draft.abilityAp.trim();
    const apNum = apRaw === '' ? undefined : Number(apRaw);
    const ability = draft.abilityId.trim()
      ? {
          id: draft.abilityId.trim(),
          ...(apNum !== undefined && Number.isFinite(apNum) ? { ap: apNum } : {}),
        }
      : undefined;
    const combatSpec: CombatSpec = {
      ...(draft.anticipation.trim() ? { anticipation: draft.anticipation.trim() } : {}),
      ...(draft.hit.trim() ? { hit: draft.hit.trim() } : {}),
      ...(draft.followThrough.trim() ? { followThrough: draft.followThrough.trim() } : {}),
      ...(draft.recovery.trim() ? { recovery: draft.recovery.trim() } : {}),
      ...(ability ? { ability } : {}),
    };
    content.combatSpec = Object.keys(combatSpec).length > 0 ? combatSpec : undefined;
  }

  return {
    basics,
    content,
    annotations: parseRpgAnnotations(draft.annotationsText, frame.annotations ?? []),
  };
}
