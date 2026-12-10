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
  listMarketingProjects,
  getMarketingProject,
  saveMarketingProjectAsync,
  deleteMarketingProjectAsync,
  serializeMarketingProjectPack,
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
});
