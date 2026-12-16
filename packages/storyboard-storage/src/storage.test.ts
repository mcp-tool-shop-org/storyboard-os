// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — storage.test.ts ─────────────────────────────────
//
// End-to-end tests for IndexedDB persistence, serialized write queue,
// zero-data-loss localStorage migration, schema versioning, quarantine, and
// C4-guarded Project Pack import/export.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createProjectStore,
  exportProjectPack,
  parseProjectPack,
  projectPackFilename,
  isHandoffDocument,
  isValidSingleBoardProject,
  isValidMultiBoardProject,
  isQuotaError,
  safeErrorMessage,
  softSanitizeSingleBoardProject,
  softSanitizeMultiBoardProject,
  idbWriteEnvelope,
  idbReadEnvelope,
  idbReadMeta,
  idbDeleteDatabase,
  type StoredProjectBase,
  type ProjectStoreOptions,
} from './index';

interface TestFrame {
  id: string;
  type: string;
  title: string;
  summary: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  content: Record<string, unknown>;
  annotations: unknown[];
}

interface TestProject extends StoredProjectBase {
  storyboard: {
    id: string;
    title: string;
    frames: TestFrame[];
    connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string }>;
  };
  progress: { frames: Record<string, { checklist: Record<string, boolean>; testCriteria: Record<string, boolean> }> };
}

function makeFakeStorage(): { storage: Storage; map: Map<string, string> } {
  const map = new Map<string, string>();
  const storage: Storage = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
  return { storage, map };
}

function makeProject(id: string, overrides: Partial<TestProject> = {}): TestProject {
  return {
    id,
    title: `Project ${id}`,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    storyboard: {
      id: `sb-${id}`,
      title: `Board ${id}`,
      frames: [
        {
          id: `${id}-f1`,
          type: 'scene',
          title: 'Opening',
          summary: 'Intro beat',
          position: { x: 100, y: 120 },
          size: { width: 220, height: 120 },
          content: { designerNotes: 'Ready' },
          annotations: [],
        },
      ],
      connections: [],
    },
    progress: { frames: { [`${id}-f1`]: { checklist: { '0': true }, testCriteria: {} } } },
    ...overrides,
  };
}

function makeStoreOptions(
  overrides: Partial<ProjectStoreOptions<TestProject>> = {},
): ProjectStoreOptions<TestProject> {
  return {
    dbName: 'test-sb',
    domain: 'rpg',
    legacyLocalStorageKey: 'rpg-sb:projects',
    currentSchemaVersion: 1,
    migrations: {
      0: (projects) =>
        projects.map((entry) => {
          if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return entry;
          const rec = entry as Record<string, unknown>;
          const prog = rec.progress as Record<string, unknown> | undefined;
          if (!prog || typeof prog !== 'object' || typeof prog.frames !== 'object' || prog.frames === null) {
            return { ...rec, progress: { frames: {} } };
          }
          return rec;
        }),
    },
    validate: (value) =>
      isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid project shape' }] },
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<TestProject>(raw),
    indexedDB: new IDBFactory(),
    storage: makeFakeStorage().storage,
    ...overrides,
  };
}

// ─── IndexedDB CRUD & Persistence ─────────────────────────────────────────────

