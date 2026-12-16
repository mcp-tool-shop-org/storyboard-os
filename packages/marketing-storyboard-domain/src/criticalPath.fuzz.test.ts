// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { DENSITY_HARD_CAP, DENSITY_SOFT_CAP } from '@storyboard-os/core';
import type { MarketingConnectionType, MarketingFrameType, Storyboard, StoryboardFrame } from './schema';
import {
    MARKETING_CONNECTION_TYPES,
    MARKETING_FRAME_TYPES,
    addMarketingConnection,
    addMarketingFrame,
    createCampaignProject,
    defaultMarketingFrameContent,
    duplicateMarketingFrame,
    removeMarketingConnection,
    removeMarketingFrame,
    setChecklistItemComplete,
    updateMarketingConnection,
} from './project';
import {
    getCampaignCriticalPath,
    getCampaignLaunchReadiness,
    getMeasurementLoopSignals,
    isForwardCampaignEdge,
    isPreLaunchFrame,
} from './launchReadiness';
import { validateMarketingStoryboard } from './validate';
import { generateCampaignHandoff } from './handoff';

function buildValidFrame(id: string, type: MarketingFrameType, idx: number): StoryboardFrame {
    return {
        id,
        type,
        title: `Beat ${id}`,
        summary: `Summary for ${id}`,
        position: { x: idx * 240, y: 0 },
        size: { width: 220, height: 140 },
        content: defaultMarketingFrameContent(type),
        annotations: [],
    };
}

