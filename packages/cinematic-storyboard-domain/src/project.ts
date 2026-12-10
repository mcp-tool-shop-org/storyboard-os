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

import type { Storyboard, CinematicFrameContent } from './schema';
import { BOARD_SCHEMA_VERSION } from './schema';
import { createCinematicStoryboard, type CinematicTemplateId } from './templates';
import { generateProductionBrief, generateProductionMarkdown } from './handoff';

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
