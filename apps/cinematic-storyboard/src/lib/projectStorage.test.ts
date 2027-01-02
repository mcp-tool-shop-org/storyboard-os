// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── cinematic-storyboard / lib/projectStorage.test.ts ───────────────────────

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createCinematicProject,
  addSequenceToProject,
  reorderReelSequences,
  setCinematicChecklistComplete,
  generateProductionBrief,
  type CinematicStoryboardProject,
} from '@storyboard-os/cinematic-domain';
import {
  createProjectStore,
  exportProjectPack,
  idbWriteEnvelope,
  isValidMultiBoardProject,
  type ExternalChangeEvent,
} from '@storyboard-os/storage';
import {
  CINEMATIC_DB_NAME,
  CURRENT_SCHEMA_VERSION,
  hydrateCinematicStore,
  flushCinematicStore,
  listCinematicProjects,
  getCinematicProject,
  saveCinematicProjectAsync,
  deleteCinematicProjectAsync,
  getLastCinematicReadWarning,
  onCinematicExternalChange,
  downloadRawCinematicStoreBlobAsync,
  serializeCinematicProjectPack,
  downloadCinematicProjectPack,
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

  it('handles rename-on-conflict, empty/broken sequence rejection, flush, and download helpers', async () => {
    await hydrateCinematicStore();
    expect(getLastCinematicReadWarning()).toBeNull();

    const proj = createCinematicProject({ title: 'Winter Reel', templateId: 'trailer_flow' });
    await saveCinematicProjectAsync(proj);
    await flushCinematicStore();

    // Conflict rename preserves original.
    const dup = await importCinematicProjectPack(serializeCinematicProjectPack(proj), {
      generateId: () => 'cine-copy-1',
    });
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.renamed).toBe(true);
      expect(dup.project.id).toBe('cine-copy-1');
    }

    // Empty storyboards rejected.
    const emptyPack = JSON.stringify({
      kind: 'storyboard-project-pack',
      domain: 'cinematic',
      schemaVersion: 1,
      exportedAt: '2026-12-09T00:00:00.000Z',
      project: { ...proj, storyboards: [], reelSequenceIds: [] },
    });
    expect((await importCinematicProjectPack(emptyPack)).ok).toBe(false);

    // Broken sequence edge rejected.
    const broken = createCinematicProject({ title: 'Broken Seq', templateId: 'trailer_flow' });
    broken.storyboards[0].connections = [
      { id: 'bad', fromFrameId: 'ghost', toFrameId: broken.storyboards[0].frames[0].id, type: 'sequence' },
    ];
    expect((await importCinematicProjectPack(serializeCinematicProjectPack(broken))).ok).toBe(false);

    // Invalid project shell rejected; missing progress/reelSequenceIds normalized on import.
    expect(
      (
        await importCinematicProjectPack(
          JSON.stringify({
            kind: 'storyboard-project-pack',
            domain: 'cinematic',
            schemaVersion: 1,
            exportedAt: '2026-12-09T00:00:00.000Z',
            project: { id: 'bad', title: 'Bad' },
          }),
        )
      ).ok,
    ).toBe(false);

    const noReelOrProg = { ...proj } as unknown as Record<string, unknown>;
    delete noReelOrProg.reelSequenceIds;
    delete noReelOrProg.progress;
    const normalized = await importCinematicProjectPack(
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'cinematic',
        schemaVersion: 1,
        exportedAt: '2026-12-09T00:00:00.000Z',
        project: noReelOrProg,
      }),
      { strategy: 'overwrite' },
    );
    expect(normalized.ok).toBe(true);
    if (normalized.ok) {
      expect(normalized.project.reelSequenceIds).toEqual([proj.storyboards[0].id]);
      expect(normalized.project.progress).toEqual({ sequences: {} });
    }
    expect(getCinematicProject('does-not-exist')).toBeUndefined();

    // Download helpers fail closed without DOM and succeed with stubbed DOM.
    expect(downloadCinematicProjectPack(proj)).toBe(false);
    expect(await downloadRawCinematicStoreBlobAsync()).toBe(false);

    const origDoc = (globalThis as Record<string, unknown>).document;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ href: '', download: '', click() {} }),
    };
    URL.createObjectURL = () => 'blob:mock';
    URL.revokeObjectURL = () => {};
    try {
      expect(downloadCinematicProjectPack(proj)).toBe(true);
      expect(await downloadRawCinematicStoreBlobAsync()).toBe(true);
    } finally {
      if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = origDoc;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }

    // Corrupt IndexedDB root refuses import cleanly (and auto-hydrates if cache was reset).
    const idb = (globalThis as Record<string, unknown>).indexedDB as IDBFactory;
    await idbWriteEnvelope(idb, 'cinematic-sb', 'not-an-envelope');
    resetCinematicStoreCache();
    const refused = await importCinematicProjectPack(serializeCinematicProjectPack(proj));
    expect(refused.ok).toBe(false);
    expect(await downloadRawCinematicStoreBlobAsync()).toBe(false);
  });

  it('notifies onCinematicExternalChange subscribers with normalized projects when a sibling tab commits to cinematic-sb', async () => {
    await hydrateCinematicStore();

    const peer = createProjectStore<CinematicStoryboardProject>({
      dbName: CINEMATIC_DB_NAME,
      domain: 'cinematic',
      currentSchemaVersion: CURRENT_SCHEMA_VERSION,
      validate: (value) =>
        isValidMultiBoardProject(value)
          ? { valid: true, errors: [] }
          : { valid: false, errors: [{ code: 'INVALID_CINEMATIC_PROJECT', message: 'invalid' }] },
    });

    const events: ExternalChangeEvent<CinematicStoryboardProject>[] = [];
    let resolveFirst!: (event: ExternalChangeEvent<CinematicStoryboardProject>) => void;
    const firstEvent = new Promise<ExternalChangeEvent<CinematicStoryboardProject>>((resolve) => {
      resolveFirst = resolve;
    });

    const unsubscribe = onCinematicExternalChange((event) => {
      events.push(event);
      if (events.length === 1) resolveFirst(event);
    });

    try {
      await peer.hydrate();
      const remoteProj = createCinematicProject({ title: 'Cross-Tab Reel', templateId: 'trailer_flow' });
      expect(await peer.saveProjectAsync(remoteProj)).toEqual({ ok: true });

      const ev = await firstEvent;
      expect(ev.dbName).toBe(CINEMATIC_DB_NAME);
      expect(ev.ids).toContain(remoteProj.id);
      const synced = ev.projects.find((p) => p.id === remoteProj.id);
      expect(synced?.title).toBe('Cross-Tab Reel');
      expect(synced?.reelSequenceIds).toEqual([remoteProj.storyboards[0].id]);
      expect(getCinematicProject(remoteProj.id)?.title).toBe('Cross-Tab Reel');

      unsubscribe();
      const secondProj = createCinematicProject({ title: 'After Unsub', templateId: 'trailer_flow' });
      expect(await peer.saveProjectAsync(secondProj)).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 30));
      expect(events).toHaveLength(1);
    } finally {
      unsubscribe();
      peer.dispose();
    }
  });
});
