// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-core / graph.ts ──────────────────────────────────────────────
//
// Pure, zero-dependency, no-throw Tier-0 graph mutation and traversal
// primitives. Preserves every structural invariant checked by
// `validateStoryboard()` (non-empty board, unique IDs, valid dimensions and
// positions, no self-loops or duplicate edges, no dangling endpoints, and
// strict 1-level fan nesting with zero parent cycles).
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnyStoryboardConnection,
  AnyStoryboardFrame,
  FrameAnnotation,
  Storyboard,
} from './schema';
import { childIds } from './nest';

const MIN_FRAME_DIMENSION = 40;

export type GraphMutationErrorCode =
  | 'INVALID_FRAME_ID'
  | 'DUPLICATE_FRAME_ID'
  | 'UNKNOWN_FRAME_ID'
  | 'LAST_FRAME_PROTECTED'
  | 'MISSING_TYPE'
  | 'MISSING_TITLE'
  | 'MISSING_SUMMARY'
  | 'INVALID_FRAME_POSITION'
  | 'INVALID_FRAME_DIMENSION'
  | 'UNKNOWN_PARENT_FRAME_ID'
  | 'SELF_PARENT_FRAME'
  | 'NEST_DEPTH_EXCEEDED'
  | 'INVALID_CONNECTION_ID'
  | 'DUPLICATE_CONNECTION_ID'
  | 'UNKNOWN_CONNECTION_ID'
  | 'BROKEN_CONNECTION_FROM'
  | 'BROKEN_CONNECTION_TO'
  | 'SELF_LOOP_CONNECTION'
  | 'DUPLICATE_CONNECTION_EDGE'
  | 'CYCLE_DETECTED';

export interface GraphMutationOk<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
  TMeta = undefined,
> {
  readonly ok: true;
  readonly storyboard: TBoard;
  readonly meta: TMeta;
}

export interface GraphMutationFail {
  readonly ok: false;
  readonly code: GraphMutationErrorCode;
  readonly message: string;
}

export type GraphMutationResult<
  TBoard extends Storyboard<AnyStoryboardFrame, AnyStoryboardConnection>,
  TMeta = undefined,
> = GraphMutationOk<TBoard, TMeta> | GraphMutationFail;

export interface RemoveFrameCascadeMeta {
  readonly removedConnectionIds: readonly string[];
  readonly unparentedFrameIds: readonly string[];
}

export interface DuplicateFrameOptions {
  readonly dx?: number;
  readonly dy?: number;
  readonly titleSuffix?: string;
}

export interface GraphEdgeFilterOptions<
  TFrame extends AnyStoryboardFrame = AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection = AnyStoryboardConnection,
> {
  readonly edgeFilter?: (conn: TConn, fromFrame: TFrame, toFrame: TFrame) => boolean;
}

export interface AddConnectionOptions<
  TFrame extends AnyStoryboardFrame = AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection = AnyStoryboardConnection,
> extends GraphEdgeFilterOptions<TFrame, TConn> {
  readonly forbidCycles?: boolean;
}

export interface UpdateConnectionPatch<TConn extends AnyStoryboardConnection = AnyStoryboardConnection> {
  readonly fromFrameId?: string;
  readonly toFrameId?: string;
  readonly type?: TConn['type'];
  readonly label?: string;
}

export interface StronglyConnectedComponentsResult {
  /** Strongly connected components containing >1 frame (actual cycles). */
  readonly sccs: readonly (readonly string[])[];
  /** Deduplicated list of all frame IDs participating in any cycle, in board order. */
  readonly cyclicFrameIds: readonly string[];
}

export interface CycleSafeTopologicalOrderResult {
  readonly orderedIds: readonly string[];
  readonly hadCycles: boolean;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isFinitePoint(pos: unknown): pos is { x: number; y: number } {
  return (
    pos !== null &&
    typeof pos === 'object' &&
    typeof (pos as { x?: unknown }).x === 'number' &&
    Number.isFinite((pos as { x: number }).x) &&
    typeof (pos as { y?: unknown }).y === 'number' &&
    Number.isFinite((pos as { y: number }).y)
  );
}

function isValidSize(size: unknown): size is { width: number; height: number } {
  return (
    size !== null &&
    typeof size === 'object' &&
    typeof (size as { width?: unknown }).width === 'number' &&
    Number.isFinite((size as { width: number }).width) &&
    (size as { width: number }).width >= MIN_FRAME_DIMENSION &&
    typeof (size as { height?: unknown }).height === 'number' &&
    Number.isFinite((size as { height: number }).height) &&
    (size as { height: number }).height >= MIN_FRAME_DIMENSION
  );
}

function cloneJsonValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => cloneJsonValue(item)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = cloneJsonValue(v);
  }
  return out as T;
}

