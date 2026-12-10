// ─── cinematic-storyboard / lib/projectStorage.test.ts ───────────────────────

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createCinematicProject,
  addSequenceToProject,
  reorderReelSequences,
  setCinematicChecklistComplete,
  generateProductionBrief,
} from '@storyboard-os/cinematic-domain';
import { exportProjectPack } from '@storyboard-os/storage';
import {
  hydrateCinematicStore,
  listCinematicProjects,
  getCinematicProject,
  saveCinematicProjectAsync,
  deleteCinematicProjectAsync,
  serializeCinematicProjectPack,
  importCinematicProjectPack,
  resetCinematicStoreCache,
} from './projectStorage';

beforeEach(() => {
  (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();
  resetCinematicStoreCache();
});

afterAll(() => {
  delete (globalThis as Record<string, unknown>).indexedDB;
});

describe('cinematic projectStorage (multi-sequence IndexedDB + Project Packs)', () => {
  it('persists multi-sequence projects and custom reel ordering in cinematic-sb IndexedDB', async () => {
    await hydrateCinematicStore();
    expect(listCinematicProjects()).toEqual([]);

    const base = createCinematicProject({ title: 'Launch Reel', templateId: 'trailer_flow' });
    const { project: withCutscene, sequence: cutscene } = addSequenceToProject(base, {
      templateId: 'cutscene_sequence',
      title: 'Boss Cutscene',
    });
    const reordered = reorderReelSequences(withCutscene, [cutscene.id, base.storyboards[0].id]);

    expect(await saveCinematicProjectAsync(reordered)).toEqual({ ok: true });

    resetCinematicStoreCache();
    await hydrateCinematicStore();
    const reloaded = getCinematicProject(reordered.id);
    expect(reloaded?.storyboards).toHaveLength(2);
    expect(reloaded?.reelSequenceIds).toEqual([cutscene.id, base.storyboards[0].id]);

    expect(await deleteCinematicProjectAsync(reordered.id)).toEqual({ ok: true });
    expect(listCinematicProjects()).toEqual([]);
  });

  it('round-trips a multi-sequence Project Pack losslessly including reel order and shot progress', async () => {
    await hydrateCinematicStore();
    let proj = createCinematicProject({ title: 'Trailer + Cutscene', templateId: 'trailer_flow' });
    const seqId = proj.storyboards[0].id;
    const shotId = proj.storyboards[0].frames[0].id;
    proj = setCinematicChecklistComplete(proj, seqId, shotId, 0, true);
    const { project: multi } = addSequenceToProject(proj, { templateId: 'explainer_video', title: 'Explainer' });

    const json = serializeCinematicProjectPack(multi);
    const imported = await importCinematicProjectPack(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.project.storyboards).toHaveLength(2);
      expect(imported.project.reelSequenceIds).toEqual(multi.reelSequenceIds);
      expect(imported.project.progress.sequences[seqId]?.frames[shotId]?.checklist['0']).toBe(true);
    }
  });

  it('rejects a Cinematic ProductionBrief JSON (formatVersion: 3) with HANDOFF_NOT_PROJECT_PACK', async () => {
    await hydrateCinematicStore();
    const proj = createCinematicProject({ title: 'Brief Reject', templateId: 'trailer_flow' });
    const brief = generateProductionBrief(proj.storyboards[0]);

    const res = await importCinematicProjectPack(JSON.stringify(brief));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
      expect(res.warning.message).toContain('formatVersion: 3');
    }
  });

  it('rejects a Project Pack belonging to the marketing vertical', async () => {
    await hydrateCinematicStore();
    const proj = createCinematicProject({ title: 'Wrong Domain', templateId: 'trailer_flow' });
    const wrongDomain = exportProjectPack(proj, { domain: 'marketing', schemaVersion: 1 });

    const res = await importCinematicProjectPack(JSON.stringify(wrongDomain));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.warning.code).toBe('RECORDS_DROPPED');
      expect(res.warning.message).toContain('marketing');
    }
  });
});
