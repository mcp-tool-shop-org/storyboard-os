// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── Cinematic Domain — project.test.ts ──────────────────────────────────────

import { describe, it, expect } from 'vitest';
import { DENSITY_HARD_CAP, DENSITY_SOFT_CAP } from '@storyboard-os/core';
import {
  CINEMATIC_FRAME_TYPES,
  type CinematicConnectionType,
  type CinematicFrameType,
} from './schema';
import {
  createCinematicProject,
  addSequenceToProject,
  removeSequenceFromProject,
  deleteCinematicSequence,
  renameCinematicSequence,
  duplicateCinematicSequence,
  reorderReelSequences,
  getOrderedReelSequences,
  updateCinematicFramePosition,
  updateCinematicShot,
  setCinematicChecklistComplete,
  setCinematicTestCriterionComplete,
  getCinematicFrameProgress,
  getCinematicSequenceProgressSummary,
  generateCinematicProjectSequenceMarkdown,
  addCinematicShot,
  duplicateCinematicShot,
  removeCinematicShot,
  addCinematicConnection,
  updateCinematicConnection,
  removeCinematicConnection,
  defaultCinematicShotContent,
} from './project';
import { validateCinematicStoryboard } from './validate';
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

  it('supports active-sequence shot/connection CRUD across all 9 types while keeping sibling sequences reference-identical', () => {
    const base = createCinematicProject({ title: 'Multi-Seq Reel', templateId: 'trailer_flow' });
    const { project: twoSeq, sequence: seqB } = addSequenceToProject(base, {
      templateId: 'cutscene_sequence',
      title: 'Sequence B',
    });
    const seqAId = twoSeq.storyboards[0].id;
    let proj = twoSeq;

    // Add all 9 cinematic shot types onto Sequence A only
    for (const type of CINEMATIC_FRAME_TYPES) {
      const added = addCinematicShot(proj, seqAId, { type });
      expect(added.ok).toBe(true);
      if (!added.ok) continue;
      proj = added.project;
      // Sibling Sequence B stays reference-identical
      expect(proj.storyboards.find(s => s.id === seqB.id)).toBe(seqB);
      expect(validateCinematicStoryboard(proj.storyboards.find(s => s.id === seqAId)!).valid).toBe(true);
    }

    // Duplicate + progress cleanup + cascade remove
    const activeSeq = proj.storyboards.find(s => s.id === seqAId)!;
    const firstShotId = activeSeq.frames[0].id;
    proj = setCinematicChecklistComplete(proj, seqAId, firstShotId, 0, true);
    const dup = duplicateCinematicShot(proj, seqAId, firstShotId);
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.project.storyboards.find(s => s.id === seqAId)!.connections).toHaveLength(activeSeq.connections.length);
    proj = dup.project;

    const rem = removeCinematicShot(proj, seqAId, firstShotId);
    expect(rem.ok).toBe(true);
    if (!rem.ok) return;
    expect(rem.project.progress.sequences[seqAId]?.frames[firstShotId]).toBeUndefined();
    expect(rem.project.storyboards.find(s => s.id === seqB.id)).toBe(seqB);
    proj = rem.project;

    // Connection CRUD + cyclic production brief ordering
    const seqFrames = proj.storyboards.find(s => s.id === seqAId)!.frames;
    const fromId = seqFrames[seqFrames.length - 1].id;
    const toId = seqFrames[0].id;
    const connRes = addCinematicConnection(proj, seqAId, {
      fromFrameId: fromId,
      toFrameId: toId,
      type: 'match_cut',
      label: 'Graphic match loop',
    });
    expect(connRes.ok).toBe(true);
    if (!connRes.ok) return;

    // Production brief emits every shot deterministically even with cycles
    const brief = generateProductionBrief(connRes.project.storyboards.find(s => s.id === seqAId)!);
    expect(brief.shots).toHaveLength(seqFrames.length);

    const upd = updateCinematicConnection(connRes.project, seqAId, connRes.connectionId!, {
      type: 'transition',
      label: 'Whip pan',
    });
    expect(upd.ok).toBe(true);
    if (upd.ok) {
      const noop = updateCinematicConnection(upd.project, seqAId, connRes.connectionId!, {
        type: 'transition',
      });
      expect(noop.ok).toBe(true);
      if (noop.ok) expect(noop.project).toBe(upd.project);
      const rmConn = removeCinematicConnection(upd.project, seqAId, connRes.connectionId!);
      expect(rmConn.ok).toBe(true);
    }

    // Error paths & density caps
    expect(addCinematicShot(proj, 'missing-seq', { type: 'shot' })).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(addCinematicShot(proj, seqAId, { type: 'bad' as CinematicFrameType })).toMatchObject({ ok: false, reason: 'invalid_type' });
    expect(duplicateCinematicShot(proj, 'missing-seq', 'x')).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(duplicateCinematicShot(proj, seqAId, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
    expect(removeCinematicShot(proj, 'missing-seq', 'x')).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(removeCinematicShot(proj, seqAId, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
    expect(addCinematicConnection(proj, 'missing-seq', { fromFrameId: fromId, toFrameId: toId, type: 'sequence' })).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(addCinematicConnection(proj, seqAId, { fromFrameId: fromId, toFrameId: fromId, type: 'sequence' })).toMatchObject({ ok: false, reason: 'self_loop' });
    expect(addCinematicConnection(proj, seqAId, { fromFrameId: 'ghost', toFrameId: toId, type: 'sequence' })).toMatchObject({ ok: false, reason: 'missing_endpoint' });
    expect(addCinematicConnection(proj, seqAId, { fromFrameId: fromId, toFrameId: toId, type: 'bad' as CinematicConnectionType })).toMatchObject({ ok: false, reason: 'invalid_type' });
    expect(updateCinematicConnection(proj, 'missing-seq', 'x', { type: 'sequence' })).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(updateCinematicConnection(proj, seqAId, 'missing', { type: 'sequence' })).toMatchObject({ ok: false, reason: 'unknown_connection' });
    expect(removeCinematicConnection(proj, 'missing-seq', 'x')).toMatchObject({ ok: false, reason: 'unknown_sequence' });
    expect(removeCinematicConnection(proj, seqAId, 'missing')).toMatchObject({ ok: false, reason: 'unknown_connection' });

    // Protect last remaining shot & enforce soft/hard density caps
    const singleShotProj = {
      ...base,
      storyboards: [{ ...base.storyboards[0], frames: [base.storyboards[0].frames[0]], connections: [] }],
    };
    expect(removeCinematicShot(singleShotProj, singleShotProj.storyboards[0].id, singleShotProj.storyboards[0].frames[0].id)).toMatchObject({
      ok: false,
      reason: 'last_frame',
    });

    const softFrames = Array.from({ length: DENSITY_SOFT_CAP }, (_, i) => ({
      id: `s-${i}`,
      type: 'shot' as const,
      title: `Shot ${i}`,
      summary: 'Beat',
      position: { x: i * 100, y: 0 },
      size: { width: 220, height: 140 },
      content: defaultCinematicShotContent('shot'),
      annotations: [],
    }));
    const softProj = { ...base, storyboards: [{ ...base.storyboards[0], frames: softFrames, connections: [] }] };
    const softAdd = addCinematicShot(softProj, softProj.storyboards[0].id, { type: 'shot' });
    expect(softAdd.ok).toBe(true);
    if (softAdd.ok) expect(softAdd.warning).toBeTruthy();

    const hardFrames = Array.from({ length: DENSITY_HARD_CAP }, (_, i) => ({
      id: `h-${i}`,
      type: 'shot' as const,
      title: `Shot ${i}`,
      summary: 'Beat',
      position: { x: i * 100, y: 0 },
      size: { width: 220, height: 140 },
      content: defaultCinematicShotContent('shot'),
      annotations: [],
    }));
    const hardProj = { ...base, storyboards: [{ ...base.storyboards[0], frames: hardFrames, connections: [] }] };
    expect(addCinematicShot(hardProj, hardProj.storyboards[0].id, { type: 'shot' })).toMatchObject({ ok: false, reason: 'density_over' });
    expect(duplicateCinematicShot(hardProj, hardProj.storyboards[0].id, 'h-0')).toMatchObject({ ok: false, reason: 'density_over' });
  });

  it('supports undoable Reel CRUD: rename, duplicate, and delete with LAST_SEQUENCE_PROTECTED', () => {
    const base = createCinematicProject({ title: 'Reel Alpha', templateId: 'trailer_flow' });
    const seq1Id = base.storyboards[0].id;

    // Last sequence cannot be deleted
    expect(deleteCinematicSequence(base, seq1Id)).toMatchObject({
      ok: false,
      code: 'LAST_SEQUENCE_PROTECTED',
    });
    expect(deleteCinematicSequence(base, 'ghost')).toMatchObject({
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
    });

    // Rename validation & success
    expect(renameCinematicSequence(base, seq1Id, '   ')).toMatchObject({
      ok: false,
      code: 'INVALID_SEQUENCE_TITLE',
    });
    expect(renameCinematicSequence(base, 'ghost', 'Title')).toMatchObject({
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
    });
    const renamed = renameCinematicSequence(base, seq1Id, 'Act 1 Teaser');
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.project.storyboards[0].title).toBe('Act 1 Teaser');

    // Duplicate sequence inserts immediately after source in reel order
    expect(duplicateCinematicSequence(renamed.project, 'ghost')).toMatchObject({
      ok: false,
      code: 'UNKNOWN_SEQUENCE',
    });
    const dup = duplicateCinematicSequence(renamed.project, seq1Id);
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.project.storyboards).toHaveLength(2);
    expect(dup.project.reelSequenceIds).toEqual([seq1Id, dup.sequenceId]);
    expect(dup.project.storyboards[1].title).toBe('Act 1 Teaser (Copy)');

    // Delete duplicated sequence cleanly
    const del = deleteCinematicSequence(dup.project, dup.sequenceId);
    expect(del.ok).toBe(true);
    if (del.ok) {
      expect(del.project.storyboards).toHaveLength(1);
      expect(del.sequenceId).toBe(seq1Id);
    }
  });
});