function pruneCollapsedIds<TFrame extends AnyStoryboardFrame>(
  collapsedIds: readonly string[] | undefined,
  frames: readonly TFrame[],
): string[] | undefined {
  if (!Array.isArray(collapsedIds) || collapsedIds.length === 0) return collapsedIds as string[] | undefined;
  const parentsWithChildren = new Set<string>();
  for (const f of frames) {
    if (f.parentFrameId) parentsWithChildren.add(f.parentFrameId);
  }
  const next = collapsedIds.filter(id => parentsWithChildren.has(id));
  return next.length > 0 ? next : undefined;
}

function fail(code: GraphMutationErrorCode, message: string): GraphMutationFail {
  return { ok: false, code, message };
}

/**
 * Append a validated clone of `frame` to `sb.frames` without mutating `sb`
 * or `collapsedIds` (show-all default preserved).
 */
export function addFrame<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(sb: TBoard, frame: TFrame): GraphMutationResult<TBoard> {
  if (!isNonEmptyString(frame?.id)) {
    return fail('INVALID_FRAME_ID', 'Frame id must be a non-empty string.');
  }
  if (sb.frames.some(f => f.id === frame.id)) {
    return fail('DUPLICATE_FRAME_ID', `Frame id "${frame.id}" already exists on this board.`);
  }
  if (!isNonEmptyString(frame.type)) {
    return fail('MISSING_TYPE', `Frame "${frame.id}" must specify a non-empty type.`);
  }
  if (!isNonEmptyString(frame.title)) {
    return fail('MISSING_TITLE', `Frame "${frame.id}" must specify a non-empty title.`);
  }
  if (typeof frame.summary !== 'string') {
    return fail('MISSING_SUMMARY', `Frame "${frame.id}" must specify a string summary.`);
  }
  if (!isFinitePoint(frame.position)) {
    return fail('INVALID_FRAME_POSITION', `Frame "${frame.id}" must have finite numeric x/y coordinates.`);
  }
  if (!isValidSize(frame.size)) {
    return fail(
      'INVALID_FRAME_DIMENSION',
      `Frame "${frame.id}" size must be finite and at least ${MIN_FRAME_DIMENSION}×${MIN_FRAME_DIMENSION}.`,
    );
  }
  if (frame.parentFrameId !== undefined) {
    if (frame.parentFrameId === frame.id) {
      return fail('SELF_PARENT_FRAME', `Frame "${frame.id}" cannot parent itself.`);
    }
    const parent = sb.frames.find(f => f.id === frame.parentFrameId);
    if (!parent) {
      return fail(
        'UNKNOWN_PARENT_FRAME_ID',
        `Parent frame "${frame.parentFrameId}" does not exist on this board.`,
      );
    }
    if (parent.parentFrameId !== undefined) {
      return fail(
        'NEST_DEPTH_EXCEEDED',
        `Parent frame "${parent.id}" is already nested; only one level of fan nesting is allowed.`,
      );
    }
  }

  const cloned: TFrame = {
    ...frame,
    position: { x: frame.position.x, y: frame.position.y },
    size: { width: frame.size.width, height: frame.size.height },
    content: cloneJsonValue(frame.content),
    annotations: Array.isArray(frame.annotations)
      ? frame.annotations.map(a => ({ ...a }))
      : [],
  };

  return {
    ok: true,
    storyboard: {
      ...sb,
      frames: [...sb.frames, cloned],
    },
    meta: undefined,
  };
}

/**
 * Remove `frameId` with full structural cascade:
 *  - Protects the final remaining frame (`LAST_FRAME_PROTECTED`)
 *  - Removes all incident connections (`fromFrameId === frameId || toFrameId === frameId`)
 *  - Clears `parentFrameId` on direct children
 *  - Prunes `frameId` and any newly childless parents from `collapsedIds`
 */
