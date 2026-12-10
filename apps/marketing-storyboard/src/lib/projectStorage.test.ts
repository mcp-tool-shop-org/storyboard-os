// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── marketing-storyboard / lib/projectStorage.test.ts ───────────────────────

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createCampaignProject,
  setChecklistItemComplete,
  generateProjectCampaignHandoff,
} from '@storyboard-os/marketing-domain';
import { exportProjectPack } from '@storyboard-os/storage';
import {
  hydrateMarketingStore,
  flushMarketingStore,
  listMarketingProjects,
  getMarketingProject,
  saveMarketingProjectAsync,
  deleteMarketingProjectAsync,
  getLastMarketingReadWarning,
  downloadRawMarketingStoreBlobAsync,
  serializeMarketingProjectPack,
  downloadMarketingProjectPack,
  importMarketingProjectPack,
  resetMarketingStoreCache,
} from './projectStorage';

beforeEach(() => {
  (globalThis as Record<string, unknown>).indexedDB = new IDBFactory();
  resetMarketingStoreCache();
});

afterAll(() => {
  delete (globalThis as Record<string, unknown>).indexedDB;
});

describe('marketing projectStorage (IndexedDB + Project Packs)', () => {
  it('persists, reloads, updates, and deletes marketing campaigns in marketing-sb IndexedDB', async () => {
    await hydrateMarketingStore();
    expect(listMarketingProjects()).toEqual([]);

    const p1 = createCampaignProject({ title: 'Spring Launch', templateId: 'product_launch' });
    const p2 = createCampaignProject({ title: 'Funnel Refresh', templateId: 'campaign_funnel' });

    expect(await saveMarketingProjectAsync(p1)).toEqual({ ok: true });
    expect(await saveMarketingProjectAsync(p2)).toEqual({ ok: true });
    expect(listMarketingProjects()).toHaveLength(2);

    // Reload from same IndexedDB instance.
    resetMarketingStoreCache();
    await hydrateMarketingStore();
    expect(getMarketingProject(p1.id)?.title).toBe('Spring Launch');

    expect(await deleteMarketingProjectAsync(p2.id)).toEqual({ ok: true });
    expect(listMarketingProjects().map((p) => p.id)).toEqual([p1.id]);
  });

  it('round-trips a Marketing Project Pack losslessly including checklist progress', async () => {
    await hydrateMarketingStore();
    let proj = createCampaignProject({ title: 'Content Engine', templateId: 'content_to_conversion' });
    const firstFrameId = proj.storyboard.frames[0].id;
    proj = setChecklistItemComplete(proj, firstFrameId, 0, true);

    const json = serializeMarketingProjectPack(proj);
    const imported = await importMarketingProjectPack(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.renamed).toBe(false);
      expect(imported.project.id).toBe(proj.id);
      expect(imported.project.progress.frames[firstFrameId]?.checklist['0']).toBe(true);
    }
  });

  it('rejects a Marketing ProjectCampaignHandoff JSON (formatVersion: 1) with HANDOFF_NOT_PROJECT_PACK', async () => {
    await hydrateMarketingStore();
    const proj = createCampaignProject({ title: 'Blocked Handoff', templateId: 'product_launch' });
    const handoff = generateProjectCampaignHandoff(proj);

    const res = await importMarketingProjectPack(JSON.stringify(handoff));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
      expect(res.warning.message).toContain('formatVersion: 1');
    }
  });

  it('rejects a Project Pack belonging to the rpg vertical', async () => {
    await hydrateMarketingStore();
    const proj = createCampaignProject({ title: 'Wrong Domain', templateId: 'product_launch' });
    const wrongDomainPack = exportProjectPack(proj, { domain: 'rpg', schemaVersion: 1 });

    const res = await importMarketingProjectPack(JSON.stringify(wrongDomainPack));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.warning.code).toBe('RECORDS_DROPPED');
      expect(res.warning.message).toContain('rpg');
    }
  });

  it('handles rename-on-conflict, structural rejection, flush, and download helpers', async () => {
    await hydrateMarketingStore();
    expect(getLastMarketingReadWarning()).toBeNull();

    const proj = createCampaignProject({ title: 'Autumn Launch', templateId: 'product_launch' });
    await saveMarketingProjectAsync(proj);
    await flushMarketingStore();

    // Conflict rename preserves original and creates copy.
    const dup = await importMarketingProjectPack(serializeMarketingProjectPack(proj), {
      generateId: () => 'mkt-copy-1',
    });
    expect(dup.ok).toBe(true);
    if (dup.ok) {
      expect(dup.renamed).toBe(true);
      expect(dup.project.id).toBe('mkt-copy-1');
    }

    // Broken connection fails validateStoryboard on import.
    const broken = createCampaignProject({ title: 'Broken Edge', templateId: 'product_launch' });
    broken.storyboard.connections = [
      { id: 'bad', fromFrameId: 'missing', toFrameId: broken.storyboard.frames[0].id, type: 'sequence' },
    ];
    const rejected = await importMarketingProjectPack(serializeMarketingProjectPack(broken));
    expect(rejected.ok).toBe(false);

    // Invalid project shape & corrupt store root refusal on import.
    expect(
      (
        await importMarketingProjectPack(
          JSON.stringify({
            kind: 'storyboard-project-pack',
            domain: 'marketing',
            schemaVersion: 1,
            exportedAt: '2026-12-09T00:00:00.000Z',
            project: { id: 'bad', title: 'Bad' },
          }),
        )
      ).ok,
    ).toBe(false);

    // Missing progress field normalized on import.
    const noProg = { ...proj } as unknown as Record<string, unknown>;
    delete noProg.progress;
    const normalized = await importMarketingProjectPack(
      JSON.stringify({
        kind: 'storyboard-project-pack',
        domain: 'marketing',
        schemaVersion: 1,
        exportedAt: '2026-12-09T00:00:00.000Z',
        project: noProg,
      }),
      { strategy: 'overwrite' },
    );
    expect(normalized.ok).toBe(true);
    if (normalized.ok) expect(normalized.project.progress).toEqual({ frames: {} });

    // Download helpers fail closed without DOM and succeed with stubbed DOM.
    expect(downloadMarketingProjectPack(proj)).toBe(false);
    expect(await downloadRawMarketingStoreBlobAsync()).toBe(false);

    const origDoc = (globalThis as Record<string, unknown>).document;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ href: '', download: '', click() {} }),
    };
    URL.createObjectURL = () => 'blob:mock';
    URL.revokeObjectURL = () => {};
    try {
      expect(downloadMarketingProjectPack(proj)).toBe(true);
      expect(await downloadRawMarketingStoreBlobAsync()).toBe(true);
    } finally {
      if (origDoc === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = origDoc;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
