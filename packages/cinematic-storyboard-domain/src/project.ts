// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── Cinematic Domain — Multi-Sequence Project & Reel Authoring Model ────────
//
// Per SECURITY.md and the Cinematic Handbook:
//   - A sequence (`Storyboard`) is the authored unit.
//   - A reel (`reelSequenceIds`) is an ordered playlist of sequence IDs —
//     never a single flattened mega-board.
//   - Checklist and test progress live in `project.progress.sequences[seqId]`
//     so spec strings stay immutable and survive reorder/edit reconciliation.
// ─────────────────────────────────────────────────────────────────────────────

import {
  addConnection as coreAddConnection,
  addFrame as coreAddFrame,
  duplicateFrame as coreDuplicateFrame,
  measureBoardDensity,
  removeConnection as coreRemoveConnection,
  removeFrameCascade as coreRemoveFrameCascade,
  updateConnection as coreUpdateConnection,
  DENSITY_HARD_CAP,
  DENSITY_SOFT_CAP,
  type BoardDensity,
} from '@storyboard-os/core';
import type {
  Storyboard,
  StoryboardFrame,
  StoryboardConnection,
  CinematicFrameType,
  CinematicConnectionType,
  CinematicFrameContent,
} from './schema';
import { BOARD_SCHEMA_VERSION, CINEMATIC_FRAME_TYPES } from './schema';
import { createCinematicStoryboard, type CinematicTemplateId } from './templates';
import { generateProductionBrief, generateProductionMarkdown } from './handoff';
import { validateCinematicStoryboard, type StoryboardValidationError } from './validate';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CinematicFrameProgress {
  checklist: Record<string, boolean>;
  testCriteria: Record<string, boolean>;
}

export interface CinematicSequenceProgress {
  frames: Record<string, CinematicFrameProgress>;
}

export interface CinematicProjectProgress {
  sequences: Record<string, CinematicSequenceProgress>;
}

export interface CinematicProgressSummary {
  totalChecklist: number;
  doneChecklist: number;
  totalTests: number;
  doneTests: number;
}

export interface CinematicStoryboardProject {
  id: string;
  title: string;
  description?: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  sourceTemplateId?: CinematicTemplateId;
  /** Authored sequences in this project (minimum 1). */
  storyboards: Storyboard[];
  /** Ordered sequence IDs defining the project's custom reel playlist. */
  reelSequenceIds: string[];
  progress: CinematicProjectProgress;
}

export interface CreateCinematicProjectInput {
  title: string;
  description?: string;
  templateId: CinematicTemplateId;
}

export interface AddSequenceInput {
  templateId: CinematicTemplateId;
  title?: string;
  description?: string;
}

export interface CinematicFrameBasicsPatch {
  title?: string;
  summary?: string;
}

export interface CinematicShotPatch {
  basics?: CinematicFrameBasicsPatch;
  content?: Partial<CinematicFrameContent>;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const EMPTY_FRAME_PROGRESS: CinematicFrameProgress = { checklist: {}, testCriteria: {} };

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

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
  for (const i of doneIndices) {
    if (i < newItems.length && !claimed[i] && newItems[i] === oldItems[i]) {
      claimed[i] = true;
      next[String(i)] = true;
    } else {
      pending.push(i);
    }
  }

  for (const i of pending) {
    const text = oldItems[i];
    for (let j = 0; j < newItems.length; j++) {
      if (!claimed[j] && newItems[j] === text) {
        claimed[j] = true;
        next[String(j)] = true;
        break;
      }
    }
  }

  return next;
}

function buildSequenceFromTemplate(
  templateId: CinematicTemplateId,
  title?: string,
  description?: string,
): Storyboard {
  const base = createCinematicStoryboard(templateId);
  return {
    ...base,
    id: makeId('seq'),
    title: title?.trim() || base.title,
    description: description !== undefined ? description : base.description,
    schemaVersion: BOARD_SCHEMA_VERSION,
  };
}

// ─── Factory & Sequence / Reel Mutators ───────────────────────────────────────

export function createCinematicProject(
  input: CreateCinematicProjectInput,
): CinematicStoryboardProject {
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : makeId('cine');
  const now = new Date().toISOString();
  const initialSequence = buildSequenceFromTemplate(
    input.templateId,
    input.title,
    input.description,
  );

  return {
    id,
    title: input.title,
    description: input.description,
    schemaVersion: BOARD_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    sourceTemplateId: input.templateId,
    storyboards: [initialSequence],
    reelSequenceIds: [initialSequence.id],
    progress: { sequences: {} },
  };
}