describe('createProjectStore — IndexedDB CRUD', () => {
  it('saves, reads, updates, deletes, and persists across fresh store instances', async () => {
    const idb = new IDBFactory();
    const { storage } = makeFakeStorage();
    const storeA = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));

    await storeA.hydrate();
    expect(storeA.listProjects()).toEqual([]);

    const p1 = makeProject('p1', { updatedAt: '2026-12-01T00:00:00.000Z' });
    const p2 = makeProject('p2', { updatedAt: '2026-12-02T00:00:00.000Z' });
    expect(await storeA.saveProjectAsync(p1)).toEqual({ ok: true });
    expect(await storeA.saveProjectAsync(p2)).toEqual({ ok: true });
    expect(storeA.listProjects().map((p) => p.id)).toEqual(['p2', 'p1']);

    // Fresh store instance reading the same IndexedDB database.
    const storeB = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const loaded = await storeB.hydrate();
    expect(loaded.map((p) => p.id)).toEqual(['p2', 'p1']);
    expect(storeB.getProject('p1')?.progress.frames['p1-f1']?.checklist['0']).toBe(true);

    // Update & delete
    expect(await storeB.saveProjectAsync(makeProject('p1', { title: 'Renamed' }))).toEqual({ ok: true });
    expect(await storeB.deleteProjectAsync('p2')).toEqual({ ok: true });

    const storeC = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const afterDelete = await storeC.hydrate();
    expect(afterDelete.map((p) => ({ id: p.id, title: p.title }))).toEqual([
      { id: 'p1', title: 'Renamed' },
    ]);
  });

  it('keeps synchronous cache coherent and serializes rapid async writes in FIFO order', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    const promises = [];
    for (let i = 1; i <= 10; i++) {
      const p = makeProject('rapid', {
        title: `Revision ${i}`,
        updatedAt: `2026-12-09T00:00:${String(i).padStart(2, '0')}.000Z`,
      });
      promises.push(store.saveProjectAsync(p));
      // Synchronous read immediately reflects latest edit (zero stale closure).
      expect(store.getProject('rapid')?.title).toBe(`Revision ${i}`);
    }

    const results = await Promise.all(promises);
    expect(results.every((r) => r.ok)).toBe(true);
    await store.flush();

    const reader = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await reader.hydrate();
    expect(reader.getProject('rapid')?.title).toBe('Revision 10');
  });

  it('maps QuotaExceededError from IndexedDB to QUOTA_EXCEEDED WriteResult', async () => {
    const quotaError = Object.assign(new Error('Disk quota exceeded'), { name: 'QuotaExceededError' });
    const throwingIdb = {
      open: () => {
        throw quotaError;
      },
    } as unknown as IDBFactory;

    const store = createProjectStore(makeStoreOptions({ indexedDB: throwingIdb }));
    await store.hydrate();
    const res = await store.saveProjectAsync(makeProject('over-quota'));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('QUOTA_EXCEEDED');
    }
  });
});

// ─── Zero-data-loss localStorage → IndexedDB migration ────────────────────────

describe('createProjectStore — localStorage to IndexedDB migration', () => {
  it('migrates legacy v0 bare array once, quarantines corrupt sibling, and leaves legacy key intact', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const { storage, map } = makeFakeStorage();

    const legacyGood = makeProject('legacy-1') as unknown as Record<string, unknown>;
    delete legacyGood.progress;
    const rawLegacy = JSON.stringify([legacyGood, { corrupt: true }]);
    map.set('rpg-sb:projects', rawLegacy);

    const store = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const loaded = await store.hydrate();

    expect(loaded.map((p) => p.id)).toEqual(['legacy-1']);
    expect(loaded[0].progress).toEqual({ frames: {} });
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    expect(store.getLastReadWarning()?.dropped).toBe(1);

    // Rollback safety: original localStorage entry is untouched; marker key set.
    expect(map.get('rpg-sb:projects')).toBe(rawLegacy);
    expect(map.has('rpg-sb:projects:migrated')).toBe(true);

    // IndexedDB now holds the envelope + migration metadata.
    const meta = await idbReadMeta(idb, 'test-sb');
    expect(meta?.migratedFromLocalStorage).toBe(true);
    const env = (await idbReadEnvelope(idb, 'test-sb')) as { schemaVersion: number; projects: unknown[] };
    expect(env.schemaVersion).toBe(1);
    expect(env.projects).toHaveLength(2); // migrated record + quarantined raw corrupt record

    // Subsequent hydration reads from IndexedDB, NOT localStorage (even if localStorage changes).
    map.set('rpg-sb:projects', JSON.stringify([makeProject('ignored-legacy')]));
    const store2 = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const loaded2 = await store2.hydrate();
    expect(loaded2.map((p) => p.id)).toEqual(['legacy-1']);
    spy.mockRestore();
  });

  it('preserves NEWER_SCHEMA during migration without downgrading schemaVersion', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const { storage, map } = makeFakeStorage();
    map.set('rpg-sb:projects', JSON.stringify({ schemaVersion: 99, projects: [makeProject('future')] }));

    const store = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const loaded = await store.hydrate();
    expect(loaded.map((p) => p.id)).toEqual(['future']);
    expect(store.getLastReadWarning()?.code).toBe('NEWER_SCHEMA');

    const env = (await idbReadEnvelope(idb, 'test-sb')) as { schemaVersion: number };
    expect(env.schemaVersion).toBe(99);
    spy.mockRestore();
  });

  it('refuses writes with STORE_CORRUPT when legacy root is unreadable JSON', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const { storage, map } = makeFakeStorage();
    map.set('rpg-sb:projects', '{not valid json');

    const store = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    const loaded = await store.hydrate();
    expect(loaded).toEqual([]);
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
    expect(await store.getRawStoreBlobAsync()).toBe('{not valid json');

    const write = await store.saveProjectAsync(makeProject('blocked'));
    expect(write.ok).toBe(false);
    if (!write.ok) expect(write.code).toBe('STORE_CORRUPT');
    expect(map.get('rpg-sb:projects')).toBe('{not valid json');
    spy.mockRestore();
  });

  it('refuses writes when IndexedDB envelope itself is corrupt', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    await idbWriteEnvelope(idb, 'test-sb', { broken: 'envelope' });

    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');

    const res = await store.saveProjectAsync(makeProject('blocked'));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('STORE_CORRUPT');
    spy.mockRestore();
  });
});

