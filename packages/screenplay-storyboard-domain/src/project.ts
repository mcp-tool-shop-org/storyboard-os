// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── screenplay-storyboard-domain / project.ts ───────────────────────────────
//
// Durable ScreenplayStoryboardProject model with DM-001 checklist/test progress
// reconciliation and full Tier-0-backed immutable graph CRUD across all 8
// screenplay frame types and 7 connection types.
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
  DENSITY_HARD_CAP,
  DENSITY_SOFT_CAP,
  type BoardDensity,
} from '@storyboard-os/core';
import {
  BOARD_SCHEMA_VERSION,
  SCREENPLAY_CONNECTION_TYPES,
  SCREENPLAY_FRAME_TYPES,
  type FrameAnnotation,
  type ScreenplayConnectionType,
  type ScreenplayFrameContent,
  type ScreenplayFrameType,
  type ScreenplayTemplateId,
  type Storyboard,
  type StoryboardConnection,
  type StoryboardFrame,
} from './schema';
import { createScreenplayFromTemplate } from './templates';
import { validateScreenplayStoryboard, type StoryboardValidationError } from './validate';
import {
  generateScreenplayHandoff,
  generateScreenplayMarkdown,
  type ScreenplayHandoff,
} from './handoff';

export interface ScreenplayFrameProgress {
  checklist: Record<string, boolean>;
  testCriteria: Record<string, boolean>;
}

export interface ScreenplayProjectProgress {
  frames: Record<string, ScreenplayFrameProgress>;
}

export interface ScreenplayProgressSummary {
  totalChecklist: number;
  doneChecklist: number;
  totalTests: number;
  doneTests: number;
}

export interface ScreenplayStoryboardProject {
  id: string;
  title: string;
  description?: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  sourceTemplateId?: ScreenplayTemplateId;
  storyboard: Storyboard;
  progress: ScreenplayProjectProgress;
}

export interface CreateScreenplayProjectInput {
  title: string;
  description?: string;
  templateId: ScreenplayTemplateId;
}

export interface ScreenplayFrameBasicsPatch {
  title?: string;
  summary?: string;
}

export interface ScreenplayBeatPatch {
  basics?: ScreenplayFrameBasicsPatch;
  content?: Partial<ScreenplayFrameContent>;
  annotations?: FrameAnnotation[];
}

export type ScreenplayTopologyFailReason =
  | 'density_over'
  | 'invalid_type'
  | 'unknown_frame'
  | 'last_frame'
  | 'missing_endpoint'
  | 'self_loop'
  | 'duplicate_edge'
  | 'unknown_connection'
  | 'validation';

export interface ScreenplayTopologyOk {
  readonly ok: true;
  readonly project: ScreenplayStoryboardProject;
  readonly density: BoardDensity;
  readonly warning?: string;
  readonly frameId?: string;
  readonly connectionId?: string;
}

export interface ScreenplayTopologyFail {
  readonly ok: false;
  readonly reason: ScreenplayTopologyFailReason;
  readonly message: string;
  readonly density?: BoardDensity;
  readonly errors?: readonly StoryboardValidationError[];
}

export type ScreenplayTopologyResult = ScreenplayTopologyOk | ScreenplayTopologyFail;

export interface AddScreenplayFrameInput {
  readonly type: ScreenplayFrameType;
  readonly title?: string;
  readonly summary?: string;
  readonly position?: { readonly x: number; readonly y: number };
}

export interface AddScreenplayConnectionInput {
  readonly fromFrameId: string;
  readonly toFrameId: string;
  readonly type: ScreenplayConnectionType;
  readonly label?: string;
}

export interface ScreenplayConnectionPatch {
  readonly type?: ScreenplayConnectionType;
  readonly label?: string | null;
}