export function removeFrameCascade<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(sb: TBoard, frameId: string): GraphMutationResult<TBoard, RemoveFrameCascadeMeta> {
  const exists = sb.frames.some(f => f.id === frameId);
  if (!exists) {
    return fail('UNKNOWN_FRAME_ID', `Frame "${frameId}" does not exist on this board.`);
  }
  if (sb.frames.length <= 1) {
    return fail('LAST_FRAME_PROTECTED', 'Cannot delete the last remaining frame on a storyboard.');
  }

  const unparentedFrameIds: string[] = [];
  const nextFrames: TFrame[] = [];
  for (const f of sb.frames) {
    if (f.id === frameId) continue;
    if (f.parentFrameId === frameId) {
      unparentedFrameIds.push(f.id);
      const { parentFrameId: _dropped, ...rest } = f;
      nextFrames.push(rest as TFrame);
    } else {
      nextFrames.push(f);
    }
  }

  const removedConnectionIds: string[] = [];
  const nextConnections: TConn[] = [];
  for (const c of sb.connections) {
    if (c.fromFrameId === frameId || c.toFrameId === frameId) {
      removedConnectionIds.push(c.id);
    } else {
      nextConnections.push(c);
    }
  }

  const nextCollapsed = pruneCollapsedIds(sb.collapsedIds, nextFrames);
  const nextBoard: TBoard = {
    ...sb,
    frames: nextFrames,
    connections: nextConnections,
    ...(nextCollapsed !== undefined ? { collapsedIds: nextCollapsed } : { collapsedIds: undefined }),
  };

  return {
    ok: true,
    storyboard: nextBoard,
    meta: { removedConnectionIds, unparentedFrameIds },
  };
}

/**
 * Duplicate `sourceId` under `newId`: clones content and annotations (re-keying
 * annotation IDs deterministically), offsets position by `{ dx: 48, dy: 48 }`,
 * preserves `parentFrameId`, and wires ZERO automatic edges (Feature Pass C3).
 */
export function duplicateFrame<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(
  sb: TBoard,
  sourceId: string,
  newId: string,
  opts?: DuplicateFrameOptions,
): GraphMutationResult<TBoard> {
  const source = sb.frames.find(f => f.id === sourceId);
  if (!source) {
    return fail('UNKNOWN_FRAME_ID', `Source frame "${sourceId}" does not exist on this board.`);
  }
  if (!isNonEmptyString(newId)) {
    return fail('INVALID_FRAME_ID', 'Duplicate frame id must be a non-empty string.');
  }
  if (sb.frames.some(f => f.id === newId)) {
    return fail('DUPLICATE_FRAME_ID', `Frame id "${newId}" already exists on this board.`);
  }

  const dx = typeof opts?.dx === 'number' && Number.isFinite(opts.dx) ? opts.dx : 48;
  const dy = typeof opts?.dy === 'number' && Number.isFinite(opts.dy) ? opts.dy : 48;
  const suffix = opts?.titleSuffix ?? ' (Copy)';

  const rekeyedAnnotations: FrameAnnotation[] = Array.isArray(source.annotations)
    ? source.annotations.map((a, idx) => ({
        ...a,
        id: `${newId}-ann-${idx + 1}`,
      }))
    : [];

  const copy: TFrame = {
    ...source,
    id: newId,
    title: `${source.title}${suffix}`,
    position: {
      x: source.position.x + dx,
      y: source.position.y + dy,
    },
    size: { width: source.size.width, height: source.size.height },
    content: cloneJsonValue(source.content),
    annotations: rekeyedAnnotations,
  };

  return {
    ok: true,
    storyboard: {
      ...sb,
      frames: [...sb.frames, copy],
    },
    meta: undefined,
  };
}

/**
 * Append a validated connection immutably, rejecting missing endpoints,
 * self-loops, duplicate `(fromFrameId, toFrameId)` pairs, and (when
 * `opts?.forbidCycles` is true) any connection that introduces a cycle.
 */