// ─── Project Pack (.storyboard.json) & C4 Authority Boundary ──────────────────

describe('Project Pack export/import & C4 Handoff boundary', () => {
  it('round-trips a Project Pack losslessly including progress state', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    const original = makeProject('quest-alpha', { title: 'The Tollhouse Ledger' });
    const json = store.serializeProjectPack(original);
    const parsedJson = JSON.parse(json) as Record<string, unknown>;
    expect(parsedJson.kind).toBe('storyboard-project-pack');
    expect(parsedJson.domain).toBe('rpg');
    expect(parsedJson.schemaVersion).toBe(1);
    expect('formatVersion' in parsedJson).toBe(false);

    const imported = await store.importProjectPack(json);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.renamed).toBe(false);
      expect(imported.project).toEqual(original);
      expect(store.getProject('quest-alpha')?.progress).toEqual(original.progress);
    }
  });

  it('renames on ID conflict by default without clobbering the existing project', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    const original = makeProject('dup-id', { title: 'Original Quest' });
    await store.saveProjectAsync(original);

    const packJson = store.serializeProjectPack(original);
    const imported = await store.importProjectPack(packJson, {
      generateId: () => 'imported-copy-1',
    });

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.renamed).toBe(true);
      expect(imported.project.id).toBe('imported-copy-1');
      expect(imported.project.title).toBe('Original Quest (Imported)');
      // Progress & frame IDs survive intact.
      expect(imported.project.progress).toEqual(original.progress);
    }
    expect(store.listProjects()).toHaveLength(2);
    expect(store.getProject('dup-id')?.title).toBe('Original Quest');
  });

  it('rejects RPG/Marketing handoff JSON (formatVersion: 1) with HANDOFF_NOT_PROJECT_PACK', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    const rpgHandoff = JSON.stringify({
      formatVersion: 1,
      $schema: 'https://unpkg.com/@storyboard-os/rpg-domain/schema/project-handoff.json',
      project: { id: 'p1', title: 'Quest' },
      beats: [],
    });

    const result = await store.importProjectPack(rpgHandoff);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
      expect(result.warning.message).toContain('formatVersion: 1');
      expect(result.warning.message).toContain('Project Pack');
    }
    expect(store.listProjects()).toEqual([]);
  });

  it('rejects C3 Contrastive Patch Proposals with PATCH_PROPOSAL_REQUIRES_REVIEW', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    const patchProposal = JSON.stringify({
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      domain: 'rpg',
      projectId: 'p1',
      basePackDigest: '0123456789abcdef',
      variants: [],
    });

    const result = await store.importProjectPack(patchProposal);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('PATCH_PROPOSAL_REQUIRES_REVIEW');
      expect(result.warning.message).toContain('Review Patch');
    }
    expect(store.listProjects()).toEqual([]);
  });

  it('rejects Cinematic ProductionBrief JSON (formatVersion: 3) with HANDOFF_NOT_PROJECT_PACK', () => {
    const cinematicBrief = JSON.stringify({
      formatVersion: 3,
      sequenceId: 'demo-launch-trailer',
      shots: [],
    });

    const result = parseProjectPack<TestProject>(cinematicBrief, {
      domain: 'cinematic',
      currentSchemaVersion: 1,
      validate: () => ({ valid: true, errors: [] }),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
      expect(result.warning.message).toContain('formatVersion: 3');
    }
  });

  it('rejects Project Packs belonging to another vertical domain', () => {
    const marketingPack = exportProjectPack(makeProject('camp-1'), {
      domain: 'marketing',
      schemaVersion: 1,
    });
    const result = parseProjectPack<TestProject>(JSON.stringify(marketingPack), {
      domain: 'rpg',
      currentSchemaVersion: 1,
      validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.code).toBe('RECORDS_DROPPED');
      expect(result.warning.message).toContain('marketing');
    }
  });

  it('generates clean .storyboard.json filenames and detects handoff schemas', () => {
    expect(projectPackFilename('The Tollhouse Ledger!!')).toBe('the-tollhouse-ledger.storyboard.json');
    expect(projectPackFilename('   ')).toBe('storyboard-project.storyboard.json');
    expect(isHandoffDocument({ $schema: 'https://example.com/quest-handoff.json' }).isHandoff).toBe(true);
    expect(isHandoffDocument({ kind: 'storyboard-project-pack', schemaVersion: 1 }).isHandoff).toBe(false);
  });
});