export function addSequenceToProject(
  project: CinematicStoryboardProject,
  input: AddSequenceInput,
): { project: CinematicStoryboardProject; sequence: Storyboard } {
  const sequence = buildSequenceFromTemplate(input.templateId, input.title, input.description);
  const next: CinematicStoryboardProject = {
    ...project,
    updatedAt: new Date().toISOString(),
    storyboards: [...project.storyboards, sequence],
    reelSequenceIds: [...project.reelSequenceIds, sequence.id],
  };
  return { project: next, sequence };
}

export function removeSequenceFromProject(
  project: CinematicStoryboardProject,
  sequenceId: string,
): CinematicStoryboardProject {
  // Never leave a project with zero sequences.
  if (project.storyboards.length <= 1) return project;
  if (!project.storyboards.some((s) => s.id === sequenceId)) return project;

  const remainingSequences = project.storyboards.filter((s) => s.id !== sequenceId);
  const remainingReel = project.reelSequenceIds.filter((id) => id !== sequenceId);
  const nextSeqProgress = { ...project.progress.sequences };
  delete nextSeqProgress[sequenceId];

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    storyboards: remainingSequences,
    reelSequenceIds:
      remainingReel.length > 0 ? remainingReel : remainingSequences.map((s) => s.id),
    progress: { sequences: nextSeqProgress },
  };
}

/**
 * Reorder `reelSequenceIds`. Invalid IDs are ignored and any existing project
 * sequence omitted from `orderedIds` is appended at the end so sequences are
 * never orphaned.
 */
export function reorderReelSequences(
  project: CinematicStoryboardProject,
  orderedIds: string[],
): CinematicStoryboardProject {
  const validIds = new Set(project.storyboards.map((s) => s.id));
  const seen = new Set<string>();
  const nextOrder: string[] = [];

  for (const id of orderedIds) {
    if (validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      nextOrder.push(id);
    }
  }
  for (const s of project.storyboards) {
    if (!seen.has(s.id)) {
      seen.add(s.id);
      nextOrder.push(s.id);
    }
  }

  if (arraysEqual(project.reelSequenceIds, nextOrder)) return project;

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    reelSequenceIds: nextOrder,
  };
}

export function getProjectSequence(
  project: CinematicStoryboardProject,
  sequenceId?: string | null,
): Storyboard | undefined {
  if (sequenceId) {
    const exact = project.storyboards.find((s) => s.id === sequenceId);
    if (exact) return exact;
  }
  const firstReelId = project.reelSequenceIds[0];
  if (firstReelId) {
    const first = project.storyboards.find((s) => s.id === firstReelId);
    if (first) return first;
  }
  return project.storyboards[0];
}

export function getOrderedReelSequences(project: CinematicStoryboardProject): Storyboard[] {
  const byId = new Map(project.storyboards.map((s) => [s.id, s]));
  const ordered: Storyboard[] = [];
  const seen = new Set<string>();

  for (const id of project.reelSequenceIds) {
    const seq = byId.get(id);
    if (seq && !seen.has(id)) {
      seen.add(id);
      ordered.push(seq);
    }
  }
  for (const seq of project.storyboards) {
    if (!seen.has(seq.id)) {
      seen.add(seq.id);
      ordered.push(seq);
    }
  }
  return ordered;
}

// ─── Shot / Frame Mutators ────────────────────────────────────────────────────

export function updateCinematicFramePosition(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
  position: { x: number; y: number },
): CinematicStoryboardProject {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq || !seq.frames.some((f) => f.id === frameId)) return project;

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    storyboards: project.storyboards.map((s) =>
      s.id === sequenceId
        ? {
            ...s,
            frames: s.frames.map((f) => (f.id === frameId ? { ...f, position } : f)),
          }
        : s,
    ),
  };
}

