// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-canvas / positions.ts ─────────────────────────────────────────
//
// Pure helpers for reconciling internal drag PositionMap with frames[].position
// from props. Kept free of React so unit tests can lock the semantics without
// mounting Konva.
//
// ─────────────────────────────────────────────────────────────────────────────

import type { CanvasFrame, PositionMap } from './types';

export type PropPositionMap = PositionMap;

export interface ReconcilePositionsResult {
  positions: PositionMap;
  /** Last-seen `frames[].position` values, used to detect parent-driven updates. */
  propBaselines: PropPositionMap;
  changed: boolean;
}

const ORIGIN = { x: 0, y: 0 };

/** Substitute card size when width/height are non-finite (NaN/±Infinity). */
export const DEFAULT_FRAME_SIZE = { width: 200, height: 120 };

/** Once-per-id breadcrumb for non-finite position fallbacks (mirrors F-CI-208). */
const warnedNonFiniteIds = new Set<string>();

/** Once-per-id breadcrumb for non-finite size fallbacks. */
const warnedNonFiniteSizeIds = new Set<string>();

/**
 * Return a finite canvas position. Non-finite x/y (NaN/±Infinity) fall back to
 * `{x:0,y:0}` so FrameCard never mounts at poisoned coordinates.
 */
export function ensureFinitePosition(
  pos: { x: number; y: number } | null | undefined,
  frameId?: string,
): { x: number; y: number } {
  if (
    pos != null &&
    Number.isFinite(pos.x) &&
    Number.isFinite(pos.y)
  ) {
    return { x: pos.x, y: pos.y };
  }
  if (frameId !== undefined && !warnedNonFiniteIds.has(frameId)) {
    warnedNonFiniteIds.add(frameId);
    console.warn(
      `[storyboard-canvas] Non-finite position for frame ${frameId}; falling back to {x:0,y:0}.`,
    );
  }
  return { ...ORIGIN };
}

/**
 * Return a finite card size. Non-finite width/height fall back to
 * DEFAULT_FRAME_SIZE so FrameCard never creates poisoned Konva geometry.
 */
export function ensureFiniteSize(
  size: { width: number; height: number } | null | undefined,
  frameId?: string,
): { width: number; height: number } {
  if (
    size != null &&
    Number.isFinite(size.width) &&
    Number.isFinite(size.height)
  ) {
    return { width: size.width, height: size.height };
  }
  if (frameId !== undefined && !warnedNonFiniteSizeIds.has(frameId)) {
    warnedNonFiniteSizeIds.add(frameId);
    console.warn(
      `[storyboard-canvas] Non-finite size for frame ${frameId}; falling back to {width:${DEFAULT_FRAME_SIZE.width},height:${DEFAULT_FRAME_SIZE.height}}.`,
    );
  }
  return { ...DEFAULT_FRAME_SIZE };
}

function samePoint(
  a: { x: number; y: number } | undefined,
  b: { x: number; y: number } | undefined,
): boolean {
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y;
}

/**
 * Reconcile internal positions with the frames prop.
 *
 * - New frame ids are seeded from `frame.position`.
 * - Orphan ids (removed frames) are pruned.
 * - When `frame.position` differs from the last-seen prop baseline for that id,
 *   the prop value is adopted (undo/redo, reset-layout, parent refresh).
 * - When the prop baseline is unchanged, the prior map entry is kept so local
 *   drag state is not stolen.
 * - When `forceResync` is true (e.g. `positionEpoch` changed), every id is
 *   re-seeded from `frame.position`.
 *
 * Consumers replacing an entire board with overlapping ids but identical
 * coordinates should remount (`key={storyboard.id}`) or bump `positionEpoch`.
 */
