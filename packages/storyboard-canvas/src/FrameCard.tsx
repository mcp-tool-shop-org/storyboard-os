// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / FrameCard.tsx ───────────────────────────────────────
//
// Konva Group that renders one storyboard frame as a card.
// Visual style is passed in via `style` — the parent resolves it from config.
// Domain badge chips (CanvasBadge[]) are rendered at the bottom of the card
// if present — the canvas renders them without knowing what they mean.
//
// ─────────────────────────────────────────────────────────────────────────────

import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Group, Rect, Text } from 'react-konva';
import Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { CanvasFrame, CanvasFrameStyle, CanvasBadge } from './types';
import { DEFAULT_FRAME_STYLE, TYPE_BAR_HEIGHT } from './defaults';
import { ensureFiniteSize } from './positions';
import {
  cardBeatLine,
  clampBadgeText,
  frameDisplayTitle,
  resolveFrameBadges,
} from './frameText';
import { typeBarLabelFill } from './typeBarFill';

const PADDING = 10;
const TITLE_Y = TYPE_BAR_HEIGHT + 8;
const SUMMARY_Y = TYPE_BAR_HEIGHT + 28;
const TITLE_MAX_HEIGHT = SUMMARY_Y - TITLE_Y; // one line; Konva ellipsis needs height
const SUMMARY_MAX_HEIGHT = TITLE_MAX_HEIGHT; // C2: one-line beat, mirror title cap

// Badge row constants
const BADGE_HEIGHT = 16;
const BADGE_PADDING_X = 5;
const BADGE_GAP = 4;
const BADGE_ROW_GAP = 3;
const BADGE_BOTTOM_MARGIN = 6;
const BADGE_FONT_SIZE = 11; // typeScale.xs — floor, not a contrast substitute
const BADGE_LETTER_SPACING = 0.6;
// VP-010: cap the badge area at two rows. Beyond that, remaining badges are
// dropped and a "+N" overflow chip communicates the count (never overrun).
const BADGE_MAX_ROWS = 2;

// VP-010: single reusable off-screen Konva.Text for measuring badge label
// widths with the ACTUAL font metrics, instead of a `text.length * 6.5` guess
// that overruns proportional fonts. Lazily created (Konva touches a canvas
// context, so we defer construction to first use — safe in the browser where
// these cards actually render; guarded for any non-DOM environment).
let badgeMeasureNode: Konva.Text | null = null;

function measureBadgeTextWidth(text: string): number {
  try {
    if (!badgeMeasureNode) {
      badgeMeasureNode = new Konva.Text({
        fontSize: BADGE_FONT_SIZE,
        fontStyle: 'bold',
        letterSpacing: BADGE_LETTER_SPACING,
      });
    }
    return badgeMeasureNode.measureSize(text).width;
  } catch {
    // Defensive fallback (no canvas context available): the old heuristic.
    // Guard typeof — a non-string here used to throw on `.length`.
    return (typeof text === 'string' ? text.length : 0) * 6.5;
  }
}

/** Full chip width (measured text + horizontal padding), rounded up. */
function badgeWidth(text: string): number {
  return Math.ceil(measureBadgeTextWidth(text)) + BADGE_PADDING_X * 2;
}

interface Props {
  frame: CanvasFrame;
  position: { x: number; y: number };
  style?: CanvasFrameStyle;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
  /** Direct children not hidden by filter. +N chip when collapsed. */
  fanCount?: number;
  collapsed?: boolean;
  onToggleCollapse?: (id: string) => void;
  /** Whether the frame can be dragged on the canvas. Default: true. */
  draggable?: boolean;
}

// A badge positioned within the card's badge area.
interface PlacedBadge {
  badge: CanvasBadge;
  x: number;
  y: number;
  width: number;
  /** True when the label was clamped to the card width and needs ellipsis. */
  clamped: boolean;
}

interface BadgeLayout {
  placed: PlacedBadge[];
  /** Number of rows actually used (0..BADGE_MAX_ROWS). */
  rows: number;
  /** Total height the badge area occupies (0 when no badges). */
  areaHeight: number;
}

