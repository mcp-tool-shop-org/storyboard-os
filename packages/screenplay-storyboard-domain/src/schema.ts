// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / schema.ts ────────────────────────────────
//
// Screenplay & script-breakdown domain types. Specializes @storyboard-os/core
// generic primitives with dramatic structure, sluglines, industry 1/8th-page
// timing, dual-dialogue blocks, and setup/payoff tracking.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CreateStoryboardInput,
  FrameAnnotation as CoreAnnotation,
  Storyboard as CoreStoryboard,
  StoryboardConnection as CoreConnection,
  StoryboardFrame as CoreFrame,
  StoryboardProject as CoreProject,
  StoryboardTemplateDefinition as CoreTemplateDefinition,
} from '@storyboard-os/core';

export type { CreateStoryboardInput };

export const SCREENPLAY_FRAME_TYPES = [
  'cold_open',
  'act_break',
  'sequence',
  'scene',
  'beat',
  'dialogue_exchange',
  'montage',
  'set_piece',
] as const;

export type ScreenplayFrameType = (typeof SCREENPLAY_FRAME_TYPES)[number];

export const SCREENPLAY_CONNECTION_TYPES = [
  'sequence',
  'setup_payoff',
  'flashback',
  'parallel',
  'montage',
  'callback',
  'act_turn',
] as const;

export type ScreenplayConnectionType = (typeof SCREENPLAY_CONNECTION_TYPES)[number];

export const SCREENPLAY_ANNOTATION_TYPES = [
  'writer_note',
  'script_supervisor',
  'producer_note',
  'actor_note',
  'pacing_note',
  'continuity_note',
] as const;

export type ScreenplayAnnotationType = (typeof SCREENPLAY_ANNOTATION_TYPES)[number];

export type ScreenplayTemplateId =
  | 'three_act_feature'
  | 'tv_pilot_cold_open'
  | 'short_film_character_study';

export type ScreenplayActNumber = 1 | 2 | 3 | 4 | 5;

export interface ScreenplayDialogueBlock {
  /** Character cue (e.g. "MARA", "CAPTAIN VANE (V.O.)"). */
  speaker: string;
  /** Optional parenthetical delivery cue without surrounding parens (e.g. "beat"). */
  parenthetical?: string;
  /** Spoken lines in order. */
  lines: string[];
  /** When true, pairs side-by-side with the immediately preceding dialogue block. */
  dual?: boolean;
}

export interface ScreenplayFrameContent {
  /** Industry slugline (e.g. "INT. HARBOUR OFFICE - NIGHT"). */
  slugline?: string;
  /** Act number (1–5) for act rollup telemetry. */
  act?: ScreenplayActNumber;
  /** Industry 1/8th-page length estimate (8 eighths = 1 page ≈ 1 minute). */
  pageEighths?: number;
  /** Optional production scene number (e.g. "12A"). */
  sceneNumber?: string;
  /** What the protagonist or scene driver wants in this unit. */
  dramaticGoal?: string;
  /** What opposes the goal. */
  conflict?: string;
  /** Value shift by the end of the unit. */
  turn?: string;
  /** Action / scene description paragraphs. */
  actionLines?: string[];
  /** Characters present in this scene/beat. */
  characters?: string[];
  /** Authored dialogue blocks (supports dual dialogue). */
  dialogueBlocks?: ScreenplayDialogueBlock[];
  /** Optional named setup tag planted in this beat. */
  setupTag?: string;
  /** Optional setup tags paid off in this beat. */
  payoffTags?: string[];
  /** Optional script transition out (e.g. "CUT TO:", "SMASH CUT TO:"). */
  transitionOut?: string;
  /** Rewrite/production checklist items. */
  implementationChecklist?: string[];
  /** Table-read / dramatic test criteria. */
  testCriteria?: string[];
}

export type FrameAnnotation = CoreAnnotation<ScreenplayAnnotationType>;
export type StoryboardFrame = CoreFrame<
  ScreenplayFrameType,
  ScreenplayFrameContent,
  ScreenplayAnnotationType
>;
export type StoryboardConnection = CoreConnection<ScreenplayConnectionType>;

export const BOARD_SCHEMA_VERSION = 1;

export type Storyboard = CoreStoryboard<StoryboardFrame, StoryboardConnection> & {
  schemaVersion?: number;
};

export type StoryboardProject = CoreProject<Storyboard>;
export type StoryboardTemplateDefinition = CoreTemplateDefinition<
  ScreenplayTemplateId,
  Storyboard
>;
