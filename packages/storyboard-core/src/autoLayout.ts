// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-core / autoLayout.ts ─────────────────────────────────────────
//
// Deterministic 6-stage Kahn DAG + Tarjan SCC + 2-pass Barycenter + AABB
// Collision Sweep auto-layout engine and pre-validation C3 patch hydration.
//
// Allows AI/CLI callers to omit `{ x, y }` coordinates and `{ width, height }`
// sizes on `add_frame` patch operations while guaranteeing non-overlapping,
// 8px-grid-snapped placements and preserving strict non-nullable `position` &
// `size` on `StoryboardFrame`.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnyStoryboardConnection,
  AnyStoryboardFrame,
  Storyboard,
} from './schema';
import type { PatchOperation } from './patchProposal';

export interface FramePoint {
  readonly x: number;
  readonly y: number;
}

export interface FrameSize {
  readonly width: number;
  readonly height: number;
}

export interface FrameRect extends FramePoint, FrameSize {}

export interface MinimalLayoutFrame {
  readonly id: string;
  readonly parentFrameId?: string | null;
  readonly parentSequenceId?: string | null;
  readonly position?: FramePoint | null;
  readonly size?: FrameSize | null;
}

export interface MinimalLayoutConnection {
  readonly id: string;
  readonly fromFrameId: string;
  readonly toFrameId: string;
}

export interface AutoLayoutOptions<TFrame = MinimalLayoutFrame> {
  /** `'incremental'` keeps existing positioned frames pinned; `'full'` re-lays out all unpinned frames. */
  readonly mode?: 'incremental' | 'full';
  /** Explicit pinned frame IDs (in `'incremental'` mode, defaults to all frames with finite positions). */
  readonly pinnedFrameIds?: ReadonlySet<string>;
  readonly defaultFrameSize?: FrameSize;
  readonly resolveFrameSize?: (frame: TFrame) => FrameSize;
  readonly horizontalGap?: number;
  readonly verticalGap?: number;
  readonly fanVerticalGap?: number;
  readonly parentHeaderOffset?: FramePoint;
  readonly componentGap?: number;
  readonly origin?: FramePoint;
  readonly gridSnap?: number;
}

export interface AutoLayoutResult {
  readonly placements: ReadonlyMap<string, FrameRect>;
  /** Connection IDs identified as cycle back-edges during Tarjan SCC condensation. */
  readonly feedbackConnectionIds: readonly string[];
}

export interface HydratableAddFrameDraft {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly summary: string;
  readonly position?: FramePoint | null;
  readonly size?: FrameSize | null;
  readonly parentFrameId?: string;
  readonly content?: Record<string, unknown>;
  readonly annotations?: readonly unknown[];
  readonly [extra: string]: unknown;
}

export type HydratablePatchOperation =
  | { readonly op: 'add_frame'; readonly frame: HydratableAddFrameDraft }
  | Exclude<PatchOperation, { readonly op: 'add_frame' }>;

export interface HydratablePatchVariant {
  readonly variantId: string;
  readonly label: string;
  readonly rationale: string;
  readonly tradeOffs: string;
  readonly personaId?: string;
  readonly stanceLabel?: string;
  readonly operations: readonly HydratablePatchOperation[];
  readonly [extra: string]: unknown;
}

export interface HydratablePatchProposal {
  readonly variants: readonly HydratablePatchVariant[];
  readonly [extra: string]: unknown;
}

const DEFAULT_SIZE: FrameSize = { width: 280, height: 168 };
const DEFAULT_H_GAP = 88;
const DEFAULT_V_GAP = 36;
const DEFAULT_FAN_GAP = 20;
const DEFAULT_HEADER_OFFSET: FramePoint = { x: 24, y: 52 };
const DEFAULT_COMPONENT_GAP = 120;
const DEFAULT_ORIGIN: FramePoint = { x: 80, y: 80 };
const DEFAULT_GRID_SNAP = 8;

function isFinitePoint(p: unknown): p is FramePoint {
  return (
    p !== null &&
    typeof p === 'object' &&
    typeof (p as { x?: unknown }).x === 'number' &&
    Number.isFinite((p as { x: number }).x) &&
    typeof (p as { y?: unknown }).y === 'number' &&
    Number.isFinite((p as { y: number }).y)
  );
}

function isValidSize(s: unknown): s is FrameSize {
  return (
    s !== null &&
    typeof s === 'object' &&
    typeof (s as { width?: unknown }).width === 'number' &&
    Number.isFinite((s as { width: number }).width) &&
    (s as { width: number }).width >= 40 &&
    typeof (s as { height?: unknown }).height === 'number' &&
    Number.isFinite((s as { height: number }).height) &&
    (s as { height: number }).height >= 40
  );
}

function snap(value: number, grid: number): number {
  if (grid <= 1) return Math.round(value);
  const s = Math.round(value / grid) * grid;
  return Object.is(s, -0) ? 0 : s;
}

