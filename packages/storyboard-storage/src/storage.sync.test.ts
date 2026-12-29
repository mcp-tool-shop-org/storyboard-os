// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — storage.sync.test.ts ───────────────────────────
//
// Verification suite for P1 29df2f37 storage overwrite & error-visibility gaps:
//   1. Pre-hydration write guard (sync & async) + concurrent hydrate() sharing
//   2. Cross-tab BroadcastChannel synchronization, non-clobbering refresh, & dispose()
//   3. Persistence error surface (getLastWriteError + onPersistenceError)
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  createProjectStore,
  idbReadEnvelope,
  idbWriteEnvelope,
  isValidSingleBoardProject,
  softSanitizeSingleBoardProject,
  type BroadcastChannelLike,
  type ExternalChangeEvent,
  type ProjectStoreOptions,
  type StoredProjectBase,
  type WriteErrorResult,
} from './index';

interface SyncTestFrame {
  id: string;
  type: string;
  title: string;
  summary: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  content: Record<string, unknown>;
  annotations: unknown[];
}

interface SyncTestProject extends StoredProjectBase {
  storyboard: {
    id: string;
    title: string;
    frames: SyncTestFrame[];
    connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string }>;
  };
  progress: {
    frames: Record<string, { checklist: Record<string, boolean>; testCriteria: Record<string, boolean> }>;
  };
}

function makeProject(id: string, overrides: Partial<SyncTestProject> = {}): SyncTestProject {
  return {
    id,
    title: `Project ${id}`,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    storyboard: {
      id: `sb-${id}`,
      title: `Board ${id}`,
      frames: [
        {
          id: `${id}-f1`,
          type: 'scene',
          title: 'Opening',
          summary: 'Beat 1',
          position: { x: 0, y: 0 },
          size: { width: 220, height: 120 },
          content: { notes: 'ok' },
          annotations: [],
        },
      ],
      connections: [],
    },
    progress: { frames: {} },
    ...overrides,
  };
}

function makeOptions(
  overrides: Partial<ProjectStoreOptions<SyncTestProject>> = {},
): ProjectStoreOptions<SyncTestProject> {
  return {
    dbName: 'sync-test-sb',
    domain: 'rpg',
    currentSchemaVersion: 1,
    validate: (value) =>
      isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid project shape' }] },
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<SyncTestProject>(raw),
    indexedDB: new IDBFactory(),
    storage: null,
    ...overrides,
  };
}

interface FakeBroadcastChannel extends BroadcastChannelLike {
  readonly name: string;
  readonly closed: boolean;
  readonly listenerCount: number;
  readonly postedMessages: unknown[];
}

/**
 * Deterministic in-memory BroadcastChannel hub for multi-tab Node/Vitest tests.
 * Supports testing both `addEventListener` and `onmessage`-only stubs, as well
 * as optional self-echo simulation to prove tabId filtering prevents loops.
 */