// ─── Multi-board project validation (Cinematic Phase 3C foundation) ───────────

describe('multi-board structural validation and soft-sanitize', () => {
  it('validates multi-board projects and soft-sanitizes crash-shaped frames/connections', () => {
    const multi = {
      id: 'cine-1',
      title: 'Launch Reel Project',
      createdAt: '2026-12-09T00:00:00.000Z',
      updatedAt: '2026-12-09T00:00:00.000Z',
      reelSequenceIds: ['seq-1'],
      storyboards: [
        {
          id: 'seq-1',
          title: 'Teaser',
          frames: [
            {
              id: 'shot-1',
              type: 'shot',
              title: 'Hero Wide',
              summary: 'Opening',
              position: { x: 0, y: 0 },
              size: { width: 220, height: 120 },
              content: { visualDescription: 'Wide view' },
              annotations: [],
            },
          ],
          connections: [],
        },
      ],
    };
    expect(isValidMultiBoardProject(multi)).toBe(true);

    const dirty = {
      ...multi,
      storyboards: [
        {
          ...multi.storyboards[0],
          frames: [...multi.storyboards[0].frames, { id: 'bad', position: { x: NaN, y: 0 } }],
          connections: [null, { id: 'c1', fromFrameId: 'shot-1', toFrameId: 'shot-1', type: 'match_cut' }],
        },
      ],
    };
    expect(isValidMultiBoardProject(dirty)).toBe(false);
    const sanitized = softSanitizeMultiBoardProject(dirty);
    expect(sanitized).not.toBeNull();
    expect(sanitized!.strippedFrameIds).toEqual(['bad']);
    expect(sanitized!.strippedConnectionIds).toEqual(['<no id>']);
  });
});

// ─── Phase 4 — localStorage fallback, edge branches, and IDB error paths ─────