export function addConnection<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(
  sb: TBoard,
  conn: TConn,
  opts?: AddConnectionOptions<TFrame, TConn>,
): GraphMutationResult<TBoard> {
  if (!isNonEmptyString(conn?.id)) {
    return fail('INVALID_CONNECTION_ID', 'Connection id must be a non-empty string.');
  }
  if (sb.connections.some(c => c.id === conn.id)) {
    return fail('DUPLICATE_CONNECTION_ID', `Connection id "${conn.id}" already exists.`);
  }
  if (!sb.frames.some(f => f.id === conn.fromFrameId)) {
    return fail('BROKEN_CONNECTION_FROM', `Source frame "${conn.fromFrameId}" does not exist.`);
  }
  if (!sb.frames.some(f => f.id === conn.toFrameId)) {
    return fail('BROKEN_CONNECTION_TO', `Target frame "${conn.toFrameId}" does not exist.`);
  }
  if (conn.fromFrameId === conn.toFrameId) {
    return fail('SELF_LOOP_CONNECTION', `Connection "${conn.id}" cannot connect "${conn.fromFrameId}" to itself.`);
  }
  if (sb.connections.some(c => c.fromFrameId === conn.fromFrameId && c.toFrameId === conn.toFrameId)) {
    return fail(
      'DUPLICATE_CONNECTION_EDGE',
      `A connection from "${conn.fromFrameId}" to "${conn.toFrameId}" already exists.`,
    );
  }

  const nextBoard: TBoard = {
    ...sb,
    connections: [...sb.connections, { ...conn }],
  };

  if (opts?.forbidCycles) {
    const scc = findStronglyConnectedComponents(nextBoard, { edgeFilter: opts.edgeFilter });
    if (scc.sccs.length > 0) {
      return fail(
        'CYCLE_DETECTED',
        `Adding connection "${conn.fromFrameId}" → "${conn.toFrameId}" would create a cycle.`,
      );
    }
  }

  return { ok: true, storyboard: nextBoard, meta: undefined };
}

/**
 * Update an existing connection's endpoints, type, or label immutably while
 * preserving `connId` and enforcing endpoint/self-loop/duplicate invariants.
 */
export function updateConnection<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(
  sb: TBoard,
  connId: string,
  patch: UpdateConnectionPatch<TConn>,
): GraphMutationResult<TBoard> {
  const idx = sb.connections.findIndex(c => c.id === connId);
  if (idx < 0) {
    return fail('UNKNOWN_CONNECTION_ID', `Connection "${connId}" does not exist.`);
  }

  const current = sb.connections[idx];
  const nextFrom = patch.fromFrameId ?? current.fromFrameId;
  const nextTo = patch.toFrameId ?? current.toFrameId;

  if (!sb.frames.some(f => f.id === nextFrom)) {
    return fail('BROKEN_CONNECTION_FROM', `Source frame "${nextFrom}" does not exist.`);
  }
  if (!sb.frames.some(f => f.id === nextTo)) {
    return fail('BROKEN_CONNECTION_TO', `Target frame "${nextTo}" does not exist.`);
  }
  if (nextFrom === nextTo) {
    return fail('SELF_LOOP_CONNECTION', `Connection "${connId}" cannot connect "${nextFrom}" to itself.`);
  }
  if (
    sb.connections.some(
      (c, i) => i !== idx && c.fromFrameId === nextFrom && c.toFrameId === nextTo,
    )
  ) {
    return fail(
      'DUPLICATE_CONNECTION_EDGE',
      `A connection from "${nextFrom}" to "${nextTo}" already exists.`,
    );
  }

  const updated: TConn = {
    ...current,
    fromFrameId: nextFrom,
    toFrameId: nextTo,
    ...(patch.type !== undefined ? { type: patch.type } : {}),
    ...('label' in patch ? { label: patch.label } : {}),
  };

  const nextConnections = sb.connections.slice();
  nextConnections[idx] = updated;

  return {
    ok: true,
    storyboard: { ...sb, connections: nextConnections },
    meta: undefined,
  };
}

/**
 * Remove `connId` without modifying frames or `collapsedIds`.
 */
export function removeConnection<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(sb: TBoard, connId: string): GraphMutationResult<TBoard> {
  if (!sb.connections.some(c => c.id === connId)) {
    return fail('UNKNOWN_CONNECTION_ID', `Connection "${connId}" does not exist.`);
  }
  return {
    ok: true,
    storyboard: {
      ...sb,
      connections: sb.connections.filter(c => c.id !== connId),
    },
    meta: undefined,
  };
}