describe('Marketing Forward-DAG, Tarjan SCC & Topology CRUD', () => {
    it('adds all 9 marketing frame types validly, duplicates without auto-edges, and cascades removal + progress', () => {
        let project = createCampaignProject({ title: 'Q1 Launch', templateId: 'product_launch' });

        for (const type of MARKETING_FRAME_TYPES) {
            const added = addMarketingFrame(project, { type });
            expect(added.ok).toBe(true);
            if (!added.ok) continue;
            project = added.project;
            expect(validateMarketingStoryboard(project.storyboard).valid).toBe(true);
        }

        const targetId = project.storyboard.frames[0].id;
        project = setChecklistItemComplete(project, targetId, 0, true);
        const dup = duplicateMarketingFrame(project, targetId);
        expect(dup.ok).toBe(true);
        if (!dup.ok) return;
        expect(dup.project.storyboard.connections).toHaveLength(project.storyboard.connections.length);
        project = dup.project;

        const rem = removeMarketingFrame(project, targetId);
        expect(rem.ok).toBe(true);
        if (!rem.ok) return;
        expect(rem.project.progress.frames[targetId]).toBeUndefined();
        expect(rem.project.storyboard.connections.some(c => c.fromFrameId === targetId || c.toFrameId === targetId)).toBe(false);

        // Protect last remaining beat
        let p = rem.project;
        while (p.storyboard.frames.length > 1) {
            const r = removeMarketingFrame(p, p.storyboard.frames[p.storyboard.frames.length - 1].id);
            expect(r.ok).toBe(true);
            if (!r.ok) break;
            p = r.project;
        }
        expect(removeMarketingFrame(p, p.storyboard.frames[0].id)).toMatchObject({ ok: false, reason: 'last_frame' });
        expect(removeMarketingFrame(p, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
        expect(addMarketingFrame(p, { type: 'bogus' as MarketingFrameType })).toMatchObject({ ok: false, reason: 'invalid_type' });
        expect(duplicateMarketingFrame(p, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
    });

    it('enforces soft/hard density caps and validates connection CRUD + dependency cycles vs closed measurement loops', () => {
        const base = createCampaignProject({ title: 'Density & Edges', templateId: 'product_launch' });
        // Build a board with soft-cap & hard-cap counts
        const extraFrames: StoryboardFrame[] = [];
        for (let i = 0; i < DENSITY_SOFT_CAP; i++) {
            extraFrames.push(buildValidFrame(`extra-${i}`, 'audience', i));
        }
        const atSoft = { ...base, storyboard: { ...base.storyboard, frames: extraFrames, connections: [] } };
        const softAdd = addMarketingFrame(atSoft, { type: 'message' });
        expect(softAdd.ok).toBe(true);
        if (softAdd.ok) {
            expect(softAdd.density.level).toBe('warn');
            expect(softAdd.warning).toBeTruthy();
        }

        const fullFrames: StoryboardFrame[] = [];
        for (let i = 0; i < DENSITY_HARD_CAP; i++) {
            fullFrames.push(buildValidFrame(`full-${i}`, 'audience', i));
        }
        const atHard = { ...base, storyboard: { ...base.storyboard, frames: fullFrames, connections: [] } };
        expect(addMarketingFrame(atHard, { type: 'message' })).toMatchObject({ ok: false, reason: 'density_over' });
        expect(duplicateMarketingFrame(atHard, 'full-0')).toMatchObject({ ok: false, reason: 'density_over' });

        // Connection CRUD + Pre-Launch cycle rejection + closed measurement feedback allowance
        const sb: Storyboard = {
            id: 'sb-cycles',
            title: 'Cycle Test',
            frames: [
                buildValidFrame('aud', 'audience', 0),
                buildValidFrame('appr', 'approval', 1),
                buildValidFrame('launch', 'launch_event', 2),
                buildValidFrame('follow', 'follow_up', 3),
                buildValidFrame('meas', 'measurement', 4),
            ],
            connections: [
                { id: 'c1', fromFrameId: 'aud', toFrameId: 'appr', type: 'dependency' },
                { id: 'c2', fromFrameId: 'appr', toFrameId: 'launch', type: 'approval' },
                { id: 'c3', fromFrameId: 'launch', toFrameId: 'follow', type: 'sequence' },
                { id: 'c4', fromFrameId: 'follow', toFrameId: 'meas', type: 'sequence' },
            ],
        };
        const proj = { ...base, storyboard: sb };

        // Adding a pre-launch back-edge (launch -> aud) creates a forward SCC -> rejected with dependency_cycle
        const cycAttempt = addMarketingConnection(proj, { fromFrameId: 'launch', toFrameId: 'aud', type: 'dependency' });
        expect(cycAttempt).toMatchObject({ ok: false, reason: 'dependency_cycle' });

        // Adding a closed measurement feedback edge (meas -> aud) is ALLOWED!
        const loopOk = addMarketingConnection(proj, { fromFrameId: 'meas', toFrameId: 'aud', type: 'sequence', label: 'Iterate next launch' });
        expect(loopOk.ok).toBe(true);
        if (!loopOk.ok) return;
        expect(getMeasurementLoopSignals(loopOk.project.storyboard)[0]?.isLoop).toBe(true);
        expect(getCampaignLaunchReadiness(loopOk.project.storyboard).dependencyCycleFrameIds).toEqual([]);

        // Follow-up -> pre-launch feedback edge is ALSO allowed by Forward Projection
        const followBack = addMarketingConnection(loopOk.project, { fromFrameId: 'follow', toFrameId: 'aud', type: 'optional' });
        expect(followBack.ok).toBe(true);

        // Update + no-op + remove + error paths
        const upd = updateMarketingConnection(loopOk.project, loopOk.connectionId!, { type: 'optional', label: 'Feedback' });
        expect(upd.ok).toBe(true);
        if (upd.ok) {
            const noop = updateMarketingConnection(upd.project, loopOk.connectionId!, { type: 'optional' });
            expect(noop.ok).toBe(true);
            if (noop.ok) expect(noop.project).toBe(upd.project);
            const rem = removeMarketingConnection(upd.project, loopOk.connectionId!);
            expect(rem.ok).toBe(true);
        }

        expect(addMarketingConnection(proj, { fromFrameId: 'aud', toFrameId: 'aud', type: 'sequence' })).toMatchObject({ ok: false, reason: 'self_loop' });
        expect(addMarketingConnection(proj, { fromFrameId: 'ghost', toFrameId: 'aud', type: 'sequence' })).toMatchObject({ ok: false, reason: 'missing_endpoint' });
        expect(addMarketingConnection(proj, { fromFrameId: 'aud', toFrameId: 'appr', type: 'sequence' })).toMatchObject({ ok: false, reason: 'duplicate_edge' });
        expect(addMarketingConnection(proj, { fromFrameId: 'aud', toFrameId: 'launch', type: 'bad' as MarketingConnectionType })).toMatchObject({ ok: false, reason: 'invalid_type' });
        expect(updateMarketingConnection(proj, 'missing', { type: 'sequence' })).toMatchObject({ ok: false, reason: 'unknown_connection' });
        expect(updateMarketingConnection(proj, 'c1', { type: 'bad' as MarketingConnectionType })).toMatchObject({ ok: false, reason: 'invalid_type' });
        expect(removeMarketingConnection(proj, 'missing')).toMatchObject({ ok: false, reason: 'unknown_connection' });
    });

    it('flags raw pre-launch cycles as MARKETING_DEPENDENCY_CYCLE and blocked launch readiness', () => {
        const cyclicBoard: Storyboard = {
            id: 'sb-raw-cycle',
            title: 'Cyclic Campaign',
            frames: [
                buildValidFrame('a', 'audience', 0),
                buildValidFrame('b', 'message', 1),
                buildValidFrame('c', 'launch_event', 2),
            ],
            connections: [
                { id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'dependency' },
                { id: 'c2', fromFrameId: 'b', toFrameId: 'c', type: 'dependency' },
                { id: 'c3', fromFrameId: 'c', toFrameId: 'a', type: 'dependency' },
            ],
        };
        const val = validateMarketingStoryboard(cyclicBoard);
        expect(val.valid).toBe(false);
        expect(val.errors.some(e => e.code === 'MARKETING_DEPENDENCY_CYCLE')).toBe(true);

        const readiness = getCampaignLaunchReadiness(cyclicBoard);
        expect(readiness.level).toBe('blocked');
        expect(readiness.dependencyCycleFrameIds).toEqual(['a', 'b', 'c']);
        expect(readiness.summary).toMatch(/dependency cycle/i);
    });

    it('fuzz: arbitrary cyclic and acyclic campaign graphs never hang and preserve critical path & SCC invariants', () => {
        const frameTypeArb = fc.constantFrom<MarketingFrameType>(...MARKETING_FRAME_TYPES);
        const connTypeArb = fc.constantFrom<MarketingConnectionType>(...MARKETING_CONNECTION_TYPES);

        fc.assert(
            fc.property(
                fc.array(frameTypeArb, { minLength: 2, maxLength: 10 }),
                fc.array(
                    fc.record({
                        fromIdx: fc.integer({ min: 0, max: 9 }),
                        toIdx: fc.integer({ min: 0, max: 9 }),
                        type: connTypeArb,
                    }),
                    { minLength: 0, maxLength: 18 },
                ),
                (types, rawEdges) => {
                    const frames = types.map((t, i) => buildValidFrame(`f${i}`, t, i));
                    const seenEdges = new Set<string>();
                    const connections = [];
                    let edgeSeq = 0;
                    for (const e of rawEdges) {
                        const from = frames[e.fromIdx % frames.length];
                        const to = frames[e.toIdx % frames.length];
                        if (from.id === to.id) continue;
                        const pair = `${from.id}->${to.id}`;
                        if (seenEdges.has(pair)) continue;
                        seenEdges.add(pair);
                        connections.push({
                            id: `c${edgeSeq++}`,
                            fromFrameId: from.id,
                            toFrameId: to.id,
                            type: e.type,
                        });
                    }
                    const board: Storyboard = { id: 'fuzz', title: 'Fuzz', frames, connections };

                    const path = getCampaignCriticalPath(board);
                    // Path must be simple (no repeated nodes) and every id must exist
                    expect(new Set(path).size).toBe(path.length);
                    const hasLaunch = frames.some(f => f.type === 'launch_event');
                    if (!hasLaunch) {
                        expect(path).toEqual([]);
                    } else {
                        expect(path.length).toBeGreaterThanOrEqual(1);
                    }

                    const readiness = getCampaignLaunchReadiness(board);
                    const val = validateMarketingStoryboard(board);
                    const hasCycleError = val.errors.some(e => e.code === 'MARKETING_DEPENDENCY_CYCLE');
                    expect(readiness.dependencyCycleFrameIds.length > 0).toBe(hasCycleError);
                    if (hasCycleError) {
                        expect(readiness.level).toBe('blocked');
                    }

                    // Handoff always terminates and emits every frame exactly once
                    const handoff = generateCampaignHandoff(board);
                    expect(handoff.beats).toHaveLength(frames.length);

                    // Verify edge predicate invariant on every connection
                    const byId = new Map(frames.map(f => [f.id, f]));
                    for (const c of connections) {
                        const from = byId.get(c.fromFrameId)!;
                        const to = byId.get(c.toFrameId)!;
                        const expected = from.type !== 'measurement' && !(from.type === 'follow_up' && isPreLaunchFrame(to));
                        expect(isForwardCampaignEdge(c, from, to)).toBe(expected);
                    }
                },
            ),
            { numRuns: 140 },
        );
    });
});
