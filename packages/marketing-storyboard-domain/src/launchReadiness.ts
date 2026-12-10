// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-domain / launchReadiness.ts ───────────────────────────────────
//
// Launch Readiness Signal Layer (0C)
//
// Domain helpers that answer: "What blocks launch, and can this campaign ship?"
//
// Exports:
//   getCampaignLaunchReadiness()  — headline rollup signal
//   getCampaignCriticalPath()     — longest path through launch_event (all connection types)
//   getApprovalGateSignals()      — approval gate visibility at board level
//   getMeasurementLoopSignals()   — measurement closure signals
//
// These live in the domain because they encode marketing campaign rules.
// The app only consumes the result shapes.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
    findStronglyConnectedComponents,
    topologicalOrderCycleSafe,
} from '@storyboard-os/core';
import type {
    MarketingFrameType,
    Storyboard,
    StoryboardFrame,
    StoryboardConnection,
} from './schema';
import { getCampaignBeatStatus } from './beatStatus';
import type { CampaignBeatStatusLevel, MissingSpecReason } from './beatStatus';

// ─── Pre-Launch Forward Projection ────────────────────────────────────────────

const PRE_LAUNCH_FRAME_TYPES = new Set<MarketingFrameType>([
    'audience',
    'message',
    'touchpoint',
    'asset',
    'approval',
    'launch_event',
]);

/** True for pre-launch / launch frame types that cannot depend cyclically on themselves. */
export function isPreLaunchFrame(frame: Pick<StoryboardFrame, 'type'>): boolean {
    return PRE_LAUNCH_FRAME_TYPES.has(frame.type);
}

/**
 * Forward-projection edge filter:
 * Excludes intentional post-launch feedback loops (`measurement -> *` and
 * `follow_up -> pre-launch`) so closed measurement loops stay valid while
 * genuine pre-launch dependency cycles are flagged by Tarjan SCC.
 */
