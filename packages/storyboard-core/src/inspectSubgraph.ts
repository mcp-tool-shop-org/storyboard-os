// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-core / inspectSubgraph.ts ────────────────────────────────────
//
// Zero-dependency bounded subgraph windowing (`causal_cone` split directed BFS
// + 1-hop branch siblings, or `undirected` spatial neighborhood) for dense
// boards (`50+` / `100+` frames).
//
// Guarantees:
//   - `canonicalBoardDigest` is computed over the FULL input board so it passes
//     1:1 into `storyboard_propose_patch` (`basePackDigest` optimistic lock).
//   - `statusFilter` filters non-focus emission post-traversal so intermediate
//     approved/ready gates never sever upstream/downstream causal discovery.
//   - Deterministic role priority & tie-breaking under `maxFrames` truncation.
//
// ─────────────────────────────────────────────────────────────────────────────

import type {
  AnyStoryboardConnection,
  AnyStoryboardFrame,
  Storyboard,
} from './schema';
import { canonicalBoardDigest } from './patchProposal';

export type SubgraphHopRadius = 1 | 2 | 3;
export type SubgraphTraversalMode = 'causal_cone' | 'undirected';
export type SubgraphNodeRole =
  | 'focus'
  | 'upstream'
  | 'downstream'
  | 'bidirectional_loop'
  | 'branch_sibling'
  | 'parent_container';

export interface SubgraphStateExtractor<
  TFrame = AnyStoryboardFrame,
  TConn = AnyStoryboardConnection,
> {
  extractFrameStatus?(frame: TFrame): string | undefined;
  extractFrameGuards?(frame: TFrame): readonly { key?: string; summary: string }[];
  extractFrameMutations?(frame: TFrame): readonly { key?: string; summary: string }[];
  extractConnectionGuard?(conn: TConn): { key?: string; summary: string } | null;
}

export interface InspectSubgraphOptions<
  TFrame = AnyStoryboardFrame,
  TConn = AnyStoryboardConnection,
> {
  readonly focusFrameIds: readonly string[];
  readonly projectId?: string;
  readonly domainId?: string;
  readonly hopRadius?: SubgraphHopRadius;
  readonly upstreamHops?: 0 | SubgraphHopRadius;
  readonly downstreamHops?: 0 | SubgraphHopRadius;
  readonly traversalMode?: SubgraphTraversalMode;
  readonly includeBranchSiblings?: boolean;
  readonly statusFilter?: readonly string[];
  readonly maxFrames?: number;
  readonly stateExtractor?: SubgraphStateExtractor<TFrame, TConn>;
}

export interface UpstreamEntryCondition {
  readonly sourceFrameId: string;
  readonly targetFrameId: string;
  readonly connectionId?: string;
  readonly kind: 'horizon_cut_edge' | 'connection_guard' | 'frame_gate';
  readonly stateKey?: string;
  readonly conditionSummary: string;
  readonly sourceInsideSubgraph: boolean;
}

export interface DownstreamStateConsumer {
  readonly producerFrameId: string;
  readonly consumerFrameId: string;
  readonly connectionId?: string;
  readonly stateKey?: string;
  readonly consumerInsideSubgraph: boolean;
  readonly impactSummary: string;
}

export interface AnnotatedSubgraphFrame<TFrame = AnyStoryboardFrame> {
  readonly frame: TFrame;
  readonly role: SubgraphNodeRole;
  readonly hopDistance: number;
  readonly upstreamDistance: number | null;
  readonly downstreamDistance: number | null;
  readonly matchesStatusFilter: boolean;
}

export interface InspectedSubgraph<
  TFrame = AnyStoryboardFrame,
  TConn = AnyStoryboardConnection,
> {
  readonly projectId: string;
  readonly domainId: string;
  /** FULL-BOARD digest: pass directly as `basePackDigest` to `storyboard_propose_patch`. */
  readonly canonicalBoardDigest: string;
  /** Digest of this sliced subgraph response only (for critique memoization). */
  readonly subgraphDigest: string;
  readonly focusFrameIds: readonly string[];
  readonly missingFocusFrameIds: readonly string[];
  readonly hopRadius: SubgraphHopRadius;
  readonly traversalMode: SubgraphTraversalMode;
  readonly frames: readonly AnnotatedSubgraphFrame<TFrame>[];
  readonly connections: readonly TConn[];
  readonly upstreamEntryConditions: readonly UpstreamEntryCondition[];
  readonly downstreamStateConsumers: readonly DownstreamStateConsumersItem[];
  readonly truncated: boolean;
  readonly totalMatchedFrames: number;
  readonly omittedFrameIds: readonly string[];
}

