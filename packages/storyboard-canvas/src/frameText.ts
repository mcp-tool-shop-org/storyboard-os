// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / frameText.ts ─────────────────────────────────────────
//
// Shared display-text seawall for FrameCard (Konva) and AccessibleFrameList
// (DOM). Title/badge/type must agree across the two surfaces so a poisoned
// title cannot paint a blank card while the list announces "Untitled frame".
//
// ─────────────────────────────────────────────────────────────────────────────

import type { CanvasBadge, CanvasConnection, CanvasFrame } from './types';
import { DEFAULT_FRAME_STYLE } from './defaults';
import { humanizeType } from './humanizeType';

export const UNTITLED_FRAME = 'Untitled frame';

/** Coerce a frame title for display; blank/non-string → "Untitled frame". */
export function frameDisplayTitle(title: unknown): string {
  return typeof title === 'string' && title.trim() ? title : UNTITLED_FRAME;
}

/** Coerce a frame summary for Konva Text; non-string → empty (never throw). */
export function frameDisplaySummary(summary: unknown): string {
  return typeof summary === 'string' ? summary : '';
}

/**
 * C2 card beat: one implementable line. Inspector holds the rest of the spec.
 * First line, then first sentence. Non-strings coerce to empty (never throw).
 */
export function cardBeatLine(summary: unknown): string {
  const raw = frameDisplaySummary(summary);
  if (!raw) return '';
  const firstLine = raw.split(/\r?\n/, 1)[0] ?? '';
  const trimmed = firstLine.trim();
  if (!trimmed) return '';
  const sentence = trimmed.match(/^.*?[.!?](?:\s|$)/);
  return sentence ? sentence[0].trim() : trimmed;
}

/** C2 visual chip character budget on Konva cards (F-CI-209). */
export const MAX_BADGE_TEXT_LENGTH = 12;

/** Clamp on-card badge label to <=12 chars with '…' so chips stay glanceable (C2). */
export function clampBadgeText(text: unknown, maxLen = MAX_BADGE_TEXT_LENGTH): string {
  if (typeof text !== 'string') return '';
  const trimmed = text.trim();
  if (trimmed.length === 0) return '';
  const limit = Number.isFinite(maxLen) && maxLen >= 2 ? Math.floor(maxLen) : MAX_BADGE_TEXT_LENGTH;
  if (trimmed.length <= limit) return trimmed;
  return `${trimmed.slice(0, limit - 1)}…`;
}

/** Badges whose `text` is a non-empty string — skip the rest (F-13e44dcf). */
export function badgesWithText(
  badges: readonly CanvasBadge[] | undefined,
): CanvasBadge[] {
  if (!Array.isArray(badges) || badges.length === 0) return [];
  return badges.filter(
    b =>
      b != null &&
      typeof b === 'object' &&
      typeof b.text === 'string' &&
      b.text.length > 0,
  );
}

/**
 * Merge optional style `defaultBadges` with frame-level `badges` (F-CI-209).
 * When both specify a matching `id`, the frame-level badge replaces the default.
 */