export function isForwardCampaignEdge(
    _conn: StoryboardConnection,
    fromFrame: StoryboardFrame,
    toFrame: StoryboardFrame,
): boolean {
    return (
        fromFrame.type !== 'measurement' &&
        !(fromFrame.type === 'follow_up' && isPreLaunchFrame(toFrame))
    );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type LaunchReadinessLevel = 'ready' | 'at_risk' | 'blocked' | 'draft';

/** Board-badge labels — markdown Launch section must match these strings. */
export const LAUNCH_READINESS_LABELS: Record<LaunchReadinessLevel, string> = {
    ready: 'READY',
    at_risk: 'AT RISK',
    blocked: 'BLOCKED',
    draft: 'DRAFT',
};

export interface LaunchReadinessSummary {
    level: LaunchReadinessLevel;
    blockedFrameIds: string[];
    approvalGateFrameIds: string[];
    missingMeasurementFrameIds: string[];
    criticalPathFrameIds: string[];
    /** Frame IDs participating in an illegal forward-projected dependency cycle. */
    dependencyCycleFrameIds: string[];
    summary: string;
}

export interface ApprovalGateSignal {
    frameId: string;
    title: string;
    status: CampaignBeatStatusLevel;
    missing: MissingSpecReason[];
    blocksLaunch: boolean;
    hasApprovalRequirements: boolean;
}

export interface MeasurementLoopSignal {
    frameId: string;
    title: string;
    hasMetrics: boolean;
    metricsCount: number;
    hasIncomingConnection: boolean;
    hasOutgoingConnection: boolean;
    isLoop: boolean;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Build adjacency list (fromId → toIds) — every MarketingConnectionType counts. */
function buildAdjacency(connections: StoryboardConnection[]): Map<string, string[]> {
    const adj = new Map<string, string[]>();
    for (const conn of connections) {
        const list = adj.get(conn.fromFrameId) ?? [];
        list.push(conn.toFrameId);
        adj.set(conn.fromFrameId, list);
    }
    return adj;
}

/** Build reverse adjacency (toId → fromIds) — every MarketingConnectionType counts. */
function buildReverseAdjacency(connections: StoryboardConnection[]): Map<string, string[]> {
    const rev = new Map<string, string[]>();
    for (const conn of connections) {
        const list = rev.get(conn.toFrameId) ?? [];
        list.push(conn.fromFrameId);
        rev.set(conn.toFrameId, list);
    }
    return rev;
}

/**
 * Find the longest forward path from any root to and through `launch_event`
 * using the Pre-Launch Forward Projection (`isForwardCampaignEdge`) and
 * cycle-safe topological ordering (`topologicalOrderCycleSafe`).
 *
 * Strictly relaxing only edges that advance `topoRank` guarantees an acyclic
 * `prev` tree and `O(V + E)` termination even when pre-launch cycles exist.
 */
function longestPathToLaunchEvent(
    frames: StoryboardFrame[],
    connections: StoryboardConnection[],
): string[] {
    if (frames.length === 0) return [];

    const frameById = new Map<string, StoryboardFrame>();
    for (const f of frames) {
        if (f && typeof f.id === 'string' && !frameById.has(f.id)) {
            frameById.set(f.id, f);
        }
    }
    const frameIds = new Set(frameById.keys());

    // Build forward-projected adjacency list
    const forwardAdj = new Map<string, string[]>();
    for (const id of frameIds) forwardAdj.set(id, []);
    for (const c of connections) {
        if (!c) continue;
        const from = frameById.get(c.fromFrameId);
        const to = frameById.get(c.toFrameId);
        if (!from || !to) continue;
        if (!isForwardCampaignEdge(c, from, to)) continue;
        forwardAdj.get(from.id)!.push(to.id);
    }

    const { orderedIds } = topologicalOrderCycleSafe(
        { frames, connections },
        { edgeFilter: isForwardCampaignEdge },
    );
    const topoRank = new Map<string, number>(orderedIds.map((id, idx) => [id, idx]));

    // Longest-path DP strictly along forward-rank edges (cycle-safe)
    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    for (const id of orderedIds) {
        dist.set(id, 0);
        prev.set(id, null);
    }

    for (const id of orderedIds) {
        const d = dist.get(id) ?? 0;
        const fromRank = topoRank.get(id) ?? 0;
        for (const neighbor of forwardAdj.get(id) ?? []) {
            const toRank = topoRank.get(neighbor) ?? -1;
            if (toRank <= fromRank) continue;
            if (d + 1 > (dist.get(neighbor) ?? 0)) {
                dist.set(neighbor, d + 1);
                prev.set(neighbor, id);
            }
        }
    }

    // Find launch_event frame with longest distance
    let bestLaunchId: string | null = null;
    let bestDist = -1;
    for (const f of frames) {
        if (f.type === 'launch_event') {
            const d = dist.get(f.id) ?? 0;
            if (d > bestDist) {
                bestDist = d;
                bestLaunchId = f.id;
            }
        }
    }

    if (!bestLaunchId) return [];

    // Extend downstream from launch_event along forward-projected edges
    let endId = bestLaunchId;
    for (const id of orderedIds) {
        if ((dist.get(id) ?? 0) > (dist.get(endId) ?? 0)) {
            if (isReachableFrom(bestLaunchId, id, forwardAdj, frameIds)) {
                endId = id;
            }
        }
    }

    // Trace back from endId to root with visited guard
    const path: string[] = [];
    const seen = new Set<string>();
    let current: string | null = endId;
    while (current !== null && !seen.has(current)) {
        seen.add(current);
        path.unshift(current);
        current = prev.get(current) ?? null;
    }

    return path;
}

/** BFS reachability check */
function isReachableFrom(from: string, to: string, adj: Map<string, string[]>, valid: Set<string>): boolean {
    const visited = new Set<string>();
    const queue = [from];
    while (queue.length > 0) {
        const id = queue.shift()!;
        if (id === to) return true;
        if (visited.has(id)) continue;
        visited.add(id);
        for (const neighbor of adj.get(id) ?? []) {
            if (valid.has(neighbor) && !visited.has(neighbor)) {
                queue.push(neighbor);
            }
        }
    }
    return false;
}

/** Check if an approval frame blocks (connects to) a launch_event */
function approvalBlocksLaunch(
    approvalFrameId: string,
    connections: StoryboardConnection[],
    frames: StoryboardFrame[],
): boolean {
    const adj = buildAdjacency(connections);
    const frameIds = new Set(frames.map(f => f.id));
    const launchIds = new Set(frames.filter(f => f.type === 'launch_event').map(f => f.id));

    // BFS from approval frame — does it reach a launch_event?
    const visited = new Set<string>();
    const queue = [approvalFrameId];
    while (queue.length > 0) {
        const id = queue.shift()!;
        if (launchIds.has(id)) return true;
        if (visited.has(id)) continue;
        visited.add(id);
        for (const neighbor of adj.get(id) ?? []) {
            if (frameIds.has(neighbor) && !visited.has(neighbor)) {
                queue.push(neighbor);
            }
        }
    }
    return false;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Headline launch readiness signal.
 * Answers: "Can this campaign ship?"
 */
export function getCampaignLaunchReadiness(campaign: Storyboard): LaunchReadinessSummary {
    const { frames, connections } = campaign;

    // Empty board: disagreeing with validateMarketingStoryboard (EMPTY_STORYBOARD)
    // and getCampaignReadiness (readyFraction:0) by reporting 'ready' is wrong —
    // zero beats means the campaign is still a draft, not launch-ready.
    if (frames.length === 0) {
        return {
            level: 'draft',
            blockedFrameIds: [],
            approvalGateFrameIds: [],
            missingMeasurementFrameIds: [],
            criticalPathFrameIds: [],
            dependencyCycleFrameIds: [],
            summary: 'Campaign has no beats — add frames before launch readiness applies',
        };
    }

    // Compute per-frame status. PARTIAL beats demote launch (F-4001f5ff) —
    // "spec complete" is only true when every beat is SPEC.
    const blockedFrameIds: string[] = [];
    let draftCount = 0;
    let partialCount = 0;
    let readyCount = 0;
    for (const frame of frames) {
        const status = getCampaignBeatStatus(frame);
        if (status.level === 'blocked') blockedFrameIds.push(frame.id);
        else if (status.level === 'draft') draftCount++;
        else if (status.level === 'partial') partialCount++;
        else if (status.level === 'ready') readyCount++;
    }

    // Approval gates
    const approvalGateFrameIds = frames
        .filter(f => f.type === 'approval')
        .map(f => f.id);

    // Measurement frames missing metrics.
    // `?.` guards frames whose content is null/missing (DM-002).
    const missingMeasurementFrameIds = frames
        .filter(f => f.type === 'measurement')
        .filter(f => (f.content?.metrics?.length ?? 0) === 0)
        .map(f => f.id);

    // Open measurement loops: metrics present but no feedback edge (hasMetrics && !isLoop).
    // Must demote ready — the Launch Blockers rail already lists these.
    const openLoopCount = getMeasurementLoopSignals(campaign)
        .filter(s => s.hasMetrics && !s.isLoop)
        .length;
    const hasOpenMeasurementLoops = openLoopCount > 0;

    // Pre-Launch Forward Projection SCC check (allows closed measurement feedback loops)
    const forwardScc = findStronglyConnectedComponents(campaign, {
        edgeFilter: isForwardCampaignEdge,
    });
    const dependencyCycleFrameIds = [...forwardScc.cyclicFrameIds];
    const hasDependencyCycle = dependencyCycleFrameIds.length > 0;

    // Critical path (forward-projected & cycle-safe)
    const criticalPathFrameIds = longestPathToLaunchEvent(frames, connections);

    // Determine overall level
    const hasBlockedOnCriticalPath = criticalPathFrameIds.some(id => blockedFrameIds.includes(id));
    const hasBlockedApproval = approvalGateFrameIds.some(id => blockedFrameIds.includes(id));
    const hasAnyBlocked = blockedFrameIds.length > 0;
    const hasMeasurementGap = missingMeasurementFrameIds.length > 0;

    let level: LaunchReadinessLevel;
    let summary: string;

    if (hasDependencyCycle) {
        level = 'blocked';
        const cycleCount = dependencyCycleFrameIds.length;
        const suffix = blockedFrameIds.length > 0
            ? ` and ${blockedFrameIds.length} launch ${blockedFrameIds.length === 1 ? 'blocker' : 'blockers'}`
            : '';
        summary = `Dependency cycle across ${cycleCount} beats${suffix} — break the pre-launch loop before shipping`;
    } else if (hasBlockedOnCriticalPath || hasBlockedApproval) {
        level = 'blocked';
        const blockerCount = blockedFrameIds.length;
        summary = `${blockerCount} launch ${blockerCount === 1 ? 'blocker' : 'blockers'} — campaign cannot ship`;
    } else if (hasAnyBlocked || hasMeasurementGap || hasOpenMeasurementLoops || partialCount > 0) {
        level = 'at_risk';
        const issues: string[] = [];
        if (hasAnyBlocked) issues.push(`${blockedFrameIds.length} blocked`);
        if (partialCount > 0) {
            issues.push(
                partialCount === 1 ? '1 beat still partial' : `${partialCount} beats still partial`,
            );
        }
        if (hasMeasurementGap) issues.push('measurement gaps');
        if (hasOpenMeasurementLoops) {
            issues.push(
                openLoopCount === 1 ? '1 open measurement loop' : `${openLoopCount} open measurement loops`,
            );
        }
        summary = `At risk — ${issues.join(', ')}`;
    } else if (draftCount > frames.length / 2) {
        level = 'draft';
        summary = `Campaign in draft — ${draftCount}/${frames.length} beats underspecified`;
    } else if (readyCount === frames.length) {
        level = 'ready';
        summary = 'Campaign implementation spec complete';
    } else {
        // No blocked / measurement / partial issues, but not every beat is SPEC.
        level = 'ready';
        summary = 'No hard launch blockers';
    }

    return {
        level,
        blockedFrameIds,
        approvalGateFrameIds,
        missingMeasurementFrameIds,
        criticalPathFrameIds,
        dependencyCycleFrameIds,
        summary,
    };
}

/**
 * Critical path: longest chain through launch_event across all connection types.
 * Returns frame IDs in execution order.
 */
export function getCampaignCriticalPath(campaign: Storyboard): string[] {
    return longestPathToLaunchEvent(campaign.frames, campaign.connections);
}

/**
 * Approval gate signals for board-level visibility.
 */
export function getApprovalGateSignals(campaign: Storyboard): ApprovalGateSignal[] {
    const { frames, connections } = campaign;

    return frames
        .filter(f => f.type === 'approval')
        .map(f => {
            const status = getCampaignBeatStatus(f);
            return {
                frameId: f.id,
                title: f.title,
                status: status.level,
                missing: status.missing,
                blocksLaunch: approvalBlocksLaunch(f.id, connections, frames),
                // `?.` guards frames whose content is null/missing (DM-002).
                hasApprovalRequirements: (f.content?.approvalRequirements?.length ?? 0) > 0,
            };
        });
}

/**
 * Measurement loop signals — does the campaign close the measurement loop?
 */
export function getMeasurementLoopSignals(campaign: Storyboard): MeasurementLoopSignal[] {
    const { frames, connections } = campaign;

    const incomingMap = buildReverseAdjacency(connections);
    const outgoingMap = buildAdjacency(connections);

    return frames
        .filter(f => f.type === 'measurement')
        .map(f => {
            // `?.` guards frames whose content is null/missing (DM-002).
            const hasMetrics = (f.content?.metrics?.length ?? 0) > 0;
            const hasIncoming = (incomingMap.get(f.id)?.length ?? 0) > 0;
            const hasOutgoing = (outgoingMap.get(f.id)?.length ?? 0) > 0;

            return {
                frameId: f.id,
                title: f.title,
                hasMetrics,
                metricsCount: f.content?.metrics?.length ?? 0,
                hasIncomingConnection: hasIncoming,
                hasOutgoingConnection: hasOutgoing,
                // A loop means measurement feeds back — has both incoming AND outgoing
                isLoop: hasIncoming && hasOutgoing,
            };
        });
}