function cmpUtf16(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rectsOverlap(a: FrameRect, b: FrameRect, padX: number, padY: number): boolean {
  return !(
    a.x + a.width + padX <= b.x ||
    b.x + b.width + padX <= a.x ||
    a.y + a.height + padY <= b.y ||
    b.y + b.height + padY <= a.y
  );
}

/**
 * Compute deterministic, collision-free, 8px-snapped `{ x, y, width, height }`
 * rectangles for all frames in `frames`, respecting `parentFrameId` /
 * `parentSequenceId` nesting, Tarjan SCC feedback cycles, Kahn longest-path
 * columns, 2-pass barycenter ordering, and pinned incremental anchors.
 */
export function autoLayoutFrames<
  TFrame extends MinimalLayoutFrame = MinimalLayoutFrame,
  TConn extends MinimalLayoutConnection = MinimalLayoutConnection,
>(
  frames: readonly TFrame[],
  connections: readonly TConn[],
  options: AutoLayoutOptions<TFrame> = {},
): AutoLayoutResult {
  const mode = options.mode ?? 'incremental';
  const defaultSize = isValidSize(options.defaultFrameSize) ? options.defaultFrameSize : DEFAULT_SIZE;
  const hGap = typeof options.horizontalGap === 'number' && options.horizontalGap >= 0 ? options.horizontalGap : DEFAULT_H_GAP;
  const vGap = typeof options.verticalGap === 'number' && options.verticalGap >= 0 ? options.verticalGap : DEFAULT_V_GAP;
  const fanGap = typeof options.fanVerticalGap === 'number' && options.fanVerticalGap >= 0 ? options.fanVerticalGap : DEFAULT_FAN_GAP;
  const headerOffset = isFinitePoint(options.parentHeaderOffset) ? options.parentHeaderOffset : DEFAULT_HEADER_OFFSET;
  const compGap = typeof options.componentGap === 'number' && options.componentGap >= 0 ? options.componentGap : DEFAULT_COMPONENT_GAP;
  const origin = isFinitePoint(options.origin) ? options.origin : DEFAULT_ORIGIN;
  const grid = typeof options.gridSnap === 'number' && options.gridSnap >= 1 ? Math.floor(options.gridSnap) : DEFAULT_GRID_SNAP;

  const frameList: TFrame[] = [];
  const frameById = new Map<string, TFrame>();
  const boardIdx = new Map<string, number>();
  const sizeById = new Map<string, FrameSize>();

  frames.forEach((f, idx) => {
    if (!f || typeof f.id !== 'string' || f.id.trim().length === 0 || frameById.has(f.id)) return;
    frameList.push(f);
    frameById.set(f.id, f);
    boardIdx.set(f.id, idx);
    const resolved = options.resolveFrameSize
      ? options.resolveFrameSize(f)
      : isValidSize(f.size)
        ? f.size
        : defaultSize;
    sizeById.set(f.id, {
      width: Math.max(40, Math.round(resolved.width)),
      height: Math.max(40, Math.round(resolved.height)),
    });
  });

  if (frameList.length === 0) {
    return { placements: new Map(), feedbackConnectionIds: [] };
  }

  // Stage 1: parentFrameId / parentSequenceId normalization + deterministic parent-cycle breaking
  const parentMap = new Map<string, string>();
  for (const f of frameList) {
    const rawParent =
      typeof f.parentFrameId === 'string' && f.parentFrameId.trim().length > 0
        ? f.parentFrameId
        : typeof f.parentSequenceId === 'string' && f.parentSequenceId.trim().length > 0
          ? f.parentSequenceId
          : null;
    if (rawParent && rawParent !== f.id && frameById.has(rawParent)) {
      parentMap.set(f.id, rawParent);
    }
  }

  // Break any accidental parent-pointer cycle on lexicographically largest frame id
  for (const startId of frameById.keys()) {
    const chain: string[] = [];
    const seen = new Set<string>();
    let cur: string | undefined = startId;
    while (cur && parentMap.has(cur)) {
      if (seen.has(cur)) {
        const cycleStart = chain.indexOf(cur);
        const cycleNodes = chain.slice(cycleStart);
        cycleNodes.sort(cmpUtf16);
        parentMap.delete(cycleNodes[cycleNodes.length - 1]);
        break;
      }
      seen.add(cur);
      chain.push(cur);
      cur = parentMap.get(cur);
    }
  }

  // Pre-index parent -> children once in O(V) so component discovery avoids O(V^2) scans
  const childrenByParent = new Map<string, string[]>();
  for (const [childId, parentId] of parentMap) {
    let list = childrenByParent.get(parentId);
    if (!list) {
      list = [];
      childrenByParent.set(parentId, list);
    }
    list.push(childId);
  }

  // Stage 2: Tarjan SCC condensation & feedback back-edge detection
  const validConns: TConn[] = [];
  const adj = new Map<string, Array<{ to: string; connId: string }>>();
  const revAdj = new Map<string, string[]>();
  for (const f of frameList) {
    adj.set(f.id, []);
    revAdj.set(f.id, []);
  }
  for (const c of connections) {
    if (!c || !frameById.has(c.fromFrameId) || !frameById.has(c.toFrameId)) continue;
    if (c.fromFrameId === c.toFrameId) continue;
    validConns.push(c);
    adj.get(c.fromFrameId)!.push({ to: c.toFrameId, connId: c.id });
    revAdj.get(c.toFrameId)!.push(c.fromFrameId);
  }
  for (const list of adj.values()) {
    list.sort((a, b) => {
      const ia = boardIdx.get(a.to) ?? 0;
      const ib = boardIdx.get(b.to) ?? 0;
      return ia !== ib ? ia - ib : cmpUtf16(a.to, b.to);
    });
  }

  let nextTarjan = 0;
  const tIndex = new Map<string, number>();
  const tLow = new Map<string, number>();
  const tOnStack = new Set<string>();
  const tStack: string[] = [];
  const sccOf = new Map<string, number>();
  const sccMembers: string[][] = [];

  function runTarjan(v: string): void {
    tIndex.set(v, nextTarjan);
    tLow.set(v, nextTarjan);
    nextTarjan += 1;
    tStack.push(v);
    tOnStack.add(v);

    for (const edge of adj.get(v) ?? []) {
      const w = edge.to;
      if (!tIndex.has(w)) {
        runTarjan(w);
        tLow.set(v, Math.min(tLow.get(v)!, tLow.get(w)!));
      } else if (tOnStack.has(w)) {
        tLow.set(v, Math.min(tLow.get(v)!, tIndex.get(w)!));
      }
    }

    if (tLow.get(v) === tIndex.get(v)) {
      const comp: string[] = [];
      while (tStack.length > 0) {
        const w = tStack.pop()!;
        tOnStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      comp.sort((a, b) => {
        const ia = boardIdx.get(a) ?? 0;
        const ib = boardIdx.get(b) ?? 0;
        return ia !== ib ? ia - ib : cmpUtf16(a, b);
      });
      const sccId = sccMembers.length;
      sccMembers.push(comp);
      for (const m of comp) sccOf.set(m, sccId);
    }
  }

  for (const f of frameList) {
    if (!tIndex.has(f.id)) runTarjan(f.id);
  }

  const feedbackConnectionIds: string[] = [];
  const feedbackSet = new Set<string>();
  const internalSubRank = new Map<string, number>();
  const sccSpan = new Map<number, number>();

  for (let sId = 0; sId < sccMembers.length; sId++) {
    const members = sccMembers[sId];
    if (members.length === 1) {
      internalSubRank.set(members[0], 0);
      sccSpan.set(sId, 0);
      continue;
    }
    const memberSet = new Set(members);
    // Entry node: external incoming edge preferred, else earliest boardIdx
    let entry = members[0];
    for (const m of members) {
      const hasExternalIn = (revAdj.get(m) ?? []).some(p => !memberSet.has(p));
      if (hasExternalIn) {
        entry = m;
        break;
      }
    }
    // Canonical DFS within SCC to mark back-edges and assign internalSubRank
    const state = new Map<string, 'visiting' | 'done'>();
    const subDist = new Map<string, number>();
    for (const m of members) subDist.set(m, 0);

    function dfsScc(u: string): void {
      state.set(u, 'visiting');
      for (const edge of adj.get(u) ?? []) {
        if (!memberSet.has(edge.to)) continue;
        const st = state.get(edge.to);
        if (st === 'visiting') {
          feedbackSet.add(edge.connId);
          feedbackConnectionIds.push(edge.connId);
        } else {
          subDist.set(edge.to, Math.max(subDist.get(edge.to) ?? 0, (subDist.get(u) ?? 0) + 1));
          if (!st) dfsScc(edge.to);
        }
      }
      state.set(u, 'done');
    }

    dfsScc(entry);
    for (const m of members) {
      if (!state.has(m)) dfsScc(m);
    }
    let maxSub = 0;
    for (const m of members) {
      const r = subDist.get(m) ?? 0;
      internalSubRank.set(m, r);
      if (r > maxSub) maxSub = r;
    }
    sccSpan.set(sId, maxSub);
  }

  // Stage 3: Kahn Longest-Path Layering on Condensation DAG
  const sccCount = sccMembers.length;
  const sccAdj = new Map<number, Set<number>>();
  const sccInDeg = new Map<number, number>();
  const sccMinBoardIdx = new Map<number, number>();
  for (let s = 0; s < sccCount; s++) {
    sccAdj.set(s, new Set());
    sccInDeg.set(s, 0);
    sccMinBoardIdx.set(s, Math.min(...sccMembers[s].map(id => boardIdx.get(id) ?? 0)));
  }

  for (const c of validConns) {
    if (feedbackSet.has(c.id)) continue;
    const su = sccOf.get(c.fromFrameId)!;
    const sv = sccOf.get(c.toFrameId)!;
    if (su !== sv && !sccAdj.get(su)!.has(sv)) {
      sccAdj.get(su)!.add(sv);
      sccInDeg.set(sv, (sccInDeg.get(sv) ?? 0) + 1);
    }
  }

  const sccRank = new Map<number, number>();
  for (let s = 0; s < sccCount; s++) sccRank.set(s, 0);

  // Binary min-heap ordered by sccMinBoardIdx (O(log V) push/pop instead of O(V log V) re-sort)
  const readyHeap: number[] = [];
  const heapLess = (a: number, b: number): boolean => {
    const ma = sccMinBoardIdx.get(a) ?? 0;
    const mb = sccMinBoardIdx.get(b) ?? 0;
    return ma !== mb ? ma < mb : a < b;
  };
  const pushReady = (val: number): void => {
    readyHeap.push(val);
    let i = readyHeap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!heapLess(readyHeap[i], readyHeap[p])) break;
      const tmp = readyHeap[i];
      readyHeap[i] = readyHeap[p];
      readyHeap[p] = tmp;
      i = p;
    }
  };
  const popReady = (): number => {
    const top = readyHeap[0];
    const last = readyHeap.pop()!;
    if (readyHeap.length > 0) {
      readyHeap[0] = last;
      let i = 0;
      const n = readyHeap.length;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let smallest = i;
        if (l < n && heapLess(readyHeap[l], readyHeap[smallest])) smallest = l;
        if (r < n && heapLess(readyHeap[r], readyHeap[smallest])) smallest = r;
        if (smallest === i) break;
        const tmp = readyHeap[i];
        readyHeap[i] = readyHeap[smallest];
        readyHeap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  for (let s = 0; s < sccCount; s++) {
    if ((sccInDeg.get(s) ?? 0) === 0) pushReady(s);
  }

  while (readyHeap.length > 0) {
    const u = popReady();
    const base = (sccRank.get(u) ?? 0) + (sccSpan.get(u) ?? 0) + 1;
    for (const v of sccAdj.get(u) ?? []) {
      if (base > (sccRank.get(v) ?? 0)) {
        sccRank.set(v, base);
      }
      const deg = (sccInDeg.get(v) ?? 0) - 1;
      sccInDeg.set(v, deg);
      if (deg <= 0) {
        pushReady(v);
      }
    }
  }

  const colOf = new Map<string, number>();
  let maxCol = 0;
  for (const f of frameList) {
    const s = sccOf.get(f.id)!;
    let col = (sccRank.get(s) ?? 0) + (internalSubRank.get(f.id) ?? 0);
    const pid = parentMap.get(f.id);
    if (pid) {
      const pScc = sccOf.get(pid)!;
      const pCol = (sccRank.get(pScc) ?? 0) + (internalSubRank.get(pid) ?? 0);
      if (col < pCol) col = pCol;
    }
    colOf.set(f.id, col);
    if (col > maxCol) maxCol = col;
  }

  // Stage 4: 2-Pass Barycenter Crossing Reduction & Fan Contiguity
  const columns: string[][] = Array.from({ length: maxCol + 1 }, () => []);
  for (const f of frameList) {
    columns[colOf.get(f.id)!].push(f.id);
  }

  const rowOrder = new Map<string, number>();
  for (let c = 0; c <= maxCol; c++) {
    columns[c].sort((a, b) => {
      const pa = parentMap.get(a) ?? '';
      const pb = parentMap.get(b) ?? '';
      if (pa !== pb) return cmpUtf16(pa, pb);
      return (boardIdx.get(a) ?? 0) - (boardIdx.get(b) ?? 0);
    });
    columns[c].forEach((id, r) => rowOrder.set(id, r));
  }

  // Forward sweep (1..maxCol)
  for (let c = 1; c <= maxCol; c++) {
    const bary = new Map<string, number>();
    for (const id of columns[c]) {
      const preds = (revAdj.get(id) ?? []).filter(p => (colOf.get(p) ?? 0) < c);
      if (preds.length > 0) {
        const avg = preds.reduce((acc, p) => acc + (rowOrder.get(p) ?? 0), 0) / preds.length;
        bary.set(id, avg);
      } else {
        bary.set(id, rowOrder.get(id) ?? 0);
      }
    }
    columns[c].sort((a, b) => {
      const ba = bary.get(a) ?? 0;
      const bb = bary.get(b) ?? 0;
      if (Math.abs(ba - bb) > 1e-6) return ba - bb;
      const pa = parentMap.get(a) ?? '';
      const pb = parentMap.get(b) ?? '';
      if (pa !== pb) return cmpUtf16(pa, pb);
      return (boardIdx.get(a) ?? 0) - (boardIdx.get(b) ?? 0);
    });
    columns[c].forEach((id, r) => rowOrder.set(id, r));
  }

  // Backward sweep (maxCol-1..0)
  for (let c = maxCol - 1; c >= 0; c--) {
    const bary = new Map<string, number>();
    for (const id of columns[c]) {
      const succs = (adj.get(id) ?? []).map(e => e.to).filter(s => (colOf.get(s) ?? 0) > c);
      if (succs.length > 0) {
        const avg = succs.reduce((acc, s) => acc + (rowOrder.get(s) ?? 0), 0) / succs.length;
        bary.set(id, avg);
      } else {
        bary.set(id, rowOrder.get(id) ?? 0);
      }
    }
    columns[c].sort((a, b) => {
      const ba = bary.get(a) ?? 0;
      const bb = bary.get(b) ?? 0;
      if (Math.abs(ba - bb) > 1e-6) return ba - bb;
      const pa = parentMap.get(a) ?? '';
      const pb = parentMap.get(b) ?? '';
      if (pa !== pb) return cmpUtf16(pa, pb);
      return (boardIdx.get(a) ?? 0) - (boardIdx.get(b) ?? 0);
    });
    columns[c].forEach((id, r) => rowOrder.set(id, r));
  }

  // Determine pinned set
  const pinnedSet = new Set<string>();
  if (options.pinnedFrameIds) {
    for (const id of options.pinnedFrameIds) {
      const f = frameById.get(id);
      if (f && isFinitePoint(f.position)) pinnedSet.add(id);
    }
  } else if (mode === 'incremental') {
    for (const f of frameList) {
      if (isFinitePoint(f.position)) pinnedSet.add(f.id);
    }
  }

  const placements = new Map<string, FrameRect>();
  const placedList: FrameRect[] = [];
  const parentMaxChildBottom = new Map<string, number>();

  // 2D spatial hash grid for O(1) amortized collision lookup while preserving
  // exact minimum-index blocker parity with linear placedList.find(...).
  const cellW = Math.max(128, defaultSize.width + hGap);
  const cellH = Math.max(128, defaultSize.height + vGap);
  const spatialCells = new Map<string, number[]>();
  let placedMinX = Infinity;
  let placedMaxBottom = -Infinity;

  const pushPlacedRect = (rect: FrameRect): void => {
    const idx = placedList.length;
    placedList.push(rect);
    if (rect.x < placedMinX) placedMinX = rect.x;
    const bottom = rect.y + rect.height;
    if (bottom > placedMaxBottom) placedMaxBottom = bottom;
    const minCx = Math.floor(rect.x / cellW);
    const maxCx = Math.floor((rect.x + rect.width) / cellW);
    const minCy = Math.floor(rect.y / cellH);
    const maxCy = Math.floor((rect.y + rect.height) / cellH);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = `${cx},${cy}`;
        let bucket = spatialCells.get(key);
        if (!bucket) {
          bucket = [];
          spatialCells.set(key, bucket);
        }
        bucket.push(idx);
      }
    }
  };

  const recordChildPlacement = (id: string, rect: FrameRect): void => {
    const pid = parentMap.get(id);
    if (!pid) return;
    const bottom = rect.y + rect.height;
    const prev = parentMaxChildBottom.get(pid);
    if (prev === undefined || bottom > prev) {
      parentMaxChildBottom.set(pid, bottom);
    }
  };

  const findFirstBlocker = (candidate: FrameRect, padX: number, padY: number): FrameRect | undefined => {
    const minCx = Math.floor((candidate.x - padX) / cellW);
    const maxCx = Math.floor((candidate.x + candidate.width + padX) / cellW);
    const minCy = Math.floor((candidate.y - padY) / cellH);
    const maxCy = Math.floor((candidate.y + candidate.height + padY) / cellH);
    let bestIdx = Infinity;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const bucket = spatialCells.get(`${cx},${cy}`);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const idx = bucket[k];
          if (idx >= bestIdx) continue;
          if (rectsOverlap(candidate, placedList[idx], padX, padY)) {
            bestIdx = idx;
          }
        }
      }
    }
    return bestIdx < placedList.length ? placedList[bestIdx] : undefined;
  };

  for (const id of pinnedSet) {
    const f = frameById.get(id)!;
    const sz = sizeById.get(id)!;
    const rect: FrameRect = {
      x: f.position!.x,
      y: f.position!.y,
      width: sz.width,
      height: sz.height,
    };
    placements.set(id, rect);
    pushPlacedRect(rect);
    recordChildPlacement(id, rect);
  }

  const placeCollisionFree = (anchorX: number, anchorY: number, sz: FrameSize): FrameRect => {
    let x = snap(anchorX, grid);
    const startY = snap(anchorY, grid);
    let y = startY;
    const padX = Math.floor(hGap / 4);
    const padY = Math.floor(vGap / 2);

    let guard = 0;
    while (guard < 500) {
      guard += 1;
      const candidate: FrameRect = { x, y, width: sz.width, height: sz.height };
      const blocker = findFirstBlocker(candidate, padX, padY);
      if (!blocker) {
        pushPlacedRect(candidate);
        return candidate;
      }
      y = snap(blocker.y + blocker.height + vGap, grid);
      if (y - startY > 2400) {
        x = snap(x + sz.width + hGap, grid);
        y = startY;
      }
    }
    const fallback: FrameRect = { x, y, width: sz.width, height: sz.height };
    pushPlacedRect(fallback);
    return fallback;
  };

  // Stage 5A: Full mode (partition Weakly Connected Components & stack columns)
  if (mode === 'full' && pinnedSet.size === 0) {
    const visitedComp = new Set<string>();
    const components: string[][] = [];

    for (const f of frameList) {
      if (visitedComp.has(f.id)) continue;
      const comp: string[] = [];
      const q = [f.id];
      let head = 0;
      visitedComp.add(f.id);
      while (head < q.length) {
        const cur = q[head++];
        comp.push(cur);
        for (const edge of adj.get(cur) ?? []) {
          if (!visitedComp.has(edge.to)) {
            visitedComp.add(edge.to);
            q.push(edge.to);
          }
        }
        for (const prev of revAdj.get(cur) ?? []) {
          if (!visitedComp.has(prev)) {
            visitedComp.add(prev);
            q.push(prev);
          }
        }
        const parentId = parentMap.get(cur);
        if (parentId && !visitedComp.has(parentId)) {
          visitedComp.add(parentId);
          q.push(parentId);
        }
        for (const childId of childrenByParent.get(cur) ?? []) {
          if (!visitedComp.has(childId)) {
            visitedComp.add(childId);
            q.push(childId);
          }
        }
      }
      components.push(comp);
    }

    components.sort((ca, cb) => {
      let minA = Infinity;
      for (const id of ca) {
        const idx = boardIdx.get(id) ?? 0;
        if (idx < minA) minA = idx;
      }
      let minB = Infinity;
      for (const id of cb) {
        const idx = boardIdx.get(id) ?? 0;
        if (idx < minB) minB = idx;
      }
      return minA - minB;
    });

    let compTopY = origin.y;

    for (const comp of components) {
      const compCols = new Map<number, string[]>();
      for (const id of comp) {
        const c = colOf.get(id)!;
        let bucket = compCols.get(c);
        if (!bucket) {
          bucket = [];
          compCols.set(c, bucket);
        }
        bucket.push(id);
      }
      for (const bucket of compCols.values()) {
        bucket.sort((a, b) => (rowOrder.get(a) ?? 0) - (rowOrder.get(b) ?? 0));
      }

      const sortedColIndices = [...compCols.keys()].sort((a, b) => a - b);
      const colX = new Map<number, number>();
      const colHeight = new Map<number, number>();
      let cursorX = origin.x;
      let tallestColH = 0;

      for (const cIdx of sortedColIndices) {
        const ids = compCols.get(cIdx)!;
        colX.set(cIdx, snap(cursorX, grid));
        let maxW = 0;
        let totalH = 0;
        ids.forEach((id, i) => {
          const sz = sizeById.get(id)!;
          const extraIndent = parentMap.has(id) ? headerOffset.x : 0;
          if (sz.width + extraIndent > maxW) maxW = sz.width + extraIndent;
          totalH += sz.height + (i > 0 ? (parentMap.has(id) ? fanGap : vGap) : 0);
        });
        colHeight.set(cIdx, totalH);
        if (totalH > tallestColH) tallestColH = totalH;
        cursorX += maxW + hGap;
      }

      let compMaxBottom = compTopY;
      for (const cIdx of sortedColIndices) {
        const ids = compCols.get(cIdx)!;
        const baseX = colX.get(cIdx)!;
        const cH = colHeight.get(cIdx)!;
        let cursorY = snap(Math.max(compTopY, compTopY + (tallestColH - cH) / 2), grid);

        for (const id of ids) {
          const sz = sizeById.get(id)!;
          const pid = parentMap.get(id);
          const xOffset = pid && placements.has(pid) ? headerOffset.x : 0;
          const rect = placeCollisionFree(baseX + xOffset, cursorY, sz);
          placements.set(id, rect);
          cursorY = rect.y + rect.height + (pid ? fanGap : vGap);
          if (rect.y + rect.height > compMaxBottom) {
            compMaxBottom = rect.y + rect.height;
          }
        }
      }

      compTopY = snap(compMaxBottom + compGap, grid);
    }

    return { placements, feedbackConnectionIds };
  }

  // Stage 5B: Incremental mode (unpositioned frames anchored to placed parents, predecessors, or successors)
  const unpinnedOrder: string[] = [];
  for (let c = 0; c <= maxCol; c++) {
    for (const id of columns[c]) {
      if (!pinnedSet.has(id)) unpinnedOrder.push(id);
    }
  }

  // Ensure parents place before their unpinned children
  unpinnedOrder.sort((a, b) => {
    if (parentMap.get(b) === a) return -1;
    if (parentMap.get(a) === b) return 1;
    const ca = colOf.get(a) ?? 0;
    const cb = colOf.get(b) ?? 0;
    if (ca !== cb) return ca - cb;
    const ra = rowOrder.get(a) ?? 0;
    const rb = rowOrder.get(b) ?? 0;
    if (ra !== rb) return ra - rb;
    return cmpUtf16(a, b);
  });

  const siblingBranchCounter = new Map<string, number>();

  for (const id of unpinnedOrder) {
    const sz = sizeById.get(id)!;
    const pid = parentMap.get(id);
    let anchorX: number;
    let anchorY: number;

    if (pid && placements.has(pid)) {
      const pRect = placements.get(pid)!;
      const baseBottom = pRect.y + headerOffset.y - fanGap;
      const childMaxBottom = parentMaxChildBottom.get(pid);
      const maxBottom =
        childMaxBottom !== undefined && childMaxBottom > baseBottom
          ? childMaxBottom
          : baseBottom;
      anchorX = pRect.x + headerOffset.x;
      anchorY = maxBottom + fanGap;
    } else {
      const placedPreds = (revAdj.get(id) ?? [])
        .filter(p => placements.has(p))
        .map(p => ({ id: p, rect: placements.get(p)! }));
      const placedSuccs = (adj.get(id) ?? [])
        .map(e => e.to)
        .filter(s => placements.has(s))
        .map(s => ({ id: s, rect: placements.get(s)! }));

      if (placedPreds.length > 0) {
        anchorX = Math.max(...placedPreds.map(p => p.rect.x + p.rect.width)) + hGap;
        const meanCenterY =
          placedPreds.reduce((acc, p) => acc + p.rect.y + p.rect.height / 2, 0) / placedPreds.length;
        const primaryPredId = placedPreds[0].id;
        const branchIdx = siblingBranchCounter.get(primaryPredId) ?? 0;
        siblingBranchCounter.set(primaryPredId, branchIdx + 1);
        const signedStep = branchIdx === 0 ? 0 : Math.ceil(branchIdx / 2) * (branchIdx % 2 === 1 ? 1 : -1);
        anchorY = meanCenterY - sz.height / 2 + signedStep * (sz.height + vGap);
      } else if (placedSuccs.length > 0) {
        anchorX = Math.min(...placedSuccs.map(s => s.rect.x)) - sz.width - hGap;
        const meanCenterY =
          placedSuccs.reduce((acc, s) => acc + s.rect.y + s.rect.height / 2, 0) / placedSuccs.length;
        anchorY = meanCenterY - sz.height / 2;
      } else if (placedList.length > 0) {
        anchorX = placedMinX;
        anchorY = placedMaxBottom + compGap;
      } else {
        anchorX = origin.x;
        anchorY = origin.y;
      }
    }

    const placed = placeCollisionFree(anchorX, anchorY, sz);
    placements.set(id, placed);
    recordChildPlacement(id, placed);
  }

  return { placements, feedbackConnectionIds };
}