/**
 * VP-010: pack badges into up to BADGE_MAX_ROWS rows within `innerWidth`,
 * wrapping when the next chip would overflow the card's right edge. A chip too
 * wide for even a fresh empty row is clamped to `innerWidth` (its label gets
 * ellipsis). Badges that don't fit within the row cap are summarized by a
 * trailing "+N" overflow chip so the row never overruns the card.
 */
function layoutBadges(badges: CanvasBadge[], innerWidth: number): BadgeLayout {
  if (badges.length === 0) {
    return { placed: [], rows: 0, areaHeight: 0 };
  }

  const maxWidth = Math.max(0, innerWidth);
  const placed: PlacedBadge[] = [];
  let row = 0;
  let cursorX = 0;

  for (let i = 0; i < badges.length; i++) {
    const badge = badges[i];
    const displayText = clampBadgeText(badge.text) || badge.text;
    let w = badgeWidth(displayText);
    let clamped = displayText !== badge.text;

    // A single chip wider than the card: clamp its box to the card width and
    // let the Konva Text ellipsis truncate the label.
    if (w > maxWidth) {
      w = maxWidth;
      clamped = true;
    }

    const fitsOnCurrentRow = cursorX === 0 || cursorX + w <= maxWidth;
    if (!fitsOnCurrentRow) {
      // Wrap to the next row.
      row += 1;
      cursorX = 0;
      if (row >= BADGE_MAX_ROWS) {
        // Out of rows — replace the rest with a "+N" overflow chip if it fits.
        row = BADGE_MAX_ROWS - 1;
        const remaining = badges.length - i;
        appendOverflowChip(placed, remaining, maxWidth, row);
        break;
      }
    }

    placed.push({
      badge,
      x: cursorX,
      y: row * (BADGE_HEIGHT + BADGE_ROW_GAP),
      width: w,
      clamped,
    });
    cursorX += w + BADGE_GAP;
  }

  const rows = placed.length > 0
    ? Math.max(...placed.map(p => Math.round(p.y / (BADGE_HEIGHT + BADGE_ROW_GAP)))) + 1
    : 0;
  const areaHeight = rows > 0
    ? rows * BADGE_HEIGHT + (rows - 1) * BADGE_ROW_GAP
    : 0;

  return { placed, rows, areaHeight };
}

/**
 * Append a "+N" overflow indicator to the last row, right-aligned so it never
 * pushes past the card edge. If even the last placed chip + "+N" won't fit, the
 * "+N" replaces the trailing chip.
 */
function appendOverflowChip(
  placed: PlacedBadge[],
  hiddenCount: number,
  maxWidth: number,
  row: number,
): void {
  const label = `+${hiddenCount}`;
  const w = Math.min(badgeWidth(label), maxWidth);
  const y = row * (BADGE_HEIGHT + BADGE_ROW_GAP);

  // Right-align the overflow chip within the row.
  const x = Math.max(0, maxWidth - w);

  // Drop any already-placed chips on this row that would collide with it.
  for (let j = placed.length - 1; j >= 0; j--) {
    const p = placed[j];
    if (p.y === y && p.x + p.width > x) {
      placed.splice(j, 1);
    } else if (p.y === y) {
      break;
    }
  }

  placed.push({
    badge: { text: label, color: '#94a3b8' },
    x,
    y,
    width: w,
    clamped: false,
  });
}