export function updateCinematicShot(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
  patch: CinematicShotPatch,
): CinematicStoryboardProject {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  const frame = seq?.frames.find((f) => f.id === frameId);
  if (!seq || !frame) return project;

  const existingContent = (frame.content ?? {}) as CinematicFrameContent;
  const contentPatch = patch.content;
  const basicsPatch = patch.basics
    ? Object.fromEntries(Object.entries(patch.basics).filter(([, v]) => v !== undefined))
    : {};

  // Reconcile index-keyed progress if checklist or testCriteria changed.
  let nextProgress = project.progress;
  const existingSeqProg = project.progress.sequences[sequenceId];
  const existingFrameProg = existingSeqProg?.frames[frameId];
  if (contentPatch && existingFrameProg) {
    let checklist = existingFrameProg.checklist;
    if ('implementationChecklist' in contentPatch) {
      const oldItems = existingContent.implementationChecklist ?? [];
      const newItems = contentPatch.implementationChecklist ?? [];
      if (!arraysEqual(oldItems, newItems)) {
        checklist = reconcileItemProgress(oldItems, newItems, existingFrameProg.checklist);
      }
    }
    let testCriteria = existingFrameProg.testCriteria;
    if ('testCriteria' in contentPatch) {
      const oldItems = existingContent.testCriteria ?? [];
      const newItems = contentPatch.testCriteria ?? [];
      if (!arraysEqual(oldItems, newItems)) {
        testCriteria = reconcileItemProgress(oldItems, newItems, existingFrameProg.testCriteria);
      }
    }
    if (checklist !== existingFrameProg.checklist || testCriteria !== existingFrameProg.testCriteria) {
      nextProgress = {
        sequences: {
          ...project.progress.sequences,
          [sequenceId]: {
            frames: {
              ...existingSeqProg.frames,
              [frameId]: { checklist, testCriteria },
            },
          },
        },
      };
    }
  }

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: nextProgress,
    storyboards: project.storyboards.map((s) =>
      s.id === sequenceId
        ? {
            ...s,
            frames: s.frames.map((f) =>
              f.id === frameId
                ? {
                    ...f,
                    ...basicsPatch,
                    content: contentPatch ? { ...existingContent, ...contentPatch } : f.content,
                  }
                : f,
            ),
          }
        : s,
    ),
  };
}

// ─── Progress Helpers ─────────────────────────────────────────────────────────

export function getCinematicFrameProgress(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
): CinematicFrameProgress {
  return project.progress.sequences[sequenceId]?.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
}

export function getCinematicSequenceProgressSummary(
  project: CinematicStoryboardProject,
  sequenceId: string,
): CinematicProgressSummary {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) return { totalChecklist: 0, doneChecklist: 0, totalTests: 0, doneTests: 0 };

  let totalChecklist = 0;
  let doneChecklist = 0;
  let totalTests = 0;
  let doneTests = 0;

  for (const frame of seq.frames) {
    const content = (frame.content ?? {}) as CinematicFrameContent;
    const checklist = content.implementationChecklist ?? [];
    const tests = content.testCriteria ?? [];
    const fp = getCinematicFrameProgress(project, sequenceId, frame.id);

    totalChecklist += checklist.length;
    doneChecklist += checklist.filter((_, i) => fp.checklist[String(i)] === true).length;
    totalTests += tests.length;
    doneTests += tests.filter((_, i) => fp.testCriteria[String(i)] === true).length;
  }

  return { totalChecklist, doneChecklist, totalTests, doneTests };
}

export function setCinematicChecklistComplete(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
  itemIndex: number,
  complete: boolean,
): CinematicStoryboardProject {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq || !seq.frames.some((f) => f.id === frameId)) return project;

  const existingSeq = project.progress.sequences[sequenceId] ?? { frames: {} };
  const existingFrame = existingSeq.frames[frameId] ?? EMPTY_FRAME_PROGRESS;

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: {
      sequences: {
        ...project.progress.sequences,
        [sequenceId]: {
          frames: {
            ...existingSeq.frames,
            [frameId]: {
              ...existingFrame,
              checklist: { ...existingFrame.checklist, [String(itemIndex)]: complete },
            },
          },
        },
      },
    },
  };
}

