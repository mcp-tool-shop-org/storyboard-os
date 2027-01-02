// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

import 'fake-indexeddb/auto';
import { beforeEach, describe, it, expect } from 'vitest';
import {
  createScreenplayProject,
  generateProjectScreenplayHandoff,
  type ScreenplayStoryboardProject,
} from '@storyboard-os/screenplay-domain';
import {
  createProjectStore,
  isValidSingleBoardProject,
  type ExternalChangeEvent,
} from '@storyboard-os/storage';
import {
  CURRENT_SCHEMA_VERSION,
  SCREENPLAY_DB_NAME,
  deleteScreenplayProjectAsync,
  downloadRawScreenplayStoreBlobAsync,
  downloadScreenplayProjectPack,
  flushScreenplayStore,
  getLastScreenplayReadWarning,
  getScreenplayProject,
  hydrateScreenplayStore,
  importScreenplayProjectPack,
  listScreenplayProjects,
  onScreenplayExternalChange,
  resetScreenplayStoreCache,
  saveScreenplayProjectAsync,
  serializeScreenplayProjectPack,
} from './projectStorage';

async function clearDb() {
  await new Promise<void>(resolve => {
    const req = indexedDB.deleteDatabase(SCREENPLAY_DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
  resetScreenplayStoreCache();
}

describe('screenplay projectStorage (screenplay-sb IndexedDB + C4 Project Packs)', () => {
  beforeEach(async () => {
    await clearDb();
  });

  it('persists, lists, retrieves, deletes, and round-trips Project Packs cleanly', async () => {
    await hydrateScreenplayStore();
    expect(listScreenplayProjects()).toEqual([]);

    const proj = createScreenplayProject({
      title: 'Midnight Ferry',
      templateId: 'three_act_feature',
    });
    const saved = await saveScreenplayProjectAsync(proj);
    expect(saved.ok).toBe(true);
    expect(getScreenplayProject(proj.id)?.title).toBe('Midnight Ferry');
    expect(listScreenplayProjects()).toHaveLength(1);
    await flushScreenplayStore();

    // Re-hydrate from IndexedDB cold
    resetScreenplayStoreCache();
    await hydrateScreenplayStore();
    expect(getScreenplayProject(proj.id)?.title).toBe('Midnight Ferry');
    expect(getLastScreenplayReadWarning()).toBeNull();

    // Project Pack round-trip + rename-on-conflict
    const packJson = serializeScreenplayProjectPack(proj);
    const imported = await importScreenplayProjectPack(packJson);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.renamed).toBe(true);
      expect(imported.project.title).toContain('(Imported)');
    }

    // Overwrite strategy keeps original ID
    const overwritten = await importScreenplayProjectPack(packJson, { strategy: 'overwrite' });
    expect(overwritten.ok).toBe(true);
    if (overwritten.ok) expect(overwritten.renamed).toBe(false);

    // Delete works cleanly
    const del = await deleteScreenplayProjectAsync(proj.id);
    expect(del.ok).toBe(true);
    expect(getScreenplayProject(proj.id)).toBeUndefined();

    // Headless Node download helpers return false safely (no window/document)
    expect(downloadScreenplayProjectPack(proj)).toBe(false);
    expect(await downloadRawScreenplayStoreBlobAsync()).toBe(false);
  });

  it('rejects ScreenplayHandoff JSON at Project Pack import with HANDOFF_NOT_PROJECT_PACK (C4)', async () => {
    const proj = createScreenplayProject({ title: 'C4 Guard', templateId: 'tv_pilot_cold_open' });
    const handoff = generateProjectScreenplayHandoff(proj);
    const res = await importScreenplayProjectPack(JSON.stringify(handoff));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
    }

    // Rejects invalid project payload cleanly
    const badPack = await importScreenplayProjectPack(
      JSON.stringify({ kind: 'storyboard-project-pack', domain: 'screenplay', schemaVersion: 1, exportedAt: '2026-01-01', project: { bad: true } }),
    );
    expect(badPack.ok).toBe(false);

    // Rejects structurally invalid storyboard inside a pack (empty frames array)
    const emptyBoardPack = await importScreenplayProjectPack(
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'screenplay',
        schemaVersion: 1,
        exportedAt: '2026-01-01',
        project: { ...proj, storyboard: { ...proj.storyboard, frames: [] } },
      }),
    );
    expect(emptyBoardPack.ok).toBe(false);

    // Normalizes missing progress on import + handles newer schema soft-sanitize + custom generateId collision
    await saveScreenplayProjectAsync(proj);
    const noProgPack = JSON.stringify({
      kind: 'storyboard-project-pack',
      domain: 'screenplay',
      schemaVersion: 99,
      exportedAt: '2026-01-01',
      project: { ...proj, progress: null },
    });
    let calls = 0;
    const importedNewer = await importScreenplayProjectPack(noProgPack, {
      generateId: () => (++calls === 1 ? proj.id : 'fresh-id-2'),
    });
    expect(importedNewer.ok).toBe(true);
    if (importedNewer.ok) {
      expect(importedNewer.project.id).toBe('fresh-id-2');
      expect(importedNewer.project.progress).toEqual({ frames: {} });
    }
  });

  it('notifies onScreenplayExternalChange subscribers when a sibling tab commits to screenplay-sb', async () => {
    await hydrateScreenplayStore();

    const peer = createProjectStore<ScreenplayStoryboardProject>({
      dbName: SCREENPLAY_DB_NAME,
      domain: 'screenplay',
      currentSchemaVersion: CURRENT_SCHEMA_VERSION,
      validate: (value) =>
        isValidSingleBoardProject(value)
          ? { valid: true, errors: [] }
          : { valid: false, errors: [{ code: 'INVALID_SCREENPLAY_PROJECT', message: 'invalid' }] },
    });

    const events: ExternalChangeEvent<ScreenplayStoryboardProject>[] = [];
    let resolveFirst!: (event: ExternalChangeEvent<ScreenplayStoryboardProject>) => void;
    const firstEvent = new Promise<ExternalChangeEvent<ScreenplayStoryboardProject>>((resolve) => {
      resolveFirst = resolve;
    });

    const unsubscribe = onScreenplayExternalChange((event) => {
      events.push(event);
      if (events.length === 1) resolveFirst(event);
    });

    try {
      await peer.hydrate();
      const remoteProj = createScreenplayProject({ title: 'Cross-Tab Script', templateId: 'three_act_feature' });
      expect(await peer.saveProjectAsync(remoteProj)).toEqual({ ok: true });

      const ev = await firstEvent;
      expect(ev.dbName).toBe(SCREENPLAY_DB_NAME);
      expect(ev.ids).toContain(remoteProj.id);
      expect(ev.projects.some((p) => p.id === remoteProj.id && p.title === 'Cross-Tab Script')).toBe(true);
      expect(getScreenplayProject(remoteProj.id)?.title).toBe('Cross-Tab Script');

      unsubscribe();
      const secondProj = createScreenplayProject({ title: 'After Unsub', templateId: 'three_act_feature' });
      expect(await peer.saveProjectAsync(secondProj)).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 30));
      expect(events).toHaveLength(1);
    } finally {
      unsubscribe();
      peer.dispose();
    }
  });
});
