// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard-domain / project.ts ────────────────────────────────
//
// MarketingStoryboardProject — a durable user-created campaign project built
// from a template.
//
// Mirrors the RPG project model: wraps a Storyboard with authoring metadata,
// provenance, timestamps, and progress tracking separate from spec content.
//
// ─────────────────────────────────────────────────────────────────────────────

import {
    addConnection as coreAddConnection,
    addFrame as coreAddFrame,
    duplicateFrame as coreDuplicateFrame,
    measureBoardDensity,
    removeConnection as coreRemoveConnection,
    removeFrameCascade as coreRemoveFrameCascade,
    updateConnection as coreUpdateConnection,
    DENSITY_SOFT_CAP,
    DENSITY_HARD_CAP,
    type BoardDensity,
} from '@storyboard-os/core';
import type {
    Storyboard,
    StoryboardFrame,
    StoryboardConnection,
    MarketingFrameType,
    MarketingConnectionType,
    MarketingTemplateId,
    MarketingFrameContent,
    FrameAnnotation,
} from './schema';
import { createCampaignFromTemplate } from './templates';
import { validateMarketingStoryboard, type StoryboardValidationError } from './validate';

// ─── Progress types ───────────────────────────────────────────────────────────

export interface FrameProgress {
    checklist: Record<string, boolean>;
    testCriteria: Record<string, boolean>;
}

export interface ProjectProgress {
    frames: Record<string, FrameProgress>;
}

