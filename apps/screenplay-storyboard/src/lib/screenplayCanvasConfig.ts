// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard / lib/screenplayCanvasConfig.ts ───────────────────
//
// Single source of truth for Screenplay canvas frame/connection styles and
// footer legends — shared by ScreenplayStoryboardCanvas and colorParity.test.ts.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  DEFAULT_FRAME_STYLE,
  type CanvasConnectionStyle,
  type StoryboardCanvasConfig,
} from '@storyboard-os/canvas';
import { statusColors } from '@storyboard-os/core';
import {
  screenplayColors,
  type ScreenplayConnectionType,
} from '@storyboard-os/screenplay-domain';

export const SCREENPLAY_SLATE_LINE = '#475569';

export const SCREENPLAY_CONNECTION_COLORS: Record<ScreenplayConnectionType, string> = {
  sequence:     SCREENPLAY_SLATE_LINE,
  setup_payoff: screenplayColors.amber,
  flashback:    statusColors.accent,
  parallel:     screenplayColors.teal,
  montage:      statusColors.state,
  callback:     screenplayColors.rose,
  act_turn:     statusColors.blocked,
};

export const SCREENPLAY_CANVAS_CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    cold_open:         { bg: '#1a1500', accent: screenplayColors.amber,  label: 'COLD OPEN' },
    act_break:         { bg: '#1f0808', accent: statusColors.blocked,    label: 'ACT BREAK' },
    sequence:          { bg: '#0c1a2e', accent: statusColors.state,      label: 'SEQUENCE' },
    scene:             { bg: '#0a1929', accent: screenplayColors.teal,   label: 'SCENE' },
    beat:              { bg: '#071a0c', accent: statusColors.spec,       label: 'BEAT' },
    dialogue_exchange: { bg: '#14092e', accent: statusColors.accent,     label: 'DIALOGUE' },
    montage:           { bg: '#1f0e00', accent: statusColors.partial,    label: 'MONTAGE' },
    set_piece:         { bg: '#1f0915', accent: screenplayColors.rose,   label: 'SET PIECE' },
  },
  connectionTypeStyles: {
    sequence:     { stroke: SCREENPLAY_CONNECTION_COLORS.sequence,     strokeWidth: 1.5 },
    setup_payoff: { stroke: SCREENPLAY_CONNECTION_COLORS.setup_payoff, dash: [8, 4], strokeWidth: 2.5 },
    flashback:    { stroke: SCREENPLAY_CONNECTION_COLORS.flashback,    dash: [5, 4], strokeWidth: 2 },
    parallel:     { stroke: SCREENPLAY_CONNECTION_COLORS.parallel,     dash: [6, 3], strokeWidth: 2 },
    montage:      { stroke: SCREENPLAY_CONNECTION_COLORS.montage,      dash: [3, 3], strokeWidth: 2 },
    callback:     { stroke: SCREENPLAY_CONNECTION_COLORS.callback,     dash: [8, 3], strokeWidth: 2 },
    act_turn:     { stroke: SCREENPLAY_CONNECTION_COLORS.act_turn,     strokeWidth: 2.5 },
  } satisfies Record<ScreenplayConnectionType, CanvasConnectionStyle>,
  defaultFrameStyle: DEFAULT_FRAME_STYLE,
  defaultConnectionStyle: { stroke: SCREENPLAY_SLATE_LINE, strokeWidth: 1.5 },
};

export const SCREENPLAY_LEGEND: ReadonlyArray<{
  type: ScreenplayConnectionType;
  color: string;
  dashed: boolean;
  weight: number;
}> = [
  { type: 'sequence',     color: SCREENPLAY_CONNECTION_COLORS.sequence,     dashed: false, weight: 1.5 },
  { type: 'setup_payoff', color: SCREENPLAY_CONNECTION_COLORS.setup_payoff, dashed: true,  weight: 2.5 },
  { type: 'act_turn',     color: SCREENPLAY_CONNECTION_COLORS.act_turn,     dashed: false, weight: 2.5 },
  { type: 'callback',     color: SCREENPLAY_CONNECTION_COLORS.callback,     dashed: true,  weight: 2 },
  { type: 'parallel',     color: SCREENPLAY_CONNECTION_COLORS.parallel,     dashed: true,  weight: 2 },
  { type: 'flashback',    color: SCREENPLAY_CONNECTION_COLORS.flashback,    dashed: true,  weight: 2 },
  { type: 'montage',      color: SCREENPLAY_CONNECTION_COLORS.montage,      dashed: true,  weight: 2 },
];

export const SCREENPLAY_BADGE_LEGEND: ReadonlyArray<{ text: string; color: string }> = [
  { text: 'SPEC',    color: screenplayColors.ready },
  { text: 'PARTIAL', color: screenplayColors.partial },
  { text: 'BLOCKED', color: screenplayColors.blocked },
  { text: 'ACT',     color: screenplayColors.state },
  { text: '1/8p',    color: screenplayColors.amber },
];
