// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — storage.perf.test.ts ───────────────────────────
//
// Regression & performance verification suite for insight 0b7f78b7:
//   - ID-first validation short-circuit (IndexedDB + localStorage fallback)
//   - Corrupt-entry quarantine parity when a corrupt record shares a target ID
//   - True DB_VERSION=1 → DB_VERSION=2 lossless migration & single-tx startup read
//   - Per-project O(1) IndexedDB delta writes + keyed single-flight coalescing
//   - Measured O(1) scaling benchmark at N=5 vs N=50 projects (100 frames / 120 conns)
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createKeyedSingleFlightWriteQueue,
  createProjectStore,
  idbReadEnvelope,
  idbReadMeta,
  isValidSingleBoardProject,
  softSanitizeSingleBoardProject,
  type ProjectStoreOptions,
  type StoredProjectBase,
  type WriteResult,
} from './index';

interface BenchFrame {
  id: string;
  type: string;
  title: string;
  summary: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  content: Record<string, unknown>;
  annotations: unknown[];
}

interface BenchProject extends StoredProjectBase {
  storyboard: {
    id: string;
    title: string;
    frames: BenchFrame[];
    connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string }>;
  };
  progress: {
    frames: Record<string, { checklist: Record<string, boolean>; testCriteria: Record<string, boolean> }>;
  };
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

function makeBenchProject(
  id: string,
  frameCount = 4,
  connectionCount = 4,
  rev = 0,
): BenchProject {
  const frames: BenchFrame[] = Array.from({ length: frameCount }, (_, i) => ({
    id: `${id}-f${i}`,
    type: i === 0 ? 'hook' : 'scene',
    title: `Frame ${i} (${id} r${rev})`,
    summary: `Beat summary ${i} for project ${id} revision ${rev}`,
    position: { x: (i % 10) * 260, y: Math.floor(i / 10) * 180 },
    size: { width: 220, height: 120 },
    content: { designerNotes: `Notes for ${id} frame ${i}` },
    annotations: [],
  }));
  const connections = Array.from({ length: connectionCount }, (_, i) => ({
    id: `${id}-c${i}`,
    fromFrameId: frames[i % frameCount].id,
    toFrameId: frames[(i + 1) % frameCount].id,
    type: 'sequence',
  }));
  return {
    id,
    title: `Project ${id} r${rev}`,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: `2026-12-01T00:${String(Math.floor(rev / 60)).padStart(2, '0')}:${String(rev % 60).padStart(2, '0')}.000Z`,
    storyboard: {
      id: `sb-${id}`,
      title: `Board ${id}`,
      frames,
      connections,
    },
    progress: { frames: {} },
  };
}

function makeStoreOptions(
  overrides: Partial<ProjectStoreOptions<BenchProject>> = {},
): ProjectStoreOptions<BenchProject> {
  return {
    dbName: 'perf-sb',
    domain: 'rpg',
    legacyLocalStorageKey: 'perf-sb:projects',
    currentSchemaVersion: 1,
    validate: (value) =>
      isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid project shape' }] },
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<BenchProject>(raw),
    indexedDB: new IDBFactory(),
    storage: null,
    ...overrides,
  };
}

/** Seed a genuine DB_VERSION=1 database with only the legacy `store` object store. */
async function seedV1Database(
  factory: IDBFactory,
  dbName: string,
  envelope: unknown,
  meta?: Record<string, unknown>,
): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(dbName, 1);
    req.onupgradeneeded = () => {
      const upgradeDb = req.result;
      if (!upgradeDb.objectStoreNames.contains('store')) {
        upgradeDb.createObjectStore('store');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('v1 open failed'));
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('store', 'readwrite');
      const store = tx.objectStore('store');
      store.put(envelope, 'envelope');
      if (meta !== undefined) {
        store.put(meta, 'meta');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('v1 seed failed'));
    });
  } finally {
    db.close();
  }
}