const FRAME_TYPE_SET = new Set<string>(SCREENPLAY_FRAME_TYPES);
const CONN_TYPE_SET = new Set<string>(SCREENPLAY_CONNECTION_TYPES);
const EMPTY_FRAME_PROGRESS: ScreenplayFrameProgress = { checklist: {}, testCriteria: {} };
const NEW_FRAME_W = 240;
const NEW_FRAME_H = 148;
const NEW_FRAME_GAP = 280;

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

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

export function createScreenplayProject(
  input: CreateScreenplayProjectInput,
): ScreenplayStoryboardProject {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const storyboard = createScreenplayFromTemplate(input.templateId, {
    id: `sb-${id}`,
    title: input.title,
    description: input.description,
  });

  return {
    id,
    title: input.title,
    description: input.description,
    schemaVersion: BOARD_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    sourceTemplateId: input.templateId,
    storyboard,
    progress: { frames: {} },
  };
}

export function updateScreenplayFramePosition(
  project: ScreenplayStoryboardProject,
  frameId: string,
  position: { x: number; y: number },
): ScreenplayStoryboardProject {
  if (!project.storyboard.frames.some(f => f.id === frameId)) return project;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    storyboard: {
      ...project.storyboard,
      frames: project.storyboard.frames.map(f =>
        f.id === frameId ? { ...f, position: { x: position.x, y: position.y } } : f,
      ),
    },
  };
}

export function updateScreenplayBeat(
  project: ScreenplayStoryboardProject,
  frameId: string,
  patch: ScreenplayBeatPatch,
): ScreenplayStoryboardProject {
  const frame = project.storyboard.frames.find(f => f.id === frameId);
  if (!frame) return project;

  const existingContent = (frame.content ?? {}) as ScreenplayFrameContent;
  const basics = patch.basics
    ? Object.fromEntries(Object.entries(patch.basics).filter(([, v]) => v !== undefined))
    : {};

  let nextProgress = project.progress;
  const existingProg = project.progress.frames[frameId];
  if (patch.content && existingProg) {
    let checklist = existingProg.checklist;
    if ('implementationChecklist' in patch.content) {
      const oldItems = existingContent.implementationChecklist ?? [];
      const newItems = patch.content.implementationChecklist ?? [];
      if (!arraysEqual(oldItems, newItems)) {
        checklist = reconcileItemProgress(oldItems, newItems, existingProg.checklist);
      }
    }
    let testCriteria = existingProg.testCriteria;
    if ('testCriteria' in patch.content) {
      const oldItems = existingContent.testCriteria ?? [];
      const newItems = patch.content.testCriteria ?? [];
      if (!arraysEqual(oldItems, newItems)) {
        testCriteria = reconcileItemProgress(oldItems, newItems, existingProg.testCriteria);
      }
    }
    if (checklist !== existingProg.checklist || testCriteria !== existingProg.testCriteria) {
      nextProgress = {
        frames: {
          ...project.progress.frames,
          [frameId]: { checklist, testCriteria },
        },
      };
    }
  }

  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: nextProgress,
    storyboard: {
      ...project.storyboard,
      frames: project.storyboard.frames.map(f =>
        f.id === frameId
          ? {
              ...f,
              ...basics,
              content: patch.content ? { ...existingContent, ...patch.content } : f.content,
              annotations: patch.annotations !== undefined ? [...patch.annotations] : f.annotations,
            }
          : f,
      ),
    },
  };
}

export function getScreenplayFrameProgress(
  project: ScreenplayStoryboardProject,
  frameId: string,
): ScreenplayFrameProgress {
  return project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
}

export function getScreenplayProjectProgress(
  project: ScreenplayStoryboardProject,
): ScreenplayProgressSummary {
  let totalChecklist = 0;
  let doneChecklist = 0;
  let totalTests = 0;
  let doneTests = 0;

  for (const frame of project.storyboard.frames) {
    const content = (frame.content ?? {}) as ScreenplayFrameContent;
    const checklist = content.implementationChecklist ?? [];
    const tests = content.testCriteria ?? [];
    const fp = getScreenplayFrameProgress(project, frame.id);
    totalChecklist += checklist.length;
    doneChecklist += checklist.filter((_, i) => fp.checklist[String(i)] === true).length;
    totalTests += tests.length;
    doneTests += tests.filter((_, i) => fp.testCriteria[String(i)] === true).length;
  }

  return { totalChecklist, doneChecklist, totalTests, doneTests };
}

