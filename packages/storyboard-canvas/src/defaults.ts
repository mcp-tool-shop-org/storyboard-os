// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / defaults.ts ─────────────────────────────────────────
//
// VP-011: single source of truth for the neutral fallback styles.
//
// Before this file, three string-identical copies existed:
//   - DEFAULT_STYLE        (FrameCard.tsx)
//   - DEFAULT_FRAME_STYLE  (StoryboardCanvas.tsx)
//   - DEFAULT_CONN_STYLE   (ConnectionLayer.tsx)
// …plus a fourth copy inside each app's canvas config (`defaultFrameStyle` /
// `defaultConnectionStyle`). The app copies can't be edited from this package,
// but every internal consumer now imports THESE constants, and both are
// re-exported from the package index so app authors can drop their hand-written
// literals and reference the canonical values instead.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { CanvasFrameStyle, CanvasConnectionStyle } from './types';

/**
 * Type-bar height in CSS pixels (FrameCard). Paired with typeScale.xs (11px)
 * to derive MIN_READABLE_SCALE = 11/26.
 */
export const TYPE_BAR_HEIGHT = 26;

/** typeScale.xs floor in CSS pixels — smallest painted UI type. */
export const READABLE_TYPE_PX = 11;

/**
 * Neutral fallback style for a frame whose type has no configured entry.
 * Used internally by StoryboardCanvas (config.defaultFrameStyle fallback) and
 * FrameCard (prop default). Exported so app configs can reuse it verbatim.
 */
export const DEFAULT_FRAME_STYLE: CanvasFrameStyle = {
  bg: '#0e1018',
  // textColors.secondary — 1.4.11 ≥3:1 on bgPage / card (replaces #475569 ~2.5:1)
  accent: '#94a3b8',
  label: 'FRAME',
};

/**
 * Neutral fallback style for a connection whose type has no configured entry.
 * Used internally by ConnectionLayer. Exported so app configs can reuse it.
 */
export const DEFAULT_CONNECTION_STYLE: CanvasConnectionStyle = {
  // textColors.secondary — 1.4.11 floor; #475569 was ~2.5:1 on navy (and ~1.9:1 at 0.75 opacity)
  stroke: '#94a3b8',
};