/** Wrap a real fake-indexeddb IDBFactory to instrument opens and writes without mocking behavior. */
function instrumentIdbFactory(inner: IDBFactory) {
  let openCount = 0;
  const writes: Array<{ storeName: string; op: 'put' | 'delete' | 'clear'; key?: string; bytes: number }> = [];

  const wrapped = {
    open(name: string, version?: number) {
      openCount += 1;
      const req = inner.open(name, version);
      const origOnSuccess = Object.getOwnPropertyDescriptor(req, 'onsuccess');
      let userOnSuccess: ((ev: Event) => unknown) | null = null;

      Object.defineProperty(req, 'onsuccess', {
        configurable: true,
        get: () => userOnSuccess,
        set: (fn: ((ev: Event) => unknown) | null) => {
          userOnSuccess = fn;
          if (origOnSuccess?.set) {
            origOnSuccess.set.call(req, fn);
          }
        },
      });

      req.addEventListener('success', () => {
        const db = req.result;
        const origTx = db.transaction.bind(db);
        db.transaction = ((storeNames: string | Iterable<string>, mode?: IDBTransactionMode, options?: IDBTransactionOptions) => {
          const tx = origTx(storeNames, mode, options);
          if (mode === 'readwrite') {
            const origObjectStore = tx.objectStore.bind(tx);
            tx.objectStore = (storeName: string) => {
              const os = origObjectStore(storeName);
              const origPut = os.put.bind(os);
              const origDel = os.delete.bind(os);
              const origClear = os.clear.bind(os);
              os.put = (value: unknown, key?: IDBValidKey) => {
                writes.push({
                  storeName,
                  op: 'put',
                  key: key !== undefined ? String(key) : undefined,
                  bytes: Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8'),
                });
                return origPut(value, key);
              };
              os.delete = (key: IDBValidKey | IDBKeyRange) => {
                writes.push({ storeName, op: 'delete', key: String(key), bytes: 0 });
                return origDel(key);
              };
              os.clear = () => {
                writes.push({ storeName, op: 'clear', bytes: 0 });
                return origClear();
              };
              return os;
            };
          }
          return tx;
        }) as IDBDatabase['transaction'];
      });

      return req;
    },
    deleteDatabase: inner.deleteDatabase.bind(inner),
    cmp: inner.cmp.bind(inner),
    databases: inner.databases.bind(inner),
  } as unknown as IDBFactory;

  return {
    factory: wrapped,
    getOpenCount: () => openCount,
    resetCounters: () => {
      openCount = 0;
      writes.length = 0;
    },
    getWrites: () => [...writes],
  };
}