type DownstreamStateConsumersItem = DownstreamStateConsumer;

const ROLE_PRIORITY: Record<SubgraphNodeRole, number> = {
  focus: 0,
  bidirectional_loop: 1,
  parent_container: 2,
  upstream: 3,
  downstream: 4,
  branch_sibling: 5,
};

function clampHopRadius(raw: unknown, fallback: SubgraphHopRadius = 1): SubgraphHopRadius {
  if (raw === 1 || raw === 2 || raw === 3) return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 1) return 1;
    if (raw >= 3) return 3;
    return 2;
  }
  return fallback;
}

function clampDirectedHops(raw: unknown, fallback: SubgraphHopRadius): 0 | SubgraphHopRadius {
  if (raw === 0) return 0;
  if (raw === undefined) return fallback;
  return clampHopRadius(raw, fallback);
}

function clampMaxFrames(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 40;
  return Math.max(1, Math.min(100, Math.floor(raw)));
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function resolveParentId(frame: AnyStoryboardFrame): string | undefined {
  if (typeof frame.parentFrameId === 'string' && frame.parentFrameId.trim().length > 0) {
    return frame.parentFrameId;
  }
  const seqParent = (frame as unknown as { parentSequenceId?: unknown }).parentSequenceId;
  if (typeof seqParent === 'string' && seqParent.trim().length > 0) {
    return seqParent;
  }
  return undefined;
}

function defaultExtractStatus(frame: AnyStoryboardFrame): string | undefined {
  const direct = (frame as unknown as { status?: unknown }).status;
  if (typeof direct === 'string' && direct.trim().length > 0) return direct.trim().toLowerCase();
  if (isRecord(frame.content) && typeof frame.content.status === 'string' && frame.content.status.trim().length > 0) {
    return frame.content.status.trim().toLowerCase();
  }
  return undefined;
}

function readStringArray(obj: Record<string, unknown>, keys: readonly string[]): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  for (const k of keys) {
    const val = obj[k];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim().length > 0) {
          out.push({ key: k, value: item.trim() });
        }
      }
    } else if (typeof val === 'string' && val.trim().length > 0) {
      out.push({ key: k, value: val.trim() });
    }
  }
  return out;
}

function defaultExtractFrameGuards(frame: AnyStoryboardFrame): readonly { key?: string; summary: string }[] {
  if (!isRecord(frame.content)) return [];
  const entries = readStringArray(frame.content, [
    'entryConditions',
    'approvalRequirements',
    'continuityRequirements',
  ]);
  return entries.map(e => ({ key: e.key, summary: e.value }));
}

function defaultExtractFrameMutations(frame: AnyStoryboardFrame): readonly { key?: string; summary: string }[] {
  if (!isRecord(frame.content)) return [];
  const entries = readStringArray(frame.content, [
    'stateChanges',
    'exitConditions',
    'customerStateAfter',
    'setupPayoffNotes',
    'metrics',
  ]);
  return entries.map(e => ({ key: e.key, summary: e.value }));
}

function defaultExtractConnectionGuard(conn: AnyStoryboardConnection): { key?: string; summary: string } | null {
  if (typeof conn.label === 'string' && conn.label.trim().length > 0) {
    return { key: conn.type, summary: `${conn.type}: ${conn.label.trim()}` };
  }
  return null;
}