export function setCinematicTestCriterionComplete(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
  itemIndex: number,
  complete: boolean,
): CinematicStoryboardProject {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq || !seq.frames.some((f) => f.id === frameId)) return project;

  const existingSeq = project.progress.sequences[sequenceId] ?? { frames: {} };
  const existingFrame = existingSeq.frames[frameId] ?? EMPTY_FRAME_PROGRESS;

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: {
      sequences: {
        ...project.progress.sequences,
        [sequenceId]: {
          frames: {
            ...existingSeq.frames,
            [frameId]: {
              ...existingFrame,
              testCriteria: { ...existingFrame.testCriteria, [String(itemIndex)]: complete },
            },
          },
        },
      },
    },
  };
}

/**
 * Generate a live Production Brief Markdown document for one authored sequence
 * in a project, overlaying `[x]` / `[ ]` progress from `project.progress` without
 * mutating the underlying `formatVersion: 3` ProductionBrief contract.
 */
export function generateCinematicProjectSequenceMarkdown(
  project: CinematicStoryboardProject,
  sequenceId: string,
): string {
  const seq = getProjectSequence(project, sequenceId);
  if (!seq) return '';
  const brief = generateProductionBrief(seq);
  const summary = getCinematicSequenceProgressSummary(project, seq.id);
  const baseMd = generateProductionMarkdown(brief);

  // Overlay per-shot checklist and test criteria completion onto rendered Markdown.
  const lines = baseMd.split('\n');
  const out: string[] = [];
  let currentShotId: string | null = null;
  let section: 'checklist' | 'test' | null = null;
  let itemIdx = 0;

  let shotCursor = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    if (i === 0) {
      out.push('');
      out.push(
        `Project: ${project.title} · Progress: ${summary.doneChecklist}/${summary.totalChecklist} checklist · ${summary.doneTests}/${summary.totalTests} tests`,
      );
      continue;
    }

    if (line.startsWith('## Shot ')) {
      section = null;
      itemIdx = 0;
      currentShotId = brief.shots[shotCursor]?.frameId ?? null;
      shotCursor++;
      continue;
    }

    if (line.startsWith('**Checklist:**') || line.startsWith('**Implementation Checklist:**')) {
      section = 'checklist';
      itemIdx = 0;
      continue;
    }

    if (line.startsWith('**Test criteria:**') || line.startsWith('**Test Criteria:**')) {
      section = 'test';
      itemIdx = 0;
      continue;
    }

    if (section && line.startsWith('- [ ] ') && currentShotId) {
      const fp = getCinematicFrameProgress(project, seq.id, currentShotId);
      const isDone =
        section === 'checklist'
          ? fp.checklist[String(itemIdx)] === true
          : fp.testCriteria[String(itemIdx)] === true;
      if (isDone) {
        out[out.length - 1] = `- [x] ${line.slice(6)}`;
      }
      itemIdx++;
      continue;
    }

    if (section && line.trim() === '') {
      section = null;
    }
  }

  return out.join('\n');
}

// ─── Active-Sequence Shot/Connection CRUD & Reel CRUD (Wave 1 PR-04) ──────────

export const CINEMATIC_CONNECTION_TYPES: readonly CinematicConnectionType[] = [
  'sequence',
  'match_cut',
  'cutaway',
  'reaction',
  'transition',
  'continuity',
  'parallel_action',
  'fallback',
];

const CINEMATIC_FRAME_TYPE_SET = new Set<string>(CINEMATIC_FRAME_TYPES);
const CINEMATIC_CONN_TYPE_SET = new Set<string>(CINEMATIC_CONNECTION_TYPES);

const NEW_SHOT_W = 240;
const NEW_SHOT_H = 144;
const NEW_SHOT_GAP = 280;

export type CinematicTopologyFailReason =
  | 'unknown_sequence'
  | 'density_over'
  | 'invalid_type'
  | 'unknown_frame'
  | 'last_frame'
  | 'missing_endpoint'
  | 'self_loop'
  | 'duplicate_edge'
  | 'unknown_connection'
  | 'validation';

export interface CinematicTopologyOk {
  readonly ok: true;
  readonly project: CinematicStoryboardProject;
  readonly sequenceId: string;
  readonly density: BoardDensity;
  readonly warning?: string;
  readonly frameId?: string;
  readonly connectionId?: string;
}

export interface CinematicTopologyFail {
  readonly ok: false;
  readonly reason: CinematicTopologyFailReason;
  readonly message: string;
  readonly density?: BoardDensity;
  readonly errors?: readonly StoryboardValidationError[];
}

export type CinematicTopologyResult = CinematicTopologyOk | CinematicTopologyFail;

