// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / lib/marketingCanvasConfig.ts ─────────────────────
//
// Single source of truth for Marketing canvas styles, connection colors, and
// footer legends — shared by MarketingStoryboardCanvas and colorParity.test.ts.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
  DEFAULT_FRAME_STYLE,
  type CanvasConnectionStyle,
  type StoryboardCanvasConfig,
} from '@storyboard-os/canvas';
import { statusColors } from '@storyboard-os/core';
import {
  FRAME_TYPE_LABELS,
  marketingColors,
  type MarketingConnectionType,
} from '@storyboard-os/marketing-domain';

export const MARKETING_SLATE_LINE = '#475569';
export const MARKETING_SLATE_LINE_DIM = '#334155';

export const MARKETING_CONNECTION_COLORS: Record<MarketingConnectionType, string> = {
  sequence: MARKETING_SLATE_LINE,
  dependency: statusColors.blocked,
  approval: marketingColors.gate,
  optional: MARKETING_SLATE_LINE_DIM,
  choice: statusColors.accent,
  consequence: statusColors.blocked,
};

export const MARKETING_CANVAS_CONFIG: StoryboardCanvasConfig = {
  frameTypeStyles: {
    audience: { bg: '#0c1a2e', accent: statusColors.state, label: 'AUDIENCE' },
    message: { bg: '#14092e', accent: statusColors.accent, label: 'MESSAGE' },
    touchpoint: { bg: '#071a0c', accent: statusColors.spec, label: 'TOUCHPOINT' },
    asset: { bg: '#1f0e00', accent: statusColors.partial, label: 'ASSET' },
    approval: { bg: '#1f0808', accent: statusColors.blocked, label: 'APPROVAL' },
    launch_event: {
      bg: '#1a1500',
      accent: marketingColors.critical,
      label: FRAME_TYPE_LABELS.launch_event.toUpperCase(),
    },
    conversion: { bg: '#0e1a1a', accent: '#06B6D4', label: 'CONVERSION' },
    follow_up: { bg: '#0e0e1a', accent: '#6366F1', label: 'FOLLOW-UP' },
    measurement: { bg: '#1a0e1a', accent: '#EC4899', label: 'MEASUREMENT' },
  },
  connectionTypeStyles: {
    sequence: { stroke: MARKETING_CONNECTION_COLORS.sequence, strokeWidth: 1.5 },
    dependency: { stroke: MARKETING_CONNECTION_COLORS.dependency, dash: [8, 4], strokeWidth: 2 },
    approval: { stroke: MARKETING_CONNECTION_COLORS.approval, dash: [6, 3], strokeWidth: 2 },
    optional: { stroke: MARKETING_CONNECTION_COLORS.optional, dash: [4, 4], strokeWidth: 1.5 },
    choice: { stroke: MARKETING_CONNECTION_COLORS.choice, dash: [8, 4], strokeWidth: 2.5 },
    consequence: { stroke: MARKETING_CONNECTION_COLORS.consequence, strokeWidth: 2.5 },
  } satisfies Record<MarketingConnectionType, CanvasConnectionStyle>,
  defaultFrameStyle: DEFAULT_FRAME_STYLE,
  defaultConnectionStyle: { stroke: MARKETING_SLATE_LINE, strokeWidth: 1.5 },
};

export const MARKETING_LEGEND: ReadonlyArray<{
  type: MarketingConnectionType;
  color: string;
  dashed: boolean;
  weight: number;
}> = [
  { type: 'sequence', color: MARKETING_CONNECTION_COLORS.sequence, dashed: false, weight: 1.5 },
  { type: 'dependency', color: MARKETING_CONNECTION_COLORS.dependency, dashed: true, weight: 2 },
  { type: 'approval', color: MARKETING_CONNECTION_COLORS.approval, dashed: true, weight: 2 },
  { type: 'optional', color: MARKETING_CONNECTION_COLORS.optional, dashed: true, weight: 1.5 },
  { type: 'choice', color: MARKETING_CONNECTION_COLORS.choice, dashed: true, weight: 2.5 },
  { type: 'consequence', color: MARKETING_CONNECTION_COLORS.consequence, dashed: false, weight: 2.5 },
];

export const MARKETING_BADGE_LEGEND: ReadonlyArray<{ text: string; color: string }> = [
  { text: 'STATE', color: marketingColors.state },
  { text: 'GATE', color: marketingColors.gate },
  { text: 'CRITICAL', color: marketingColors.critical },
  { text: 'SPEC', color: marketingColors.ready },
];