export function setScreenplayChecklistComplete(
  project: ScreenplayStoryboardProject,
  frameId: string,
  itemIndex: number,
  complete: boolean,
): ScreenplayStoryboardProject {
  if (!project.storyboard.frames.some(f => f.id === frameId)) return project;
  const existing = project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: {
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

export function setScreenplayTestCriterionComplete(
  project: ScreenplayStoryboardProject,
  frameId: string,
  itemIndex: number,
  complete: boolean,
): ScreenplayStoryboardProject {
  if (!project.storyboard.frames.some(f => f.id === frameId)) return project;
  const existing = project.progress.frames[frameId] ?? EMPTY_FRAME_PROGRESS;
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    progress: {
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

// ─── Graph CRUD backed by @storyboard-os/core Tier-0 Primitives ──────────────

function defaultTitle(type: ScreenplayFrameType): string {
  switch (type) {
    case 'cold_open':         return 'New Cold Open';
    case 'act_break':         return 'New Act Break';
    case 'sequence':          return 'New Sequence';
    case 'scene':             return 'New Scene';
    case 'beat':              return 'New Beat';
    case 'dialogue_exchange': return 'New Dialogue Exchange';
    case 'montage':           return 'New Montage';
    case 'set_piece':         return 'New Set Piece';
  }
}

/** Valid starter content for every one of the 8 screenplay frame types. */
export function defaultScreenplayFrameContent(type: ScreenplayFrameType): ScreenplayFrameContent {
  switch (type) {
    case 'cold_open':
      return {
        slugline: 'INT. LOCATION - NIGHT',
        act: 1,
        pageEighths: 8,
        dramaticGoal: 'Hook the audience before the title card.',
        conflict: 'Immediate obstacle (to specify).',
        turn: 'Opening reveal (to specify).',
      };
    case 'act_break':
      return {
        slugline: 'EXT. THRESHOLD - NIGHT',
        act: 1,
        pageEighths: 8,
        dramaticGoal: 'Force a point-of-no-return decision.',
        conflict: 'Stakes escalate beyond retreat (to specify).',
        turn: 'Protagonist crosses into the next act (to specify).',
      };
    case 'sequence':
      return {
        act: 2,
        pageEighths: 16,
        dramaticGoal: 'Advance a multi-beat dramatic sequence.',
      };
    case 'scene':
      return {
        slugline: 'INT. LOCATION - DAY',
        act: 2,
        pageEighths: 8,
        dramaticGoal: 'Scene objective (to specify).',
        conflict: 'Opposing force (to specify).',
        turn: 'Scene value shift (to specify).',
      };
    case 'beat':
      return {
        act: 2,
        pageEighths: 4,
        dramaticGoal: 'Micro-turn inside the scene.',
        conflict: 'Internal or external friction (to specify).',
        turn: 'Tactic or value shift (to specify).',
      };
    case 'dialogue_exchange':
      return {
        slugline: 'INT. ROOM - DAY',
        act: 2,
        pageEighths: 12,
        dramaticGoal: 'Escalate subtext through verbal sparring.',
        characters: ['CHARACTER A', 'CHARACTER B'],
        dialogueBlocks: [
          { speaker: 'CHARACTER A', lines: ['Dialogue line (to specify).'] },
        ],
      };
    case 'montage':
      return {
        act: 2,
        pageEighths: 8,
        dramaticGoal: 'Compress time or parallel preparation visually.',
        actionLines: ['A) First montage beat (to specify).'],
      };
    case 'set_piece':
      return {
        slugline: 'EXT. SET PIECE LOCATION - NIGHT',
        act: 3,
        pageEighths: 16,
        dramaticGoal: 'Deliver the marquee physical climax.',
        conflict: 'Maximum physical opposition (to specify).',
        turn: 'Climactic reversal (to specify).',
      };
  }
}

function nextPosition(frames: readonly StoryboardFrame[]): { x: number; y: number } {
  if (frames.length === 0) return { x: 80, y: 160 };
  let maxX = -Infinity;
  let yAtMax = 160;
  for (const f of frames) {
    if (f.position.x >= maxX) {
      maxX = f.position.x;
      yAtMax = f.position.y;
    }
  }
  return { x: maxX + NEW_FRAME_GAP, y: yAtMax };
}

function densityWarning(density: BoardDensity): string | undefined {
  if (density.level === 'over') {
    return `Script board reached the ${DENSITY_HARD_CAP}-beat hard cap. Split acts or trim beats before adding more.`;
  }
  if (density.level === 'warn') {
    return `Script board has ${density.frameCount} beats (soft cap ${DENSITY_SOFT_CAP}).`;
  }
  return undefined;
}

function fail(
  reason: ScreenplayTopologyFailReason,
  message: string,
  extras?: { density?: BoardDensity; errors?: readonly StoryboardValidationError[] },
): ScreenplayTopologyFail {
  return { ok: false, reason, message, ...extras };
}

function commitTopology(
  project: ScreenplayStoryboardProject,
  storyboard: Storyboard,
  progress: ScreenplayProjectProgress,
  extras?: { frameId?: string; connectionId?: string },
): ScreenplayTopologyResult {
  const density = measureBoardDensity(storyboard);
  const validation = validateScreenplayStoryboard(storyboard);
  if (!validation.valid) {
    return fail(
      'validation',
      validation.errors[0]?.message ?? 'Screenplay board is invalid after this change.',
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
    warning: densityWarning(density),
    frameId: extras?.frameId,
    connectionId: extras?.connectionId,
  };
}

export function addScreenplayFrame(
  project: ScreenplayStoryboardProject,
  input: AddScreenplayFrameInput,
): ScreenplayTopologyResult {
  const densityNow = measureBoardDensity(project.storyboard);
  if (densityNow.level === 'over') {
    return fail('density_over', `Cannot add a scene — board is at the ${DENSITY_HARD_CAP}-beat cap.`, {
      density: densityNow,
    });
  }
  if (!FRAME_TYPE_SET.has(input.type)) {
    return fail('invalid_type', `Unknown screenplay frame type "${input.type}".`);
  }
  const id = makeId('scn');
  const frame: StoryboardFrame = {
    id,
    type: input.type,
    title: input.title?.trim() || defaultTitle(input.type),
    summary: input.summary?.trim() || 'Author this screenplay beat.',
    position: input.position ? { x: input.position.x, y: input.position.y } : nextPosition(project.storyboard.frames),
    size: { width: NEW_FRAME_W, height: NEW_FRAME_H },
    content: defaultScreenplayFrameContent(input.type),
    annotations: [],
  };
  const added = coreAddFrame(project.storyboard, frame);
  if (!added.ok) return fail('validation', added.message);
  return commitTopology(project, added.storyboard, project.progress, { frameId: id });
}

export function duplicateScreenplayFrame(
  project: ScreenplayStoryboardProject,
  sourceFrameId: string,
  opts?: { readonly dx?: number; readonly dy?: number; readonly titleSuffix?: string },
): ScreenplayTopologyResult {
  const densityNow = measureBoardDensity(project.storyboard);
  if (densityNow.level === 'over') {
    return fail('density_over', `Cannot duplicate a scene — board is at the ${DENSITY_HARD_CAP}-beat cap.`, {
      density: densityNow,
    });
  }
  const newId = makeId('scn');
  const dup = coreDuplicateFrame(project.storyboard, sourceFrameId, newId, opts);
  if (!dup.ok) return fail('unknown_frame', dup.message);
  return commitTopology(project, dup.storyboard, project.progress, { frameId: newId });
}

export function removeScreenplayFrame(
  project: ScreenplayStoryboardProject,
  frameId: string,
): ScreenplayTopologyResult {
  const removed = coreRemoveFrameCascade(project.storyboard, frameId);
  if (!removed.ok) {
    if (removed.code === 'LAST_FRAME_PROTECTED') {
      return fail('last_frame', 'Cannot delete the last remaining scene on a script board.', {
        density: measureBoardDensity(project.storyboard),
      });
    }
    return fail('unknown_frame', `No scene with id "${frameId}".`);
  }
  let nextProgress = project.progress;
  if (frameId in project.progress.frames) {
    const { [frameId]: _dropped, ...rest } = project.progress.frames;
    nextProgress = { frames: rest };
  }
  return commitTopology(project, removed.storyboard, nextProgress);
}

export function addScreenplayConnection(
  project: ScreenplayStoryboardProject,
  input: AddScreenplayConnectionInput,
): ScreenplayTopologyResult {
  if (!CONN_TYPE_SET.has(input.type)) {
    return fail('invalid_type', `Unknown screenplay connection type "${input.type}".`);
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
  const added = coreAddConnection(project.storyboard, conn);
  if (!added.ok) {
    switch (added.code) {
      case 'SELF_LOOP_CONNECTION':
        return fail('self_loop', 'A scene cannot connect to itself.');
      case 'BROKEN_CONNECTION_FROM':
      case 'BROKEN_CONNECTION_TO':
        return fail('missing_endpoint', 'Both ends of a connection must be existing scenes.');
      case 'DUPLICATE_CONNECTION_EDGE':
        return fail('duplicate_edge', 'That scene link already exists.');
      default:
        return fail('validation', added.message);
    }
  }
  return commitTopology(project, added.storyboard, project.progress, { connectionId: id });
}

export function updateScreenplayConnection(
  project: ScreenplayStoryboardProject,
  connectionId: string,
  patch: ScreenplayConnectionPatch,
): ScreenplayTopologyResult {
  const existing = project.storyboard.connections.find(c => c.id === connectionId);
  if (!existing) {
    return fail('unknown_connection', `No connection with id "${connectionId}".`);
  }
  if (patch.type !== undefined && !CONN_TYPE_SET.has(patch.type)) {
    return fail('invalid_type', `Unknown screenplay connection type "${patch.type}".`);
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
  if (!updated.ok) return fail('unknown_connection', updated.message);
  return commitTopology(project, updated.storyboard, project.progress, { connectionId });
}

export function removeScreenplayConnection(
  project: ScreenplayStoryboardProject,
  connectionId: string,
): ScreenplayTopologyResult {
  const removed = coreRemoveConnection(project.storyboard, connectionId);
  if (!removed.ok) return fail('unknown_connection', `No connection with id "${connectionId}".`);
  return commitTopology(project, removed.storyboard, project.progress);
}

export function generateProjectScreenplayHandoff(
  project: ScreenplayStoryboardProject,
): ScreenplayHandoff {
  return generateScreenplayHandoff(project.storyboard);
}

export function generateProjectScreenplayMarkdown(
  project: ScreenplayStoryboardProject,
): string {
  const handoff = generateProjectScreenplayHandoff(project);
  const summary = getScreenplayProjectProgress(project);
  const baseMd = generateScreenplayMarkdown(handoff);
  const lines = baseMd.split('\n');
  if (lines.length > 0) {
    lines.splice(
      1,
      0,
      '',
      `Project: ${project.title} · Progress: ${summary.doneChecklist}/${summary.totalChecklist} checklist · ${summary.doneTests}/${summary.totalTests} tests`,
    );
  }
  return lines.join('\n');
}