export interface AddCinematicShotInput {
  readonly type: CinematicFrameType;
  readonly title?: string;
  readonly summary?: string;
  readonly position?: { readonly x: number; readonly y: number };
}

export interface AddCinematicConnectionInput {
  readonly fromFrameId: string;
  readonly toFrameId: string;
  readonly type: CinematicConnectionType;
  readonly label?: string;
}

export interface CinematicConnectionPatch {
  readonly type?: CinematicConnectionType;
  readonly label?: string | null;
}

export type ReelMutationErrorCode =
  | 'UNKNOWN_SEQUENCE'
  | 'INVALID_SEQUENCE_TITLE'
  | 'LAST_SEQUENCE_PROTECTED';

export type ReelMutationResult =
  | {
      readonly ok: true;
      readonly project: CinematicStoryboardProject;
      readonly sequenceId: string;
    }
  | {
      readonly ok: false;
      readonly code: ReelMutationErrorCode;
      readonly message: string;
    };

function defaultShotTitle(type: CinematicFrameType): string {
  switch (type) {
    case 'sequence':    return 'New Sequence Header';
    case 'shot':        return 'New Shot';
    case 'camera_move': return 'New Camera Move';
    case 'action':      return 'New Action Beat';
    case 'dialogue':    return 'New Dialogue Shot';
    case 'transition':  return 'New Transition';
    case 'vfx':         return 'New VFX Shot';
    case 'audio':       return 'New Audio Beat';
    case 'edit_beat':   return 'New Edit Beat';
  }
}

/**
 * Valid starter structured-camera content for each of the 9 cinematic frame types.
 * Every factory output immediately satisfies `validateCinematicStoryboard()`.
 */
export function defaultCinematicShotContent(type: CinematicFrameType): CinematicFrameContent {
  switch (type) {
    case 'sequence':
      return { intent: 'Define sequence beat group', durationEstimate: '10s' };
    case 'shot':
      return {
        intent: 'Establish shot beat',
        visualDescription: 'Visual framing (to specify)',
        shotSize: 'MS',
        lensMm: 35,
        move: 'static',
        durationEstimate: '3s',
      };
    case 'camera_move':
      return {
        intent: 'Motivated camera motion',
        cameraMovement: 'Controlled dolly push-in (to specify)',
        shotSize: 'WS',
        lensMm: 35,
        move: 'dolly',
        durationEstimate: '4s',
      };
    case 'action':
      return {
        intent: 'Physical beat on screen',
        actionNotes: ['Primary blocking & physical action (to specify)'],
        shotSize: 'MS',
        move: 'track',
        durationEstimate: '3s',
      };
    case 'dialogue':
      return {
        intent: 'Character dialogue exchange',
        dialogue: ['SPEAKER: Line to specify.'],
        shotSize: 'MCU',
        lensMm: 50,
        move: 'static',
        durationEstimate: '4s',
      };
    case 'transition':
      return {
        intent: 'Bridge into next beat',
        editNotes: 'Motivated cut or dissolve (to specify)',
        durationEstimate: '1s',
      };
    case 'vfx':
      return {
        intent: 'Visual effects plate',
        vfxRequirements: ['VFX layer / plate requirement (to specify)'],
        shotSize: 'WS',
        move: 'static',
        durationEstimate: '3s',
      };
    case 'audio':
      return {
        intent: 'Sound design / score cue',
        audioRequirements: ['Audio cue / SFX stem (to specify)'],
        durationEstimate: '2s',
      };
    case 'edit_beat':
      return {
        intent: 'Pacing / rhythm beat',
        editNotes: 'Rhythm hold or hard cut',
        durationEstimate: '2s',
      };
  }
}

function nextShotPosition(frames: readonly StoryboardFrame[]): { x: number; y: number } {
  if (frames.length === 0) return { x: 80, y: 200 };
  let maxX = -Infinity;
  let yAtMax = 200;
  for (const f of frames) {
    if (f.position.x >= maxX) {
      maxX = f.position.x;
      yAtMax = f.position.y;
    }
  }
  return { x: maxX + NEW_SHOT_GAP, y: yAtMax };
}