describe('createProjectStore — localStorage fallback mode (indexedDB === null)', () => {
  it('handles full CRUD, corrupt roots, quota errors, migration, NEWER_SCHEMA, and missing storage', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { storage, map } = makeFakeStorage();
    const store = createProjectStore(makeStoreOptions({ indexedDB: null, storage }));

    // Empty read & hydrate
    expect(await store.hydrate()).toEqual([]);
    expect(store.isHydrated()).toBe(true);
    expect(store.getRawStoreBlob()).toBeNull();

    // Sync save + delete + raw blob
    const p1 = makeProject('ls-1');
    const p2 = makeProject('ls-2');
    expect(store.saveProject(p1)).toEqual({ ok: true });
    expect(await store.saveProjectAsync(p2)).toEqual({ ok: true });
    expect(store.listProjects()).toHaveLength(2);
    expect(store.getRawStoreBlob()).toContain('ls-1');
    expect(await store.getRawStoreBlobAsync()).toContain('ls-2');
    expect(store.deleteProject('ls-1')).toEqual({ ok: true });
    expect(await store.deleteProjectAsync('ls-2')).toEqual({ ok: true });
    expect(store.listProjects()).toEqual([]);

    // Legacy v0 bare array migration + corrupt sibling quarantine
    const legacyNoProg = makeProject('ls-mig') as unknown as Record<string, unknown>;
    delete legacyNoProg.progress;
    map.set('rpg-sb:projects', JSON.stringify([legacyNoProg, { junk: true }]));
    expect(store.listProjects().map((p) => p.id)).toEqual(['ls-mig']);
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');

    // NEWER_SCHEMA read + soft-sanitize without downgrading
    map.set(
      'rpg-sb:projects',
      JSON.stringify({
        schemaVersion: 99,
        projects: [
          {
            ...makeProject('ls-future'),
            storyboard: {
              id: 'sb-fut',
              title: 'Fut',
              frames: [
                {
                  id: 'ok',
                  type: 'scene',
                  title: 'Ok',
                  position: { x: 0, y: 0 },
                  size: { width: 100, height: 100 },
                  content: null,
                },
                { id: 'drop-me', title: 'broken' },
              ],
              connections: [null],
            },
          },
        ],
      }),
    );
    const futureList = store.listProjects();
    expect(futureList).toHaveLength(1);
    expect(store.getLastReadWarning()?.code).toBe('NEWER_SCHEMA');
    expect(store.getLastReadWarning()?.strippedFrameIds).toEqual(['ls-future/drop-me']);
    expect(store.getLastReadWarning()?.strippedConnectionIds).toEqual(['ls-future/<no id>']);

    // Corrupt JSON root refuses save + delete
    map.set('rpg-sb:projects', '{not-json');
    expect(store.listProjects()).toEqual([]);
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
    expect(store.saveProject(p1)).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(store.deleteProject('ls-1')).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });

    // Unreadable non-envelope root
    map.set('rpg-sb:projects', JSON.stringify({ nope: true }));
    expect(store.listProjects()).toEqual([]);
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');

    // QuotaExceededError & generic WRITE_FAILED on localStorage.setItem
    map.clear();
    const quotaStorage: Storage = {
      ...storage,
      setItem: () => {
        throw Object.assign(new Error('full'), { name: 'NS_ERROR_DOM_QUOTA_REACHED' });
      },
    };
    const qStore = createProjectStore(makeStoreOptions({ indexedDB: null, storage: quotaStorage }));
    expect(qStore.saveProject(p1)).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });

    const brokenStorage: Storage = {
      ...storage,
      setItem: () => {
        throw new Error('private mode');
      },
    };
    const bStore = createProjectStore(makeStoreOptions({ indexedDB: null, storage: brokenStorage }));
    expect(bStore.saveProject(p1)).toMatchObject({ ok: false, code: 'WRITE_FAILED' });

    // No storage available at all
    const noStore = createProjectStore(makeStoreOptions({ indexedDB: null, storage: null }));
    expect(noStore.listProjects()).toEqual([]);
    expect(noStore.saveProject(p1)).toMatchObject({ ok: false, code: 'WRITE_FAILED' });
    expect(noStore.deleteProject('x')).toMatchObject({ ok: false, code: 'WRITE_FAILED' });

    spy.mockRestore();
  });

  it('exercises parseProjectPack edge cases, overwrite strategy, error helpers, and idbDeleteDatabase', async () => {
    const idb = new IDBFactory();
    const store = createProjectStore(makeStoreOptions({ indexedDB: idb }));
    await store.hydrate();

    // Empty / invalid JSON / non-pack / missing domain / bad schemaVersion / missing project / nested handoff
    expect((await store.importProjectPack('')).ok).toBe(false);
    expect((await store.importProjectPack('{bad')).ok).toBe(false);
    expect((await store.importProjectPack(JSON.stringify({ kind: 'other' }))).ok).toBe(false);
    expect(
      (await store.importProjectPack(JSON.stringify({ kind: 'storyboard-project-pack' }))).ok,
    ).toBe(false);
    expect(
      (
        await store.importProjectPack(
          JSON.stringify({ kind: 'storyboard-project-pack', domain: 'rpg', schemaVersion: -1 }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await store.importProjectPack(
          JSON.stringify({ kind: 'storyboard-project-pack', domain: 'rpg', schemaVersion: 1 }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await store.importProjectPack(
          JSON.stringify({
            kind: 'storyboard-project-pack',
            domain: 'rpg',
            schemaVersion: 1,
            project: { formatVersion: 1 },
          }),
        )
      ).ok,
    ).toBe(false);

    // NEWER_SCHEMA pack with & without softSanitizeNewer
    const newerPack = JSON.stringify({
      kind: 'storyboard-project-pack',
      domain: 'rpg',
      schemaVersion: 5,
      exportedAt: '2026-12-09T00:00:00.000Z',
      project: makeProject('from-v5'),
    });
    const importedNewer = await store.importProjectPack(newerPack);
    expect(importedNewer.ok).toBe(true);
    if (importedNewer.ok) expect(importedNewer.warning?.code).toBe('NEWER_SCHEMA');

    const rejectedNewer = parseProjectPack<TestProject>(newerPack, {
      domain: 'rpg',
      currentSchemaVersion: 1,
      validate: () => ({ valid: true, errors: [] }),
    });
    expect(rejectedNewer.ok).toBe(false);

    // v0 pack migration + overwrite conflict strategy
    const v0Proj = makeProject('overwrite-me') as unknown as Record<string, unknown>;
    delete v0Proj.progress;
    const v0Pack = JSON.stringify({
      kind: 'storyboard-project-pack',
      domain: 'rpg',
      schemaVersion: 0,
      exportedAt: '2026-12-09T00:00:00.000Z',
      project: v0Proj,
    });
    await store.saveProjectAsync(makeProject('overwrite-me', { title: 'Old' }));
    const overwritten = await store.importProjectPack(v0Pack, { strategy: 'overwrite' });
    expect(overwritten.ok).toBe(true);
    if (overwritten.ok) {
      expect(overwritten.renamed).toBe(false);
      expect(overwritten.project.progress).toEqual({ frames: {} });
    }

    // Throwing migrate & validate inside parseProjectPack never throw out
    expect(
      parseProjectPack(
        JSON.stringify({
          kind: 'storyboard-project-pack',
          domain: 'rpg',
          schemaVersion: 1,
          project: makeProject('boom'),
        }),
        {
          domain: 'rpg',
          currentSchemaVersion: 1,
          migrate: () => {
            throw new Error('migrate boom');
          },
          validate: () => ({ valid: true, errors: [] }),
        },
      ).ok,
    ).toBe(false);
    expect(
      parseProjectPack(
        JSON.stringify({
          kind: 'storyboard-project-pack',
          domain: 'rpg',
          schemaVersion: 1,
          project: makeProject('boom'),
        }),
        {
          domain: 'rpg',
          currentSchemaVersion: 1,
          validate: () => {
            throw new Error('validate boom');
          },
        },
      ).ok,
    ).toBe(false);

    // Helper coverage: isQuotaError, safeErrorMessage, resetCache, idbDeleteDatabase
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError(null)).toBe(false);
    expect(safeErrorMessage('raw string')).toBe('raw string');
    expect(safeErrorMessage({ message: 'obj msg' })).toBe('obj msg');
    expect(safeErrorMessage(42)).toBe('Unknown storage error');

    store.resetCache();
    expect(store.isHydrated()).toBe(false);
    await idbDeleteDatabase(idb, 'test-sb');
    expect(await idbReadEnvelope(idb, 'test-sb')).toBeUndefined();
  });

  it('covers pre-hydration sync reads, single-record migrate, NEWER_SCHEMA without softSanitize, IDB error/abort paths, and corrupt import refusal', async () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const { storage, map } = makeFakeStorage();

    // Pre-hydration peek into legacy localStorage + sync save before hydrate
    const pre = makeProject('pre-1');
    map.set('rpg-sb:projects', JSON.stringify({ schemaVersion: 1, projects: [pre] }));
    const storePeek = createProjectStore(makeStoreOptions({ indexedDB: idb, storage }));
    expect(storePeek.listProjects().map((p) => p.id)).toEqual(['pre-1']);

    // Pre-hydration empty store without legacyLocalStorageKey
    const storeNoLegacy = createProjectStore(
      makeStoreOptions({
        dbName: 'no-legacy-sb',
        legacyLocalStorageKey: undefined,
        indexedDB: new IDBFactory(),
        storage: null,
      }),
    );
    expect(storeNoLegacy.listProjects()).toEqual([]);
    expect(storeNoLegacy.getRawStoreBlob()).toBeNull();
    expect(storeNoLegacy.saveProject(pre)).toEqual({ ok: true });
    await storeNoLegacy.flush();
    expect(storeNoLegacy.getRawStoreBlob()).toContain('pre-1');
    expect(await storeNoLegacy.getRawStoreBlobAsync()).toContain('pre-1');

    // Single-record `migrate` callback (including throwing entry) + NEWER_SCHEMA without softSanitizeNewer
    const idbMig = new IDBFactory();
    await idbWriteEnvelope(idbMig, 'mig-sb', { schemaVersion: 0, projects: [makeProject('m1'), 'bad'] });
    const migStore = createProjectStore(
      makeStoreOptions({
        dbName: 'mig-sb',
        indexedDB: idbMig,
        storage: null,
        migrations: undefined,
        migrate: (raw) => {
          if (typeof raw === 'string') throw new Error('skip bad');
          return raw;
        },
        softSanitizeNewer: undefined,
      }),
    );
    expect((await migStore.hydrate()).map((p) => p.id)).toEqual(['m1']);
    expect(migStore.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');

    // NEWER_SCHEMA without softSanitizeNewer falls back to validate()
    await idbWriteEnvelope(idbMig, 'mig-sb', { schemaVersion: 7, projects: [makeProject('v7'), { bad: true }] });
    migStore.resetCache();
    expect((await migStore.hydrate()).map((p) => p.id)).toEqual(['v7']);
    expect(migStore.getLastReadWarning()?.code).toBe('NEWER_SCHEMA');

    // Corrupt IndexedDB root refuses deleteProjectAsync AND importProjectPack
    await idbWriteEnvelope(idbMig, 'mig-sb', 'not-an-envelope');
    migStore.resetCache();
    await migStore.hydrate();
    expect(migStore.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
    expect(migStore.deleteProject('x')).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(await migStore.deleteProjectAsync('x')).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    const refusedImport = await migStore.importProjectPack(migStore.serializeProjectPack(makeProject('imp')));
    expect(refusedImport.ok).toBe(false);

    // IndexedDB write failure (non-quota error) & blocked/error request callbacks
    const failingWriteIdb = {
      open: () => {
        const req: Record<string, unknown> = {};
        queueMicrotask(() => {
          req.error = new Error('open failed');
          (req.onerror as (() => void) | undefined)?.();
        });
        return req;
      },
      deleteDatabase: () => {
        const req: Record<string, unknown> = {};
        queueMicrotask(() => {
          (req.onblocked as (() => void) | undefined)?.();
        });
        return req;
      },
    } as unknown as IDBFactory;

    const failStore = createProjectStore(
      makeStoreOptions({ dbName: 'fail-sb', indexedDB: failingWriteIdb, storage: null }),
    );
    await failStore.hydrate();
    expect(await failStore.saveProjectAsync(makeProject('f'))).toMatchObject({
      ok: false,
      code: 'WRITE_FAILED',
    });
    await expect(idbDeleteDatabase(failingWriteIdb, 'fail-sb')).rejects.toThrow('blocked');

    // Blocked open handler
    const blockedIdb = {
      open: () => {
        const req: Record<string, unknown> = {};
        queueMicrotask(() => {
          (req.onblocked as (() => void) | undefined)?.();
        });
        return req;
      },
    } as unknown as IDBFactory;
    const blockedStore = createProjectStore(
      makeStoreOptions({ dbName: 'blk-sb', indexedDB: blockedIdb, storage: null }),
    );
    expect(await blockedStore.saveProjectAsync(makeProject('b'))).toMatchObject({
      ok: false,
      code: 'WRITE_FAILED',
    });

    // Multi-board soft-sanitize & validator edge branches
    expect(isValidMultiBoardProject(null)).toBe(false);
    expect(isValidMultiBoardProject({ id: 'x', title: 't', createdAt: 'a', updatedAt: 'b', storyboards: 'nope' })).toBe(false);
    expect(softSanitizeSingleBoardProject(null)).toBeNull();
    expect(softSanitizeSingleBoardProject({ id: 'x', title: 't', storyboard: 'bad' })).toBeNull();
    expect(softSanitizeMultiBoardProject(null)).toBeNull();
    expect(softSanitizeMultiBoardProject({ id: 'x', title: 't', storyboards: 'bad' })).toBeNull();
    const multiCleaned = softSanitizeMultiBoardProject({
      id: 'm',
      title: 'M',
      storyboards: ['not-a-board', { frames: 'not-arr', connections: 'not-arr' }],
    });
    expect(multiCleaned).not.toBeNull();
    expect((multiCleaned!.project as unknown as { storyboards: unknown[] }).storyboards).toHaveLength(1);

    spy.mockRestore();
  });
});