/**
 * Set or clear `parentFrameId` on `childId` while enforcing strict 1-level fan
 * nesting (so `PARENT_CYCLE` is impossible by construction) and pruning any
 * former parent that becomes childless from `collapsedIds`.
 */
export function setFrameParent<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
  TBoard extends Storyboard<TFrame, TConn>,
>(
  sb: TBoard,
  childId: string,
  parentId?: string,
): GraphMutationResult<TBoard> {
  const child = sb.frames.find(f => f.id === childId);
  if (!child) {
    return fail('UNKNOWN_FRAME_ID', `Frame "${childId}" does not exist on this board.`);
  }

  if (parentId !== undefined) {
    if (parentId === childId) {
      return fail('SELF_PARENT_FRAME', `Frame "${childId}" cannot parent itself.`);
    }
    const parent = sb.frames.find(f => f.id === parentId);
    if (!parent) {
      return fail('UNKNOWN_PARENT_FRAME_ID', `Parent frame "${parentId}" does not exist.`);
    }
    if (parent.parentFrameId !== undefined) {
      return fail(
        'NEST_DEPTH_EXCEEDED',
        `Parent frame "${parentId}" is already nested under "${parent.parentFrameId}".`,
      );
    }
    if (childIds(sb, childId).length > 0) {
      return fail(
        'NEST_DEPTH_EXCEEDED',
        `Frame "${childId}" already owns nested children and cannot be nested under another parent.`,
      );
    }
  }

  const nextFrames = sb.frames.map(f => {
    if (f.id !== childId) return f;
    if (parentId === undefined) {
      const { parentFrameId: _removed, ...rest } = f;
      return rest as TFrame;
    }
    return { ...f, parentFrameId: parentId };
  });

  const nextCollapsed = pruneCollapsedIds(sb.collapsedIds, nextFrames);
  return {
    ok: true,
    storyboard: {
      ...sb,
      frames: nextFrames,
      ...(nextCollapsed !== undefined ? { collapsedIds: nextCollapsed } : { collapsedIds: undefined }),
    },
    meta: undefined,
  };
}

function buildFilteredAdjacency<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
>(
  sb: Pick<Storyboard<TFrame, TConn>, 'frames' | 'connections'>,
  opts?: GraphEdgeFilterOptions<TFrame, TConn>,
): {
  frameOrder: string[];
  adj: Map<string, string[]>;
  inDegree: Map<string, number>;
} {
  const frames = Array.isArray(sb?.frames) ? sb.frames : [];
  const connections = Array.isArray(sb?.connections) ? sb.connections : [];

  const frameById = new Map<string, TFrame>();
  const frameOrder: string[] = [];
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const f of frames) {
    if (!f || !isNonEmptyString(f.id) || frameById.has(f.id)) continue;
    frameById.set(f.id, f);
    frameOrder.push(f.id);
    adj.set(f.id, []);
    inDegree.set(f.id, 0);
  }

  for (const c of connections) {
    if (!c) continue;
    const from = frameById.get(c.fromFrameId);
    const to = frameById.get(c.toFrameId);
    if (!from || !to) continue;
    if (opts?.edgeFilter && !opts.edgeFilter(c, from, to)) continue;
    adj.get(from.id)!.push(to.id);
    inDegree.set(to.id, (inDegree.get(to.id) ?? 0) + 1);
  }

  return { frameOrder, adj, inDegree };
}

/**
 * Linear-time O(V + E) iterative Tarjan Strongly Connected Components pass.
 * Returns every SCC containing `> 1` frame (plus any direct self-loop edge)
 * alongside a deduplicated `cyclicFrameIds` list in authored board order.
 */