function cinematicDensityWarning(density: BoardDensity): string | undefined {
  if (density.level === 'over') {
    return `Sequence reached the ${DENSITY_HARD_CAP}-shot hard cap. Add a second sequence to the Reel instead of overcrowding one board.`;
  }
  if (density.level === 'warn') {
    return `Sequence has ${density.frameCount} shots (soft cap ${DENSITY_SOFT_CAP}). Consider splitting into a new Reel sequence.`;
  }
  return undefined;
}

function failCinematicTopology(
  reason: CinematicTopologyFailReason,
  message: string,
  extras?: { density?: BoardDensity; errors?: readonly StoryboardValidationError[] },
): CinematicTopologyFail {
  return { ok: false, reason, message, ...extras };
}

function commitSequenceTopology(
  project: CinematicStoryboardProject,
  sequenceId: string,
  nextSequence: Storyboard,
  nextProgress: CinematicProjectProgress,
  extras?: { frameId?: string; connectionId?: string },
): CinematicTopologyResult {
  const density = measureBoardDensity(nextSequence);
  const validation = validateCinematicStoryboard(nextSequence);
  if (!validation.valid) {
    return failCinematicTopology(
      'validation',
      validation.errors[0]?.message ?? 'Sequence is invalid after this change.',
      { density, errors: validation.errors },
    );
  }
  // Keep every sibling sequence reference-identical!
  const nextStoryboards = project.storyboards.map((s) =>
    s.id === sequenceId ? nextSequence : s,
  );
  return {
    ok: true,
    sequenceId,
    density,
    warning: cinematicDensityWarning(density),
    frameId: extras?.frameId,
    connectionId: extras?.connectionId,
    project: {
      ...project,
      updatedAt: new Date().toISOString(),
      storyboards: nextStoryboards,
      progress: nextProgress,
    },
  };
}

/** Add a shot of the given type to `sequenceId` only; sibling sequences stay untouched. */
export function addCinematicShot(
  project: CinematicStoryboardProject,
  sequenceId: string,
  input: AddCinematicShotInput,
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  const densityNow = measureBoardDensity(seq);
  if (densityNow.level === 'over') {
    return failCinematicTopology(
      'density_over',
      `Cannot add a shot — sequence is at the ${DENSITY_HARD_CAP}-shot cap.`,
      { density: densityNow },
    );
  }
  if (!CINEMATIC_FRAME_TYPE_SET.has(input.type)) {
    return failCinematicTopology('invalid_type', `Unknown cinematic shot type "${input.type}".`);
  }

  const id = makeId('shot');
  const frame: StoryboardFrame = {
    id,
    type: input.type,
    title: input.title?.trim() || defaultShotTitle(input.type),
    summary: input.summary?.trim() || 'Author this shot beat.',
    position: input.position ? { x: input.position.x, y: input.position.y } : nextShotPosition(seq.frames),
    size: { width: NEW_SHOT_W, height: NEW_SHOT_H },
    content: defaultCinematicShotContent(input.type),
    annotations: [],
  };

  const added = coreAddFrame(seq, frame);
  if (!added.ok) {
    return failCinematicTopology('validation', added.message);
  }
  return commitSequenceTopology(project, sequenceId, added.storyboard, project.progress, { frameId: id });
}

/** Duplicate an existing shot inside `sequenceId` with re-keyed annotations and zero auto-edges (C3). */
export function duplicateCinematicShot(
  project: CinematicStoryboardProject,
  sequenceId: string,
  sourceFrameId: string,
  opts?: { readonly dx?: number; readonly dy?: number; readonly titleSuffix?: string },
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  const densityNow = measureBoardDensity(seq);
  if (densityNow.level === 'over') {
    return failCinematicTopology(
      'density_over',
      `Cannot duplicate a shot — sequence is at the ${DENSITY_HARD_CAP}-shot cap.`,
      { density: densityNow },
    );
  }
  const newId = makeId('shot');
  const dup = coreDuplicateFrame(seq, sourceFrameId, newId, opts);
  if (!dup.ok) {
    return failCinematicTopology('unknown_frame', dup.message);
  }
  return commitSequenceTopology(project, sequenceId, dup.storyboard, project.progress, { frameId: newId });
}

/**
 * Remove a shot from `sequenceId`, cascading incident connections, unparenting
 * nested children (`parentFrameId` and `parentSequenceId`), pruning `collapsedIds`,
 * and deleting per-sequence progress for `frameId`.
 */