function hashPayloadFnvDual(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Slice a bounded causal-cone or undirected neighborhood around `focusFrameIds`
 * with horizon entry conditions, downstream state consumers, and full-board
 * `canonicalBoardDigest` compatibility.
 */
export function inspectSubgraph<
  TFrame extends AnyStoryboardFrame = AnyStoryboardFrame,
  TConn extends AnyStoryboardConnection = AnyStoryboardConnection,
>(
  board: Storyboard<TFrame, TConn>,
  options: InspectSubgraphOptions<TFrame, TConn>,
): InspectedSubgraph<TFrame, TConn> {
  const frames = Array.isArray(board?.frames) ? board.frames : [];
  const connections = Array.isArray(board?.connections) ? board.connections : [];
  const fullDigest = canonicalBoardDigest({
    frames,
    connections,
    collapsedIds: board?.collapsedIds,
  });

  const hopRadius = clampHopRadius(options?.hopRadius, 1);
  const upLimit = clampDirectedHops(options?.upstreamHops, hopRadius);
  const downLimit = clampDirectedHops(options?.downstreamHops, hopRadius);
  const traversalMode: SubgraphTraversalMode =
    options?.traversalMode === 'undirected' ? 'undirected' : 'causal_cone';
  const includeBranchSiblings = options?.includeBranchSiblings ?? true;
  const maxFrames = clampMaxFrames(options?.maxFrames);

  const frameById = new Map<string, TFrame>();
  const boardIndex = new Map<string, number>();
  const forwardAdj = new Map<string, string[]>();
  const reverseAdj = new Map<string, string[]>();
  const parentOf = new Map<string, string>();
  const childrenOf = new Map<string, string[]>();

  frames.forEach((f, idx) => {
    if (!f || typeof f.id !== 'string' || f.id.trim().length === 0 || frameById.has(f.id)) return;
    frameById.set(f.id, f);
    boardIndex.set(f.id, idx);
    forwardAdj.set(f.id, []);
    reverseAdj.set(f.id, []);
    childrenOf.set(f.id, []);
  });

  for (const [id, f] of frameById) {
    const pid = resolveParentId(f);
    if (pid && pid !== id && frameById.has(pid)) {
      parentOf.set(id, pid);
      childrenOf.get(pid)!.push(id);
    }
  }

  for (const c of connections) {
    if (!c || !frameById.has(c.fromFrameId) || !frameById.has(c.toFrameId)) continue;
    if (c.fromFrameId === c.toFrameId) continue;
    forwardAdj.get(c.fromFrameId)!.push(c.toFrameId);
    reverseAdj.get(c.toFrameId)!.push(c.fromFrameId);
  }

  // Deduplicate requested focus IDs while preserving caller order (cap at 20).
  const rawFocus = Array.isArray(options?.focusFrameIds) ? options.focusFrameIds : [];
  const seenFocus = new Set<string>();
  const validFocusIds: string[] = [];
  const missingFocusIds: string[] = [];

  for (const rawId of rawFocus) {
    if (typeof rawId !== 'string') continue;
    const trimmed = rawId.trim();
    if (!trimmed || seenFocus.has(trimmed)) continue;
    seenFocus.add(trimmed);
    if (validFocusIds.length + missingFocusIds.length >= 20) break;
    if (frameById.has(trimmed)) {
      validFocusIds.push(trimmed);
    } else {
      missingFocusIds.push(trimmed);
    }
  }

  const focusSet = new Set(validFocusIds);
  const upstreamDist = new Map<string, number>();
  const downstreamDist = new Map<string, number>();
  const undirectedDist = new Map<string, number>();
  const directParentContainers = new Set<string>();
  const branchSiblings = new Set<string>();

  if (traversalMode === 'causal_cone') {
    // 1. Upstream reverse-BFS (incoming edges + parent container pointers)
    const upQueue: Array<{ id: string; dist: number }> = validFocusIds.map(id => ({ id, dist: 0 }));
    for (const id of validFocusIds) upstreamDist.set(id, 0);

    while (upQueue.length > 0) {
      const { id, dist } = upQueue.shift()!;
      if (dist >= upLimit) continue;
      const preds = [...(reverseAdj.get(id) ?? [])];
      const pid = parentOf.get(id);
      if (pid) {
        preds.push(pid);
        if (dist === 0) directParentContainers.add(pid);
      }
      for (const prev of preds) {
        const nextDist = dist + 1;
        const existing = upstreamDist.get(prev);
        if (existing === undefined || nextDist < existing) {
          upstreamDist.set(prev, nextDist);
          upQueue.push({ id: prev, dist: nextDist });
        }
      }
    }

    // 2. Downstream forward-BFS (outgoing edges + child containment)
    const downQueue: Array<{ id: string; dist: number }> = validFocusIds.map(id => ({ id, dist: 0 }));
    for (const id of validFocusIds) downstreamDist.set(id, 0);

    while (downQueue.length > 0) {
      const { id, dist } = downQueue.shift()!;
      if (dist >= downLimit) continue;
      const succs = [...(forwardAdj.get(id) ?? []), ...(childrenOf.get(id) ?? [])];
      for (const next of succs) {
        const nextDist = dist + 1;
        const existing = downstreamDist.get(next);
        if (existing === undefined || nextDist < existing) {
          downstreamDist.set(next, nextDist);
          downQueue.push({ id: next, dist: nextDist });
        }
      }
    }

    // 3. Immediate 1-hop branch siblings from direct predecessors / parent containers of focus frames
    if (includeBranchSiblings) {
      for (const fid of validFocusIds) {
        const directParents = new Set<string>(reverseAdj.get(fid) ?? []);
        const containerPid = parentOf.get(fid);
        if (containerPid) directParents.add(containerPid);
        for (const p of directParents) {
          const candidates = [...(forwardAdj.get(p) ?? []), ...(childrenOf.get(p) ?? [])];
          for (const sib of candidates) {
            if (!focusSet.has(sib) && !upstreamDist.has(sib) && !downstreamDist.has(sib)) {
              branchSiblings.add(sib);
            }
          }
        }
      }
    }
  } else {
    // Undirected spatial BFS up to hopRadius
    const q: Array<{ id: string; dist: number }> = validFocusIds.map(id => ({ id, dist: 0 }));
    for (const id of validFocusIds) undirectedDist.set(id, 0);

    while (q.length > 0) {
      const { id, dist } = q.shift()!;
      const pid = parentOf.get(id);
      if (pid && dist === 0) directParentContainers.add(pid);
      if (dist >= hopRadius) continue;
      const neighbors = new Set<string>([
        ...(forwardAdj.get(id) ?? []),
        ...(reverseAdj.get(id) ?? []),
        ...(childrenOf.get(id) ?? []),
        ...(pid ? [pid] : []),
      ]);
      for (const n of neighbors) {
        const nextDist = dist + 1;
        const existing = undirectedDist.get(n);
        if (existing === undefined || nextDist < existing) {
          undirectedDist.set(n, nextDist);
          q.push({ id: n, dist: nextDist });
        }
      }
    }
  }

  // Normalize optional statusFilter allowlist
  const normalizedStatusSet =
    Array.isArray(options?.statusFilter) && options.statusFilter.length > 0
      ? new Set(options.statusFilter.map(s => String(s).trim().toLowerCase()).filter(Boolean))
      : null;

  const extractor = options?.stateExtractor;
  const candidateIds = new Set<string>([
    ...validFocusIds,
    ...upstreamDist.keys(),
    ...downstreamDist.keys(),
    ...undirectedDist.keys(),
    ...branchSiblings,
  ]);

  const annotatedCandidates: AnnotatedSubgraphFrame<TFrame>[] = [];

  for (const id of candidateIds) {
    const frame = frameById.get(id);
    if (!frame) continue;

    const frameStatus = (extractor?.extractFrameStatus?.(frame) ?? defaultExtractStatus(frame))?.toLowerCase();
    const matchesStatusFilter =
      normalizedStatusSet === null || (frameStatus !== undefined && normalizedStatusSet.has(frameStatus));

    // Post-traversal filter: focus frames ALWAYS survive; non-focus frames require matching statusFilter when supplied.
    if (!focusSet.has(id) && !matchesStatusFilter) {
      continue;
    }

    const uDist = upstreamDist.get(id) ?? null;
    const dDist = downstreamDist.get(id) ?? null;
    let role: SubgraphNodeRole;
    let hopDist: number;

    if (focusSet.has(id)) {
      role = 'focus';
      hopDist = 0;
    } else if (traversalMode === 'undirected') {
      const dist = undirectedDist.get(id) ?? 1;
      role = directParentContainers.has(id) ? 'parent_container' : 'downstream';
      hopDist = dist;
    } else if (uDist !== null && uDist > 0 && dDist !== null && dDist > 0) {
      role = 'bidirectional_loop';
      hopDist = Math.min(uDist, dDist);
    } else if (directParentContainers.has(id)) {
      role = 'parent_container';
      hopDist = uDist ?? 1;
    } else if (uDist !== null && uDist > 0) {
      role = 'upstream';
      hopDist = uDist;
    } else if (dDist !== null && dDist > 0) {
      role = 'downstream';
      hopDist = dDist;
    } else {
      role = 'branch_sibling';
      hopDist = 2;
    }

    annotatedCandidates.push({
      frame,
      role,
      hopDistance: hopDist,
      upstreamDistance: uDist,
      downstreamDistance: dDist,
      matchesStatusFilter,
    });
  }

  // Deterministic ordering & maxFrames bounding
  annotatedCandidates.sort((a, b) => {
    if (a.hopDistance !== b.hopDistance) return a.hopDistance - b.hopDistance;
    const rpA = ROLE_PRIORITY[a.role];
    const rpB = ROLE_PRIORITY[b.role];
    if (rpA !== rpB) return rpA - rpB;
    const idxA = boardIndex.get(a.frame.id) ?? 0;
    const idxB = boardIndex.get(b.frame.id) ?? 0;
    if (idxA !== idxB) return idxA - idxB;
    return a.frame.id < b.frame.id ? -1 : a.frame.id > b.frame.id ? 1 : 0;
  });

  const totalMatchedFrames = annotatedCandidates.length;
  const truncated = totalMatchedFrames > maxFrames;
  const survivingFrames = truncated ? annotatedCandidates.slice(0, maxFrames) : annotatedCandidates;
  const omittedFrameIds = truncated ? annotatedCandidates.slice(maxFrames).map(a => a.frame.id) : [];

  const survivingIds = new Set(survivingFrames.map(a => a.frame.id));
  const inducedConnections = connections.filter(
    c => c && survivingIds.has(c.fromFrameId) && survivingIds.has(c.toFrameId),
  );

  // Horizon entry conditions & frame/connection guards
  const upstreamEntryConditions: UpstreamEntryCondition[] = [];
  const downstreamStateConsumers: DownstreamStateConsumer[] = [];

  for (const c of connections) {
    if (!c || !frameById.has(c.fromFrameId) || !frameById.has(c.toFrameId)) continue;
    const fromInside = survivingIds.has(c.fromFrameId);
    const toInside = survivingIds.has(c.toFrameId);

    if (!fromInside && toInside) {
      const connGuard = extractor?.extractConnectionGuard
        ? extractor.extractConnectionGuard(c)
        : defaultExtractConnectionGuard(c);
      const srcFrame = frameById.get(c.fromFrameId)!;
      upstreamEntryConditions.push({
        sourceFrameId: c.fromFrameId,
        targetFrameId: c.toFrameId,
        connectionId: c.id,
        kind: connGuard ? 'connection_guard' : 'horizon_cut_edge',
        ...(connGuard?.key ? { stateKey: connGuard.key } : {}),
        conditionSummary: connGuard?.summary ?? `Incoming ${c.type} from "${srcFrame.title}" (${srcFrame.id})`,
        sourceInsideSubgraph: false,
      });
    } else if (fromInside && toInside) {
      const connGuard = extractor?.extractConnectionGuard
        ? extractor.extractConnectionGuard(c)
        : defaultExtractConnectionGuard(c);
      if (connGuard) {
        upstreamEntryConditions.push({
          sourceFrameId: c.fromFrameId,
          targetFrameId: c.toFrameId,
          connectionId: c.id,
          kind: 'connection_guard',
          ...(connGuard.key ? { stateKey: connGuard.key } : {}),
          conditionSummary: connGuard.summary,
          sourceInsideSubgraph: true,
        });
      }
    }

    if (fromInside) {
      const producer = frameById.get(c.fromFrameId)!;
      const mutations = extractor?.extractFrameMutations
        ? extractor.extractFrameMutations(producer)
        : defaultExtractFrameMutations(producer);
      if (mutations.length > 0 && (!toInside || focusSet.has(c.fromFrameId))) {
        for (const m of mutations) {
          downstreamStateConsumers.push({
            producerFrameId: c.fromFrameId,
            consumerFrameId: c.toFrameId,
            connectionId: c.id,
            ...(m.key ? { stateKey: m.key } : {}),
            consumerInsideSubgraph: toInside,
            impactSummary: m.summary,
          });
        }
      }
    }
  }

  for (const item of survivingFrames) {
    const guards = extractor?.extractFrameGuards
      ? extractor.extractFrameGuards(item.frame)
      : defaultExtractFrameGuards(item.frame);
    for (const g of guards) {
      upstreamEntryConditions.push({
        sourceFrameId: item.frame.id,
        targetFrameId: item.frame.id,
        kind: 'frame_gate',
        ...(g.key ? { stateKey: g.key } : {}),
        conditionSummary: g.summary,
        sourceInsideSubgraph: true,
      });
    }
  }

  const projectId = options?.projectId ?? board?.id ?? 'storyboard';
  const domainId = options?.domainId ?? 'generic';
  const subgraphDigest = hashPayloadFnvDual(
    JSON.stringify({
      projectId,
      domainId,
      focusFrameIds: validFocusIds,
      frameIds: survivingFrames.map(f => [f.frame.id, f.role, f.hopDistance]),
      connectionIds: inducedConnections.map(c => c.id),
      upstreamCount: upstreamEntryConditions.length,
      downstreamCount: downstreamStateConsumers.length,
    }),
  );

  return {
    projectId,
    domainId,
    canonicalBoardDigest: fullDigest,
    subgraphDigest,
    focusFrameIds: validFocusIds,
    missingFocusFrameIds: missingFocusIds,
    hopRadius,
    traversalMode,
    frames: survivingFrames,
    connections: inducedConnections,
    upstreamEntryConditions,
    downstreamStateConsumers,
    truncated,
    totalMatchedFrames,
    omittedFrameIds,
  };
}