describe('0b7f78b7 — ID-first validation short-circuit & quarantine parity', () => {
  it('validates ONLY matching IDs on saveProjectAsync and deleteProjectAsync in a 50-project IndexedDB store', async () => {
    const idb = new IDBFactory();
    const validatedIds: string[] = [];
    const validateSpy = vi.fn((value: unknown) => {
      if (value && typeof value === 'object' && 'id' in value) {
        validatedIds.push(String((value as { id: unknown }).id));
      }
      return isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid' }] };
    });

    const store = createProjectStore(makeStoreOptions({ indexedDB: idb, validate: validateSpy }));
    await store.hydrate();

    for (let i = 0; i < 50; i++) {
      await store.saveProjectAsync(makeBenchProject(`p-${i}`, 2, 2, 0));
    }

    // Reset spy after seeding 50 projects.
    validateSpy.mockClear();
    validatedIds.length = 0;

    // Update one project (p-17): must never validate any sibling project.
    expect(await store.saveProjectAsync(makeBenchProject('p-17', 2, 2, 1))).toEqual({ ok: true });
    expect(validatedIds.every((id) => id === 'p-17')).toBe(true);
    expect(validateSpy.mock.calls.length).toBeLessThanOrEqual(2);

    // Delete one project (p-17): validates matching entry once, zero siblings.
    validateSpy.mockClear();
    validatedIds.length = 0;
    expect(await store.deleteProjectAsync('p-17')).toEqual({ ok: true });
    expect(validatedIds).toEqual(['p-17']);
    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(store.listProjects()).toHaveLength(49);
  });

  it('validates ONLY matching IDs in localStorage fallback and preserves corrupt entries sharing target ID', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { storage, map } = makeFakeStorage();

    const initialProjects: unknown[] = Array.from({ length: 50 }, (_, i) =>
      makeBenchProject(`ls-${i}`, 2, 2, 0),
    );
    const corruptWithSameId = { id: 'ls-17', broken: 'corrupt-payload' };
    initialProjects.push(corruptWithSameId);
    map.set('perf-sb:projects', JSON.stringify({ schemaVersion: 1, projects: initialProjects }));

    const validatedIds: string[] = [];
    const validateSpy = vi.fn((value: unknown) => {
      if (value && typeof value === 'object' && 'id' in value) {
        validatedIds.push(String((value as { id: unknown }).id));
      }
      return isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid' }] };
    });

    const store = createProjectStore(
      makeStoreOptions({ indexedDB: null, storage, validate: validateSpy }),
    );
    await store.hydrate();
    expect(store.listProjects()).toHaveLength(50);
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');

    validateSpy.mockClear();
    validatedIds.length = 0;
    expect(store.saveProject(makeBenchProject('ls-17', 2, 2, 2))).toEqual({ ok: true });
    expect(validatedIds.every((id) => id === 'ls-17')).toBe(true);

    validateSpy.mockClear();
    validatedIds.length = 0;
    expect(store.deleteProject('ls-17')).toEqual({ ok: true });
    expect(validatedIds.every((id) => id === 'ls-17')).toBe(true);

    // Corrupt entry with matching id 'ls-17' MUST remain untouched in serialized localStorage.
    const storedAfter = JSON.parse(map.get('perf-sb:projects')!) as { projects: unknown[] };
    expect(storedAfter.projects).toContainEqual(corruptWithSameId);
    expect(store.listProjects()).toHaveLength(49);
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    warnSpy.mockRestore();
  });
});

