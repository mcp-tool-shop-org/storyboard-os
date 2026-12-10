// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / labels.ts ────────────────────────────────

import type {
  ScreenplayAnnotationType,
  ScreenplayConnectionType,
  ScreenplayFrameType,
} from './schema';

export const FRAME_TYPE_LABELS: Record<ScreenplayFrameType, string> = {
  cold_open:         'Cold Open',
  act_break:         'Act Break',
  sequence:          'Sequence',
  scene:             'Scene',
  beat:              'Beat',
  dialogue_exchange: 'Dialogue Exchange',
  montage:           'Montage',
  set_piece:         'Set Piece',
};

export const CONNECTION_TYPE_LABELS: Record<ScreenplayConnectionType, string> = {
  sequence:     'Sequence',
  setup_payoff: 'Setup → Payoff',
  flashback:    'Flashback',
  parallel:     'Parallel Intercut',
  montage:      'Montage Cut',
  callback:     'Callback',
  act_turn:     'Act Turn',
};

export const ANNOTATION_TYPE_LABELS: Record<ScreenplayAnnotationType, string> = {
  writer_note:       'Writer Note',
  script_supervisor: 'Script Supervisor',
  producer_note:     'Producer Note',
  actor_note:        'Actor Note',
  pacing_note:       'Pacing Note',
  continuity_note:   'Continuity Note',
};

export const BEAT_STATUS_LABELS = {
  ready:   'SPEC',
  partial: 'PARTIAL',
  draft:   'DRAFT',
  blocked: 'BLOCKED',
} as const;

export const TABLE_READ_LEVEL_LABELS = {
  ready:   'TABLE-READ READY',
  at_risk: 'AT RISK',
  blocked: 'BLOCKED',
  draft:   'DRAFT',
} as const;

export type ScreenplayMissingReason =
  | 'missing_slugline'
  | 'invalid_slugline'
  | 'missing_dramatic_goal'
  | 'missing_conflict'
  | 'missing_turn'
  | 'missing_dialogue'
  | 'unlisted_speaker'
  | 'orphan_dual_dialogue'
  | 'missing_page_eighths'
  | 'missing_checklist'
  | 'missing_test_criteria';

export const MISSING_REASON_LABELS: Record<ScreenplayMissingReason, string> = {
  missing_slugline:      'Missing slugline (INT./EXT.)',
  invalid_slugline:      'Invalid slugline prefix',
  missing_dramatic_goal: 'Missing dramatic goal',
  missing_conflict:      'Missing scene conflict',
  missing_turn:          'Missing dramatic turn',
  missing_dialogue:      'Empty dialogue exchange',
  unlisted_speaker:      'Dialogue speaker missing from character roster',
  orphan_dual_dialogue:  'Dual dialogue block has no preceding partner',
  missing_page_eighths:  'Missing page eighths estimate',
  missing_checklist:     'Missing rewrite/production checklist',
  missing_test_criteria: 'Missing table-read test criteria',
};

/** Format integer 1/8th-page counts into standard script notation (e.g. `12 -> "1 4/8"`). */
export function formatPageEighths(eighths: number): string {
  if (!Number.isFinite(eighths) || eighths <= 0) return '0/8';
  const rounded = Math.round(eighths);
  const whole = Math.floor(rounded / 8);
  const rem = rounded % 8;
  if (whole === 0) return `${rem}/8`;
  if (rem === 0) return `${whole}`;
  return `${whole} ${rem}/8`;
}

export function humanizeFrameType(type: string): string {
  return Object.hasOwn(FRAME_TYPE_LABELS, type)
    ? FRAME_TYPE_LABELS[type as ScreenplayFrameType]
    : type;
}

export function humanizeConnectionType(type: string): string {
  return Object.hasOwn(CONNECTION_TYPE_LABELS, type)
    ? CONNECTION_TYPE_LABELS[type as ScreenplayConnectionType]
    : type;
}

export function humanizeAnnotationType(type: string): string {
  return Object.hasOwn(ANNOTATION_TYPE_LABELS, type)
    ? ANNOTATION_TYPE_LABELS[type as ScreenplayAnnotationType]
    : type;
}

export function humanizeMissingReason(reason: ScreenplayMissingReason): string {
  return MISSING_REASON_LABELS[reason];
}