export function resolveFrameBadges(
  frameBadges: readonly CanvasBadge[] | undefined,
  defaultBadges?: readonly CanvasBadge[],
): CanvasBadge[] {
  const validDefaults = badgesWithText(defaultBadges);
  const validFrame = badgesWithText(frameBadges);
  if (validDefaults.length === 0) return validFrame;
  if (validFrame.length === 0) return validDefaults;

  const frameIds = new Set(
    validFrame.map(b => b.id).filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
  const keptDefaults = validDefaults.filter(b => !b.id || !frameIds.has(b.id));
  return [...keptDefaults, ...validFrame];
}

/**
 * Resolve a frame-type key to the same label FrameCard paints on the type bar:
 * `typeLabelFor(type)` (typically config.frameTypeStyles[type].label) falling
 * back to DEFAULT_FRAME_STYLE.label ("FRAME"). Never humanize the raw key.
 */
export function frameTypeLabel(
  type: string,
  typeLabelFor?: (type: string) => string,
): string {
  const safeType = typeof type === 'string' ? type : '';
  const resolved = typeLabelFor?.(safeType);
  if (typeof resolved === 'string' && resolved.trim()) return resolved.trim();
  return DEFAULT_FRAME_STYLE.label;
}

/** Accessible name: title — type-bar label — badge texts. */
export function accessibleFrameName(
  frame: Pick<CanvasFrame, 'title' | 'type' | 'badges'>,
  typeLabelFor?: (type: string) => string,
): string {
  if (!frame || typeof frame !== 'object') {
    return `${UNTITLED_FRAME} — ${DEFAULT_FRAME_STYLE.label}`;
  }
  const parts: string[] = [frameDisplayTitle(frame.title)];
  const type = frameTypeLabel(frame.type, typeLabelFor);
  if (type) parts.push(type);
  const badgeText = badgesWithText(frame.badges)
    .map(b => (typeof b.ariaLabel === 'string' && b.ariaLabel.trim() ? b.ariaLabel.trim() : b.text))
    .join(', ');
  if (badgeText) parts.push(badgeText);
  return parts.join(' — ');
}

/**
 * Visible header / listbox name: frames-only, connections-only, or combined.
 * AccessibleFrameList mirrors this string on the nav landmark and listbox.
 */
export function headerLabel(frameCount: number, connectionCount: number): string {
  if (connectionCount > 0 && frameCount > 0) {
    return `Board · ${frameCount + connectionCount}`;
  }
  if (connectionCount > 0) return `Connections · ${connectionCount}`;
  return `Frames${frameCount > 0 ? ` · ${frameCount}` : ''}`;
}

/**
 * Visible connection-row label: explicit label, else type-label resolver /
 * humanized type key, else "Connection".
 */
export function connectionVisibleLabel(
  conn: Partial<Pick<CanvasConnection, 'label' | 'type'>>,
  typeLabelFor?: (type: string) => string,
): string {
  if (!conn || typeof conn !== 'object') return 'Connection';
  if (typeof conn.label === 'string' && conn.label.trim()) return conn.label.trim();
  const resolved = typeLabelFor?.(typeof conn.type === 'string' ? conn.type : '');
  if (typeof resolved === 'string' && resolved.trim()) return resolved.trim();
  const humanized = humanizeType(conn.type);
  if (humanized) return humanized;
  return 'Connection';
}

/** Array or pre-indexed Map lookup for resolving connection endpoint titles. */
export type FrameLookup =
  | ReadonlyArray<Pick<CanvasFrame, 'id' | 'title'>>
  | ReadonlyMap<string, Pick<CanvasFrame, 'id' | 'title'>>;

function lookupFrameById(
  frames: FrameLookup,
  id: unknown,
): Pick<CanvasFrame, 'id' | 'title'> | undefined {
  if (typeof id !== 'string') return undefined;
  if (frames instanceof Map || (frames != null && typeof (frames as ReadonlyMap<string, unknown>).get === 'function')) {
    const found = (frames as ReadonlyMap<string, Pick<CanvasFrame, 'id' | 'title'>>).get(id);
    return found != null && typeof found === 'object' ? found : undefined;
  }
  if (Array.isArray(frames)) {
    return frames.find(f => f != null && typeof f === 'object' && f.id === id);
  }
  return undefined;
}

/** Accessible connection name: label — from-title to to-title. */
export function accessibleConnectionName(
  conn: Pick<CanvasConnection, 'fromFrameId' | 'toFrameId'> &
    Partial<Pick<CanvasConnection, 'label' | 'type'>>,
  frames: FrameLookup,
  typeLabelFor?: (type: string) => string,
): string {
  const safeConn =
    conn && typeof conn === 'object' ? conn : ({} as Partial<CanvasConnection>);
  const from = lookupFrameById(frames, safeConn.fromFrameId);
  const to = lookupFrameById(frames, safeConn.toFrameId);
  const fromId = typeof safeConn.fromFrameId === 'string' ? safeConn.fromFrameId : '';
  const toId = typeof safeConn.toFrameId === 'string' ? safeConn.toFrameId : '';
  const fromTitle = from ? frameDisplayTitle(from.title) : fromId;
  const toTitle = to ? frameDisplayTitle(to.title) : toId;
  const route = `${fromTitle} to ${toTitle}`;
  const explicit =
    typeof safeConn.label === 'string' && safeConn.label.trim()
      ? safeConn.label.trim()
      : '';
  if (explicit) return `${explicit} — ${route}`;
  if (typeof safeConn.type === 'string' && safeConn.type.trim()) {
    return `${connectionVisibleLabel(safeConn, typeLabelFor)} — ${route}`;
  }
  return route;
}