describe('0b7f78b7 — DB_VERSION=1 → DB_VERSION=2 migration, quarantine, recovery, & single startup tx', () => {
  it('migrates a real DB_VERSION=1 monolithic database losslessly, preserves corrupt same-ID quarantine, and reads v2 in 1 DB open', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rawIdb = new IDBFactory();
    const p1 = makeBenchProject('alpha', 3, 2, 1);
    const p2 = makeBenchProject('beta', 3, 2, 2);
    const corruptSameId = { id: 'alpha', corrupted: true };
    const corruptNoId = { totallyBroken: 123 };

    await seedV1Database(
      rawIdb,
      'v1-upgrade-sb',
      { schemaVersion: 1, projects: [p1, p2, corruptSameId, corruptNoId] },
      { migratedFromLocalStorage: true, legacyKey: 'perf-sb:projects' },
    );

    const instrumented = instrumentIdbFactory(rawIdb);
    const store = createProjectStore(
      makeStoreOptions({ dbName: 'v1-upgrade-sb', indexedDB: instrumented.factory }),
    );
    const loaded = await store.hydrate();

    expect(loaded.map((p) => p.id).sort()).toEqual(['alpha', 'beta']);
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    expect(store.getLastReadWarning()?.dropped).toBe(2);

    // Legacy migration metadata preserved across v1 → v2 upgrade.
    const meta = await idbReadMeta(rawIdb, 'v1-upgrade-sb');
    expect(meta?.migratedFromLocalStorage).toBe(true);

    // Editing & deleting 'alpha' must preserve corruptSameId and corruptNoId untouched!
    expect(await store.saveProjectAsync(makeBenchProject('alpha', 3, 2, 5))).toEqual({ ok: true });
    expect(await store.deleteProjectAsync('alpha')).toEqual({ ok: true });

    // Recovery blob reconstructs complete envelope including valid + both quarantined records.
    const rawBlob = await store.getRawStoreBlobAsync();
    expect(rawBlob).not.toBeNull();
    const parsedBlob = JSON.parse(rawBlob!) as { schemaVersion: number; projects: unknown[] };
    expect(parsedBlob.schemaVersion).toBe(1);
    expect(parsedBlob.projects).toHaveLength(3); // beta + corruptSameId + corruptNoId
    expect(parsedBlob.projects).toContainEqual(corruptSameId);
    expect(parsedBlob.projects).toContainEqual(corruptNoId);

    // Fresh store hydrating the upgraded v2 DB must open IndexedDB EXACTLY ONCE.
    instrumented.resetCounters();
    const reader = createProjectStore(
      makeStoreOptions({ dbName: 'v1-upgrade-sb', indexedDB: instrumented.factory }),
    );
    const reloaded = await reader.hydrate();
    expect(instrumented.getOpenCount()).toBe(1);
    expect(reloaded.map((p) => p.id)).toEqual(['beta']);
    expect(reader.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');
    expect(reader.getLastReadWarning()?.dropped).toBe(2);

    // idbReadEnvelope also returns reconstructed envelope losslessly.
    const env = (await idbReadEnvelope(rawIdb, 'v1-upgrade-sb')) as {
      schemaVersion: number;
      projects: unknown[];
    };
    expect(env.schemaVersion).toBe(1);
    expect(env.projects).toHaveLength(3);
    warnSpy.mockRestore();
  });

  it('handles corrupt v2 header with STORE_UNREADABLE and STORE_CORRUPT write refusal', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rawIdb = new IDBFactory();

    // Seed a corrupt header object in the v2 DB.
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = rawIdb.open('corrupt-v2-sb', 2);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('store')) req.result.createObjectStore('store');
        if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('store', 'readwrite');
      tx.objectStore('store').put({ layoutVersion: 2, schemaVersion: 'bad' }, 'header');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();

    const store = createProjectStore(makeStoreOptions({ dbName: 'corrupt-v2-sb', indexedDB: rawIdb }));
    expect(await store.hydrate()).toEqual([]);
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
    expect(await store.saveProjectAsync(makeBenchProject('blocked'))).toMatchObject({
      ok: false,
      code: 'STORE_CORRUPT',
    });
    expect(await store.getRawStoreBlobAsync()).toContain('"schemaVersion":"bad"');
    warnSpy.mockRestore();
  });

  it('migrates v2 projects stored at an older schemaVersion on hydrate', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const rawIdb = new IDBFactory();
    const v0Proj = makeBenchProject('v0-item', 2, 1, 0) as unknown as Record<string, unknown>;
    delete v0Proj.progress;

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = rawIdb.open('v2-old-schema-sb', 2);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('store')) req.result.createObjectStore('store');
        if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['store', 'projects'], 'readwrite');
      tx.objectStore('store').put({ layoutVersion: 2, schemaVersion: 0, quarantinedEntries: [] }, 'header');
      tx.objectStore('projects').put(v0Proj, 'v0-item');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();

    const store = createProjectStore(
      makeStoreOptions({
        dbName: 'v2-old-schema-sb',
        indexedDB: rawIdb,
        migrations: {
          0: (projects) =>
            projects.map((e) =>
              typeof e === 'object' && e !== null
                ? { ...(e as Record<string, unknown>), progress: { frames: {} } }
                : e,
            ),
        },
      }),
    );
    const loaded = await store.hydrate();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].progress).toEqual({ frames: {} });

    const env = (await idbReadEnvelope(rawIdb, 'v2-old-schema-sb')) as { schemaVersion: number };
    expect(env.schemaVersion).toBe(1);
    warnSpy.mockRestore();
  });
});