function createFakeBroadcastHub(options: { echoToSender?: boolean; onMessageOnly?: boolean } = {}) {
  const channelsByName = new Map<string, Set<FakeChannelInstance>>();
  const createdNames: string[] = [];

  class FakeChannelInstance implements FakeBroadcastChannel {
    readonly name: string;
    closed = false;
    postedMessages: unknown[] = [];
    onmessage: ((event: { data: unknown }) => void) | null = null;
    private listeners = new Set<(event: { data: unknown }) => void>();

    constructor(name: string) {
      this.name = name;
      let group = channelsByName.get(name);
      if (!group) {
        group = new Set();
        channelsByName.set(name, group);
      }
      group.add(this);
    }

    get listenerCount(): number {
      return this.listeners.size + (this.onmessage ? 1 : 0);
    }

    addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void {
      if (type === 'message') this.listeners.add(listener);
    }

    removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void {
      if (type === 'message') this.listeners.delete(listener);
    }

    dispatch(data: unknown): void {
      if (this.closed) return;
      const cloned = JSON.parse(JSON.stringify(data)) as unknown;
      const event = { data: cloned };
      for (const fn of Array.from(this.listeners)) {
        fn(event);
      }
      this.onmessage?.(event);
    }

    postMessage(message: unknown): void {
      if (this.closed) {
        throw new Error('Cannot postMessage on closed BroadcastChannel');
      }
      this.postedMessages.push(message);
      const peers = channelsByName.get(this.name);
      if (!peers) return;
      for (const peer of Array.from(peers)) {
        if (!options.echoToSender && peer === this) continue;
        peer.dispatch(message);
      }
    }

    close(): void {
      if (this.closed) return;
      this.closed = true;
      this.listeners.clear();
      this.onmessage = null;
      channelsByName.get(this.name)?.delete(this);
    }
  }

  const createdChannels: FakeChannelInstance[] = [];

  const create = (name: string): FakeBroadcastChannel => {
    createdNames.push(name);
    const ch = new FakeChannelInstance(name);
    if (options.onMessageOnly) {
      const bare: FakeBroadcastChannel = {
        name,
        get closed() {
          return ch.closed;
        },
        get listenerCount() {
          return ch.onmessage ? 1 : 0;
        },
        get postedMessages() {
          return ch.postedMessages;
        },
        get onmessage() {
          return ch.onmessage;
        },
        set onmessage(fn) {
          ch.onmessage = fn;
        },
        postMessage: (msg) => ch.postMessage(msg),
        close: () => ch.close(),
      };
      createdChannels.push(ch);
      return bare;
    }
    createdChannels.push(ch);
    return ch;
  };

  return {
    create,
    createdNames,
    createdChannels,
    broadcastRaw(channelName: string, payload: unknown) {
      const peers = channelsByName.get(channelName);
      if (!peers) return;
      for (const peer of Array.from(peers)) {
        peer.dispatch(payload);
      }
    },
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

/** Wrap a real fake-indexeddb IDBFactory to inject write failures and/or count opens. */
function wrapIdbFactory(
  inner: IDBFactory,
  hooks: {
    onOpen?: () => void;
    failPutOrDelete?: () => Error | null;
    delayReadStartMs?: number;
  } = {},
): IDBFactory {
  return {
    open(name: string, version?: number) {
      hooks.onOpen?.();
      const req = inner.open(name, version);
      req.addEventListener('success', () => {
        const db = req.result;
        const origTx = db.transaction.bind(db);
        db.transaction = ((
          storeNames: string | Iterable<string>,
          mode?: IDBTransactionMode,
          opts?: IDBTransactionOptions,
        ) => {
          const tx = origTx(storeNames, mode, opts);
          if (mode === 'readwrite' && hooks.failPutOrDelete) {
            const origObjectStore = tx.objectStore.bind(tx);
            tx.objectStore = (storeName: string) => {
              const os = origObjectStore(storeName);
              const origPut = os.put.bind(os);
              const origDelete = os.delete.bind(os);
              os.put = (value: unknown, key?: IDBValidKey) => {
                const injected = hooks.failPutOrDelete?.();
                if (injected) throw injected;
                return origPut(value, key);
              };
              os.delete = (key: IDBValidKey | IDBKeyRange) => {
                const injected = hooks.failPutOrDelete?.();
                if (injected) throw injected;
                return origDelete(key);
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
}

// ─── 1. Pre-hydration write guard & hydrate() concurrency ─────────────────────

describe('29df2f37 — Pre-hydration write guard & hydrate() concurrency', () => {
  it('sync saveProject before hydrate() keeps isHydrated() false and preserves BOTH IDB siblings and the new write on hydrate()', async () => {
    const idb = new IDBFactory();

    // Seed two existing sibling projects in IndexedDB via an initial session.
    const seeder = createProjectStore(makeOptions({ indexedDB: idb }));
    await seeder.hydrate();
    await seeder.saveProjectAsync(makeProject('sib-1', { updatedAt: '2026-12-01T00:00:00.000Z' }));
    await seeder.saveProjectAsync(makeProject('sib-2', { updatedAt: '2026-12-02T00:00:00.000Z' }));

    // Fresh store instance (unhydrated) performs a synchronous save BEFORE hydrate().
    const store = createProjectStore(makeOptions({ indexedDB: idb }));
    expect(store.isHydrated()).toBe(false);

    const preWrite = makeProject('pre-new', {
      title: 'Pre-Hydration Save',
      updatedAt: '2026-12-03T00:00:00.000Z',
    });
    expect(store.saveProject(preWrite)).toEqual({ ok: true });

    // Must NOT falsely flip hydrated = true!
    expect(store.isHydrated()).toBe(false);
    expect(store.getProject('pre-new')?.title).toBe('Pre-Hydration Save');

    // Hydrating loads sibling projects AND retains the pre-hydration write cleanly.
    const loaded = await store.hydrate();
    expect(store.isHydrated()).toBe(true);
    expect(loaded.map((p) => p.id)).toEqual(['pre-new', 'sib-2', 'sib-1']);
    expect(store.listProjects().map((p) => p.id)).toEqual(['pre-new', 'sib-2', 'sib-1']);

    // Verify persistence in a brand-new reader instance.
    const reader = createProjectStore(makeOptions({ indexedDB: idb }));
    const reloaded = await reader.hydrate();
    expect(reloaded.map((p) => p.id)).toEqual(['pre-new', 'sib-2', 'sib-1']);
  });

  it('sync deleteProject before hydrate() keeps isHydrated() false, removes only target ID, and preserves siblings + quarantine', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();

    // Seed v1 envelope with 2 valid siblings + 1 corrupt record, then migrate to v2.
    const corruptRecord = { corrupt: 'quarantined-sibling' };
    await idbWriteEnvelope(idb, 'sync-test-sb', {
      schemaVersion: 1,
      projects: [
        makeProject('keep-sib', { updatedAt: '2026-12-01T00:00:00.000Z' }),
        makeProject('drop-sib', { updatedAt: '2026-12-02T00:00:00.000Z' }),
        corruptRecord,
      ],
    });
    const migrator = createProjectStore(makeOptions({ indexedDB: idb }));
    await migrator.hydrate();

    // Fresh unhydrated store deletes `drop-sib` synchronously before hydrate().
    const store = createProjectStore(makeOptions({ indexedDB: idb }));
    expect(store.deleteProject('drop-sib')).toEqual({ ok: true });
    expect(store.isHydrated()).toBe(false);

    const loaded = await store.hydrate();
    expect(store.isHydrated()).toBe(true);
    expect(loaded.map((p) => p.id)).toEqual(['keep-sib']);
    expect(store.getLastReadWarning()?.code).toBe('RECORDS_DROPPED');

    // Quarantined record was NOT wiped by the pre-hydration delete.
    const env = (await idbReadEnvelope(idb, 'sync-test-sb')) as { projects: unknown[] };
    expect(env.projects).toContainEqual(corruptRecord);
    warnSpy.mockRestore();
  });

  it('preserves pre-hydration sync saveProject + deleteProject when IDB still holds a v1 legacy envelope', async () => {
    const idb = new IDBFactory();
    await idbWriteEnvelope(idb, 'sync-test-sb', {
      schemaVersion: 1,
      projects: [
        makeProject('v1-keep', { updatedAt: '2026-12-01T00:00:00.000Z' }),
        makeProject('v1-del', { updatedAt: '2026-12-02T00:00:00.000Z' }),
      ],
    });

    const store = createProjectStore(makeOptions({ indexedDB: idb }));
    expect(store.saveProject(makeProject('v1-added', { updatedAt: '2026-12-03T00:00:00.000Z' }))).toEqual({
      ok: true,
    });
    expect(store.deleteProject('v1-del')).toEqual({ ok: true });
    expect(store.isHydrated()).toBe(false);

    await store.flush();
    const loaded = await store.hydrate();
    expect(store.isHydrated()).toBe(true);
    expect(loaded.map((p) => p.id)).toEqual(['v1-added', 'v1-keep']);

    // Verify v2 DB on disk has migrated v1-keep + v1-added and dropped v1-del.
    const reader = createProjectStore(makeOptions({ indexedDB: idb }));
    expect((await reader.hydrate()).map((p) => p.id)).toEqual(['v1-added', 'v1-keep']);
  });

  it('overlays synchronous saveProject/deleteProject arriving mid-flight during hydrate()', async () => {
    const idb = new IDBFactory();
    const seeder = createProjectStore(makeOptions({ indexedDB: idb }));
    await seeder.hydrate();
    await seeder.saveProjectAsync(makeProject('sib-1', { updatedAt: '2026-12-01T00:00:00.000Z' }));
    await seeder.saveProjectAsync(makeProject('sib-2', { updatedAt: '2026-12-02T00:00:00.000Z' }));

    const store = createProjectStore(makeOptions({ indexedDB: idb }));
    const hydratePromise = store.hydrate();

    // Mutate synchronously while hydrate() is still awaiting IDB startup read.
    expect(store.isHydrated()).toBe(false);
    expect(
      store.saveProject(makeProject('mid-flight', { updatedAt: '2026-12-05T00:00:00.000Z' })),
    ).toEqual({ ok: true });
    expect(store.deleteProject('sib-2')).toEqual({ ok: true });

    const loaded = await hydratePromise;
    await store.flush();

    expect(store.isHydrated()).toBe(true);
    expect(loaded.map((p) => p.id)).toEqual(['mid-flight', 'sib-1']);

    const reader = createProjectStore(makeOptions({ indexedDB: idb }));
    expect((await reader.hydrate()).map((p) => p.id)).toEqual(['mid-flight', 'sib-1']);
  });

  it('saveProjectAsync and deleteProjectAsync auto-hydrate first, preserve siblings, and respect STORE_CORRUPT', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();

    const seeder = createProjectStore(makeOptions({ indexedDB: idb }));
    await seeder.hydrate();
    await seeder.saveProjectAsync(makeProject('sib-a', { updatedAt: '2026-12-01T00:00:00.000Z' }));
    await seeder.saveProjectAsync(makeProject('sib-b', { updatedAt: '2026-12-02T00:00:00.000Z' }));

    // Fresh store calls saveProjectAsync without calling hydrate() first.
    const store1 = createProjectStore(makeOptions({ indexedDB: idb }));
    expect(store1.isHydrated()).toBe(false);
    expect(
      await store1.saveProjectAsync(
        makeProject('async-new', { updatedAt: '2026-12-03T00:00:00.000Z' }),
      ),
    ).toEqual({ ok: true });
    expect(store1.isHydrated()).toBe(true);
    expect(store1.listProjects().map((p) => p.id)).toEqual(['async-new', 'sib-b', 'sib-a']);

    // Fresh store calls deleteProjectAsync without calling hydrate() first.
    const store2 = createProjectStore(makeOptions({ indexedDB: idb }));
    expect(store2.isHydrated()).toBe(false);
    expect(await store2.deleteProjectAsync('sib-b')).toEqual({ ok: true });
    expect(store2.isHydrated()).toBe(true);
    expect(store2.listProjects().map((p) => p.id)).toEqual(['async-new', 'sib-a']);

    // Corrupt store root: pre-hydration saveProjectAsync & deleteProjectAsync MUST refuse with STORE_CORRUPT.
    const corruptIdb = new IDBFactory();
    await idbWriteEnvelope(corruptIdb, 'corrupt-async-sb', { brokenRoot: true });

    const corruptStoreSave = createProjectStore(
      makeOptions({ dbName: 'corrupt-async-sb', indexedDB: corruptIdb }),
    );
    const errors: WriteErrorResult[] = [];
    corruptStoreSave.onPersistenceError((err) => errors.push(err));

    const saveRes = await corruptStoreSave.saveProjectAsync(makeProject('blocked'));
    expect(saveRes).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(corruptStoreSave.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');
    expect(corruptStoreSave.getLastWriteError()).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(errors).toHaveLength(1);

    const corruptStoreDel = createProjectStore(
      makeOptions({ dbName: 'corrupt-async-sb', indexedDB: corruptIdb }),
    );
    const delRes = await corruptStoreDel.deleteProjectAsync('any');
    expect(delRes).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(corruptStoreDel.getLastWriteError()).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });

    // Underlying corrupt payload remains untouched.
    expect(await idbReadEnvelope(corruptIdb, 'corrupt-async-sb')).toEqual({ brokenRoot: true });
    warnSpy.mockRestore();
  });

  it('preserves both legacy localStorage projects and pre-hydration sync writes when hydrating an empty IDB', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const { storage, map } = makeFakeStorage();
    map.set(
      'rpg-legacy:projects',
      JSON.stringify({
        schemaVersion: 1,
        projects: [makeProject('legacy-ls', { updatedAt: '2026-12-01T00:00:00.000Z' })],
      }),
    );

    const store = createProjectStore(
      makeOptions({
        dbName: 'legacy-pre-sync-sb',
        legacyLocalStorageKey: 'rpg-legacy:projects',
        indexedDB: idb,
        storage,
      }),
    );

    expect(
      store.saveProject(makeProject('pre-over-legacy', { updatedAt: '2026-12-02T00:00:00.000Z' })),
    ).toEqual({ ok: true });
    expect(store.isHydrated()).toBe(false);
    await store.flush();

    const loaded = await store.hydrate();
    expect(store.isHydrated()).toBe(true);
    expect(loaded.map((p) => p.id)).toEqual(['pre-over-legacy', 'legacy-ls']);

    const reader = createProjectStore(
      makeOptions({
        dbName: 'legacy-pre-sync-sb',
        legacyLocalStorageKey: 'rpg-legacy:projects',
        indexedDB: idb,
        storage,
      }),
    );
    expect((await reader.hydrate()).map((p) => p.id)).toEqual(['pre-over-legacy', 'legacy-ls']);
    warnSpy.mockRestore();
  });

  it('handles unhydrated remote broadcasts without flipping isHydrated(), schema fallback re-hydrate, throwing factories, and corrupt v2 headers', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const idb = new IDBFactory();
    const hub = createFakeBroadcastHub();

    const tabA = createProjectStore(
      makeOptions({ dbName: 'edge-bc-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    const tabB = createProjectStore(
      makeOptions({ dbName: 'edge-bc-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    await tabA.hydrate();

    // Tab B is NOT hydrated and has no external listeners: broadcast must NOT flip isHydrated()!
    await tabA.saveProjectAsync(makeProject('before-b-hydrate'));
    await tabB.flush();
    expect(tabB.isHydrated()).toBe(false);

    // Once Tab B hydrates, it sees the project, and a legacy-envelope external update triggers full re-hydrate.
    await tabB.hydrate();
    expect(tabB.getProject('before-b-hydrate')?.id).toBe('before-b-hydrate');

    const fallbackEvents: string[][] = [];
    tabB.onExternalChange((ev) => fallbackEvents.push(ev.ids));
    await idbWriteEnvelope(idb, 'edge-bc-sb', {
      schemaVersion: 1,
      projects: [makeProject('from-v1-external')],
    });
    hub.broadcastRaw('storyboard-os:storage:edge-bc-sb', {
      type: 'delta',
      tabId: 'external-migrator',
      dbName: 'edge-bc-sb',
      ids: ['from-v1-external'],
    });
    await tabB.flush();
    expect(fallbackEvents).toEqual([['from-v1-external']]);
    expect(tabB.getProject('from-v1-external')?.id).toBe('from-v1-external');

    // Throwing createBroadcastChannel degrades gracefully.
    const resilientStore = createProjectStore(
      makeOptions({
        dbName: 'throwing-bc-sb',
        indexedDB: new IDBFactory(),
        createBroadcastChannel: () => {
          throw new Error('SecurityError: BroadcastChannel blocked');
        },
      }),
    );
    await resilientStore.hydrate();
    expect(await resilientStore.saveProjectAsync(makeProject('still-works'))).toEqual({ ok: true });

    // Corrupt v2 header on pre-hydration sync saveProject surfaces STORE_CORRUPT cleanly.
    const corruptV2Idb = new IDBFactory();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = corruptV2Idb.open('corrupt-v2-pre-sb', 2);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('store')) req.result.createObjectStore('store');
        if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('store', 'readwrite');
      tx.objectStore('store').put({ layoutVersion: 2, schemaVersion: 'invalid' }, 'header');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();

    const corruptV2Store = createProjectStore(
      makeOptions({ dbName: 'corrupt-v2-pre-sb', indexedDB: corruptV2Idb }),
    );
    expect(corruptV2Store.saveProject(makeProject('refused'))).toEqual({ ok: true });
    await corruptV2Store.flush();
    expect(corruptV2Store.getLastWriteError()).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });

    tabA.dispose();
    tabB.dispose();
    resilientStore.dispose();
    corruptV2Store.dispose();
    warnSpy.mockRestore();
  });

  it('shares a single in-flight promise when hydrate() is called concurrently', async () => {
    const rawIdb = new IDBFactory();
    const seeder = createProjectStore(makeOptions({ indexedDB: rawIdb }));
    await seeder.hydrate();
    await seeder.saveProjectAsync(makeProject('shared-1'));

    let openCount = 0;
    const instrumented = wrapIdbFactory(rawIdb, {
      onOpen: () => {
        openCount += 1;
      },
    });
    const store = createProjectStore(makeOptions({ indexedDB: instrumented }));

    const p1 = store.hydrate();
    const p2 = store.hydrate();
    const p3 = store.hydrate();
    expect(p1).toBe(p2);
    expect(p2).toBe(p3);

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(openCount).toBe(1);
    expect(r1.map((p) => p.id)).toEqual(['shared-1']);
    expect(r2).toEqual(r1);
    expect(r3).toEqual(r1);
  });
});

// ─── 2. Cross-tab BroadcastChannel synchronization ────────────────────────────

describe('29df2f37 — Cross-tab BroadcastChannel synchronization', () => {
  it('syncs Tab A saveProjectAsync & deleteProjectAsync into Tab B and fires onExternalChange without self-echo loops', async () => {
    const idb = new IDBFactory();
    // Echo messages back to sender too so we verify tabId filtering prevents self-echo!
    const hub = createFakeBroadcastHub({ echoToSender: true });

    const tabA = createProjectStore(
      makeOptions({ dbName: 'multi-tab-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    const tabB = createProjectStore(
      makeOptions({ dbName: 'multi-tab-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );

    expect(hub.createdNames).toEqual([
      'storyboard-os:storage:multi-tab-sb',
      'storyboard-os:storage:multi-tab-sb',
    ]);

    await tabA.hydrate();
    await tabB.hydrate();

    const tabAEvents: ExternalChangeEvent<SyncTestProject>[] = [];
    const tabBEvents: ExternalChangeEvent<SyncTestProject>[] = [];
    tabA.onExternalChange((ev) => tabAEvents.push(ev));
    const unsubB = tabB.onExternalChange((ev) => tabBEvents.push(ev));

    // 1. Tab A saves p1 -> Tab B receives external change & updates cache
    const p1 = makeProject('shared-quest', {
      title: 'Draft v1',
      updatedAt: '2026-12-20T01:00:00.000Z',
    });
    expect(await tabA.saveProjectAsync(p1)).toEqual({ ok: true });
    await tabB.flush();

    expect(tabAEvents).toEqual([]); // zero self-echo!
    expect(tabBEvents).toHaveLength(1);
    expect(tabBEvents[0].dbName).toBe('multi-tab-sb');
    expect(tabBEvents[0].ids).toEqual(['shared-quest']);
    expect(tabBEvents[0].projects.map((p) => p.title)).toEqual(['Draft v1']);
    expect(tabB.getProject('shared-quest')?.title).toBe('Draft v1');
    expect(tabB.listProjects().map((p) => p.id)).toEqual(['shared-quest']);

    // 2. Tab A updates p1 -> Tab B updates cleanly
    expect(
      await tabA.saveProjectAsync(
        makeProject('shared-quest', {
          title: 'Draft v2',
          updatedAt: '2026-12-20T02:00:00.000Z',
        }),
      ),
    ).toEqual({ ok: true });
    await tabB.flush();

    expect(tabAEvents).toEqual([]);
    expect(tabBEvents).toHaveLength(2);
    expect(tabB.getProject('shared-quest')?.title).toBe('Draft v2');

    // 3. Tab A deletes p1 -> Tab B removes it and fires onExternalChange
    expect(await tabA.deleteProjectAsync('shared-quest')).toEqual({ ok: true });
    await tabB.flush();

    expect(tabAEvents).toEqual([]);
    expect(tabBEvents).toHaveLength(3);
    expect(tabBEvents[2].ids).toEqual(['shared-quest']);
    expect(tabBEvents[2].projects).toEqual([]);
    expect(tabB.getProject('shared-quest')).toBeUndefined();
    expect(tabB.listProjects()).toEqual([]);

    // 4. Unsubscribe stops future callbacks while cache still syncs
    unsubB();
    expect(await tabA.saveProjectAsync(makeProject('after-unsub'))).toEqual({ ok: true });
    await tabB.flush();
    expect(tabBEvents).toHaveLength(3);
    expect(tabB.getProject('after-unsub')?.id).toBe('after-unsub');

    tabA.dispose();
    tabB.dispose();
  });

  it('works with onmessage-only BroadcastChannelLike stubs, ignores other dbNames, and isolates throwing listeners', async () => {
    const idb = new IDBFactory();
    const hub = createFakeBroadcastHub({ onMessageOnly: true });

    const tabA = createProjectStore(
      makeOptions({ dbName: 'bare-ch-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    const tabB = createProjectStore(
      makeOptions({ dbName: 'bare-ch-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    await tabA.hydrate();
    await tabB.hydrate();

    const received: string[][] = [];
    tabB.onExternalChange(() => {
      throw new Error('bad UI subscriber');
    });
    tabB.onExternalChange((ev) => received.push(ev.ids));

    // Message for another dbName must be ignored.
    hub.broadcastRaw('storyboard-os:storage:bare-ch-sb', {
      type: 'delta',
      tabId: 'foreign-tab',
      dbName: 'other-db',
      ids: ['ghost'],
    });
    await tabB.flush();
    expect(received).toEqual([]);

    // Real commit from Tab A notifies second subscriber even though first throws.
    await tabA.saveProjectAsync(makeProject('resilient-1'));
    await tabB.flush();
    expect(received).toEqual([['resilient-1']]);
    expect(tabB.getProject('resilient-1')?.id).toBe('resilient-1');

    tabA.dispose();
    tabB.dispose();
  });

  it('does not clobber local in-flight edits on Tab B when Tab A broadcasts concurrently', async () => {
    const idb = new IDBFactory();
    const hub = createFakeBroadcastHub();

    const tabA = createProjectStore(
      makeOptions({ dbName: 'race-tab-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    const tabB = createProjectStore(
      makeOptions({ dbName: 'race-tab-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    await tabA.hydrate();
    await tabB.hydrate();

    // Seed p-shared and p-local.
    await tabA.saveProjectAsync(makeProject('p-shared', { title: 'From A v1' }));
    await tabB.flush();

    // Tab B starts a local save to p-local right as Tab A commits p-shared v2.
    const tabBLocalWrite = tabB.saveProjectAsync(makeProject('p-local', { title: 'Local B' }));
    const tabARemoteWrite = tabA.saveProjectAsync(makeProject('p-shared', { title: 'From A v2' }));

    await Promise.all([tabBLocalWrite, tabARemoteWrite]);
    await tabB.flush();
    await tabA.flush();

    expect(tabB.getProject('p-local')?.title).toBe('Local B');
    expect(tabB.getProject('p-shared')?.title).toBe('From A v2');
    expect(tabA.getProject('p-local')?.title).toBe('Local B');

    tabA.dispose();
    tabB.dispose();
  });

  it('dispose() closes BroadcastChannel cleanly, stops sync, and resetCache() does not leak listeners', async () => {
    const idb = new IDBFactory();
    const hub = createFakeBroadcastHub();

    const tabA = createProjectStore(
      makeOptions({ dbName: 'dispose-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );
    const tabB = createProjectStore(
      makeOptions({ dbName: 'dispose-sb', indexedDB: idb, createBroadcastChannel: hub.create }),
    );

    const chB = hub.createdChannels[1];
    expect(chB.closed).toBe(false);
    expect(chB.listenerCount).toBe(1);

    // Multiple resetCache() calls must NOT leak duplicate channel listeners.
    tabB.resetCache();
    tabB.resetCache();
    expect(chB.listenerCount).toBe(1);

    await tabA.hydrate();
    await tabB.hydrate();

    const events: ExternalChangeEvent<SyncTestProject>[] = [];
    tabB.onExternalChange((ev) => events.push(ev));

    // Dispose Tab B — closes channel cleanly and is idempotent.
    tabB.dispose();
    tabB.dispose();
    expect(chB.closed).toBe(true);
    expect(chB.listenerCount).toBe(0);

    // Subsequent writes from Tab A no longer wake Tab B.
    await tabA.saveProjectAsync(makeProject('post-dispose'));
    await tabB.flush();
    expect(events).toEqual([]);
    expect(tabB.getProject('post-dispose')).toBeUndefined();

    tabA.dispose();
  });

  it('degrades gracefully when BroadcastChannel is undefined or null', async () => {
    const idb = new IDBFactory();
    const origBC = (globalThis as Record<string, unknown>).BroadcastChannel;
    delete (globalThis as Record<string, unknown>).BroadcastChannel;
    try {
      const store = createProjectStore(
        makeOptions({ dbName: 'no-bc-sb', indexedDB: idb, broadcastChannel: undefined }),
      );
      await store.hydrate();
      expect(await store.saveProjectAsync(makeProject('ok-without-bc'))).toEqual({ ok: true });
      expect(store.getProject('ok-without-bc')?.id).toBe('ok-without-bc');
      store.dispose();
    } finally {
      if (origBC !== undefined) {
        (globalThis as Record<string, unknown>).BroadcastChannel = origBC;
      }
    }
  });

  it('supports direct broadcastChannel injection and automatic globalThis.BroadcastChannel pickup', async () => {
    const idb = new IDBFactory();
    const hub = createFakeBroadcastHub();

    // 1. Direct `broadcastChannel` option
    const directA = createProjectStore(
      makeOptions({
        dbName: 'direct-bc-sb',
        indexedDB: idb,
        broadcastChannel: hub.create('storyboard-os:storage:direct-bc-sb'),
      }),
    );
    const directB = createProjectStore(
      makeOptions({
        dbName: 'direct-bc-sb',
        indexedDB: idb,
        broadcastChannel: hub.create('storyboard-os:storage:direct-bc-sb'),
      }),
    );
    await directA.hydrate();
    await directB.hydrate();

    const directEvents: string[][] = [];
    directB.onExternalChange((ev) => directEvents.push(ev.ids));
    await directA.saveProjectAsync(makeProject('direct-1'));
    await directB.flush();
    expect(directEvents).toEqual([['direct-1']]);
    expect(directB.getProject('direct-1')?.id).toBe('direct-1');
    directA.dispose();
    directB.dispose();

    // 2. Automatic globalThis.BroadcastChannel pickup (no channel option passed)
    const origBC = (globalThis as Record<string, unknown>).BroadcastChannel;
    const globalHub = createFakeBroadcastHub();
    (globalThis as Record<string, unknown>).BroadcastChannel = class FakeGlobalBC {
      private inner: FakeBroadcastChannel;
      constructor(name: string) {
        this.inner = globalHub.create(name);
      }
      get name() {
        return this.inner.name;
      }
      postMessage(msg: unknown) {
        this.inner.postMessage(msg);
      }
      close() {
        this.inner.close();
      }
      addEventListener(type: 'message', listener: (ev: { data: unknown }) => void) {
        this.inner.addEventListener?.(type, listener);
      }
      removeEventListener(type: 'message', listener: (ev: { data: unknown }) => void) {
        this.inner.removeEventListener?.(type, listener);
      }
    };

    try {
      const sharedIdb = new IDBFactory();
      const autoA = createProjectStore(
        makeOptions({ dbName: 'auto-bc-sb', indexedDB: sharedIdb, broadcastChannel: undefined }),
      );
      const autoB = createProjectStore(
        makeOptions({ dbName: 'auto-bc-sb', indexedDB: sharedIdb, broadcastChannel: undefined }),
      );
      // Isolated store on a DIFFERENT IDBFactory sharing the same dbName must NOT cross-pollinate!
      const isolatedC = createProjectStore(
        makeOptions({ dbName: 'auto-bc-sb', indexedDB: new IDBFactory(), broadcastChannel: undefined }),
      );
      await autoA.hydrate();
      await autoB.hydrate();
      await isolatedC.hydrate();

      const autoEvents: string[][] = [];
      const isolatedEvents: string[][] = [];
      autoB.onExternalChange((ev) => autoEvents.push(ev.ids));
      isolatedC.onExternalChange((ev) => isolatedEvents.push(ev.ids));

      await autoA.saveProjectAsync(makeProject('auto-1'));
      await autoB.flush();
      await isolatedC.flush();

      expect(autoEvents).toEqual([['auto-1']]);
      expect(autoB.getProject('auto-1')?.id).toBe('auto-1');
      expect(isolatedEvents).toEqual([]);
      expect(isolatedC.getProject('auto-1')).toBeUndefined();

      autoA.dispose();
      autoB.dispose();
      isolatedC.dispose();
    } finally {
      if (origBC === undefined) {
        delete (globalThis as Record<string, unknown>).BroadcastChannel;
      } else {
        (globalThis as Record<string, unknown>).BroadcastChannel = origBC;
      }
    }
  });
});

// ─── 3. Persistence error surface (getLastWriteError + onPersistenceError) ────

describe('29df2f37 — Persistence error surface for sync & queued writes', () => {
  it('surfaces QUOTA_EXCEEDED and WRITE_FAILED from sync saveProject/deleteProject, invokes listeners, and clears on recovery or resetCache()', async () => {
    let injectedError: Error | null = null;
    const rawIdb = new IDBFactory();
    const wrappedIdb = wrapIdbFactory(rawIdb, {
      failPutOrDelete: () => injectedError,
    });

    const store = createProjectStore(makeOptions({ dbName: 'err-surface-sb', indexedDB: wrappedIdb }));
    await store.hydrate();
    expect(store.getLastWriteError()).toBeNull();

    const observed: WriteErrorResult[] = [];
    // Register a throwing listener first to verify error listener isolation!
    store.onPersistenceError(() => {
      throw new Error('subscriber crash');
    });
    const unsub = store.onPersistenceError((err) => observed.push(err));

    // 1. Sync saveProject hits QuotaExceededError inside queued IDB commit.
    injectedError = Object.assign(new Error('Disk quota exceeded'), { name: 'QuotaExceededError' });
    expect(store.saveProject(makeProject('quota-hit'))).toEqual({ ok: true });
    await store.flush();

    expect(store.getLastWriteError()).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });
    expect(observed).toHaveLength(1);
    expect(observed[0].code).toBe('QUOTA_EXCEEDED');

    // 2. Sync deleteProject hits generic IDB write failure -> WRITE_FAILED.
    injectedError = new Error('Simulated IDB disk I/O error');
    expect(store.deleteProject('quota-hit')).toEqual({ ok: true });
    await store.flush();

    expect(store.getLastWriteError()).toMatchObject({
      ok: false,
      code: 'WRITE_FAILED',
      message: 'Simulated IDB disk I/O error',
    });
    expect(observed).toHaveLength(2);
    expect(observed[1].code).toBe('WRITE_FAILED');

    // 3. Subsequent successful write clears getLastWriteError() to null!
    injectedError = null;
    expect(store.saveProject(makeProject('recovered'))).toEqual({ ok: true });
    await store.flush();

    expect(store.getLastWriteError()).toBeNull();
    expect(observed).toHaveLength(2);

    // 4. Another failure followed by resetCache() clears getLastWriteError(), and unsub works.
    injectedError = new Error('Transient failure before reset');
    unsub();
    expect(store.saveProject(makeProject('fail-again'))).toEqual({ ok: true });
    await store.flush();
    expect(store.getLastWriteError()).toMatchObject({ ok: false, code: 'WRITE_FAILED' });
    expect(observed).toHaveLength(2); // unsubscribed!

    store.resetCache();
    expect(store.getLastWriteError()).toBeNull();
    store.dispose();
  });

  it('surfaces STORE_CORRUPT from pre-hydration sync saveProject without modifying the corrupt IDB root', async () => {
    const idb = new IDBFactory();
    await idbWriteEnvelope(idb, 'corrupt-pre-sync-sb', { corruptRoot: 'do-not-overwrite' });

    const store = createProjectStore(
      makeOptions({ dbName: 'corrupt-pre-sync-sb', indexedDB: idb }),
    );
    const errors: WriteErrorResult[] = [];
    store.onPersistenceError((err) => errors.push(err));

    expect(store.saveProject(makeProject('attempt-before-hydrate'))).toEqual({ ok: true });
    expect(store.isHydrated()).toBe(false);
    await store.flush();

    expect(store.getLastWriteError()).toMatchObject({ ok: false, code: 'STORE_CORRUPT' });
    expect(errors).toHaveLength(1);
    expect(errors[0].code).toBe('STORE_CORRUPT');

    // Corrupt payload in IDB was NOT touched.
    expect(await idbReadEnvelope(idb, 'corrupt-pre-sync-sb')).toEqual({
      corruptRoot: 'do-not-overwrite',
    });
    store.dispose();
  });

  it('also surfaces errors via getLastWriteError & onPersistenceError in localStorage fallback mode', () => {
    const { storage } = makeFakeStorage();
    const quotaStorage: Storage = {
      ...storage,
      setItem: () => {
        throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      },
    };
    const store = createProjectStore(
      makeOptions({ indexedDB: null, storage: quotaStorage, legacyLocalStorageKey: 'fb:projects' }),
    );
    const errors: WriteErrorResult[] = [];
    store.onPersistenceError((err) => errors.push(err));

    const res = store.saveProject(makeProject('ls-quota'));
    expect(res).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });
    expect(store.getLastWriteError()).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });
    expect(errors).toHaveLength(1);

    store.resetCache();
    expect(store.getLastWriteError()).toBeNull();
    store.dispose();
  });
});