export interface ProjectProgressSummary {
    totalChecklist: number;
    doneChecklist: number;
    totalTests: number;
    doneTests: number;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MarketingStoryboardProject {
    id: string;
    title: string;
    description?: string;
    createdAt: string;
    updatedAt: string;
    sourceTemplateId?: MarketingTemplateId;
    storyboard: Storyboard;
    progress: ProjectProgress;
}

export interface CreateCampaignProjectInput {
    title: string;
    description?: string;
    templateId: MarketingTemplateId;
}

export interface FramePosition {
    x: number;
    y: number;
}

export interface FrameBasicsPatch {
    title?: string;
    summary?: string;
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export function createCampaignProject(input: CreateCampaignProjectInput): MarketingStoryboardProject {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const storyboard = createCampaignFromTemplate(input.templateId, {
        id: `sb-${id}`,
        title: input.title,
        description: input.description,
    });

    return {
        id,
        title: input.title,
        description: input.description,
        createdAt: now,
        updatedAt: now,
        sourceTemplateId: input.templateId,
        storyboard,
        progress: { frames: {} },
    };
}

// ─── Position update ──────────────────────────────────────────────────────────

export function updateFramePosition(
    project: MarketingStoryboardProject,
    frameId: string,
    position: FramePosition,
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    return {
        ...project,
        updatedAt: new Date().toISOString(),
        storyboard: {
            ...project.storyboard,
            frames: project.storyboard.frames.map(f =>
                f.id === frameId ? { ...f, position } : f,
            ),
        },
    };
}

// ─── Basics update ────────────────────────────────────────────────────────────

export function updateFrameBasics(
    project: MarketingStoryboardProject,
    frameId: string,
    patch: FrameBasicsPatch,
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    const defined = Object.fromEntries(
        Object.entries(patch).filter(([, v]) => v !== undefined),
    );
    if (Object.keys(defined).length === 0) return project;

    return {
        ...project,
        updatedAt: new Date().toISOString(),
        storyboard: {
            ...project.storyboard,
            frames: project.storyboard.frames.map(f =>
                f.id === frameId ? { ...f, ...defined } : f,
            ),
        },
    };
}

// ─── Progress reconciliation (DM-001) ────────────────────────────────────────
//
// Progress is keyed by item INDEX while `updateFrameContent` replaces the spec
// arrays wholesale. Without reconciliation, a reorder/insert/delete silently
// re-attaches done marks to different item texts. When a checklist or
// testCriteria array changes, we carry each done mark to the new index of the
// same item TEXT; marks whose text no longer exists are dropped. Keys stay
// index-based, so stored projects need no migration.

function arraysEqual(a: string[], b: string[]): boolean {
    return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * Re-key done marks from `oldItems` indices to `newItems` indices by item text.
 *
 * Two passes keep the mapping stable for duplicate texts:
 * 1. Same index + same text — unchanged positions keep their mark in place.
 * 2. Remaining done marks claim the first unclaimed exact text match, in
 *    old-index order. Unmatched marks are dropped.
 */
function reconcileItemProgress(
    oldItems: string[],
    newItems: string[],
    oldProgress: Record<string, boolean>,
): Record<string, boolean> {
    const next: Record<string, boolean> = {};
    const claimed = new Array<boolean>(newItems.length).fill(false);

    const doneIndices: number[] = [];
    for (let i = 0; i < oldItems.length; i++) {
        if (oldProgress[String(i)] === true) doneIndices.push(i);
    }

    const pending: number[] = [];

    // Pass 1 — same index, same text.
    for (const i of doneIndices) {
        if (i < newItems.length && !claimed[i] && newItems[i] === oldItems[i]) {
            claimed[i] = true;
            next[String(i)] = true;
        } else {
            pending.push(i);
        }
    }

    // Pass 2 — first unclaimed exact text match.
    for (const i of pending) {
        const text = oldItems[i];
        for (let j = 0; j < newItems.length; j++) {
            if (!claimed[j] && newItems[j] === text) {
                claimed[j] = true;
                next[String(j)] = true;
                break;
            }
        }
        // No match — the item text is gone; the done mark is dropped.
    }

    return next;
}

/**
 * Reconcile a frame's recorded progress against a content patch that may
 * replace `implementationChecklist` / `testCriteria`. Returns the project's
 * progress unchanged (same reference) when nothing needs to move.
 */
function reconcileFrameProgress(
    project: MarketingStoryboardProject,
    frameId: string,
    patch: Partial<MarketingFrameContent>,
): ProjectProgress {
    const existing = project.progress.frames[frameId];
    if (!existing) return project.progress;

    const frame = project.storyboard.frames.find(f => f.id === frameId);
    if (!frame) return project.progress;
    const content = (frame.content ?? {}) as MarketingFrameContent;

    let checklist = existing.checklist;
    if ('implementationChecklist' in patch) {
        const oldItems = content.implementationChecklist ?? [];
        const newItems = patch.implementationChecklist ?? [];
        if (!arraysEqual(oldItems, newItems)) {
            checklist = reconcileItemProgress(oldItems, newItems, existing.checklist);
        }
    }

    let testCriteria = existing.testCriteria;
    if ('testCriteria' in patch) {
        const oldItems = content.testCriteria ?? [];
        const newItems = patch.testCriteria ?? [];
        if (!arraysEqual(oldItems, newItems)) {
            testCriteria = reconcileItemProgress(oldItems, newItems, existing.testCriteria);
        }
    }

    if (checklist === existing.checklist && testCriteria === existing.testCriteria) {
        return project.progress;
    }

    return {
        ...project.progress,
        frames: {
            ...project.progress.frames,
            [frameId]: { ...existing, checklist, testCriteria },
        },
    };
}

// ─── Content update ───────────────────────────────────────────────────────────

/**
 * Return a new project with a frame's content fields partially updated.
 *
 * When the patch replaces `implementationChecklist` or `testCriteria`, the
 * frame's index-keyed progress is reconciled by item text so done marks stay
 * attached to the same items across reorder/insert/delete (DM-001).
 */
export function updateFrameContent(
    project: MarketingStoryboardProject,
    frameId: string,
    patch: Partial<MarketingFrameContent>,
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    const progress = reconcileFrameProgress(project, frameId, patch);

    return {
        ...project,
        updatedAt: new Date().toISOString(),
        progress,
        storyboard: {
            ...project.storyboard,
            frames: project.storyboard.frames.map(f =>
                f.id === frameId
                    ? { ...f, content: { ...f.content, ...patch } }
                    : f,
            ),
        },
    };
}

export interface MarketingBeatPatch {
    basics?: FrameBasicsPatch;
    content?: Partial<MarketingFrameContent>;
    annotations?: FrameAnnotation[];
}

export function updateFrameAnnotations(
    project: MarketingStoryboardProject,
    frameId: string,
    annotations: FrameAnnotation[],
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    return {
        ...project,
        updatedAt: new Date().toISOString(),
        storyboard: {
            ...project.storyboard,
            frames: project.storyboard.frames.map(f =>
                f.id === frameId ? { ...f, annotations: [...annotations] } : f,
            ),
        },
    };
}

/**
 * Pure, immutable beat update combining basics, content (with progress
 * reconciliation), and optional annotations in a single timestamp bump.
 */
export function updateMarketingBeat(
    project: MarketingStoryboardProject,
    frameId: string,
    patch: MarketingBeatPatch,
): MarketingStoryboardProject {
    let next = project;
    if (patch.basics) {
        next = updateFrameBasics(next, frameId, patch.basics);
    }
    if (patch.content) {
        next = updateFrameContent(next, frameId, patch.content);
    }
    if (patch.annotations !== undefined) {
        next = updateFrameAnnotations(next, frameId, patch.annotations);
    }
    return next;
}

// ─── Progress helpers ─────────────────────────────────────────────────────────

const EMPTY_FRAME_PROGRESS: FrameProgress = { checklist: {}, testCriteria: {} };

export function getFrameProgress(
    project: MarketingStoryboardProject,
    frameId: string,
): FrameProgress {
    return project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
}

export function getProjectProgress(project: MarketingStoryboardProject): ProjectProgressSummary {
    let totalChecklist = 0, doneChecklist = 0;
    let totalTests = 0, doneTests = 0;

    for (const frame of project.storyboard.frames) {
        // Normalize null/missing content to an empty spec (DM-002).
        const content = (frame.content ?? {}) as MarketingFrameContent;
        const checklist = content.implementationChecklist ?? [];
        const tests = content.testCriteria ?? [];
        const fp = project.progress.frames[frame.id] ?? EMPTY_FRAME_PROGRESS;

        totalChecklist += checklist.length;
        doneChecklist += checklist.filter((_, i) => fp.checklist[String(i)] === true).length;
        totalTests += tests.length;
        doneTests += tests.filter((_, i) => fp.testCriteria[String(i)] === true).length;
    }

    return { totalChecklist, doneChecklist, totalTests, doneTests };
}

export function setChecklistItemComplete(
    project: MarketingStoryboardProject,
    frameId: string,
    itemIndex: number,
    complete: boolean,
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    const existing = project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
    return {
        ...project,
        updatedAt: new Date().toISOString(),
        progress: {
            ...project.progress,
            frames: {
                ...project.progress.frames,
                [frameId]: {
                    ...existing,
                    checklist: { ...existing.checklist, [String(itemIndex)]: complete },
                },
            },
        },
    };
}

export function setTestCriterionComplete(
    project: MarketingStoryboardProject,
    frameId: string,
    itemIndex: number,
    complete: boolean,
): MarketingStoryboardProject {
    const frameExists = project.storyboard.frames.some(f => f.id === frameId);
    if (!frameExists) return project;

    const existing = project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
    return {
        ...project,
        updatedAt: new Date().toISOString(),
        progress: {
            ...project.progress,
            frames: {
                ...project.progress.frames,
                [frameId]: {
                    ...existing,
                    testCriteria: { ...existing.testCriteria, [String(itemIndex)]: complete },
                },
            },
        },
    };
}

// ─── Campaign Topology CRUD (Wave 1 PR-03) ───────────────────────────────────

export const MARKETING_FRAME_TYPES: readonly MarketingFrameType[] = [
    'audience',
    'message',
    'touchpoint',
    'asset',
    'approval',
    'launch_event',
    'conversion',
    'follow_up',
    'measurement',
];

export const MARKETING_CONNECTION_TYPES: readonly MarketingConnectionType[] = [
    'sequence',
    'choice',
    'dependency',
    'approval',
    'consequence',
    'optional',
];

const MARKETING_FRAME_TYPE_SET = new Set<string>(MARKETING_FRAME_TYPES);
const MARKETING_CONN_TYPE_SET = new Set<string>(MARKETING_CONNECTION_TYPES);

const NEW_FRAME_W = 240;
const NEW_FRAME_H = 148;
const NEW_FRAME_GAP = 280;

export type MarketingTopologyFailReason =
    | 'density_over'
    | 'invalid_type'
    | 'unknown_frame'
    | 'last_frame'
    | 'missing_endpoint'
    | 'self_loop'
    | 'duplicate_edge'
    | 'dependency_cycle'
    | 'unknown_connection'
    | 'validation';

export interface MarketingTopologyOk {
    readonly ok: true;
    readonly project: MarketingStoryboardProject;
    readonly density: BoardDensity;
    readonly warning?: string;
    readonly frameId?: string;
    readonly connectionId?: string;
}

export interface MarketingTopologyFail {
    readonly ok: false;
    readonly reason: MarketingTopologyFailReason;
    readonly message: string;
    readonly density?: BoardDensity;
    readonly errors?: readonly StoryboardValidationError[];
}

export type MarketingTopologyResult = MarketingTopologyOk | MarketingTopologyFail;

export interface AddMarketingFrameInput {
    readonly type: MarketingFrameType;
    readonly title?: string;
    readonly summary?: string;
    readonly position?: FramePosition;
}

export interface AddMarketingConnectionInput {
    readonly fromFrameId: string;
    readonly toFrameId: string;
    readonly type: MarketingConnectionType;
    readonly label?: string;
}

export interface MarketingConnectionPatch {
    readonly type?: MarketingConnectionType;
    readonly label?: string | null;
}

function defaultMarketingFrameTitle(type: MarketingFrameType): string {
    switch (type) {
        case 'audience':     return 'New Audience';
        case 'message':      return 'New Message';
        case 'touchpoint':   return 'New Touchpoint';
        case 'asset':        return 'New Asset';
        case 'approval':     return 'New Approval Gate';
        case 'launch_event': return 'New Launch Event';
        case 'conversion':   return 'New Conversion';
        case 'follow_up':    return 'New Follow-Up';
        case 'measurement':  return 'New Measurement';
    }
}

/** Seed required fields for every marketing frame type so new beats pass validation immediately. */
export function defaultMarketingFrameContent(type: MarketingFrameType): MarketingFrameContent {
    switch (type) {
        case 'audience':
            return { objective: 'Define target audience segment', audienceSegment: 'Target segment (to specify)' };
        case 'message':
            return { objective: 'Articulate core campaign claim', messageClaim: 'Core claim (to specify)' };
        case 'touchpoint':
            return { objective: 'Specify channel placement', channel: 'Channel (to specify)' };
        case 'asset':
            return { objective: 'Produce required campaign asset', requiredAssets: ['Primary asset (to specify)'] };
        case 'approval':
            return { objective: 'Clear stakeholder sign-off', approvalRequirements: ['Stakeholder sign-off (to specify)'] };
        case 'launch_event':
            return { objective: 'Execute public launch moment', requiredAssets: ['Launch announcement (to specify)'] };
        case 'conversion':
            return { objective: 'Drive measurable conversion action', conversionGoal: 'Conversion goal (to specify)' };
        case 'follow_up':
            return { objective: 'Sustain post-launch engagement' };
        case 'measurement':
            return { objective: 'Track post-launch outcome signals', metrics: ['Primary KPI (to specify)'] };
    }
}

function nextMarketingPosition(frames: readonly StoryboardFrame[]): FramePosition {
    if (frames.length === 0) return { x: 80, y: 200 };
    let maxX = -Infinity;
    let yAtMax = 200;
    for (const f of frames) {
        if (f.position.x >= maxX) {
            maxX = f.position.x;
            yAtMax = f.position.y;
        }
    }
    return { x: maxX + NEW_FRAME_GAP, y: yAtMax };
}

function omitMarketingFrameProgress(progress: ProjectProgress, frameId: string): ProjectProgress {
    if (!(frameId in progress.frames)) return progress;
    const { [frameId]: _dropped, ...frames } = progress.frames;
    return { frames };
}

function marketingDensityWarning(density: BoardDensity): string | undefined {
    if (density.level === 'over') {
        return `Board reached the ${DENSITY_HARD_CAP}-frame hard cap. Split this campaign or remove unused beats before adding more.`;
    }
    if (density.level === 'warn') {
        return `Board has ${density.frameCount} beats (soft cap ${DENSITY_SOFT_CAP}). Consider keeping launch phases concise.`;
    }
    return undefined;
}

function failMarketingTopology(
    reason: MarketingTopologyFailReason,
    message: string,
    extras?: { density?: BoardDensity; errors?: readonly StoryboardValidationError[] },
): MarketingTopologyFail {
    return { ok: false, reason, message, ...extras };
}

function commitMarketingTopology(
    project: MarketingStoryboardProject,
    storyboard: Storyboard,
    progress: ProjectProgress,
    extras?: { frameId?: string; connectionId?: string },
): MarketingTopologyResult {
    const density = measureBoardDensity(storyboard);
    const validation = validateMarketingStoryboard(storyboard);
    if (!validation.valid) {
        const hasCycle = validation.errors.some(e => e.code === 'MARKETING_DEPENDENCY_CYCLE');
        return failMarketingTopology(
            hasCycle ? 'dependency_cycle' : 'validation',
            validation.errors[0]?.message ?? 'Campaign board is invalid after this change.',
            { density, errors: validation.errors },
        );
    }
    return {
        ok: true,
        project: {
            ...project,
            updatedAt: new Date().toISOString(),
            storyboard,
            progress,
        },
        density,
        warning: marketingDensityWarning(density),
        frameId: extras?.frameId,
        connectionId: extras?.connectionId,
    };
}

/** Add one marketing campaign beat. Enforces hard density cap; wires zero automatic edges (C3). */
export function addMarketingFrame(
    project: MarketingStoryboardProject,
    input: AddMarketingFrameInput,
): MarketingTopologyResult {
    const densityNow = measureBoardDensity(project.storyboard);
    if (densityNow.level === 'over') {
        return failMarketingTopology(
            'density_over',
            `Cannot add a beat — the board is at the ${DENSITY_HARD_CAP}-frame cap.`,
            { density: densityNow },
        );
    }
    if (!MARKETING_FRAME_TYPE_SET.has(input.type)) {
        return failMarketingTopology('invalid_type', `Unknown marketing frame type "${input.type}".`);
    }

    const id = `frm-${crypto.randomUUID()}`;
    const frame: StoryboardFrame = {
        id,
        type: input.type,
        title: input.title?.trim() || defaultMarketingFrameTitle(input.type),
        summary: input.summary?.trim() || 'Author this campaign beat.',
        position: input.position ?? nextMarketingPosition(project.storyboard.frames),
        size: { width: NEW_FRAME_W, height: NEW_FRAME_H },
        content: defaultMarketingFrameContent(input.type),
        annotations: [],
    };

    const added = coreAddFrame(project.storyboard, frame);
    if (!added.ok) {
        return failMarketingTopology('validation', added.message);
    }
    return commitMarketingTopology(project, added.storyboard, project.progress, { frameId: id });
}

/** Duplicate an existing marketing beat with offset coordinates, re-keyed annotations, and zero auto-edges (C3). */
export function duplicateMarketingFrame(
    project: MarketingStoryboardProject,
    sourceFrameId: string,
    opts?: { readonly dx?: number; readonly dy?: number; readonly titleSuffix?: string },
): MarketingTopologyResult {
    const densityNow = measureBoardDensity(project.storyboard);
    if (densityNow.level === 'over') {
        return failMarketingTopology(
            'density_over',
            `Cannot duplicate a beat — the board is at the ${DENSITY_HARD_CAP}-frame cap.`,
            { density: densityNow },
        );
    }
    const newId = `frm-${crypto.randomUUID()}`;
    const dup = coreDuplicateFrame(project.storyboard, sourceFrameId, newId, opts);
    if (!dup.ok) {
        return failMarketingTopology('unknown_frame', dup.message);
    }
    return commitMarketingTopology(project, dup.storyboard, project.progress, { frameId: newId });
}

/** Remove a marketing beat, cascade incident connections/children/collapsedIds, and prune progress. */
export function removeMarketingFrame(
    project: MarketingStoryboardProject,
    frameId: string,
): MarketingTopologyResult {
    const removed = coreRemoveFrameCascade(project.storyboard, frameId);
    if (!removed.ok) {
        if (removed.code === 'LAST_FRAME_PROTECTED') {
            return failMarketingTopology(
                'last_frame',
                'Cannot delete the last beat — a campaign board must keep at least one.',
                { density: measureBoardDensity(project.storyboard) },
            );
        }
        return failMarketingTopology('unknown_frame', `No campaign beat with id "${frameId}".`);
    }
    const progress = omitMarketingFrameProgress(project.progress, frameId);
    return commitMarketingTopology(project, removed.storyboard, progress);
}

/**
 * Add one author-specified marketing connection.
 * Rejects pre-launch dependency cycles (`dependency_cycle`) while allowing valid
 * post-launch closed measurement feedback loops.
 */
export function addMarketingConnection(
    project: MarketingStoryboardProject,
    input: AddMarketingConnectionInput,
): MarketingTopologyResult {
    if (!MARKETING_CONN_TYPE_SET.has(input.type)) {
        return failMarketingTopology('invalid_type', `Unknown marketing connection type "${input.type}".`);
    }
    const id = `conn-${crypto.randomUUID()}`;
    const label = input.label?.trim();
    const conn: StoryboardConnection = {
        id,
        fromFrameId: input.fromFrameId,
        toFrameId: input.toFrameId,
        type: input.type,
        ...(label ? { label } : {}),
    };
    const added = coreAddConnection(project.storyboard, conn);
    if (!added.ok) {
        switch (added.code) {
            case 'SELF_LOOP_CONNECTION':
                return failMarketingTopology('self_loop', 'A campaign beat cannot connect to itself.');
            case 'BROKEN_CONNECTION_FROM':
            case 'BROKEN_CONNECTION_TO':
                return failMarketingTopology('missing_endpoint', 'Both ends of a connection must be existing beats.');
            case 'DUPLICATE_CONNECTION_EDGE':
                return failMarketingTopology('duplicate_edge', 'That connection already exists. Edit the existing edge instead.');
            default:
                return failMarketingTopology('validation', added.message);
        }
    }
    return commitMarketingTopology(project, added.storyboard, project.progress, { connectionId: id });
}

/** Patch a marketing connection's type and/or label immutably. */
export function updateMarketingConnection(
    project: MarketingStoryboardProject,
    connectionId: string,
    patch: MarketingConnectionPatch,
): MarketingTopologyResult {
    const existing = project.storyboard.connections.find(c => c.id === connectionId);
    if (!existing) {
        return failMarketingTopology('unknown_connection', `No connection with id "${connectionId}".`);
    }
    if (patch.type !== undefined && !MARKETING_CONN_TYPE_SET.has(patch.type)) {
        return failMarketingTopology('invalid_type', `Unknown marketing connection type "${patch.type}".`);
    }
    const nextType = patch.type ?? existing.type;
    const nextLabel = 'label' in patch ? (patch.label?.trim() || undefined) : existing.label;
    if (nextType === existing.type && nextLabel === existing.label) {
        return {
            ok: true,
            project,
            density: measureBoardDensity(project.storyboard),
            connectionId,
        };
    }
    const updated = coreUpdateConnection(project.storyboard, connectionId, {
        type: nextType,
        label: nextLabel,
    });
    if (!updated.ok) {
        return failMarketingTopology('unknown_connection', updated.message);
    }
    return commitMarketingTopology(project, updated.storyboard, project.progress, { connectionId });
}

/** Remove one marketing connection while leaving beats untouched. */
export function removeMarketingConnection(
    project: MarketingStoryboardProject,
    connectionId: string,
): MarketingTopologyResult {
    const removed = coreRemoveConnection(project.storyboard, connectionId);
    if (!removed.ok) {
        return failMarketingTopology('unknown_connection', `No connection with id "${connectionId}".`);
    }
    return commitMarketingTopology(project, removed.storyboard, project.progress);
}