describe('0b7f78b7 — Keyed write queue & O(1) single-project save scaling benchmark', () => {
  it('coalesces rapid updates per project ID in createKeyedSingleFlightWriteQueue', async () => {
    vi.useFakeTimers();
    const committedBatches: Array<Array<[string, number]>> = [];
    const queue = createKeyedSingleFlightWriteQueue<number>(async ({ deltas }) => {
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
      committedBatches.push(Array.from(deltas.entries()));
    });

    const p1 = queue.enqueue('a', 1);
    const p2 = queue.enqueue('a', 2);
    const p3 = queue.enqueue('b', 10);
    const p4 = queue.enqueue('a', 3);
    const p5 = queue.enqueue('b', 20);
    expect(queue.isInFlight()).toBe(true);

    const flushDone = queue.flush();
    await vi.advanceTimersByTimeAsync(50);
    await flushDone;

    const results: WriteResult[] = await Promise.all([p1, p2, p3, p4, p5]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(queue.isInFlight()).toBe(false);
    expect(committedBatches).toEqual([
      [['a', 1]],
      [
        ['a', 3],
        ['b', 20],
      ],
    ]);
    expect(queue.getMetrics()).toEqual({
      enqueuedCount: 5,
      committedCount: 2,
      coalescedCount: 2,
    });
    queue.reset();
    expect(queue.getMetrics()).toEqual({ enqueuedCount: 0, committedCount: 0, coalescedCount: 0 });
    vi.useRealTimers();
  });

  it('proves single-edit validation calls, written keys, and written bytes stay O(1) from N=5 to N=50 projects (100 frames, 120 connections each)', async () => {
    async function measureSingleProjectEdits(projectCount: number) {
      const rawIdb = new IDBFactory();
      const instrumented = instrumentIdbFactory(rawIdb);
      let validateCalls = 0;
      const store = createProjectStore(
        makeStoreOptions({
          dbName: `bench-${projectCount}-sb`,
          indexedDB: instrumented.factory,
          validate: (value) => {
            validateCalls += 1;
            return isValidSingleBoardProject(value)
              ? { valid: true, errors: [] }
              : { valid: false, errors: [{ code: 'INVALID', message: 'Invalid' }] };
          },
        }),
      );
      await store.hydrate();

      for (let i = 0; i < projectCount; i++) {
        await store.saveProjectAsync(makeBenchProject(`proj-${i}`, 100, 120, 0));
      }

      // Measure 20 steady-state single-project saves.
      validateCalls = 0;
      instrumented.resetCounters();
      const t0 = performance.now();
      for (let rev = 1; rev <= 20; rev++) {
        const res = await store.saveProjectAsync(makeBenchProject('proj-0', 100, 120, rev));
        expect(res.ok).toBe(true);
      }
      const totalMs = performance.now() - t0;
      const writes = instrumented.getWrites();
      const projectPuts = writes.filter((w) => w.storeName === 'projects' && w.op === 'put');
      const headerWrites = writes.filter((w) => w.storeName === 'store');
      const avgBytesPerSave =
        projectPuts.reduce((sum, w) => sum + w.bytes, 0) / Math.max(1, projectPuts.length);

      return {
        projectCount,
        validateCallsPerSave: validateCalls / 20,
        putsPerSave: projectPuts.length / 20,
        headerWritesDuringSteadyState: headerWrites.length,
        avgBytesPerSave: Math.round(avgBytesPerSave),
        avgMsPerSave: Number((totalMs / 20).toFixed(3)),
        totalMs: Number(totalMs.toFixed(3)),
      };
    }

    const small = await measureSingleProjectEdits(5);
    const large = await measureSingleProjectEdits(50);

    // Emit structured benchmark metrics so raw test output serves as measured proof.
    console.info('[0b7f78b7-bench]', JSON.stringify({ small, large }));

    // O(1) invariants as stored project count scales 10x (5 → 50):
    expect(small.validateCallsPerSave).toBe(2); // 1 matching existing + 1 incoming
    expect(large.validateCallsPerSave).toBe(2); // NEVER 51!
    expect(small.putsPerSave).toBe(1);
    expect(large.putsPerSave).toBe(1); // ONLY the edited project key is written!
    expect(small.headerWritesDuringSteadyState).toBe(0);
    expect(large.headerWritesDuringSteadyState).toBe(0);
    // Written bytes per save stay constant (~29 KB) regardless of library size (ratio ~1.0x vs 10x monolithic).
    expect(large.avgBytesPerSave / small.avgBytesPerSave).toBeLessThan(1.05);
    expect(large.avgBytesPerSave).toBeLessThan(40_000);
  });
});
