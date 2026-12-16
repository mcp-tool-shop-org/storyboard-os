// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import { describe, it, expect } from 'vitest';
import { DENSITY_HARD_CAP, DENSITY_SOFT_CAP } from '@storyboard-os/core';
import {
  SCREENPLAY_FRAME_TYPES,
  addScreenplayConnection,
  addScreenplayFrame,
  createScreenplayProject,
  defaultScreenplayFrameContent,
  duplicateScreenplayFrame,
  generateProjectScreenplayHandoff,
  generateProjectScreenplayMarkdown,
  getScreenplayFrameProgress,
  getScreenplayProjectProgress,
  removeScreenplayConnection,
  removeScreenplayFrame,
  setScreenplayChecklistComplete,
  setScreenplayTestCriterionComplete,
  updateScreenplayBeat,
  updateScreenplayConnection,
  updateScreenplayFramePosition,
  validateScreenplayStoryboard,
  type ScreenplayConnectionType,
  type ScreenplayFrameType,
} from './index';

describe('@storyboard-os/screenplay-domain project & graph CRUD', () => {
  it('creates project, updates position/beat with DM-001 progress reconciliation, and generates live markdown', () => {
    let proj = createScreenplayProject({
      title: 'Harbour Draft',
      description: 'Feature draft',
      templateId: 'three_act_feature',
    });
    const f0 = proj.storyboard.frames[0];

    // Position update + unknown id noop
    expect(updateScreenplayFramePosition(proj, 'ghost', { x: 1, y: 2 })).toBe(proj);
    proj = updateScreenplayFramePosition(proj, f0.id, { x: 150, y: 260 });
    expect(proj.storyboard.frames[0].position).toEqual({ x: 150, y: 260 });

    // Progress + DM-001 checklist reorder reconciliation
    proj = updateScreenplayBeat(proj, f0.id, {
      basics: { title: 'Revised Opening' },
      content: {
        implementationChecklist: ['Alpha', 'Beta', 'Gamma'],
        testCriteria: ['Check 1', 'Check 2'],
      },
      annotations: [{ id: 'a1', type: 'writer_note', text: 'Tighten beat' }],
    });
    proj = setScreenplayChecklistComplete(proj, f0.id, 1, true); // 'Beta'
    proj = setScreenplayTestCriterionComplete(proj, f0.id, 0, true); // 'Check 1'
    expect(getScreenplayProjectProgress(proj).doneChecklist).toBe(1);
    expect(getScreenplayProjectProgress(proj).doneTests).toBe(1);

    // Reorder checklist & testCriteria — done marks follow the text
    proj = updateScreenplayBeat(proj, f0.id, {
      content: {
        implementationChecklist: ['Gamma', 'Alpha', 'Beta'],
        testCriteria: ['Check 2', 'Check 1'],
      },
    });
    expect(getScreenplayFrameProgress(proj, f0.id).checklist['2']).toBe(true);
    expect(getScreenplayFrameProgress(proj, f0.id).testCriteria['1']).toBe(true);

    // Unknown ids are no-ops
    expect(updateScreenplayBeat(proj, 'ghost', { basics: { title: 'X' } })).toBe(proj);
    expect(setScreenplayChecklistComplete(proj, 'ghost', 0, true)).toBe(proj);
    expect(setScreenplayTestCriterionComplete(proj, 'ghost', 0, true)).toBe(proj);

    const handoff = generateProjectScreenplayHandoff(proj);
    expect(handoff.beats).toHaveLength(proj.storyboard.frames.length);
    const md = generateProjectScreenplayMarkdown(proj);
    expect(md).toContain('Project: Harbour Draft');
  });

  it('supports adding all 8 frame types, duplicating, cascading delete, connection CRUD, and density caps', () => {
    let proj = createScreenplayProject({ title: 'CRUD Test', templateId: 'short_film_character_study' });

    for (const type of SCREENPLAY_FRAME_TYPES) {
      const added = addScreenplayFrame(proj, { type });
      expect(added.ok).toBe(true);
      if (!added.ok) continue;
      proj = added.project;
      expect(validateScreenplayStoryboard(proj.storyboard).valid).toBe(true);
    }

    const srcId = proj.storyboard.frames[0].id;
    proj = setScreenplayChecklistComplete(proj, srcId, 0, true);
    const dup = duplicateScreenplayFrame(proj, srcId);
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.project.storyboard.connections).toHaveLength(proj.storyboard.connections.length);
    proj = dup.project;

    const rem = removeScreenplayFrame(proj, srcId);
    expect(rem.ok).toBe(true);
    if (!rem.ok) return;
    expect(rem.project.progress.frames[srcId]).toBeUndefined();
    proj = rem.project;

    // Connections CRUD
    const fA = proj.storyboard.frames[proj.storyboard.frames.length - 2].id;
    const fB = proj.storyboard.frames[proj.storyboard.frames.length - 1].id;
    const conn = addScreenplayConnection(proj, { fromFrameId: fA, toFrameId: fB, type: 'flashback', label: '5 years ago' });
    expect(conn.ok).toBe(true);
    if (!conn.ok) return;

    const upd = updateScreenplayConnection(conn.project, conn.connectionId!, { type: 'callback', label: 'Mirror' });
    expect(upd.ok).toBe(true);
    if (upd.ok) {
      const noop = updateScreenplayConnection(upd.project, conn.connectionId!, { type: 'callback' });
      expect(noop.ok).toBe(true);
      if (noop.ok) expect(noop.project).toBe(upd.project);
      expect(removeScreenplayConnection(upd.project, conn.connectionId!).ok).toBe(true);
    }

    // Error paths
    expect(addScreenplayFrame(proj, { type: 'bad' as ScreenplayFrameType })).toMatchObject({ ok: false, reason: 'invalid_type' });
    expect(duplicateScreenplayFrame(proj, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
    expect(removeScreenplayFrame(proj, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_frame' });
    expect(addScreenplayConnection(proj, { fromFrameId: fA, toFrameId: fA, type: 'sequence' })).toMatchObject({ ok: false, reason: 'self_loop' });
    expect(addScreenplayConnection(proj, { fromFrameId: 'ghost', toFrameId: fB, type: 'sequence' })).toMatchObject({ ok: false, reason: 'missing_endpoint' });
    expect(addScreenplayConnection(proj, { fromFrameId: fA, toFrameId: fB, type: 'bad' as ScreenplayConnectionType })).toMatchObject({ ok: false, reason: 'invalid_type' });
    expect(updateScreenplayConnection(proj, 'ghost', { type: 'sequence' })).toMatchObject({ ok: false, reason: 'unknown_connection' });
    expect(updateScreenplayConnection(conn.project, conn.connectionId!, { type: 'bad' as ScreenplayConnectionType })).toMatchObject({ ok: false, reason: 'invalid_type' });
    expect(removeScreenplayConnection(proj, 'ghost')).toMatchObject({ ok: false, reason: 'unknown_connection' });

    // Last frame protection
    const oneFrame = { ...proj, storyboard: { ...proj.storyboard, frames: [proj.storyboard.frames[0]], connections: [] } };
    expect(removeScreenplayFrame(oneFrame, oneFrame.storyboard.frames[0].id)).toMatchObject({ ok: false, reason: 'last_frame' });

    // Soft & hard density caps
    const makeFrames = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `s-${i}`,
        type: 'scene' as const,
        title: `Scene ${i}`,
        summary: 'Beat',
        position: { x: i * 100, y: 0 },
        size: { width: 240, height: 148 },
        content: defaultScreenplayFrameContent('scene'),
        annotations: [],
      }));
    const soft = { ...proj, storyboard: { ...proj.storyboard, frames: makeFrames(DENSITY_SOFT_CAP), connections: [] } };
    const softAdd = addScreenplayFrame(soft, { type: 'beat' });
    expect(softAdd.ok).toBe(true);
    if (softAdd.ok) expect(softAdd.warning).toBeTruthy();

    const hard = { ...proj, storyboard: { ...proj.storyboard, frames: makeFrames(DENSITY_HARD_CAP), connections: [] } };
    expect(addScreenplayFrame(hard, { type: 'beat' })).toMatchObject({ ok: false, reason: 'density_over' });
    expect(duplicateScreenplayFrame(hard, 's-0')).toMatchObject({ ok: false, reason: 'density_over' });
  });
});
