// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-domain / handoff.ts ───────────────────────────────────────────
//
// Campaign Implementation Brief generator.
//
// generateCampaignHandoff(storyboard) builds a production implementation
// artifact: beats ordered by campaign flow, each carrying the full spec
// a marketer/designer/developer needs to execute that beat.
//
// generateCampaignMarkdown(handoff) renders that artifact as a readable brief.
//
// ─────────────────────────────────────────────────────────────────────────────

import { topologicalOrderCycleSafe } from '@storyboard-os/core';
import type {
    Storyboard,
    StoryboardFrame,
    MarketingFrameContent,
    StoryboardConnection,
    MarketingConversionEvent,
    MarketingMeasurementEvent,
} from './schema';
import { getCampaignBeatStatus, getCampaignReadiness, BLOCKING_REASONS } from './beatStatus';
import type { CampaignBeatStatusLevel, MissingSpecReason } from './beatStatus';
import type { MarketingStoryboardProject, ProjectProgressSummary } from './project';
import { getFrameProgress, getProjectProgress } from './project';
import {
    humanizeAnnotationType,
    humanizeBeatStatus,
    humanizeConnectionType,
    humanizeFrameType,
    humanizeMissingReason,
    ANNOTATION_TYPE_LABELS,
    MISSING_REASON_LABELS,
} from './labels';
import {
    getCampaignLaunchReadiness,
    getMeasurementLoopSignals,
    LAUNCH_READINESS_LABELS,
} from './launchReadiness';
import type { LaunchReadinessLevel } from './launchReadiness';

// ─── Markdown escaping (DM-004) ───────────────────────────────────────────────
//
// Neutralize markdown-structural characters in INLINE user text:
// - backticks / backslashes → escaped so user text cannot open code spans
// - pipes     → escaped so user text cannot add/split table cells
// - `*` `_`   → escaped so emphasis cannot reshape structure
// - `[` `]` `(` `)` → escaped so link/image syntax stays inert
// - `<`       → `&lt;` so stray inline HTML stays inert
// - a leading `#` / `>` / `-` (per line) → escaped so user text cannot
//   introduce headings, blockquotes, or list items

