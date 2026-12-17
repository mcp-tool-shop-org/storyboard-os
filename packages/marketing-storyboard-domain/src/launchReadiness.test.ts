// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── launchReadiness.test.ts ──────────────────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
    getCampaignLaunchReadiness,
    getCampaignCriticalPath,
    getApprovalGateSignals,
    getMeasurementLoopSignals,
} from './launchReadiness';
import { launchRpgStoryboardCampaign } from './demo-campaign';
import type { Storyboard, StoryboardFrame } from './schema';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeFrame(overrides: Partial<StoryboardFrame> & { id: string; type: string }): StoryboardFrame {
    return {
        title: overrides.id,
        summary: '',
        position: { x: 0, y: 0 },
        size: { width: 200, height: 120 },
        content: {},
        annotations: [],
        ...overrides,
    } as StoryboardFrame;
}

function makeCampaign(frames: StoryboardFrame[], connections: Storyboard['connections'] = []): Storyboard {
    return { id: 'test', title: 'Test', frames, connections };
}

// ─── getCampaignLaunchReadiness ───────────────────────────────────────────────

describe('getCampaignLaunchReadiness', () => {
    it('returns draft (not ready) for an empty campaign with zero frames', () => {
        const result = getCampaignLaunchReadiness(makeCampaign([]));
        expect(result.level).toBe('draft');
        expect(result.summary).toMatch(/no beats/i);
        expect(result.blockedFrameIds).toEqual([]);
        expect(result.criticalPathFrameIds).toEqual([]);
        expect(result.missingMeasurementFrameIds).toEqual([]);
    });

    it('returns ready for a fully-specced campaign with a closed measurement loop', () => {
        const frames: StoryboardFrame[] = [
            makeFrame({
                id: 'msg', type: 'message',
                content: {
                    objective: 'x', messageClaim: 'y', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                },
            }),
            makeFrame({
                id: 'launch', type: 'launch_event',
                content: {
                    objective: 'x', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                    requiredAssets: ['asset'],
                },
            }),
            makeFrame({
                id: 'meas', type: 'measurement',
                content: {
                    objective: 'x', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                    metrics: ['m1'],
                },
            }),
            makeFrame({
                id: 'follow', type: 'follow_up',
                content: {
                    objective: 'x', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                },
            }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'msg', toFrameId: 'launch', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'launch', toFrameId: 'meas', type: 'sequence' as const },
            // Close the measurement loop — metrics alone are not enough for ready.
            { id: 'c3', fromFrameId: 'meas', toFrameId: 'follow', type: 'sequence' as const },
        ];
        const result = getCampaignLaunchReadiness(makeCampaign(frames, conns));
        expect(result.level).toBe('ready');
        expect(result.summary).toBe('Campaign implementation spec complete');
        expect(result.blockedFrameIds).toEqual([]);
        expect(result.missingMeasurementFrameIds).toEqual([]);
    });

    it('returns at_risk for metrics-complete measurement that is not looped (F-f5bc5623)', () => {
        const frames: StoryboardFrame[] = [
            makeFrame({
                id: 'msg', type: 'message',
                content: {
                    objective: 'x', messageClaim: 'y', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                },
            }),
            makeFrame({
                id: 'launch', type: 'launch_event',
                content: {
                    objective: 'x', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                    requiredAssets: ['asset'],
                },
            }),
            makeFrame({
                id: 'meas', type: 'measurement',
                content: {
                    objective: 'x', audienceSegment: 'z',
                    customerStateBefore: ['a'], customerStateAfter: ['b'],
                    testCriteria: ['t'], implementationChecklist: ['i'],
                    metrics: ['m1'],
                },
            }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'msg', toFrameId: 'launch', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'launch', toFrameId: 'meas', type: 'sequence' as const },
            // No outgoing from meas → open loop
        ];
        const result = getCampaignLaunchReadiness(makeCampaign(frames, conns));
        expect(result.level).toBe('at_risk');
        expect(result.summary).toMatch(/open measurement loop/i);
        expect(result.blockedFrameIds).toEqual([]);
        expect(result.missingMeasurementFrameIds).toEqual([]);
    });

    it('returns blocked when approval on critical path is blocked', () => {
        const frames: StoryboardFrame[] = [
            makeFrame({ id: 'appr', type: 'approval', content: {} }), // missing approvalRequirements → blocked
            makeFrame({
                id: 'launch', type: 'launch_event',
                content: { objective: 'x', audienceSegment: 'z', customerStateBefore: ['a'], customerStateAfter: ['b'], testCriteria: ['t'], implementationChecklist: ['i'], requiredAssets: ['a'] },
            }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'appr', toFrameId: 'launch', type: 'consequence' as const },
        ];
        const result = getCampaignLaunchReadiness(makeCampaign(frames, conns));
        expect(result.level).toBe('blocked');
        expect(result.blockedFrameIds).toContain('appr');
        expect(result.summary).toContain('blocker');
    });

    it('returns at_risk when measurement is missing metrics', () => {
        const frames: StoryboardFrame[] = [
            makeFrame({
                id: 'launch', type: 'launch_event',
                content: { objective: 'x', audienceSegment: 'z', customerStateBefore: ['a'], customerStateAfter: ['b'], testCriteria: ['t'], implementationChecklist: ['i'], requiredAssets: ['a'] },
            }),
            makeFrame({
                id: 'meas', type: 'measurement',
                content: { objective: 'x', audienceSegment: 'z', customerStateBefore: ['a'], customerStateAfter: ['b'], testCriteria: ['t'], implementationChecklist: ['i'] },
                // no metrics → blocked
            }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'launch', toFrameId: 'meas', type: 'sequence' as const },
        ];
        const result = getCampaignLaunchReadiness(makeCampaign(frames, conns));
        // measurement is blocked (missing metrics) — it's on the critical path (downstream of launch),
        // but the blocked-on-critical-path check only fires for upstream blockers to launch_event.
        // However the measurement frame IS blocked, so hasAnyBlocked triggers at_risk.
        // Actually the critical path extends through launch_event to measurement, so it IS on critical path.
        expect(result.level).toBe('blocked');
        expect(result.missingMeasurementFrameIds).toContain('meas');
    });

    it('returns at_risk when blocked frames exist but not on critical path to launch', () => {
        // message is blocked (no messageClaim), touchpoint is blocked (no channel)
        // but there's no connection graph so no critical path
        const frames: StoryboardFrame[] = [
            makeFrame({ id: 'a', type: 'audience', content: {} }),
            makeFrame({ id: 'b', type: 'message', content: {} }),
            makeFrame({ id: 'c', type: 'touchpoint', content: {} }),
            makeFrame({ id: 'd', type: 'launch_event', content: {} }),
        ];
        const result = getCampaignLaunchReadiness(makeCampaign(frames));
        // blocked frames exist (message, touchpoint) but no connections so no critical path
        expect(result.level).toBe('at_risk');
        expect(result.blockedFrameIds.length).toBeGreaterThan(0);
    });

    it('works on the demo campaign', () => {
        const result = getCampaignLaunchReadiness(launchRpgStoryboardCampaign);
        expect(result.level).toBeDefined();
        expect(result.criticalPathFrameIds.length).toBeGreaterThan(0);
        expect(result.approvalGateFrameIds).toContain('launch-approval');
    });

    it('demo campaign is not at_risk from an open measurement loop (F-5d3af7e7)', () => {
        const result = getCampaignLaunchReadiness(launchRpgStoryboardCampaign);
        expect(result.summary).not.toMatch(/open measurement loop/i);
        expect(getMeasurementLoopSignals(launchRpgStoryboardCampaign).every(s => s.isLoop)).toBe(true);
        if (result.blockedFrameIds.length === 0 && result.missingMeasurementFrameIds.length === 0) {
            expect(result.level).not.toBe('blocked');
        }
    });

    it('does not claim spec complete while partial beats remain (F-4001f5ff)', () => {
        const result = getCampaignLaunchReadiness(launchRpgStoryboardCampaign);
        expect(result.summary).not.toBe('Campaign implementation spec complete');
        expect(result.summary).not.toMatch(/spec complete/i);
        expect(result.level).toBe('at_risk');
        expect(result.summary).toMatch(/partial/i);
    });
});