export function removeCinematicShot(
  project: CinematicStoryboardProject,
  sequenceId: string,
  frameId: string,
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  const removed = coreRemoveFrameCascade(seq, frameId);
  if (!removed.ok) {
    if (removed.code === 'LAST_FRAME_PROTECTED') {
      return failCinematicTopology(
        'last_frame',
        'Cannot delete the last shot — a sequence must keep at least one shot.',
        { density: measureBoardDensity(seq) },
      );
    }
    return failCinematicTopology('unknown_frame', `No shot with id "${frameId}" in sequence "${sequenceId}".`);
  }

  // Also clear any cinematic `parentSequenceId` pointing at the deleted frame.
  const cleanedFrames = removed.storyboard.frames.map((f) => {
    if (f.parentSequenceId !== frameId) return f;
    const { parentSequenceId: _dropped, ...rest } = f;
    return rest as StoryboardFrame;
  });
  const nextSeq: Storyboard = { ...removed.storyboard, frames: cleanedFrames };

  // Clean up per-sequence progress for the deleted shot.
  let nextProgress = project.progress;
  const seqProg = project.progress.sequences[sequenceId];
  if (seqProg && frameId in seqProg.frames) {
    const { [frameId]: _droppedProg, ...remainingFrames } = seqProg.frames;
    nextProgress = {
      sequences: {
        ...project.progress.sequences,
        [sequenceId]: { frames: remainingFrames },
      },
    };
  }

  return commitSequenceTopology(project, sequenceId, nextSeq, nextProgress);
}

/** Add one author-specified connection inside `sequenceId`. */
export function addCinematicConnection(
  project: CinematicStoryboardProject,
  sequenceId: string,
  input: AddCinematicConnectionInput,
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  if (!CINEMATIC_CONN_TYPE_SET.has(input.type)) {
    return failCinematicTopology('invalid_type', `Unknown cinematic connection type "${input.type}".`);
  }
  const id = makeId('conn');
  const label = input.label?.trim();
  const conn: StoryboardConnection = {
    id,
    fromFrameId: input.fromFrameId,
    toFrameId: input.toFrameId,
    type: input.type,
    ...(label ? { label } : {}),
  };
  const added = coreAddConnection(seq, conn);
  if (!added.ok) {
    switch (added.code) {
      case 'SELF_LOOP_CONNECTION':
        return failCinematicTopology('self_loop', 'A shot cannot connect to itself.');
      case 'BROKEN_CONNECTION_FROM':
      case 'BROKEN_CONNECTION_TO':
        return failCinematicTopology('missing_endpoint', 'Both ends of a connection must be existing shots.');
      case 'DUPLICATE_CONNECTION_EDGE':
        return failCinematicTopology('duplicate_edge', 'That edit connection already exists.');
      default:
        return failCinematicTopology('validation', added.message);
    }
  }
  return commitSequenceTopology(project, sequenceId, added.storyboard, project.progress, { connectionId: id });
}

/** Patch a connection's type and/or label inside `sequenceId`. */
export function updateCinematicConnection(
  project: CinematicStoryboardProject,
  sequenceId: string,
  connectionId: string,
  patch: CinematicConnectionPatch,
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  const existing = seq.connections.find((c) => c.id === connectionId);
  if (!existing) {
    return failCinematicTopology('unknown_connection', `No connection with id "${connectionId}".`);
  }
  if (patch.type !== undefined && !CINEMATIC_CONN_TYPE_SET.has(patch.type)) {
    return failCinematicTopology('invalid_type', `Unknown cinematic connection type "${patch.type}".`);
  }
  const nextType = patch.type ?? existing.type;
  const nextLabel = 'label' in patch ? (patch.label?.trim() || undefined) : existing.label;
  if (nextType === existing.type && nextLabel === existing.label) {
    return {
      ok: true,
      project,
      sequenceId,
      density: measureBoardDensity(seq),
      connectionId,
    };
  }
  const updated = coreUpdateConnection(seq, connectionId, {
    type: nextType,
    label: nextLabel,
  });
  if (!updated.ok) {
    return failCinematicTopology('unknown_connection', updated.message);
  }
  return commitSequenceTopology(project, sequenceId, updated.storyboard, project.progress, { connectionId });
}