function escapeMarkdownInline(text: string): string {
    return text
        .replace(/\\/g, '\\\\')
        .replace(/`/g, '\\`')
        .replace(/\|/g, '\\|')
        .replace(/\*/g, '\\*')
        .replace(/_/g, '\\_')
        .replace(/\[/g, '\\[')
        .replace(/\]/g, '\\]')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
        .replace(/</g, '&lt;')
        .replace(/^([#>-])/gm, '\\$1');
}

/** True launch blockers only — mirrors handoff.astro / MarketingFrameInspector. */
function launchBlockersFor(missing: readonly MissingSpecReason[]): MissingSpecReason[] {
    return missing.filter(r => BLOCKING_REASONS.has(r));
}

/** Non-blocking incompleteness (excludes advisory depth fields). */
function specGapsFor(missing: readonly MissingSpecReason[]): MissingSpecReason[] {
    return missing.filter(
        r => !BLOCKING_REASONS.has(r) && r !== 'no_proof_points' && r !== 'no_launch_dependencies',
    );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface HandoffBranch {
    type: string;
    label?: string;
    toId: string;
    toTitle: string;
}

/** Frame annotation carried into the handoff (type + text; ids are authoring-only). */
export interface CampaignHandoffAnnotation {
    type: string;
    text: string;
}

export interface CampaignHandoffBeat {
    id: string;
    type: string;
    title: string;
    summary: string;
    status: CampaignBeatStatusLevel;
    missing: MissingSpecReason[];

    // Strategy
    objective?: string;
    audienceSegment?: string;
    customerStateBefore: string[];
    customerStateAfter: string[];

    // Messaging
    channel?: string;
    messageClaim?: string;
    proofPoints: string[];
    objectionsHandled: string[];

    // Production
    requiredAssets: string[];
    approvalRequirements: string[];
    launchDependencies: string[];

    // Outcomes — display strings plus optional author-committed ids (F-684f138c)
    conversionGoal?: string;
    conversionEvent?: MarketingConversionEvent;
    metrics: string[];
    measurementEvents?: MarketingMeasurementEvent[];

    // Implementation
    testCriteria: string[];
    implementationChecklist: string[];
    /** Author-only notes (mirrors RPG authorOnlyNotes on the handoff beat). */
    ownerNotes?: string;

    /**
     * Legal / brand / timing constraints copied from the frame.
     * Inspector Constraints section; not card badges (F-2cdce1c8).
     */
    annotations: CampaignHandoffAnnotation[];

    // Graph context
    outgoingBranches: HandoffBranch[];
    incomingFromIds: string[];
}

export interface CampaignHandoffReadiness {
    total: number;
    ready: number;
    partial: number;
    draft: number;
    blocked: number;
    readyFraction: number;
}

/**
 * Current handoff artifact schema version. Bump when the shape changes in a way
 * a downstream importer must branch on. Stamped onto every generated handoff so
 * future consumers have a discriminator (PR-004).
 *
 * Launch-readiness (`launch`) and `$schema` are additive on formatVersion 1 —
 * importers that ignore unknown keys keep working.
 */
export const HANDOFF_FORMAT_VERSION = 1;

/** Stable $id of schema/campaign-handoff.schema.json (package export ./schema/campaign-handoff.json). */
export const CAMPAIGN_HANDOFF_SCHEMA_ID =
    'https://github.com/mcp-tool-shop-org/storyboard-os/packages/marketing-storyboard-domain/schema/campaign-handoff.json';

/** Stable $id of schema/project-campaign-handoff.schema.json (package export ./schema/project-campaign-handoff.json). */
export const PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID =
    'https://github.com/mcp-tool-shop-org/storyboard-os/packages/marketing-storyboard-domain/schema/project-campaign-handoff.json';

export interface CampaignHandoffLaunch {
    level: LaunchReadinessLevel;
    summary: string;
    criticalPathFrameIds: string[];
    approvalGateFrameIds: string[];
    missingMeasurementFrameIds: string[];
    openLoopFrameIds: string[];
}

export interface CampaignHandoff {
    /** JSON Schema 2020-12 $id — stamped so importers can fetch the contract. */
    $schema: typeof CAMPAIGN_HANDOFF_SCHEMA_ID;
    /** Schema discriminator for downstream importers (PR-004). Always 1 for now. */
    formatVersion: 1;
    id: string;
    title: string;
    description?: string;
    generatedAt: string;
    readiness: CampaignHandoffReadiness;
    /** Compiled launch-readiness — answers "can this campaign ship?" without the Storyboard graph. */
    launch: CampaignHandoffLaunch;
    beats: CampaignHandoffBeat[];
    blockedIds: string[];
}

export interface CampaignHandoffValidationError {
    path: string;
    message: string;
}

export interface CampaignHandoffValidationResult {
    valid: boolean;
    errors: CampaignHandoffValidationError[];
}

export interface ProjectCampaignHandoffBeat extends CampaignHandoffBeat {
    checklistProgress: Record<string, boolean>;
    testCriteriaProgress: Record<string, boolean>;
}

export interface ProjectCampaignHandoff {
    /** JSON Schema 2020-12 $id — stamped so importers can fetch the project campaign handoff contract. */
    $schema: typeof PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID;
    /** Schema discriminator for downstream importers (PR-004). Always 1 for now. */
    formatVersion: 1;
    projectId: string;
    projectTitle: string;
    sourceTemplateId?: string;
    generatedAt: string;
    progress: ProjectProgressSummary;
    readiness: CampaignHandoffReadiness;
    launch: CampaignHandoffLaunch;
    beats: ProjectCampaignHandoffBeat[];
    blockedIds: string[];
}

// ─── Topological sort (cycle-safe Kahn via @storyboard-os/core) ───────────────

function topologicalSort(frames: StoryboardFrame[], connections: StoryboardConnection[]): StoryboardFrame[] {
    const { orderedIds } = topologicalOrderCycleSafe({ frames, connections });
    const frameMap = new Map(frames.map(f => [f.id, f]));
    const sorted: StoryboardFrame[] = [];
    for (const id of orderedIds) {
        const f = frameMap.get(id);
        if (f) sorted.push(f);
    }
    return sorted;
}

// ─── Beat builder ─────────────────────────────────────────────────────────────

function buildBeat(
    frame: StoryboardFrame,
    connections: StoryboardConnection[],
    allFrames: StoryboardFrame[],
): CampaignHandoffBeat {
    // Normalize null/missing content to an empty spec (DM-002).
    const content = (frame.content ?? {}) as MarketingFrameContent;
    const status = getCampaignBeatStatus(frame);
    const frameMap = new Map(allFrames.map(f => [f.id, f]));

    const outgoing = connections
        .filter(c => c.fromFrameId === frame.id)
        .map(c => ({
            type: c.type,
            label: c.label,
            toId: c.toFrameId,
            toTitle: frameMap.get(c.toFrameId)?.title ?? c.toFrameId,
        }));

    const incoming = connections
        .filter(c => c.toFrameId === frame.id)
        .map(c => c.fromFrameId);

    return {
        id: frame.id,
        type: frame.type,
        title: frame.title,
        summary: frame.summary,
        status: status.level,
        missing: status.missing,
        objective: content.objective,
        audienceSegment: content.audienceSegment,
        customerStateBefore: content.customerStateBefore ?? [],
        customerStateAfter: content.customerStateAfter ?? [],
        channel: content.channel,
        messageClaim: content.messageClaim,
        proofPoints: content.proofPoints ?? [],
        objectionsHandled: content.objectionsHandled ?? [],
        requiredAssets: content.requiredAssets ?? [],
        approvalRequirements: content.approvalRequirements ?? [],
        launchDependencies: content.launchDependencies ?? [],
        conversionGoal: content.conversionGoal,
        conversionEvent: content.conversionEvent,
        metrics: content.metrics ?? [],
        measurementEvents: content.measurementEvents,
        testCriteria: content.testCriteria ?? [],
        implementationChecklist: content.implementationChecklist ?? [],
        ownerNotes: content.ownerNotes,
        annotations: (frame.annotations ?? []).map(a => ({
            type: a.type,
            text: a.text,
        })),
        outgoingBranches: outgoing,
        incomingFromIds: incoming,
    };
}

// ─── Launch block ─────────────────────────────────────────────────────────────

function buildLaunch(storyboard: Storyboard): CampaignHandoffLaunch {
    const summary = getCampaignLaunchReadiness(storyboard);
    const openLoopFrameIds = getMeasurementLoopSignals(storyboard)
        .filter(s => s.hasMetrics && !s.isLoop)
        .map(s => s.frameId);
    return {
        level: summary.level,
        summary: summary.summary,
        criticalPathFrameIds: summary.criticalPathFrameIds,
        approvalGateFrameIds: summary.approvalGateFrameIds,
        missingMeasurementFrameIds: summary.missingMeasurementFrameIds,
        openLoopFrameIds,
    };
}

const MISSING_SPEC_REASONS = new Set<string>(Object.keys(MISSING_REASON_LABELS));
const LAUNCH_LEVELS = new Set<string>(Object.keys(LAUNCH_READINESS_LABELS));
const BEAT_STATUS_LEVELS = new Set(['ready', 'partial', 'draft', 'blocked']);
const ANNOTATION_TYPES = new Set<string>(Object.keys(ANNOTATION_TYPE_LABELS));

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0;
}

function isConversionEvent(value: unknown): value is MarketingConversionEvent {
    return isRecord(value) && isNonEmptyString(value.id) && isNonEmptyString(value.name);
}

function isMeasurementEvent(value: unknown): value is MarketingMeasurementEvent {
    return isRecord(value)
        && isNonEmptyString(value.id)
        && isNonEmptyString(value.name)
        && isNonEmptyString(value.source);
}

function pushError(
    errors: CampaignHandoffValidationError[],
    path: string,
    message: string,
): void {
    errors.push({ path, message });
}

const PROJECT_CAMPAIGN_ROOT_KEYS = new Set([
    '$schema',
    'formatVersion',
    'projectId',
    'projectTitle',
    'sourceTemplateId',
    'generatedAt',
    'progress',
    'readiness',
    'launch',
    'beats',
    'blockedIds',
]);

const PROJECT_CAMPAIGN_PROGRESS_KEYS = new Set([
    'totalChecklist',
    'doneChecklist',
    'totalTests',
    'doneTests',
]);

const PROJECT_CAMPAIGN_READINESS_KEYS = new Set([
    'total',
    'ready',
    'partial',
    'draft',
    'blocked',
    'readyFraction',
]);

const PROJECT_CAMPAIGN_LAUNCH_KEYS = new Set([
    'level',
    'summary',
    'criticalPathFrameIds',
    'approvalGateFrameIds',
    'missingMeasurementFrameIds',
    'openLoopFrameIds',
]);

const PROJECT_CAMPAIGN_BEAT_KEYS = new Set([
    'id',
    'type',
    'title',
    'summary',
    'status',
    'missing',
    'objective',
    'audienceSegment',
    'customerStateBefore',
    'customerStateAfter',
    'channel',
    'messageClaim',
    'proofPoints',
    'objectionsHandled',
    'requiredAssets',
    'approvalRequirements',
    'launchDependencies',
    'conversionGoal',
    'conversionEvent',
    'metrics',
    'measurementEvents',
    'testCriteria',
    'implementationChecklist',
    'ownerNotes',
    'annotations',
    'outgoingBranches',
    'incomingFromIds',
    'checklistProgress',
    'testCriteriaProgress',
]);

function isBooleanRecord(value: unknown): value is Record<string, boolean> {
    if (!isRecord(value)) return false;
    return Object.entries(value).every(([, v]) => v === undefined || typeof v === 'boolean');
}

function checkNoUnexpectedKeys(
    obj: Record<string, unknown>,
    allowed: ReadonlySet<string>,
    prefix: string,
    errors: CampaignHandoffValidationError[],
): void {
    for (const key of Object.keys(obj)) {
        if (obj[key] === undefined) continue;
        if (!allowed.has(key)) {
            pushError(errors, prefix ? `${prefix}.${key}` : key, 'unexpected property');
        }
    }
}

function validateSharedHandoffSections(
    input: Record<string, unknown>,
    errors: CampaignHandoffValidationError[],
    strictKeys: boolean,
): void {
    if (!isRecord(input.readiness)) {
        pushError(errors, 'readiness', 'must be an object');
    } else {
        if (strictKeys) checkNoUnexpectedKeys(input.readiness, PROJECT_CAMPAIGN_READINESS_KEYS, 'readiness', errors);
        for (const key of ['total', 'ready', 'partial', 'draft', 'blocked', 'readyFraction'] as const) {
            if (typeof input.readiness[key] !== 'number' || !Number.isFinite(input.readiness[key] as number)) {
                pushError(errors, `readiness.${key}`, 'must be a number');
            }
        }
    }

    if (!isRecord(input.launch)) {
        pushError(errors, 'launch', 'must be an object');
    } else {
        if (strictKeys) checkNoUnexpectedKeys(input.launch, PROJECT_CAMPAIGN_LAUNCH_KEYS, 'launch', errors);
        if (typeof input.launch.level !== 'string' || !LAUNCH_LEVELS.has(input.launch.level)) {
            pushError(errors, 'launch.level', 'must be ready | at_risk | blocked | draft');
        }
        if (typeof input.launch.summary !== 'string') {
            pushError(errors, 'launch.summary', 'must be a string');
        }
        for (const key of [
            'criticalPathFrameIds',
            'approvalGateFrameIds',
            'missingMeasurementFrameIds',
            'openLoopFrameIds',
        ] as const) {
            if (!isStringArray(input.launch[key])) {
                pushError(errors, `launch.${key}`, 'must be a string array');
            }
        }
    }

    if (!isStringArray(input.blockedIds)) {
        pushError(errors, 'blockedIds', 'must be a string array');
    }
}

function validateBaseBeat(
    beat: unknown,
    path: string,
    errors: CampaignHandoffValidationError[],
    strictProjectBeat: boolean,
): void {
    if (!isRecord(beat)) {
        pushError(errors, path, 'must be an object');
        return;
    }
    if (strictProjectBeat) {
        checkNoUnexpectedKeys(beat, PROJECT_CAMPAIGN_BEAT_KEYS, path, errors);
        if (!isNonEmptyString(beat.id)) {
            pushError(errors, `${path}.id`, 'must be a non-empty string');
        }
    } else if (typeof beat.id !== 'string') {
        pushError(errors, `${path}.id`, 'must be a string');
    }
    for (const key of ['type', 'title', 'summary'] as const) {
        if (typeof beat[key] !== 'string') {
            pushError(errors, `${path}.${key}`, 'must be a string');
        }
    }
    if (typeof beat.status !== 'string' || !BEAT_STATUS_LEVELS.has(beat.status)) {
        pushError(errors, `${path}.status`, 'must be ready | partial | draft | blocked');
    }
    if (!Array.isArray(beat.missing) || !beat.missing.every(
        m => typeof m === 'string' && MISSING_SPEC_REASONS.has(m),
    )) {
        pushError(errors, `${path}.missing`, 'must be an array of MissingSpecReason');
    }
    if (strictProjectBeat) {
        for (const optKey of ['objective', 'audienceSegment', 'channel', 'messageClaim', 'conversionGoal', 'ownerNotes'] as const) {
            if (beat[optKey] !== undefined && typeof beat[optKey] !== 'string') {
                pushError(errors, `${path}.${optKey}`, 'must be a string when present');
            }
        }
    }
    for (const key of [
        'customerStateBefore',
        'customerStateAfter',
        'proofPoints',
        'objectionsHandled',
        'requiredAssets',
        'approvalRequirements',
        'launchDependencies',
        'metrics',
        'testCriteria',
        'implementationChecklist',
        'incomingFromIds',
    ] as const) {
        if (!isStringArray(beat[key])) {
            pushError(errors, `${path}.${key}`, 'must be a string array');
        }
    }
    if (!Array.isArray(beat.outgoingBranches)) {
        pushError(errors, `${path}.outgoingBranches`, 'must be an array');
    } else {
        beat.outgoingBranches.forEach((branch, j) => {
            if (!isRecord(branch)
                || typeof branch.type !== 'string'
                || typeof branch.toId !== 'string'
                || typeof branch.toTitle !== 'string'
                || (branch.label !== undefined && typeof branch.label !== 'string')) {
                pushError(errors, `${path}.outgoingBranches[${j}]`, 'must have type, toId, toTitle');
            } else if (strictProjectBeat) {
                checkNoUnexpectedKeys(branch, new Set(['type', 'label', 'toId', 'toTitle']), `${path}.outgoingBranches[${j}]`, errors);
            }
        });
    }
    if (beat.conversionEvent !== undefined) {
        if (!isConversionEvent(beat.conversionEvent)) {
            pushError(errors, `${path}.conversionEvent`, 'must have non-empty id and name');
        } else if (strictProjectBeat) {
            checkNoUnexpectedKeys(beat.conversionEvent as unknown as Record<string, unknown>, new Set(['id', 'name']), `${path}.conversionEvent`, errors);
        }
    }
    if (beat.measurementEvents !== undefined) {
        if (!Array.isArray(beat.measurementEvents)
            || !beat.measurementEvents.every(isMeasurementEvent)) {
            pushError(
                errors,
                `${path}.measurementEvents`,
                'must be an array of { id, name, source }',
            );
        } else if (strictProjectBeat) {
            beat.measurementEvents.forEach((ev, j) => {
                checkNoUnexpectedKeys(ev as unknown as Record<string, unknown>, new Set(['id', 'name', 'source']), `${path}.measurementEvents[${j}]`, errors);
            });
        }
    }
    if (!Array.isArray(beat.annotations)) {
        pushError(errors, `${path}.annotations`, 'must be an array');
    } else {
        beat.annotations.forEach((ann, j) => {
            if (!isRecord(ann)
                || typeof ann.type !== 'string'
                || !ANNOTATION_TYPES.has(ann.type)
                || !isNonEmptyString(ann.text)) {
                pushError(
                    errors,
                    `${path}.annotations[${j}]`,
                    'must have a MarketingAnnotationType and non-empty text',
                );
            } else if (strictProjectBeat) {
                checkNoUnexpectedKeys(ann, new Set(['type', 'text']), `${path}.annotations[${j}]`, errors);
            }
        });
    }
    if (strictProjectBeat) {
        if (!isBooleanRecord(beat.checklistProgress)) {
            pushError(errors, `${path}.checklistProgress`, 'must be an object mapping keys to booleans');
        }
        if (!isBooleanRecord(beat.testCriteriaProgress)) {
            pushError(errors, `${path}.testCriteriaProgress`, 'must be an object mapping keys to booleans');
        }
    }
}

/**
 * Bounded generate-time / download-time validator for CampaignHandoff.
 * Checks the fields importers actually consume (C4). Not Ajv — Ajv stays out
 * of @storyboard-os/core and is not a marketing-domain runtime dep.
 */
export function validateCampaignHandoff(input: unknown): CampaignHandoffValidationResult {
    const errors: CampaignHandoffValidationError[] = [];
    if (!isRecord(input)) {
        return { valid: false, errors: [{ path: '', message: 'CampaignHandoff must be an object' }] };
    }

    if (input.$schema !== CAMPAIGN_HANDOFF_SCHEMA_ID) {
        pushError(errors, '$schema', `must equal ${CAMPAIGN_HANDOFF_SCHEMA_ID}`);
    }
    if (input.formatVersion !== HANDOFF_FORMAT_VERSION) {
        pushError(errors, 'formatVersion', `must be ${HANDOFF_FORMAT_VERSION}`);
    }
    for (const key of ['id', 'title', 'generatedAt'] as const) {
        if (typeof input[key] !== 'string' || (input[key] as string).length === 0) {
            pushError(errors, key, 'must be a non-empty string');
        }
    }
    if (input.description !== undefined && typeof input.description !== 'string') {
        pushError(errors, 'description', 'must be a string when present');
    }

    validateSharedHandoffSections(input, errors, false);

    if (!Array.isArray(input.beats)) {
        pushError(errors, 'beats', 'must be an array');
    } else {
        input.beats.forEach((beat, i) => {
            validateBaseBeat(beat, `beats[${i}]`, errors, false);
        });
    }

    return { valid: errors.length === 0, errors };
}

/**
 * Bounded generate-time / download-time validator for ProjectCampaignHandoff.
 * Enforces project-campaign-handoff.schema.json (JSON Schema 2020-12) strictly,
 * including project metadata, progress summary, per-beat progress maps, and
 * closed root/beat property sets (no Ajv dependency).
 */
export function validateProjectCampaignHandoff(input: unknown): CampaignHandoffValidationResult {
    const errors: CampaignHandoffValidationError[] = [];
    if (!isRecord(input)) {
        return { valid: false, errors: [{ path: '', message: 'ProjectCampaignHandoff must be an object' }] };
    }

    checkNoUnexpectedKeys(input, PROJECT_CAMPAIGN_ROOT_KEYS, '', errors);

    if (input.$schema !== PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID) {
        pushError(errors, '$schema', `must equal ${PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID}`);
    }
    if (input.formatVersion !== HANDOFF_FORMAT_VERSION) {
        pushError(errors, 'formatVersion', `must be ${HANDOFF_FORMAT_VERSION}`);
    }
    for (const key of ['projectId', 'projectTitle', 'generatedAt'] as const) {
        if (!isNonEmptyString(input[key])) {
            pushError(errors, key, 'must be a non-empty string');
        }
    }
    if (input.sourceTemplateId !== undefined && !isNonEmptyString(input.sourceTemplateId)) {
        pushError(errors, 'sourceTemplateId', 'must be a non-empty string when present');
    }

    if (!isRecord(input.progress)) {
        pushError(errors, 'progress', 'must be an object');
    } else {
        checkNoUnexpectedKeys(input.progress, PROJECT_CAMPAIGN_PROGRESS_KEYS, 'progress', errors);
        for (const key of ['totalChecklist', 'doneChecklist', 'totalTests', 'doneTests'] as const) {
            const val = input.progress[key];
            if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
                pushError(errors, `progress.${key}`, 'must be a non-negative integer');
            }
        }
    }

    validateSharedHandoffSections(input, errors, true);

    if (!Array.isArray(input.beats)) {
        pushError(errors, 'beats', 'must be an array');
    } else {
        input.beats.forEach((beat, i) => {
            validateBaseBeat(beat, `beats[${i}]`, errors, true);
        });
    }

    return { valid: errors.length === 0, errors };
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function generateCampaignHandoff(storyboard: Storyboard): CampaignHandoff {
    const sorted = topologicalSort(storyboard.frames, storyboard.connections);
    const readiness = getCampaignReadiness(storyboard);

    const beats = sorted.map(f => buildBeat(f, storyboard.connections, storyboard.frames));
    const blockedIds = beats.filter(b => b.status === 'blocked').map(b => b.id);

    const handoff: CampaignHandoff = {
        $schema: CAMPAIGN_HANDOFF_SCHEMA_ID,
        formatVersion: HANDOFF_FORMAT_VERSION,
        id: storyboard.id,
        title: storyboard.title,
        description: storyboard.description,
        generatedAt: new Date().toISOString(),
        readiness: {
            total: readiness.total,
            ready: readiness.ready,
            partial: readiness.partial,
            draft: readiness.draft,
            blocked: readiness.blocked,
            readyFraction: readiness.readyFraction,
        },
        launch: buildLaunch(storyboard),
        beats,
        blockedIds,
    };

    const result = validateCampaignHandoff(handoff);
    if (!result.valid) {
        const detail = result.errors.map(e => `${e.path}: ${e.message}`).join('; ');
        throw new Error(`generateCampaignHandoff produced invalid CampaignHandoff: ${detail}`);
    }
    return handoff;
}

export function generateCampaignMarkdown(handoff: CampaignHandoff): string {
    const esc = escapeMarkdownInline;
    const lines: string[] = [];

    lines.push(`# Campaign Implementation Brief: ${esc(handoff.title)}`);
    lines.push('');
    if (handoff.description) {
        lines.push(esc(handoff.description));
        lines.push('');
    }
    lines.push(`Generated: ${handoff.generatedAt}`);
    lines.push('');

    // Readiness summary
    lines.push('## Readiness');
    lines.push('');
    lines.push(`| Status | Count |`);
    lines.push(`|--------|-------|`);
    lines.push(`| ${humanizeBeatStatus('ready')} | ${handoff.readiness.ready} |`);
    lines.push(`| ${humanizeBeatStatus('partial')} | ${handoff.readiness.partial} |`);
    lines.push(`| ${humanizeBeatStatus('draft')} | ${handoff.readiness.draft} |`);
    lines.push(`| ${humanizeBeatStatus('blocked')} | ${handoff.readiness.blocked} |`);
    lines.push(`| **Total** | **${handoff.readiness.total}** |`);
    lines.push('');

    // Launch-readiness — same badge strings the board header paints.
    const launch = handoff.launch;
    const titleFor = (id: string) => handoff.beats.find(b => b.id === id)?.title ?? id;
    const listTitles = (ids: string[]) =>
        ids.length === 0 ? 'none' : ids.map(titleFor).join(', ');
    lines.push('## Launch');
    lines.push('');
    lines.push(`**${LAUNCH_READINESS_LABELS[launch.level]}** — ${esc(launch.summary)}`);
    lines.push('');
    lines.push(`- Critical path: ${launch.criticalPathFrameIds.length === 0 ? 'none' : launch.criticalPathFrameIds.map(titleFor).join(' → ')}`);
    lines.push(`- Approval gates: ${listTitles(launch.approvalGateFrameIds)}`);
    lines.push(`- Missing measurement: ${listTitles(launch.missingMeasurementFrameIds)}`);
    lines.push(`- Open loops: ${listTitles(launch.openLoopFrameIds)}`);
    lines.push('');

    if (handoff.blockedIds.length > 0) {
        lines.push('### Blocked Beats');
        lines.push('');
        for (const id of handoff.blockedIds) {
            const beat = handoff.beats.find(b => b.id === id);
            if (!beat) continue;
            const blockers = launchBlockersFor(beat.missing);
            // Only true launch blockers under this heading — not advisory / ordinary gaps.
            if (blockers.length > 0) {
                lines.push(`- **${esc(beat.title)}** — missing: ${blockers.map(humanizeMissingReason).join(', ')}`);
            } else {
                lines.push(`- **${esc(beat.title)}**`);
            }
        }
        lines.push('');
    }

    // Spec gaps for every beat that has them — not only blockedIds (F-5c0c80f1).
    const gapLines: string[] = [];
    for (const beat of handoff.beats) {
        const gaps = specGapsFor(beat.missing);
        if (gaps.length > 0) {
            gapLines.push(`- **${esc(beat.title)}** — missing: ${gaps.map(humanizeMissingReason).join(', ')}`);
        }
    }
    if (gapLines.length > 0) {
        lines.push('### Spec Gaps');
        lines.push('');
        lines.push(...gapLines);
        lines.push('');
    }

    // Beats
    lines.push('---');
    lines.push('');
    lines.push('## Campaign Beats');
    lines.push('');

    for (const beat of handoff.beats) {
        lines.push(`### ${esc(beat.title)}`);
        lines.push('');
        lines.push(`**Type:** ${humanizeFrameType(beat.type)} | **Status:** ${humanizeBeatStatus(beat.status)}`);
        lines.push('');
        lines.push(esc(beat.summary));
        lines.push('');

        if (beat.objective) {
            lines.push(`**Objective:** ${esc(beat.objective)}`);
            lines.push('');
        }

        if (beat.audienceSegment) {
            lines.push(`**Audience:** ${esc(beat.audienceSegment)}`);
            lines.push('');
        }

        if (beat.channel) {
            lines.push(`**Channel:** ${esc(beat.channel)}`);
            lines.push('');
        }

        if (beat.messageClaim) {
            lines.push(`**Message:** ${esc(beat.messageClaim)}`);
            lines.push('');
        }

        if (beat.proofPoints.length > 0) {
            lines.push('**Proof Points:**');
            for (const p of beat.proofPoints) lines.push(`- ${esc(p)}`);
            lines.push('');
        }

        if (beat.objectionsHandled.length > 0) {
            lines.push('**Objections Handled:**');
            for (const o of beat.objectionsHandled) lines.push(`- ${esc(o)}`);
            lines.push('');
        }

        if (beat.conversionGoal) {
            lines.push(`**Conversion Goal:** ${esc(beat.conversionGoal)}`);
            lines.push('');
        }

        if (beat.conversionEvent) {
            lines.push(`**Conversion Event:** \`${esc(beat.conversionEvent.id)}\` — ${esc(beat.conversionEvent.name)}`);
            lines.push('');
        }

        if (beat.customerStateBefore.length > 0) {
            lines.push('**Customer State Before:**');
            for (const s of beat.customerStateBefore) lines.push(`- ${esc(s)}`);
            lines.push('');
        }

        if (beat.customerStateAfter.length > 0) {
            lines.push('**Customer State After:**');
            for (const s of beat.customerStateAfter) lines.push(`- ${esc(s)}`);
            lines.push('');
        }

        if (beat.requiredAssets.length > 0) {
            lines.push('**Required Assets:**');
            for (const a of beat.requiredAssets) lines.push(`- ${esc(a)}`);
            lines.push('');
        }

        if (beat.approvalRequirements.length > 0) {
            lines.push('**Approval Requirements:**');
            for (const a of beat.approvalRequirements) lines.push(`- ${esc(a)}`);
            lines.push('');
        }

        if (beat.launchDependencies.length > 0) {
            lines.push('**Launch Dependencies:**');
            for (const d of beat.launchDependencies) lines.push(`- ${esc(d)}`);
            lines.push('');
        }

        if (beat.metrics.length > 0) {
            lines.push('**Metrics:**');
            for (const m of beat.metrics) lines.push(`- ${esc(m)}`);
            lines.push('');
        }

        if ((beat.measurementEvents?.length ?? 0) > 0) {
            lines.push('**Measurement Events:**');
            for (const ev of beat.measurementEvents ?? []) {
                lines.push(`- \`${esc(ev.id)}\` — ${esc(ev.name)} (${esc(ev.source)})`);
            }
            lines.push('');
        }

        if (beat.annotations.length > 0) {
            lines.push('**Constraints:**');
            for (const a of beat.annotations) {
                lines.push(`- **${esc(humanizeAnnotationType(a.type))}:** ${esc(a.text)}`);
            }
            lines.push('');
        }

        if (beat.testCriteria.length > 0) {
            lines.push('**Test Criteria:**');
            for (const t of beat.testCriteria) lines.push(`- ${esc(t)}`);
            lines.push('');
        }

        if (beat.implementationChecklist.length > 0) {
            lines.push('**Implementation Checklist:**');
            for (const c of beat.implementationChecklist) lines.push(`- [ ] ${esc(c)}`);
            lines.push('');
        }

        if (beat.ownerNotes?.trim()) {
            lines.push('**Owner Notes:**');
            lines.push('');
            lines.push(esc(beat.ownerNotes));
            lines.push('');
        }

        if (beat.outgoingBranches.length > 0) {
            lines.push('**Next:**');
            for (const b of beat.outgoingBranches) {
                lines.push(`- → ${esc(b.toTitle)} (${humanizeConnectionType(b.type)}${b.label ? ': ' + esc(b.label) : ''})`);
            }
            lines.push('');
        }

        lines.push('---');
        lines.push('');
    }

    return lines.join('\n');
}

// ─── Project handoff ──────────────────────────────────────────────────────────

export function generateProjectCampaignHandoff(
    project: MarketingStoryboardProject,
): ProjectCampaignHandoff {
    const base = generateCampaignHandoff(project.storyboard);
    const progress = getProjectProgress(project);

    const beats: ProjectCampaignHandoffBeat[] = base.beats.map(beat => {
        const fp = getFrameProgress(project, beat.id);
        return {
            ...beat,
            checklistProgress: fp.checklist,
            testCriteriaProgress: fp.testCriteria,
        };
    });

    const handoff: ProjectCampaignHandoff = {
        $schema: PROJECT_CAMPAIGN_HANDOFF_SCHEMA_ID,
        formatVersion: HANDOFF_FORMAT_VERSION,
        projectId: project.id,
        projectTitle: project.title,
        ...(project.sourceTemplateId !== undefined ? { sourceTemplateId: project.sourceTemplateId } : {}),
        generatedAt: base.generatedAt,
        progress,
        readiness: base.readiness,
        launch: base.launch,
        beats,
        blockedIds: base.blockedIds,
    };

    const result = validateProjectCampaignHandoff(handoff);
    if (!result.valid) {
        const detail = result.errors.map(e => `${e.path}: ${e.message}`).join('; ');
        throw new Error(`generateProjectCampaignHandoff produced invalid ProjectCampaignHandoff: ${detail}`);
    }
    return handoff;
}

export function generateProjectCampaignMarkdown(handoff: ProjectCampaignHandoff): string {
    const esc = escapeMarkdownInline;
    const lines: string[] = [];

    lines.push(`# Campaign Implementation Brief: ${esc(handoff.projectTitle)}`);
    lines.push('');
    lines.push(`Project ID: ${handoff.projectId}`);
    if (handoff.sourceTemplateId) lines.push(`Template: ${handoff.sourceTemplateId}`);
    lines.push(`Generated: ${handoff.generatedAt}`);
    lines.push('');

    // Progress
    lines.push('## Progress');
    lines.push('');
    lines.push(`- Checklist: ${handoff.progress.doneChecklist}/${handoff.progress.totalChecklist}`);
    lines.push(`- Test Criteria: ${handoff.progress.doneTests}/${handoff.progress.totalTests}`);
    lines.push('');

    // Readiness
    lines.push('## Readiness');
    lines.push('');
    lines.push(`| Status | Count |`);
    lines.push(`|--------|-------|`);
    lines.push(`| ${humanizeBeatStatus('ready')} | ${handoff.readiness.ready} |`);
    lines.push(`| ${humanizeBeatStatus('partial')} | ${handoff.readiness.partial} |`);
    lines.push(`| ${humanizeBeatStatus('draft')} | ${handoff.readiness.draft} |`);
    lines.push(`| ${humanizeBeatStatus('blocked')} | ${handoff.readiness.blocked} |`);
    lines.push(`| **Total** | **${handoff.readiness.total}** |`);
    lines.push('');

    // Launch readiness & critical path
    const launch = handoff.launch;
    const titleFor = (id: string) => handoff.beats.find(b => b.id === id)?.title ?? id;
    const listTitles = (ids: string[]) =>
        ids.length === 0 ? 'none' : ids.map(titleFor).join(', ');
    lines.push('## Launch');
    lines.push('');
    lines.push(`**${LAUNCH_READINESS_LABELS[launch.level]}** — ${esc(launch.summary)}`);
    lines.push('');
    lines.push(`- Critical path: ${launch.criticalPathFrameIds.length === 0 ? 'none' : launch.criticalPathFrameIds.map(titleFor).join(' → ')}`);
    lines.push(`- Approval gates: ${listTitles(launch.approvalGateFrameIds)}`);
    lines.push(`- Missing measurement: ${listTitles(launch.missingMeasurementFrameIds)}`);
    lines.push(`- Open loops: ${listTitles(launch.openLoopFrameIds)}`);
    lines.push('');

    // Beats with progress
    lines.push('---');
    lines.push('');
    lines.push('## Campaign Beats');
    lines.push('');

    for (const beat of handoff.beats) {
        lines.push(`### ${esc(beat.title)}`);
        lines.push('');
        lines.push(`**Type:** ${humanizeFrameType(beat.type)} | **Status:** ${humanizeBeatStatus(beat.status)}`);
        lines.push('');
        lines.push(esc(beat.summary));
        lines.push('');

        if (beat.objective) {
            lines.push(`**Objective:** ${esc(beat.objective)}`);
            lines.push('');
        }

        if (beat.audienceSegment) {
            lines.push(`**Audience:** ${esc(beat.audienceSegment)}`);
            lines.push('');
        }

        if (beat.channel) {
            lines.push(`**Channel:** ${esc(beat.channel)}`);
            lines.push('');
        }

        if (beat.messageClaim) {
            lines.push(`**Message:** ${esc(beat.messageClaim)}`);
            lines.push('');
        }

        if (beat.requiredAssets.length > 0) {
            lines.push('**Required Assets:**');
            for (const a of beat.requiredAssets) lines.push(`- ${esc(a)}`);
            lines.push('');
        }

        if (beat.approvalRequirements.length > 0) {
            lines.push('**Approval Requirements:**');
            for (const a of beat.approvalRequirements) lines.push(`- ${esc(a)}`);
            lines.push('');
        }

        if (beat.metrics.length > 0) {
            lines.push('**Metrics:**');
            for (const m of beat.metrics) lines.push(`- ${esc(m)}`);
            lines.push('');
        }

        if (beat.conversionEvent) {
            lines.push(`**Conversion Event:** \`${esc(beat.conversionEvent.id)}\` — ${esc(beat.conversionEvent.name)}`);
            lines.push('');
        }

        if ((beat.measurementEvents?.length ?? 0) > 0) {
            lines.push('**Measurement Events:**');
            for (const ev of beat.measurementEvents ?? []) {
                lines.push(`- \`${esc(ev.id)}\` — ${esc(ev.name)} (${esc(ev.source)})`);
            }
            lines.push('');
        }

        if (beat.annotations.length > 0) {
            lines.push('**Constraints:**');
            for (const a of beat.annotations) {
                lines.push(`- **${esc(humanizeAnnotationType(a.type))}:** ${esc(a.text)}`);
            }
            lines.push('');
        }

        if (beat.implementationChecklist.length > 0) {
            lines.push('**Implementation Checklist:**');
            for (let i = 0; i < beat.implementationChecklist.length; i++) {
                const done = beat.checklistProgress[String(i)] === true;
                lines.push(`- [${done ? 'x' : ' '}] ${esc(beat.implementationChecklist[i])}`);
            }
            lines.push('');
        }

        if (beat.testCriteria.length > 0) {
            lines.push('**Test Criteria:**');
            for (let i = 0; i < beat.testCriteria.length; i++) {
                const done = beat.testCriteriaProgress[String(i)] === true;
                lines.push(`- [${done ? 'x' : ' '}] ${esc(beat.testCriteria[i])}`);
            }
            lines.push('');
        }

        if (beat.outgoingBranches.length > 0) {
            lines.push('**Next:**');
            for (const b of beat.outgoingBranches) {
                lines.push(`- → ${esc(b.toTitle)} (${humanizeConnectionType(b.type)}${b.label ? ': ' + esc(b.label) : ''})`);
            }
            lines.push('');
        }

        lines.push('---');
        lines.push('');
    }

    return lines.join('\n');
}

/**
 * Serialize a ProjectCampaignHandoff (formatVersion: 1) as formatted JSON.
 */
export function serializeProjectCampaignHandoffJson(handoff: ProjectCampaignHandoff): string {
    return JSON.stringify(handoff, null, 2);
}