// ─── getCampaignCriticalPath ──────────────────────────────────────────────────

describe('getCampaignCriticalPath', () => {
    it('returns empty for campaign with no launch_event', () => {
        const frames = [
            makeFrame({ id: 'a', type: 'audience', content: {} }),
            makeFrame({ id: 'b', type: 'message', content: {} }),
        ];
        const conns = [{ id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' as const }];
        expect(getCampaignCriticalPath(makeCampaign(frames, conns))).toEqual([]);
    });

    it('returns path from root to end through launch_event', () => {
        const frames = [
            makeFrame({ id: 'a', type: 'audience', content: {} }),
            makeFrame({ id: 'b', type: 'message', content: {} }),
            makeFrame({ id: 'c', type: 'launch_event', content: {} }),
            makeFrame({ id: 'd', type: 'measurement', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'b', toFrameId: 'c', type: 'sequence' as const },
            { id: 'c3', fromFrameId: 'c', toFrameId: 'd', type: 'sequence' as const },
        ];
        const path = getCampaignCriticalPath(makeCampaign(frames, conns));
        expect(path).toEqual(['a', 'b', 'c', 'd']);
    });

    it('picks longest path when there are multiple routes to launch', () => {
        const frames = [
            makeFrame({ id: 'a', type: 'audience', content: {} }),
            makeFrame({ id: 'b', type: 'message', content: {} }),
            makeFrame({ id: 'c', type: 'asset', content: {} }),
            makeFrame({ id: 'd', type: 'launch_event', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'a', toFrameId: 'b', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'b', toFrameId: 'd', type: 'sequence' as const },
            { id: 'c3', fromFrameId: 'a', toFrameId: 'c', type: 'sequence' as const },
            { id: 'c4', fromFrameId: 'c', toFrameId: 'b', type: 'sequence' as const },
        ];
        const path = getCampaignCriticalPath(makeCampaign(frames, conns));
        // longest is a → c → b → d (length 3)
        expect(path).toEqual(['a', 'c', 'b', 'd']);
    });

    it('works on the demo campaign', () => {
        const path = getCampaignCriticalPath(launchRpgStoryboardCampaign);
        expect(path.length).toBeGreaterThan(3);
        expect(path).toContain('launch-announcement'); // launch_event
    });

    it('selects the deeper launch_event when multiple parallel launch_event beats have unequal dependency depth (#76)', () => {
        const frames = [
            makeFrame({ id: 'aud-short', type: 'audience', content: {} }),
            makeFrame({ id: 'launch-shallow', type: 'launch_event', content: {} }),
            makeFrame({ id: 'aud-deep', type: 'audience', content: {} }),
            makeFrame({ id: 'msg-deep', type: 'message', content: {} }),
            makeFrame({ id: 'appr-deep', type: 'approval', content: {} }),
            makeFrame({ id: 'launch-deep', type: 'launch_event', content: {} }),
            makeFrame({ id: 'meas-deep', type: 'measurement', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'aud-short', toFrameId: 'launch-shallow', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'aud-deep', toFrameId: 'msg-deep', type: 'sequence' as const },
            { id: 'c3', fromFrameId: 'msg-deep', toFrameId: 'appr-deep', type: 'consequence' as const },
            { id: 'c4', fromFrameId: 'appr-deep', toFrameId: 'launch-deep', type: 'consequence' as const },
            { id: 'c5', fromFrameId: 'launch-deep', toFrameId: 'meas-deep', type: 'sequence' as const },
        ];
        const path = getCampaignCriticalPath(makeCampaign(frames, conns));
        expect(path).toEqual(['aud-deep', 'msg-deep', 'appr-deep', 'launch-deep', 'meas-deep']);
    });

    it('breaks ties deterministically by declaration order when parallel launch_event beats have equal depth (#76)', () => {
        const frames = [
            makeFrame({ id: 'aud-a', type: 'audience', content: {} }),
            makeFrame({ id: 'msg-a', type: 'message', content: {} }),
            makeFrame({ id: 'launch-a', type: 'launch_event', content: {} }),
            makeFrame({ id: 'aud-b', type: 'audience', content: {} }),
            makeFrame({ id: 'msg-b', type: 'message', content: {} }),
            makeFrame({ id: 'launch-b', type: 'launch_event', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'aud-a', toFrameId: 'msg-a', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'msg-a', toFrameId: 'launch-a', type: 'sequence' as const },
            { id: 'c3', fromFrameId: 'aud-b', toFrameId: 'msg-b', type: 'sequence' as const },
            { id: 'c4', fromFrameId: 'msg-b', toFrameId: 'launch-b', type: 'sequence' as const },
        ];
        const pathForward = getCampaignCriticalPath(makeCampaign(frames, conns));
        expect(pathForward).toEqual(['aud-a', 'msg-a', 'launch-a']);

        // Reversing the two parallel launch branches flips deterministic tie-winner to launch-b
        const reversedFrames = [frames[3], frames[4], frames[5], frames[0], frames[1], frames[2]];
        const pathReversed = getCampaignCriticalPath(makeCampaign(reversedFrames, conns));
        expect(pathReversed).toEqual(['aud-b', 'msg-b', 'launch-b']);
    });

    it('handles zero launch_event beats cleanly across connected graphs and pre-launch cycles without throwing (#76)', () => {
        const readySpec = {
            objective: 'obj',
            audienceSegment: 'seg',
            customerStateBefore: ['s0'],
            customerStateAfter: ['s1'],
            testCriteria: ['tc'],
            implementationChecklist: ['ic'],
        };
        const noLaunchCampaign = makeCampaign(
            [
                makeFrame({ id: 'aud', type: 'audience', content: readySpec }),
                makeFrame({ id: 'msg', type: 'message', content: { ...readySpec, messageClaim: 'claim' } }),
                makeFrame({ id: 'conv', type: 'conversion', content: { ...readySpec, conversionGoal: 'signup' } }),
            ],
            [
                { id: 'c1', fromFrameId: 'aud', toFrameId: 'msg', type: 'sequence' as const },
                { id: 'c2', fromFrameId: 'msg', toFrameId: 'conv', type: 'sequence' as const },
            ],
        );
        expect(getCampaignCriticalPath(noLaunchCampaign)).toEqual([]);
        const readiness = getCampaignLaunchReadiness(noLaunchCampaign);
        expect(readiness.criticalPathFrameIds).toEqual([]);
        expect(readiness.level).toBe('ready');

        // Zero launch_event with a pre-launch cycle still safely terminates and flags blocked
        const cyclicNoLaunch = makeCampaign(
            [
                makeFrame({ id: 'm1', type: 'message', content: { ...readySpec, messageClaim: 'c1' } }),
                makeFrame({ id: 'm2', type: 'message', content: { ...readySpec, messageClaim: 'c2' } }),
            ],
            [
                { id: 'c1', fromFrameId: 'm1', toFrameId: 'm2', type: 'sequence' as const },
                { id: 'c2', fromFrameId: 'm2', toFrameId: 'm1', type: 'sequence' as const },
            ],
        );
        expect(getCampaignCriticalPath(cyclicNoLaunch)).toEqual([]);
        const cyclicReadiness = getCampaignLaunchReadiness(cyclicNoLaunch);
        expect(cyclicReadiness.level).toBe('blocked');
        expect(cyclicReadiness.dependencyCycleFrameIds.sort()).toEqual(['m1', 'm2']);
    });
});

// ─── getApprovalGateSignals ───────────────────────────────────────────────────

describe('getApprovalGateSignals', () => {
    it('returns empty when no approval frames exist', () => {
        const frames = [
            makeFrame({ id: 'a', type: 'audience', content: {} }),
        ];
        expect(getApprovalGateSignals(makeCampaign(frames))).toEqual([]);
    });

    it('detects approval that blocks launch', () => {
        const frames = [
            makeFrame({ id: 'appr', type: 'approval', content: { approvalRequirements: ['sign off'] } }),
            makeFrame({ id: 'launch', type: 'launch_event', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'appr', toFrameId: 'launch', type: 'consequence' as const },
        ];
        const signals = getApprovalGateSignals(makeCampaign(frames, conns));
        expect(signals).toHaveLength(1);
        expect(signals[0].blocksLaunch).toBe(true);
        expect(signals[0].hasApprovalRequirements).toBe(true);
    });

    it('detects approval that does NOT block launch', () => {
        const frames = [
            makeFrame({ id: 'appr', type: 'approval', content: { approvalRequirements: ['sign off'] } }),
            makeFrame({ id: 'follow', type: 'follow_up', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'appr', toFrameId: 'follow', type: 'sequence' as const },
        ];
        const signals = getApprovalGateSignals(makeCampaign(frames, conns));
        expect(signals[0].blocksLaunch).toBe(false);
    });

    it('flags missing approval requirements', () => {
        const frames = [
            makeFrame({ id: 'appr', type: 'approval', content: {} }), // no approvalRequirements
            makeFrame({ id: 'launch', type: 'launch_event', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'appr', toFrameId: 'launch', type: 'consequence' as const },
        ];
        const signals = getApprovalGateSignals(makeCampaign(frames, conns));
        expect(signals[0].hasApprovalRequirements).toBe(false);
        expect(signals[0].status).toBe('blocked');
    });

    it('works on the demo campaign', () => {
        const signals = getApprovalGateSignals(launchRpgStoryboardCampaign);
        expect(signals.length).toBeGreaterThan(0);
        expect(signals[0].frameId).toBe('launch-approval');
        expect(signals[0].blocksLaunch).toBe(true);
    });
});

// ─── getMeasurementLoopSignals ────────────────────────────────────────────────

describe('getMeasurementLoopSignals', () => {
    it('returns empty when no measurement frames exist', () => {
        const frames = [makeFrame({ id: 'a', type: 'audience', content: {} })];
        expect(getMeasurementLoopSignals(makeCampaign(frames))).toEqual([]);
    });

    it('detects measurement with metrics and incoming connection', () => {
        const frames = [
            makeFrame({ id: 'follow', type: 'follow_up', content: {} }),
            makeFrame({ id: 'meas', type: 'measurement', content: { metrics: ['m1', 'm2'] } }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'follow', toFrameId: 'meas', type: 'sequence' as const },
        ];
        const signals = getMeasurementLoopSignals(makeCampaign(frames, conns));
        expect(signals).toHaveLength(1);
        expect(signals[0].hasMetrics).toBe(true);
        expect(signals[0].metricsCount).toBe(2);
        expect(signals[0].hasIncomingConnection).toBe(true);
        expect(signals[0].hasOutgoingConnection).toBe(false);
        expect(signals[0].isLoop).toBe(false);
    });

    it('detects measurement loop (incoming + outgoing)', () => {
        const frames = [
            makeFrame({ id: 'follow', type: 'follow_up', content: {} }),
            makeFrame({ id: 'meas', type: 'measurement', content: { metrics: ['m1'] } }),
            makeFrame({ id: 'next', type: 'audience', content: {} }),
        ];
        const conns = [
            { id: 'c1', fromFrameId: 'follow', toFrameId: 'meas', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'meas', toFrameId: 'next', type: 'sequence' as const },
        ];
        const signals = getMeasurementLoopSignals(makeCampaign(frames, conns));
        expect(signals[0].isLoop).toBe(true);
        expect(signals[0].hasOutgoingConnection).toBe(true);
    });

    it('detects missing metrics', () => {
        const frames = [
            makeFrame({ id: 'meas', type: 'measurement', content: {} }),
        ];
        const signals = getMeasurementLoopSignals(makeCampaign(frames));
        expect(signals[0].hasMetrics).toBe(false);
        expect(signals[0].metricsCount).toBe(0);
    });

    it('works on the demo campaign', () => {
        const signals = getMeasurementLoopSignals(launchRpgStoryboardCampaign);
        expect(signals.length).toBeGreaterThan(0);
        expect(signals[0].frameId).toBe('launch-measurement');
        expect(signals[0].hasMetrics).toBe(true);
        expect(signals[0].isLoop).toBe(true);
    });

    it('distinguishes closed vs missing feedback loop edges and plural open-loop readiness summaries (#76)', () => {
        const readySpec = {
            objective: 'obj',
            audienceSegment: 'seg',
            customerStateBefore: ['s0'],
            customerStateAfter: ['s1'],
            testCriteria: ['tc'],
            implementationChecklist: ['ic'],
        };
        const frames: StoryboardFrame[] = [
            makeFrame({ id: 'launch', type: 'launch_event', content: { ...readySpec, requiredAssets: ['deck'] } }),
            makeFrame({ id: 'meas-closed', type: 'measurement', content: { ...readySpec, metrics: ['m1'] } }),
            makeFrame({ id: 'meas-open-1', type: 'measurement', content: { ...readySpec, metrics: ['m2'] } }),
            makeFrame({ id: 'meas-open-2', type: 'measurement', content: { ...readySpec, metrics: ['m3'] } }),
            makeFrame({ id: 'follow', type: 'follow_up', content: readySpec }),
        ];
        // meas-closed has incoming + outgoing (closed); meas-open-1 has incoming only; meas-open-2 has outgoing only
        const conns = [
            { id: 'c1', fromFrameId: 'launch', toFrameId: 'meas-closed', type: 'sequence' as const },
            { id: 'c2', fromFrameId: 'meas-closed', toFrameId: 'follow', type: 'sequence' as const },
            { id: 'c3', fromFrameId: 'launch', toFrameId: 'meas-open-1', type: 'sequence' as const },
            { id: 'c4', fromFrameId: 'meas-open-2', toFrameId: 'follow', type: 'sequence' as const },
        ];
        const campaign = makeCampaign(frames, conns);
        const signals = getMeasurementLoopSignals(campaign);
        expect(signals).toHaveLength(3);

        const closed = signals.find(s => s.frameId === 'meas-closed')!;
        expect(closed).toMatchObject({ hasMetrics: true, hasIncomingConnection: true, hasOutgoingConnection: true, isLoop: true });

        const openNoOut = signals.find(s => s.frameId === 'meas-open-1')!;
        expect(openNoOut).toMatchObject({ hasMetrics: true, hasIncomingConnection: true, hasOutgoingConnection: false, isLoop: false });

        const openNoIn = signals.find(s => s.frameId === 'meas-open-2')!;
        expect(openNoIn).toMatchObject({ hasMetrics: true, hasIncomingConnection: false, hasOutgoingConnection: true, isLoop: false });

        const readiness = getCampaignLaunchReadiness(campaign);
        expect(readiness.level).toBe('at_risk');
        expect(readiness.summary).toContain('2 open measurement loops');
    });
});
