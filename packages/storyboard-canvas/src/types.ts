// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / types.ts ────────────────────────────────────────────
//
// Generic canvas types. No domain vocabulary.
// Domains provide CanvasFrameStyle and CanvasConnectionStyle via config.
//
// ─────────────────────────────────────────────────────────────────────────────

// ─── Style contracts ──────────────────────────────────────────────────────────

/** Open-union semantic category for frame card badges (F-CI-209). */
export type KnownCanvasBadgeCategory = 'status' | 'signal' | 'state' | 'gate' | 'custom';
export type CanvasBadgeCategory = KnownCanvasBadgeCategory | (string & {});

/** Visual presentation style for a frame card badge chip (F-CI-209). */
export type CanvasBadgeVariant = 'outline' | 'solid' | 'subtle';

/** Visual style for a frame card in a specific frame type slot. */
export interface CanvasFrameStyle {
  /** Card background color. */
  bg: string;
  /** Accent color — used for the type-bar fill and card border. */
  accent: string;
  /** Short uppercase label displayed in the type bar (e.g. "SCENE"). */
  label: string;
  /** Optional override text color for badges painted on cards of this type (F-CI-209). */
  badgeTextColor?: string;
  /** Optional Konva dash pattern for the card outline border (F-CI-209). */
  borderDash?: readonly number[];
  /** Optional default badges applied to frames of this type before frame-level badges (F-CI-209). */
  defaultBadges?: readonly CanvasBadge[];
}

/** Visual style for a specific connection type. */
export interface CanvasConnectionStyle {
  stroke: string;
  dash?: number[];
  /** Override the default stroke width (1.5). Use higher values for game-state branches. */
  strokeWidth?: number;
}

// ─── Badge ────────────────────────────────────────────────────────────────────

/**
 * A small labeled chip rendered on a frame card.
 * Domains generate these from their own signals; the canvas renders them.
 */
export interface CanvasBadge {
  /** Short uppercase label, e.g. "STATE", "SPEC". Clamped to <=12 chars on Konva cards (C2). */
  text: string;
  /** Hex color for the badge border and label text. */
  color: string;
  /** Optional explicit badge fill background color (F-CI-209). */
  bg?: string;
  /** Optional visual chip variant. Default: 'subtle' (F-CI-209). */
  variant?: CanvasBadgeVariant;
  /** Optional open-union semantic category for styling or filtering (F-CI-209). */
  category?: CanvasBadgeCategory;
  /** Optional stable badge identifier used for deduplicating default vs frame badges (F-CI-209). */
  id?: string;
  /** Optional full screen-reader label announced by AccessibleFrameList (defaults to text). */
  ariaLabel?: string;
}

// ─── Domain config ────────────────────────────────────────────────────────────

/** Config object the app/domain passes to the canvas components. */
export interface StoryboardCanvasConfig {
  /**
   * Per-frame-type styles. Keys are the domain's frame type strings.
   * Any type not present falls back to `defaultFrameStyle`.
   */
  frameTypeStyles: Record<string, CanvasFrameStyle>;

  /**
   * Per-connection-type styles. Keys are connection type strings.
   * Any type not present falls back to `defaultConnectionStyle`.
   */
  connectionTypeStyles?: Record<string, CanvasConnectionStyle>;

  /** Fallback style when a frame type has no configured entry. */
  defaultFrameStyle?: CanvasFrameStyle;

  /** Fallback style when a connection type has no configured entry. */
  defaultConnectionStyle?: CanvasConnectionStyle;

  /** Optional reusable badge preset map keyed by domain-defined preset id (F-CI-209). */
  badgePresets?: Record<string, Omit<CanvasBadge, 'id'>>;
}

// ─── Minimal frame / connection shapes ───────────────────────────────────────
// The canvas only needs the fields it actually renders.
// Domains extend these with their own richer types.

export interface CanvasFrame {
  id: string;
  type: string;
  title: string;
  summary: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  /**
   * Optional parent for one nest level. StoryboardCanvas hides children of
   * ids in `collapsedIds`; this is topology, not a collapsed flag.
   */
  parentFrameId?: string;
  /**
   * Optional badge chips rendered at the bottom of the card.
   * Domains provide these; the canvas renders them without needing to know
   * what they mean.
   */
  badges?: CanvasBadge[];
}

export interface CanvasConnection {
  id: string;
  fromFrameId: string;
  toFrameId: string;
  type: string;
  label?: string;
}

// ─── Position tracking ────────────────────────────────────────────────────────

export type PositionMap = Record<string, { x: number; y: number }>;