export function findStronglyConnectedComponents<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
>(
  sb: Pick<Storyboard<TFrame, TConn>, 'frames' | 'connections'>,
  opts?: GraphEdgeFilterOptions<TFrame, TConn>,
): StronglyConnectedComponentsResult {
  const { frameOrder, adj } = buildFilteredAdjacency(sb, opts);

  let nextIndex = 0;
  const indexOf = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const tarjanStack: string[] = [];
  const sccs: string[][] = [];
  const cyclicSet = new Set<string>();

  for (const startId of frameOrder) {
    if (indexOf.has(startId)) continue;

    // Iterative DFS stack frame: { id, neighborIdx }
    const callStack: Array<{ id: string; neighborIdx: number }> = [
      { id: startId, neighborIdx: 0 },
    ];
    indexOf.set(startId, nextIndex);
    lowlink.set(startId, nextIndex);
    nextIndex += 1;
    tarjanStack.push(startId);
    onStack.add(startId);

    while (callStack.length > 0) {
      const top = callStack[callStack.length - 1];
      const neighbors = adj.get(top.id) ?? [];

      if (top.neighborIdx < neighbors.length) {
        const w = neighbors[top.neighborIdx];
        top.neighborIdx += 1;
        if (w === top.id) {
          cyclicSet.add(top.id);
        }
        if (!indexOf.has(w)) {
          indexOf.set(w, nextIndex);
          lowlink.set(w, nextIndex);
          nextIndex += 1;
          tarjanStack.push(w);
          onStack.add(w);
          callStack.push({ id: w, neighborIdx: 0 });
        } else if (onStack.has(w)) {
          lowlink.set(top.id, Math.min(lowlink.get(top.id)!, indexOf.get(w)!));
        }
      } else {
        callStack.pop();
        if (callStack.length > 0) {
          const parent = callStack[callStack.length - 1];
          lowlink.set(parent.id, Math.min(lowlink.get(parent.id)!, lowlink.get(top.id)!));
        }
        if (lowlink.get(top.id) === indexOf.get(top.id)) {
          const component: string[] = [];
          while (tarjanStack.length > 0) {
            const member = tarjanStack.pop()!;
            onStack.delete(member);
            component.push(member);
            if (member === top.id) break;
          }
          if (component.length > 1) {
            // Preserve deterministic board order inside each SCC.
            const orderRank = new Map(frameOrder.map((id, i) => [id, i]));
            component.sort((a, b) => (orderRank.get(a) ?? 0) - (orderRank.get(b) ?? 0));
            sccs.push(component);
            for (const id of component) cyclicSet.add(id);
          }
        }
      }
    }
  }

  const cyclicFrameIds = frameOrder.filter(id => cyclicSet.has(id));
  return { sccs, cyclicFrameIds };
}

/**
 * Deterministic cycle-safe Kahn topological sort.
 * Breaks ties (and resumes after cycles) by authored `sb.frames` index so every
 * frame is emitted exactly once (`orderedIds.length === sb.frames.length`).
 */
export function topologicalOrderCycleSafe<
  TFrame extends AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection,
>(
  sb: Pick<Storyboard<TFrame, TConn>, 'frames' | 'connections'>,
  opts?: GraphEdgeFilterOptions<TFrame, TConn>,
): CycleSafeTopologicalOrderResult {
  const { frameOrder, adj, inDegree } = buildFilteredAdjacency(sb, opts);
  const rank = new Map(frameOrder.map((id, i) => [id, i]));
  const emitted = new Set<string>();
  const orderedIds: string[] = [];
  let hadCycles = false;

  const ready: string[] = frameOrder.filter(id => (inDegree.get(id) ?? 0) === 0);

  const enqueueSorted = (id: string) => {
    const r = rank.get(id) ?? 0;
    let pos = ready.length;
    while (pos > 0 && (rank.get(ready[pos - 1]) ?? 0) > r) {
      pos -= 1;
    }
    ready.splice(pos, 0, id);
  };

  while (orderedIds.length < frameOrder.length) {
    if (ready.length === 0) {
      // Graph contains a cycle among remaining nodes: pick earliest authored unvisited node.
      hadCycles = true;
      const nextFallback = frameOrder.find(id => !emitted.has(id));
      if (!nextFallback) break;
      ready.push(nextFallback);
    }

    const current = ready.shift()!;
    if (emitted.has(current)) continue;
    emitted.add(current);
    orderedIds.push(current);

    for (const target of adj.get(current) ?? []) {
      if (emitted.has(target)) continue;
      const deg = (inDegree.get(target) ?? 0) - 1;
      inDegree.set(target, deg);
      if (deg <= 0) {
        enqueueSorted(target);
      }
    }
  }

  return { orderedIds, hadCycles };
}