/** Remove one connection from `sequenceId`. */
export function removeCinematicConnection(
  project: CinematicStoryboardProject,
  sequenceId: string,
  connectionId: string,
): CinematicTopologyResult {
  const seq = project.storyboards.find((s) => s.id === sequenceId);
  if (!seq) {
    return failCinematicTopology('unknown_sequence', `No sequence with id "${sequenceId}".`);
  }
  const removed = coreRemoveConnection(seq, connectionId);
  if (!removed.ok) {
    return failCinematicTopology('unknown_connection', `No connection with id "${connectionId}".`);
  }
  return commitSequenceTopology(project, sequenceId, removed.storyboard, project.progress);
}

/** Rename a sequence in the project's Reel immutably. */
export function renameCinematicSequence(
  project: CinematicStoryboardProject,
  sequenceId: string,
  title: string,
): ReelMutationResult {
  const trimmed = title.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'INVALID_SEQUENCE_TITLE',
      message: 'Sequence title must be a non-empty string.',
    };
  }
  const existing = project.storyboards.find((s) => s.id === sequenceId);
  if (!existing) {
    return {
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
      message: `No sequence with id "${sequenceId}".`,
    };
  }
  if (existing.title === trimmed) {
    return { ok: true, project, sequenceId };
  }
  return {
    ok: true,
    sequenceId,
    project: {
      ...project,
      updatedAt: new Date().toISOString(),
      storyboards: project.storyboards.map((s) =>
        s.id === sequenceId ? { ...s, title: trimmed } : s,
      ),
    },
  };
}

/**
 * Duplicate a sequence inside the project under a fresh `seq-*` ID, deep-cloning
 * its frames/connections and inserting it immediately after the source sequence in
 * `reelSequenceIds`. Sibling sequences remain reference-identical.
 */
export function duplicateCinematicSequence(
  project: CinematicStoryboardProject,
  sequenceId: string,
  opts?: { readonly titleSuffix?: string },
): ReelMutationResult {
  const source = project.storyboards.find((s) => s.id === sequenceId);
  if (!source) {
    return {
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
      message: `No sequence with id "${sequenceId}".`,
    };
  }

  const newSeqId = makeId('seq');
  const suffix = opts?.titleSuffix ?? ' (Copy)';
  const cloned: Storyboard = {
    ...source,
    id: newSeqId,
    title: `${source.title}${suffix}`,
    frames: source.frames.map((f) => ({
      ...f,
      position: { ...f.position },
      size: { ...f.size },
      content: JSON.parse(JSON.stringify(f.content ?? {})) as CinematicFrameContent,
      annotations: Array.isArray(f.annotations) ? f.annotations.map((a) => ({ ...a })) : [],
    })),
    connections: source.connections.map((c) => ({ ...c })),
    ...(source.collapsedIds ? { collapsedIds: [...source.collapsedIds] } : {}),
  };

  const reelIdx = project.reelSequenceIds.indexOf(sequenceId);
  const nextReel = [...project.reelSequenceIds];
  if (reelIdx >= 0) {
    nextReel.splice(reelIdx + 1, 0, newSeqId);
  } else {
    nextReel.push(newSeqId);
  }

  return {
    ok: true,
    sequenceId: newSeqId,
    project: {
      ...project,
      updatedAt: new Date().toISOString(),
      storyboards: [...project.storyboards, cloned],
      reelSequenceIds: nextReel,
    },
  };
}

/**
 * Structured wrapper around `removeSequenceFromProject` returning explicit
 * `LAST_SEQUENCE_PROTECTED` when attempting to remove the final remaining sequence.
 */
export function deleteCinematicSequence(
  project: CinematicStoryboardProject,
  sequenceId: string,
): ReelMutationResult {
  if (!project.storyboards.some((s) => s.id === sequenceId)) {
    return {
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
      message: `No sequence with id "${sequenceId}".`,
    };
  }
  if (project.storyboards.length <= 1) {
    return {
      ok: false,
      code: 'LAST_SEQUENCE_PROTECTED',
      message: 'Cannot delete the last remaining sequence in a project reel.',
    };
  }
  const updated = removeSequenceFromProject(project, sequenceId);
  const fallbackSeq = getProjectSequence(updated);
  return {
    ok: true,
    project: updated,
    sequenceId: fallbackSeq?.id ?? updated.storyboards[0].id,
  };
}