function setPositionEntry(
  map: PositionMap,
  id: string,
  pos: { x: number; y: number },
): void {
  if (id === '__proto__') {
    Object.defineProperty(map, id, {
      value: pos,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  } else {
    map[id] = pos;
  }
}

export function reconcilePositions(
  prev: PositionMap,
  frames: ReadonlyArray<Pick<CanvasFrame, 'id' | 'position'>>,
  propBaselines: PropPositionMap,
  forceResync = false,
): ReconcilePositionsResult {
  const next: PositionMap = {};
  const nextBaselines: PropPositionMap = {};
  let changed = forceResync;

  if (Object.keys(prev).length !== frames.length) {
    changed = true;
  }

  for (const f of frames) {
    // Sanitize at the seawall: non-finite prop coords must not enter PositionMap.
    const propPos = ensureFinitePosition(f.position, f.id);
    setPositionEntry(nextBaselines, f.id, propPos);

    const prevPos = Object.hasOwn(prev, f.id) ? prev[f.id] : undefined;
    const baseline = Object.hasOwn(propBaselines, f.id) ? propBaselines[f.id] : undefined;

    if (!prevPos || forceResync) {
      setPositionEntry(next, f.id, propPos);
      if (!prevPos || !samePoint(prevPos, propPos)) changed = true;
      continue;
    }

    // Missing baseline (first observe) or parent changed frames[].position →
    // adopt the authoritative prop value.
    if (!baseline || !samePoint(baseline, propPos)) {
      setPositionEntry(next, f.id, propPos);
      if (!samePoint(prevPos, propPos)) changed = true;
      continue;
    }

    // Baseline unchanged: keep local/drag state, but never keep a poisoned entry.
    setPositionEntry(next, f.id, ensureFinitePosition(prevPos, f.id));
  }

  if (!changed) {
    for (const id of Object.keys(prev)) {
      if (!Object.hasOwn(next, id)) {
        changed = true;
        break;
      }
    }
  }

  return {
    positions: changed ? next : prev,
    propBaselines: nextBaselines,
    changed,
  };
}

export interface AutoFitSwapState {
  readonly boardKey?: string;
  readonly frameIds: ReadonlyArray<string>;
}

/**
 * Pure detector for in-place storyboard swaps (F-CI-206).
 *
 * - Returns `false` on the initial mount (`prev === null`).
 * - When `boardKey` is supplied on either side and differs from `prev.boardKey`,
 *   returns `true` so callers switching sequences or loading imported packs
 *   without unmounting `StoryboardCanvas` get a clean re-fit and position reset.
 * - When `boardKey` is omitted on both sides, returns `true` only when both
 *   frame-ID sets are non-empty and 100% disjoint (zero overlapping IDs), so
 *   single-frame drags, edits, additions, deletions, and fan collapses never
 *   hijack the user's camera.
 */
export function didBoardSwap(
  prev: AutoFitSwapState | null,
  next: AutoFitSwapState,
): boolean {
  if (prev === null) return false;
  if (prev.boardKey !== undefined || next.boardKey !== undefined) {
    return prev.boardKey !== next.boardKey;
  }
  if (prev.frameIds.length === 0 || next.frameIds.length === 0) {
    return false;
  }
  const prevSet = new Set(prev.frameIds);
  for (const id of next.frameIds) {
    if (prevSet.has(id)) return false;
  }
  return true;
}

/**
 * Compute a non-overlapping spawn position for a newly added frame (VP-009).
 * Places the frame adjacent to the selected frame (`x + width + 80`) when one
 * is selected, or after the rightmost frame otherwise, stepping cleanly off
 * existing bounding boxes so new cards never stack blindly on top of each other.
 */
export function findSpawnPosition(
  frames: ReadonlyArray<Pick<CanvasFrame, 'id' | 'position' | 'size'>>,
  selectedFrameId?: string | null,
  defaultSize: { readonly width: number; readonly height: number } = DEFAULT_FRAME_SIZE,
): { x: number; y: number } {
  if (frames.length === 0) {
    return { x: 80, y: 80 };
  }

  const selected = selectedFrameId ? frames.find(f => f.id === selectedFrameId) : undefined;
  let candidate: { x: number; y: number };
  if (selected) {
    const pos = ensureFinitePosition(selected.position);
    const sz = ensureFiniteSize(selected.size);
    candidate = { x: Math.round(pos.x + sz.width + 80), y: Math.round(pos.y) };
  } else {
    let rightmost = frames[0];
    let maxRight = -Infinity;
    for (const f of frames) {
      const pos = ensureFinitePosition(f.position);
      const sz = ensureFiniteSize(f.size);
      const right = pos.x + sz.width;
      if (right > maxRight) {
        maxRight = right;
        rightmost = f;
      }
    }
    const rPos = ensureFinitePosition(rightmost.position);
    const rSize = ensureFiniteSize(rightmost.size);
    candidate = { x: Math.round(rPos.x + rSize.width + 80), y: Math.round(rPos.y) };
  }

  const w = Number.isFinite(defaultSize.width) && defaultSize.width >= 40 ? defaultSize.width : DEFAULT_FRAME_SIZE.width;
  const h = Number.isFinite(defaultSize.height) && defaultSize.height >= 40 ? defaultSize.height : DEFAULT_FRAME_SIZE.height;
  const gap = 24;

  const overlapsAny = (pt: { x: number; y: number }) =>
    frames.some(f => {
      const fp = ensureFinitePosition(f.position);
      const fs = ensureFiniteSize(f.size);
      return (
        pt.x < fp.x + fs.width + gap &&
        pt.x + w + gap > fp.x &&
        pt.y < fp.y + fs.height + gap &&
        pt.y + h + gap > fp.y
      );
    });

  let attempts = 0;
  while (overlapsAny(candidate) && attempts < 24) {
    candidate = { x: candidate.x, y: candidate.y + h + 40 };
    attempts += 1;
  }

  return candidate;
}

/**
 * Whether the autoFit effect should run a (re)fit.
 * Waits for a measured container and at least one frame so an empty first
 * measure does not consume the one-shot guard.
 */
export function shouldAutoFit(options: {
  autoFit: boolean;
  hasFitted: boolean;
  containerWidth: number;
  containerHeight: number;
  frameCount: number;
}): boolean {
  if (!options.autoFit || options.hasFitted) return false;
  if (options.containerWidth <= 0 || options.containerHeight <= 0) return false;
  if (options.frameCount <= 0) return false;
  return true;
}