/**
 * Stage 6: Hydrate omitted `position`, `size`, `content`, and `annotations` on
 * `add_frame` operations inside a single variant's operation sequence against `board`,
 * without mutating `board` or the input array.
 */
export function hydrateVariantOperationsLayout<
  TFrame extends AnyStoryboardFrame = AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection = AnyStoryboardConnection,
>(
  board: Pick<Storyboard<TFrame, TConn>, 'frames' | 'connections'>,
  operations: readonly HydratablePatchOperation[],
  options?: AutoLayoutOptions<MinimalLayoutFrame>,
): PatchOperation[] {
  const shadowFrames = new Map<string, MinimalLayoutFrame>();
  const pinnedIds = new Set<string>();
  for (const f of board.frames ?? []) {
    if (!f || typeof f.id !== 'string') continue;
    shadowFrames.set(f.id, {
      id: f.id,
      parentFrameId: f.parentFrameId,
      position: f.position,
      size: f.size,
    });
    if (isFinitePoint(f.position)) pinnedIds.add(f.id);
  }

  const shadowConns = new Map<string, MinimalLayoutConnection>();
  for (const c of board.connections ?? []) {
    if (!c || typeof c.id !== 'string') continue;
    shadowConns.set(c.id, {
      id: c.id,
      fromFrameId: c.fromFrameId,
      toFrameId: c.toFrameId,
    });
  }

  const needsLayoutIds = new Set<string>();
  const defaultSize = isValidSize(options?.defaultFrameSize) ? options!.defaultFrameSize! : DEFAULT_SIZE;

  for (const op of operations) {
    if (!op || typeof op !== 'object') continue;
    switch (op.op) {
      case 'add_frame': {
        const df = op.frame;
        if (!df || typeof df.id !== 'string') break;
        const hasPos = isFinitePoint(df.position);
        const sz = isValidSize(df.size) ? df.size : defaultSize;
        shadowFrames.set(df.id, {
          id: df.id,
          parentFrameId: typeof df.parentFrameId === 'string' ? df.parentFrameId : undefined,
          position: hasPos ? df.position : null,
          size: sz,
        });
        if (hasPos) pinnedIds.add(df.id);
        else needsLayoutIds.add(df.id);
        break;
      }
      case 'remove_frame': {
        shadowFrames.delete(op.frameId);
        pinnedIds.delete(op.frameId);
        needsLayoutIds.delete(op.frameId);
        for (const [cid, conn] of shadowConns) {
          if (conn.fromFrameId === op.frameId || conn.toFrameId === op.frameId) {
            shadowConns.delete(cid);
          }
        }
        break;
      }
      case 'duplicate_frame': {
        const src = shadowFrames.get(op.sourceId);
        if (src && typeof op.newId === 'string') {
          const dx = typeof op.dx === 'number' && Number.isFinite(op.dx) ? op.dx : 48;
          const dy = typeof op.dy === 'number' && Number.isFinite(op.dy) ? op.dy : 48;
          const pos = isFinitePoint(src.position)
            ? { x: src.position.x + dx, y: src.position.y + dy }
            : null;
          shadowFrames.set(op.newId, {
            id: op.newId,
            parentFrameId: src.parentFrameId,
            position: pos,
            size: src.size,
          });
          if (pos) pinnedIds.add(op.newId);
        }
        break;
      }
      case 'update_frame_meta': {
        const cur = shadowFrames.get(op.frameId);
        if (cur && isFinitePoint(op.position)) {
          shadowFrames.set(op.frameId, { ...cur, position: op.position });
          pinnedIds.add(op.frameId);
          needsLayoutIds.delete(op.frameId);
        }
        break;
      }
      case 'set_frame_parent': {
        const cur = shadowFrames.get(op.childId);
        if (cur) {
          shadowFrames.set(op.childId, { ...cur, parentFrameId: op.parentId });
        }
        break;
      }
      case 'add_connection': {
        const c = op.connection;
        if (c && typeof c.id === 'string') {
          shadowConns.set(c.id, { id: c.id, fromFrameId: c.fromFrameId, toFrameId: c.toFrameId });
        }
        break;
      }
      case 'update_connection': {
        const cur = shadowConns.get(op.connectionId);
        if (cur) {
          shadowConns.set(op.connectionId, {
            id: cur.id,
            fromFrameId: op.fromFrameId ?? cur.fromFrameId,
            toFrameId: op.toFrameId ?? cur.toFrameId,
          });
        }
        break;
      }
      case 'remove_connection': {
        shadowConns.delete(op.connectionId);
        break;
      }
    }
  }

  const layout =
    needsLayoutIds.size > 0
      ? autoLayoutFrames([...shadowFrames.values()], [...shadowConns.values()], {
          ...options,
          mode: 'incremental',
          pinnedFrameIds: pinnedIds,
        })
      : null;

  return operations.map(op => {
    if (!op || typeof op !== 'object' || op.op !== 'add_frame' || !op.frame) {
      return op as PatchOperation;
    }
    const df = op.frame;
    const placed = layout?.placements.get(df.id);
    const resolvedPos: FramePoint = isFinitePoint(df.position)
      ? { x: df.position.x, y: df.position.y }
      : placed
        ? { x: placed.x, y: placed.y }
        : DEFAULT_ORIGIN;
    const resolvedSize: FrameSize = isValidSize(df.size)
      ? { width: df.size.width, height: df.size.height }
      : placed
        ? { width: placed.width, height: placed.height }
        : defaultSize;

    const hydratedFrame: AnyStoryboardFrame = {
      ...(df as unknown as AnyStoryboardFrame),
      position: resolvedPos,
      size: resolvedSize,
      content: df.content && typeof df.content === 'object' && !Array.isArray(df.content) ? df.content : {},
      annotations: Array.isArray(df.annotations) ? (df.annotations as AnyStoryboardFrame['annotations']) : [],
    };
    return {
      op: 'add_frame',
      frame: hydratedFrame,
    };
  });
}

/**
 * Hydrate omitted `position` and `size` across all `variants[].operations[]` in
 * a `StoryboardPatchProposal` envelope before validation and simulation run.
 */
export function hydratePatchProposalLayout<
  TProposal extends HydratablePatchProposal,
  TFrame extends AnyStoryboardFrame = AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection = AnyStoryboardConnection,
>(
  board: Pick<Storyboard<TFrame, TConn>, 'frames' | 'connections'>,
  proposal: TProposal,
  options?: AutoLayoutOptions<MinimalLayoutFrame>,
): TProposal {
  if (!proposal || typeof proposal !== 'object' || !Array.isArray(proposal.variants)) {
    return proposal;
  }
  return {
    ...proposal,
    variants: proposal.variants.map(variant => {
      if (!variant || typeof variant !== 'object' || !Array.isArray(variant.operations)) {
        return variant;
      }
      return {
        ...variant,
        operations: hydrateVariantOperationsLayout(board, variant.operations, options),
      };
    }),
  };
}