function FrameCard({
  frame,
  position,
  style = DEFAULT_FRAME_STYLE,
  isSelected,
  onSelect,
  onDragEnd,
  fanCount = 0,
  collapsed = false,
  onToggleCollapse,
  draggable = true,
}: Props) {
  const { width, height } = ensureFiniteSize(frame.size, frame.id);
  const title = frameDisplayTitle(frame.title);
  const summary = cardBeatLine(frame.summary);
  const badges = useMemo(
    () => resolveFrameBadges(frame.badges, style.defaultBadges),
    [frame.badges, style.defaultBadges],
  );
  const innerWidth = width - PADDING * 2;

  // F-CI-205: keep the imperative Konva.Group synchronized with the authoritative
  // `position` prop after drag completion or parent reset, without mutating
  // react-konva's process-global strict mode flag.
  const groupRef = useRef<Konva.Group>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (isDraggingRef.current) return;
    const node = groupRef.current;
    if (!node) return;
    if (node.x() !== position.x || node.y() !== position.y) {
      node.position({ x: position.x, y: position.y });
      node.getLayer()?.batchDraw();
    }
  }, [position.x, position.y]);

  // VP-010: lay badges out (measured widths, wrap, clamp) instead of a naive
  // left-to-right stack that overruns a 4-badge cinematic row. Memoized so
  // selection-only updates skip repeated Konva.Text.measureSize calls.
  const layout = useMemo(
    () => layoutBadges(badges, innerWidth),
    [badges, innerWidth],
  );
  const hasBadges = layout.placed.length > 0;

  // Reserve space at the bottom for the (possibly multi-row) badge area.
  // F-CV-004 (preserved): clamp to 0 — a short card would otherwise pass a
  // negative height to the Konva Text node.
  const badgeAreaHeight = hasBadges ? layout.areaHeight + BADGE_BOTTOM_MARGIN : 0;
  const titleMaxHeight = TITLE_MAX_HEIGHT;
  // One-line cap (C2). Still clamp so a short card cannot overlap the badge row.
  const summaryMaxHeight = Math.min(
    SUMMARY_MAX_HEIGHT,
    Math.max(0, height - SUMMARY_Y - badgeAreaHeight - 8),
  );

  // Top y of the whole badge block (bottom-anchored inside the card).
  const badgeBlockY = height - layout.areaHeight - BADGE_BOTTOM_MARGIN;

  const handleDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const handleDragEnd = useCallback(
    (e: KonvaEventObject<DragEvent>) => {
      isDraggingRef.current = false;
      onDragEnd(frame.id, e.target.x(), e.target.y());
    },
    [onDragEnd, frame.id],
  );

  const handleClick = useCallback(() => {
    onSelect(frame.id);
  }, [onSelect, frame.id]);

  const showFanChip = fanCount > 0 && (collapsed || !!onToggleCollapse);
  const fanLabel = collapsed ? `+${fanCount}` : '−';
  const fanChipW = showFanChip
    ? Math.min(badgeWidth(fanLabel), Math.max(0, width - PADDING * 2))
    : 0;

  const handleFanToggle = useCallback(
    (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
      e.cancelBubble = true;
      onToggleCollapse?.(frame.id);
    },
    [onToggleCollapse, frame.id],
  );

  return (
    <Group
      ref={groupRef}
      x={position.x}
      y={position.y}
      draggable={draggable}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={handleClick}
      onTap={handleClick}
    >
      {/* Drop shadow */}
      <Rect
        x={4} y={4}
        width={width} height={height}
        cornerRadius={8}
        fill="rgba(0,0,0,0.5)"
      />

      {/* Card body */}
      <Rect
        width={width} height={height}
        cornerRadius={8}
        fill={style.bg}
        stroke={isSelected ? '#f8fafc' : style.accent}
        strokeWidth={isSelected ? 2.5 : 1.5}
        dash={style.borderDash ? [...style.borderDash] : undefined}
      />

      {/* Type color bar */}
      <Rect
        width={width} height={TYPE_BAR_HEIGHT}
        cornerRadius={[8, 8, 0, 0]}
        fill={style.accent}
        opacity={0.85}
      />

      {/* Type label — fill from composited accent luminance, not unconditional white */}
      <Text
        x={PADDING} y={7}
        width={Math.max(0, width - PADDING * 2 - (showFanChip ? fanChipW + 4 : 0))}
        text={style.label}
        fontSize={10}
        fontStyle="bold"
        fill={typeBarLabelFill(style.accent, style.bg)}
        letterSpacing={1.2}
      />

      {/* Collapsed-fan +N chip — same badge overflow chrome, not a new widget */}
      {showFanChip && (
        <Group
          x={width - PADDING - fanChipW}
          y={Math.floor((TYPE_BAR_HEIGHT - BADGE_HEIGHT) / 2)}
          onClick={onToggleCollapse ? handleFanToggle : undefined}
          onTap={onToggleCollapse ? handleFanToggle : undefined}
        >
          <Rect
            width={fanChipW} height={BADGE_HEIGHT}
            cornerRadius={3}
            fill="#94a3b8"
            opacity={0.12}
          />
          <Rect
            width={fanChipW} height={BADGE_HEIGHT}
            cornerRadius={3}
            stroke="#94a3b8"
            strokeWidth={1}
            opacity={0.55}
          />
          <Text
            x={BADGE_PADDING_X}
            y={Math.floor((BADGE_HEIGHT - BADGE_FONT_SIZE) / 2) - 1}
            text={fanLabel}
            fontSize={BADGE_FONT_SIZE}
            fontStyle="bold"
            fill="#94a3b8"
            letterSpacing={BADGE_LETTER_SPACING}
          />
        </Group>
      )}

      {/* Frame title — height caps wrap so Konva ellipsis runs (no overlap with summary) */}
      <Text
        x={PADDING} y={TITLE_Y}
        width={width - PADDING * 2}
        height={titleMaxHeight}
        text={title}
        fontSize={13}
        fontStyle="bold"
        fill="#f1f5f9"
        wrap="word"
        lineHeight={1.3}
        ellipsis
      />

      {/* Summary — C2 one-line beat; leftover card body is not a spec dump */}
      <Text
        x={PADDING} y={SUMMARY_Y}
        width={width - PADDING * 2}
        height={summaryMaxHeight}
        text={summary}
        fontSize={11}
        fill="#94a3b8"
        wrap="word"
        lineHeight={1.4}
        ellipsis
      />

      {/* Badge area — domain-provided chips, measured + wrapped, bottom-anchored */}
      {hasBadges && (
        <Group x={PADDING} y={badgeBlockY}>
          {layout.placed.map((p, i) => {
            const displayText = clampBadgeText(p.badge.text) || p.badge.text;
            const variant = p.badge.variant ?? 'subtle';
            const fillColor = p.badge.bg ?? p.badge.color;
            const fillOpacity =
              variant === 'solid' ? 0.92 : variant === 'outline' ? 0 : p.badge.bg ? 0.85 : 0.12;
            const textColor =
              variant === 'solid'
                ? typeBarLabelFill(fillColor, style.bg)
                : (style.badgeTextColor ?? p.badge.color);
            return (
              <Group key={`${p.badge.id ?? p.badge.text}-${i}`} x={p.x} y={p.y}>
                {/* Badge fill */}
                {fillOpacity > 0 && (
                  <Rect
                    width={p.width} height={BADGE_HEIGHT}
                    cornerRadius={3}
                    fill={fillColor}
                    opacity={fillOpacity}
                  />
                )}
                {/* Badge border */}
                <Rect
                  width={p.width} height={BADGE_HEIGHT}
                  cornerRadius={3}
                  stroke={p.badge.color}
                  strokeWidth={1}
                  opacity={variant === 'outline' ? 0.85 : 0.55}
                />
                {/* Badge label — C2 clamped <=12 chars, ellipsis when card-width-constrained */}
                <Text
                  x={BADGE_PADDING_X}
                  y={Math.floor((BADGE_HEIGHT - BADGE_FONT_SIZE) / 2) - 1}
                  width={p.clamped ? Math.max(0, p.width - BADGE_PADDING_X * 2) : undefined}
                  text={displayText}
                  fontSize={BADGE_FONT_SIZE}
                  fontStyle="bold"
                  fill={textColor}
                  letterSpacing={BADGE_LETTER_SPACING}
                  wrap="none"
                  ellipsis={p.clamped}
                />
              </Group>
            );
          })}
        </Group>
      )}
    </Group>
  );
}

export default memo(FrameCard);
