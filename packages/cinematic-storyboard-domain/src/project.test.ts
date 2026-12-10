// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── Cinematic Domain — project.test.ts ──────────────────────────────────────

import { describe, it, expect } from 'vitest';
import {
  createCinematicProject,
  addSequenceToProject,
  removeSequenceFromProject,
  reorderReelSequences,
  getOrderedReelSequences,
  updateCinematicFramePosition,
  updateCinematicShot,
  setCinematicChecklistComplete,
  setCinematicTestCriterionComplete,
  getCinematicFrameProgress,
  getCinematicSequenceProgressSummary,
  generateCinematicProjectSequenceMarkdown,
} from './project';
import { getCinematicBeatStatus } from './beatStatus';
import { getSequenceProductionSignals } from './productionSignals';
import { generateProductionBrief } from './handoff';
import { serializeProductionBriefJson, validateProductionBrief } from './validateProductionBrief';

describe('Cinematic multi-sequence project & reel mutators', () => {
  it('creates a project with one sequence and matching reelSequenceIds', () => {
    const project = createCinematicProject({
      title: 'Ashfall Launch Reel',
      description: 'Teaser + Cutscene',
      templateId: 'trailer_flow',
    });
    expect(project.storyboards).toHaveLength(1);
    expect(project.reelSequenceIds).toEqual([project.storyboards[0].id]);
    expect(project.schemaVersion).toBe(1);
  });

  it('adds, reorders, and removes sequences while guarding against removing the last sequence', () => {
    const base = createCinematicProject({ title: 'Reel A', templateId: 'trailer_flow' });
    const firstId = base.storyboards[0].id;

    // Cannot remove the only sequence.
    expect(removeSequenceFromProject(base, firstId)).toBe(base);

    const { project: withCutscene, sequence: cutscene } = addSequenceToProject(base, {
      templateId: 'cutscene_sequence',
      title: 'Boss Reveal Cutscene',
    });
    const { project: withExplainer, sequence: explainer } = addSequenceToProject(withCutscene, {
      templateId: 'explainer_video',
      title: 'Mechanics Explainer',
    });

    expect(withExplainer.storyboards).toHaveLength(3);
    expect(withExplainer.reelSequenceIds).toEqual([firstId, cutscene.id, explainer.id]);

    // Reorder puts explainer first; omitted IDs are appended safely without orphaning.
    const reordered = reorderReelSequences(withExplainer, [explainer.id, 'bogus-id']);
    expect(reordered.reelSequenceIds).toEqual([explainer.id, firstId, cutscene.id]);
    expect(getOrderedReelSequences(reordered).map((s) => s.id)).toEqual([
      explainer.id,
      firstId,
      cutscene.id,
    ]);

    const trimmed = removeSequenceFromProject(reordered, cutscene.id);
    expect(trimmed.storyboards).toHaveLength(2);
    expect(trimmed.reelSequenceIds).toEqual([explainer.id, firstId]);
  });

  it('updates shot position, structured camera fields, and checklist progress immutably', () => {
    const project = createCinematicProject({ title: 'Trailer', templateId: 'trailer_flow' });
    const seq = project.storyboards[0];
    const shot = seq.frames[0];

    const moved = updateCinematicFramePosition(project, seq.id, shot.id, { x: 420, y: 180 });
    expect(project.storyboards[0].frames[0].position).toEqual(shot.position);
    expect(moved.storyboards[0].frames[0].position).toEqual({ x: 420, y: 180 });

    const edited = updateCinematicShot(moved, seq.id, shot.id, {
      basics: { title: 'Opening Bell ECU' },
      content: { shotSize: 'ECU', lensMm: 100, fovDeg: 20, move: 'dolly', durationEstimate: '4s' },
    });
    expect(edited.storyboards[0].frames[0].title).toBe('Opening Bell ECU');
    expect(edited.storyboards[0].frames[0].content.lensMm).toBe(100);
    expect(edited.storyboards[0].frames[0].content.move).toBe('dolly');

    // Progress survives checklist reorder by item text.
    const checked = setCinematicChecklistComplete(edited, seq.id, shot.id, 0, true);
    const checkedTest = setCinematicTestCriterionComplete(checked, seq.id, shot.id, 0, true);
    const firstTask = edited.storyboards[0].frames[0].content.implementationChecklist![0];
    const reordered = updateCinematicShot(checkedTest, seq.id, shot.id, {
      content: { implementationChecklist: ['New prep step', firstTask] },
    });
    expect(getCinematicFrameProgress(reordered, seq.id, shot.id).checklist['1']).toBe(true);
    expect(getCinematicFrameProgress(reordered, seq.id, shot.id).checklist['0']).not.toBe(true);
    expect(getCinematicSequenceProgressSummary(reordered, seq.id).doneChecklist).toBe(1);
    expect(getCinematicSequenceProgressSummary(reordered, seq.id).doneTests).toBe(1);
  });

  it('recomputes type-blocking status, production signals, and schema-valid formatVersion: 3 brief live', () => {
    const project = createCinematicProject({ title: 'Live Brief Test', templateId: 'trailer_flow' });
    const seq = project.storyboards[0];
    const shotFrame = seq.frames.find((f) => f.type === 'shot')!;

    // Clearing visualDescription blocks a `shot` frame and turns sequence health red.
    const blocked = updateCinematicShot(project, seq.id, shotFrame.id, {
      content: { visualDescription: '' },
    });
    const updatedSeq = blocked.storyboards[0];
    expect(getCinematicBeatStatus(updatedSeq.frames.find((f) => f.id === shotFrame.id)!).level).toBe('blocked');
    const signals = getSequenceProductionSignals(updatedSeq);
    expect(signals.health).toBe('red');
    expect(signals.blockedShots.some((b) => b.frameId === shotFrame.id)).toBe(true);

    // ProductionBrief stays schema-valid formatVersion: 3.
    const brief = generateProductionBrief(updatedSeq);
    expect(brief.formatVersion).toBe(3);
    expect(validateProductionBrief(brief).valid).toBe(true);
    const serialized = JSON.parse(serializeProductionBriefJson(brief)) as Record<string, unknown>;
    expect(serialized.formatVersion).toBe(3);

    // Live project sequence markdown overlays [x] progress.
    const withDone = setCinematicChecklistComplete(project, seq.id, shotFrame.id, 0, true);
    const md = generateCinematicProjectSequenceMarkdown(withDone, seq.id);
    expect(md).toContain('Project: Live Brief Test');
    expect(md).toContain('- [x] ');
  });
});
