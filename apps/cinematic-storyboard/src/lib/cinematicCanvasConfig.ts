// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / lib/cinematicCanvasConfig.ts ─────────────────────
//
// Single source of truth for Cinematic canvas frame styles, connection strokes,
// footer legend swatches, and readiness header colors — derived from
// @storyboard-os/core `statusColors` + @storyboard-os/cinematic-domain
// `cinematicColors` so Konva cards, legend swatches, and headers can never drift.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  DEFAULT_CONNECTION_STYLE,
  DEFAULT_FRAME_STYLE,
  type CanvasConnectionStyle,
  type StoryboardCanvasConfig,
} from '@storyboard-os/canvas';
import { statusColors } from '@storyboard-os/core';
import {
  cinematicColors,
  CONNECTION_TYPE_LABELS as DOMAIN_CONNECTION_TYPE_LABELS,
  type CinematicBeatStatusLevel,
  type CinematicConnectionType,
} from '@storyboard-os/cinematic-domain';

export const CINEMATIC_SLATE_LINE = '#475569';
export const CINEMATIC_SLATE_LINE_DIM = '#334155';
export const CINEMATIC_INDIGO = '#6366F1';
export const CINEMATIC_AMBER = '#EAB308';

export const CINEMATIC_CONNECTION_COLORS: Record<CinematicConnectionType, string> = {
  sequence: CINEMATIC_SLATE_LINE,
  match_cut: cinematicColors.camera,
  cutaway: statusColors.partial,
  reaction: cinematicColors.vfx,
  transition: CINEMATIC_INDIGO,
  continuity: statusColors.spec,
  parallel_action: CINEMATIC_AMBER,
  fallback: CINEMATIC_SLATE_LINE_DIM,
};

export const CINEMATIC_CANVAS_CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    sequence: { bg: '#0c1620', accent: CINEMATIC_SLATE_LINE, label: 'SEQUENCE' },
    shot: { bg: '#0c1a2e', accent: cinematicColors.camera, label: 'SHOT' },
    camera_move: { bg: '#071a1a', accent: cinematicColors.sfx, label: 'CAMERA' },
    action: { bg: '#1f0e00', accent: statusColors.partial, label: 'ACTION' },
    dialogue: { bg: '#14092e', accent: cinematicColors.vfx, label: 'DIALOGUE' },
    transition: { bg: '#0e0e1a', accent: CINEMATIC_INDIGO, label: 'TRANSITION' },
    vfx: { bg: '#1a0e1a', accent: cinematicColors.vfx, label: 'VFX' },
    audio: { bg: '#071a0c', accent: statusColors.spec, label: 'AUDIO' },
    edit_beat: { bg: '#1a1500', accent: CINEMATIC_AMBER, label: 'EDIT' },
  },
  connectionTypeStyles: {
    sequence: { stroke: CINEMATIC_CONNECTION_COLORS.sequence, strokeWidth: 1.5 },
    match_cut: { stroke: CINEMATIC_CONNECTION_COLORS.match_cut, dash: [8, 4], strokeWidth: 2 },
    cutaway: { stroke: CINEMATIC_CONNECTION_COLORS.cutaway, dash: [6, 3], strokeWidth: 1.5 },
    reaction: { stroke: CINEMATIC_CONNECTION_COLORS.reaction, dash: [6, 3], strokeWidth: 2 },
    transition: { stroke: CINEMATIC_CONNECTION_COLORS.transition, dash: [6, 3], strokeWidth: 1.5 },
    continuity: { stroke: CINEMATIC_CONNECTION_COLORS.continuity, dash: [4, 4], strokeWidth: 1.5 },
    parallel_action: { stroke: CINEMATIC_CONNECTION_COLORS.parallel_action, dash: [8, 4], strokeWidth: 2 },
    fallback: { stroke: CINEMATIC_CONNECTION_COLORS.fallback, dash: [4, 4], strokeWidth: 1.5 },
  } satisfies Record<CinematicConnectionType, CanvasConnectionStyle>,
  defaultFrameStyle: DEFAULT_FRAME_STYLE,
  defaultConnectionStyle: DEFAULT_CONNECTION_STYLE,
};

export const CINEMATIC_LEGEND: ReadonlyArray<{
  type: CinematicConnectionType;
  color: string;
  label: string;
  dashed: boolean;
  weight: number;
}> = [
  { type: 'sequence', color: CINEMATIC_CONNECTION_COLORS.sequence, label: 'Sequence', dashed: false, weight: 1.5 },
  { type: 'match_cut', color: CINEMATIC_CONNECTION_COLORS.match_cut, label: 'Match Cut', dashed: true, weight: 2 },
  { type: 'reaction', color: CINEMATIC_CONNECTION_COLORS.reaction, label: 'Reaction', dashed: true, weight: 2 },
  {
    type: 'parallel_action',
    color: CINEMATIC_CONNECTION_COLORS.parallel_action,
    label: DOMAIN_CONNECTION_TYPE_LABELS.parallel_action,
    dashed: true,
    weight: 2,
  },
  { type: 'continuity', color: CINEMATIC_CONNECTION_COLORS.continuity, label: 'Continuity', dashed: true, weight: 1.5 },
];

export const CINEMATIC_STATUS_HEADER_COLORS: Record<CinematicBeatStatusLevel, string> = {
  ready: cinematicColors.ready,
  partial: cinematicColors.partial,
  draft: cinematicColors.draft,
  blocked: cinematicColors.blocked,
};

export const CINEMATIC_BADGE_LEGEND: ReadonlyArray<{ text: string; color: string }> = [
  { text: 'CAM', color: cinematicColors.camera },
  { text: 'VFX', color: cinematicColors.vfx },
  { text: 'SFX', color: cinematicColors.sfx },
  { text: 'SPEC', color: cinematicColors.ready },
];
