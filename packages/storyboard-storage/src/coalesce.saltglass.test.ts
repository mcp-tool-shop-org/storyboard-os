// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — coalesce.saltglass.test.ts ─────────────────────
//
// Project Saltglass verification suite for Single-Flight IndexedDB Rapid-Undo
// Write Coalescing (`createSingleFlightWriteQueue` + `createProjectStore`) and
// `@storyboard-os/storage` Project Pack negative seawalls.
// ─────────────────────────────────────────────────────────────────────────────

import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory as FakeIDBFactory } from 'fake-indexeddb';
import {
  createProjectStore,
  createSingleFlightWriteQueue,
  exportProjectPack,
  idbReadEnvelope,
  idbWriteEnvelope,
  isValidSingleBoardProject,
  parseProjectPack,
  softSanitizeSingleBoardProject,
  type ProjectStoreOptions,
  type StoreEnvelope,
  type StoredProjectBase,
  type WriteResult,
} from './index';

interface SaltglassFrame {
  id: string;
  type: string;
  title: string;
  summary: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  content: Record<string, unknown>;
  annotations: unknown[];
}

interface SaltglassProject extends StoredProjectBase {
  storyboard: {
    id: string;
    title: string;
    frames: SaltglassFrame[];
    connections: Array<{ id: string; fromFrameId: string; toFrameId: string; type: string }>;
  };
  progress: {
    frames: Record<string, { checklist: Record<string, boolean>; testCriteria: Record<string, boolean> }>;
  };
}

function makeSaltglassProject(id: string, rev: number, overrides: Partial<SaltglassProject> = {}): SaltglassProject {
  return {
    id,
    title: `Saltglass Sluice Revision #${rev}`,
    createdAt: '2026-12-17T00:00:00.000Z',
    updatedAt: `2026-12-17T00:00:${String(rev).padStart(2, '0')}.000Z`,
    storyboard: {
      id: `sb-${id}`,
      title: `Saltglass Belfry (${rev})`,
      frames: [
        {
          id: `${id}-hook`,
          type: 'hook',
          title: `Sluice Gate Step ${rev}`,
          summary: 'Rapid Ctrl+Z undo cadence verification beat',
          position: { x: 80, y: 80 },
          size: { width: 280, height: 168 },
          content: { stateChanges: [`flag:undo_step=${rev}`] },
          annotations: [],
        },
      ],
      connections: [],
    },
    progress: { frames: { [`${id}-hook`]: { checklist: { '0': true }, testCriteria: {} } } },
    ...overrides,
  };
}

/**
 * Deterministic timer-driven IDBFactory stub whose `readwrite` transaction
 * takes an exact `writeLatencyMs` under fake timers, while `readonly` opens
 * and reads complete on microtasks so `hydrate()` reads committed state cleanly.
 */
function createTimedIdbStub(options: {
  writeLatencyMs: number;
  shouldThrowOnPut?: (key: string, value: unknown, writeIndex: number) => Error | null;
}) {
  const databases = new Map<string, Map<string, Map<string, unknown>>>();
  const committedProjects: SaltglassProject[] = [];
  let readwriteTransactions = 0;
  let activeReadwrites = 0;
  let maxConcurrentReadwrites = 0;

  const factory = {
    open(dbName: string) {
      const openReq: Record<string, unknown> = {};
      queueMicrotask(() => {
        let stores = databases.get(dbName);
        const isNew = !stores;
        if (!stores) {
          stores = new Map<string, Map<string, unknown>>();
          databases.set(dbName, stores);
        }
        const db = {
          objectStoreNames: {
            contains: (n: string) => stores!.has(n),
          },
          createObjectStore: (n: string) => {
            if (!stores!.has(n)) stores!.set(n, new Map<string, unknown>());
            return {};
          },
          transaction: (_storeNames: string | string[], mode: IDBTransactionMode) => {
            const tx: Record<string, unknown> = {};
            const writeOps: Array<{
              storeName: string;
              op: 'put' | 'delete' | 'clear';
              key?: string;
              value?: unknown;
              req: Record<string, unknown>;
            }> = [];
            let readonlyPending = 0;
            let readonlyScheduled = false;

            const scheduleReadonlyComplete = () => {
              if (readonlyScheduled) return;
              readonlyScheduled = true;
              queueMicrotask(() => {
                if (readonlyPending === 0) {
                  (tx.oncomplete as (() => void) | undefined)?.();
                }
              });
            };

            if (mode === 'readwrite') {
              readwriteTransactions += 1;
              const writeIndex = readwriteTransactions;
              activeReadwrites += 1;
              maxConcurrentReadwrites = Math.max(maxConcurrentReadwrites, activeReadwrites);

              setTimeout(() => {
                activeReadwrites -= 1;
                for (const op of writeOps) {
                  if (op.op === 'put') {
                    const injectedErr =
                      options.shouldThrowOnPut?.(op.key ?? '', op.value, writeIndex) ?? null;
                    if (injectedErr) {
                      op.req.error = injectedErr;
                      tx.error = injectedErr;
                      (op.req.onerror as (() => void) | undefined)?.();
                      return;
                    }
                  }
                }
                for (const op of writeOps) {
                  let target = stores!.get(op.storeName);
                  if (!target) {
                    target = new Map<string, unknown>();
                    stores!.set(op.storeName, target);
                  }
                  if (op.op === 'clear') {
                    target.clear();
                    op.req.result = undefined;
                  } else if (op.op === 'delete') {
                    target.delete(op.key!);
                    op.req.result = undefined;
                  } else {
                    const cloned = JSON.parse(JSON.stringify(op.value)) as unknown;
                    target.set(op.key!, cloned);
                    if (op.storeName === 'projects') {
                      committedProjects.push(cloned as SaltglassProject);
                    }
                    op.req.result = op.key;
                  }
                  (op.req.onsuccess as (() => void) | undefined)?.();
                }
                (tx.oncomplete as (() => void) | undefined)?.();
              }, options.writeLatencyMs);
            }

            tx.objectStore = (storeName: string) => {
              const getMap = () => {
                let target = stores!.get(storeName);
                if (!target) {
                  target = new Map<string, unknown>();
                  stores!.set(storeName, target);
                }
                return target;
              };
              return {
                get(key: string) {
                  const req: Record<string, unknown> = {};
                  readonlyPending += 1;
                  queueMicrotask(() => {
                    req.result = getMap().get(key);
                    (req.onsuccess as (() => void) | undefined)?.();
                    readonlyPending -= 1;
                    scheduleReadonlyComplete();
                  });
                  return req;
                },
                getAll() {
                  const req: Record<string, unknown> = {};
                  readonlyPending += 1;
                  queueMicrotask(() => {
                    req.result = Array.from(getMap().values());
                    (req.onsuccess as (() => void) | undefined)?.();
                    readonlyPending -= 1;
                    scheduleReadonlyComplete();
                  });
                  return req;
                },
                put(value: unknown, key: string) {
                  const req: Record<string, unknown> = {};
                  writeOps.push({ storeName, op: 'put', key, value, req });
                  return req;
                },
                delete(key: string) {
                  const req: Record<string, unknown> = {};
                  writeOps.push({ storeName, op: 'delete', key, req });
                  return req;
                },
                clear() {
                  const req: Record<string, unknown> = {};
                  writeOps.push({ storeName, op: 'clear', req });
                  return req;
                },
              };
            };
            return tx;
          },
          close: () => {},
        };

        openReq.result = db;
        if (isNew) {
          (openReq.onupgradeneeded as (() => void) | undefined)?.();
        }
        (openReq.onsuccess as (() => void) | undefined)?.();
      });
      return openReq;
    },
  } as unknown as IDBFactory;

  return {
    factory,
    getReadwriteCount: () => readwriteTransactions,
    getMaxConcurrentReadwrites: () => maxConcurrentReadwrites,
    getCommittedProjects: () => committedProjects,
  };
}

function makeSaltglassStoreOptions(
  overrides: Partial<ProjectStoreOptions<SaltglassProject>> = {},
): ProjectStoreOptions<SaltglassProject> {
  return {
    dbName: 'saltglass-rpg-sb',
    domain: 'rpg',
    currentSchemaVersion: 1,
    validate: (value) =>
      isValidSingleBoardProject(value)
        ? { valid: true, errors: [] }
        : { valid: false, errors: [{ code: 'INVALID_PROJECT', message: 'Invalid project shape' }] },
    softSanitizeNewer: (raw) => softSanitizeSingleBoardProject<SaltglassProject>(raw),
    indexedDB: new FakeIDBFactory(),
    storage: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Project Saltglass — Single-Flight IndexedDB Rapid-Undo Write Coalescing', () => {
  it('coalesces 25 mutations at 8 ms intervals (0..192 ms) against 35 ms IDB latency into exact 7 transactions [1, 5, 9, 14, 18, 22, 25] (72.0% reduction, 245 ms drain) on direct queue', async () => {
    vi.useFakeTimers();
    const startClock = Date.now();
    const committedRevisions: number[] = [];
    let activeWrites = 0;
    let maxConcurrent = 0;

    const queue = createSingleFlightWriteQueue<{ revision: number; envelope: StoreEnvelope }>(
      async (payload) => {
        activeWrites += 1;
        maxConcurrent = Math.max(maxConcurrent, activeWrites);
        await new Promise<void>((resolve) => setTimeout(resolve, 35));
        activeWrites -= 1;
        committedRevisions.push(payload.revision);
      },
    );

    const resultsPromises: Array<Promise<WriteResult>> = [];
    for (let rev = 1; rev <= 25; rev++) {
      const p = makeSaltglassProject('saltglass', rev);
      resultsPromises.push(
        queue.enqueue({
          revision: rev,
          envelope: { schemaVersion: 1, projects: [p] },
        }),
      );
      expect(queue.isInFlight()).toBe(true);
      if (rev < 25) {
        await vi.advanceTimersByTimeAsync(8);
      }
    }

    // At t = 192 ms (24 * 8 ms), revision #25 has been enqueued while tx #6 (#22, 175..210 ms) is in flight.
    expect(Date.now() - startClock).toBe(192);

    // Advance remaining 53 ms (192 -> 245 ms) to drain tx #6 (at 210 ms) and final tx #7 (#25 at 245 ms).
    const flushDone = queue.flush();
    await vi.advanceTimersByTimeAsync(53);
    await flushDone;

    const results = await Promise.all(resultsPromises);
    expect(results).toHaveLength(25);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(queue.isInFlight()).toBe(false);
    expect(maxConcurrent).toBe(1);

    // Exact 7 transactions [1, 5, 9, 14, 18, 22, 25] <= 8 ceiling = 72.0% reduction (245 ms vs 875 ms FIFO)
    expect(committedRevisions.length).toBeLessThanOrEqual(8);
    expect(committedRevisions).toEqual([1, 5, 9, 14, 18, 22, 25]);

    const metrics = queue.getMetrics();
    expect(metrics).toEqual({
      enqueuedCount: 25,
      committedCount: 7,
      coalescedCount: 18,
    });
    const writeReductionPct = (metrics.coalescedCount / metrics.enqueuedCount) * 100;
    expect(writeReductionPct).toBeCloseTo(72.0, 5);
    expect(Date.now() - startClock).toBe(245);

    queue.reset();
    expect(queue.getMetrics()).toEqual({ enqueuedCount: 0, committedCount: 0, coalescedCount: 0 });
  });

  it('proves real createProjectStore Rapid-Undo burst (25 saves @ 8 ms vs 35 ms IDB) commits <= 8 transactions and persists final revision #25 intact', async () => {
    vi.useFakeTimers();
    const timedIdb = createTimedIdbStub({ writeLatencyMs: 35 });
    const store = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    await store.hydrate();

    const asyncResults: Array<Promise<WriteResult>> = [];
    for (let rev = 1; rev <= 25; rev++) {
      const project = makeSaltglassProject('saltglass-quest', rev);
      if (rev % 2 === 1) {
        expect(store.saveProject(project)).toEqual({ ok: true });
      } else {
        asyncResults.push(store.saveProjectAsync(project));
      }
      // Synchronous cache always reflects latest Rapid-Undo step immediately.
      expect(store.getProject('saltglass-quest')?.title).toBe(`Saltglass Sluice Revision #${rev}`);
      if (rev < 25) {
        await vi.advanceTimersByTimeAsync(8);
      }
    }

    const flushPromise = store.flush();
    await vi.advanceTimersByTimeAsync(60);
    await flushPromise;

    const settled = await Promise.all(asyncResults);
    expect(settled.every((r) => r.ok)).toBe(true);
    expect(timedIdb.getMaxConcurrentReadwrites()).toBe(1);
    expect(timedIdb.getReadwriteCount()).toBeLessThanOrEqual(8);
    expect(timedIdb.getReadwriteCount()).toBe(7);

    const committedTitles = timedIdb.getCommittedProjects().map((p) => p.title);
    expect(committedTitles).toEqual([
      'Saltglass Sluice Revision #1',
      'Saltglass Sluice Revision #5',
      'Saltglass Sluice Revision #9',
      'Saltglass Sluice Revision #14',
      'Saltglass Sluice Revision #18',
      'Saltglass Sluice Revision #22',
      'Saltglass Sluice Revision #25',
    ]);

    // Fresh store instance hydrating from the same IDB sees final revision #25 intact.
    const reader = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    const hydrated = await reader.hydrate();
    expect(hydrated).toHaveLength(1);
    expect(hydrated[0].title).toBe('Saltglass Sluice Revision #25');
    expect(hydrated[0].storyboard.frames[0].content).toEqual({
      stateChanges: ['flag:undo_step=25'],
    });
  });

  it('preserves interleaved saveProject + deleteProject across multiple projects under single-flight coalescing', async () => {
    vi.useFakeTimers();
    const timedIdb = createTimedIdbStub({ writeLatencyMs: 35 });
    const store = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    await store.hydrate();

    // Interleave multi-project saves and deletes while tx #1 is in flight
    expect(store.saveProject(makeSaltglassProject('proj-alpha', 1))).toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(5);
    expect(store.saveProject(makeSaltglassProject('proj-ephemeral', 1))).toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(5);
    expect(store.saveProject(makeSaltglassProject('proj-gamma', 1))).toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(5);
    expect(store.deleteProject('proj-ephemeral')).toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(5);
    const finalAlphaPromise = store.saveProjectAsync(makeSaltglassProject('proj-alpha', 9));

    const flushPromise = store.flush();
    await vi.advanceTimersByTimeAsync(80);
    await flushPromise;
    expect(await finalAlphaPromise).toEqual({ ok: true });

    // Coalesced 5 rapid interleaved operations into just 2 IDB writes (tx #1 + coalesced final snapshot)
    expect(timedIdb.getReadwriteCount()).toBe(2);

    const reader = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    const persisted = await reader.hydrate();
    expect(persisted.map((p) => p.id).sort()).toEqual(['proj-alpha', 'proj-gamma']);
    expect(reader.getProject('proj-ephemeral')).toBeUndefined();
    expect(reader.getProject('proj-alpha')?.title).toBe('Saltglass Sluice Revision #9');
  });

  it('recovers cleanly after transient QUOTA_EXCEEDED and WRITE_FAILED errors without killing drainLoop', async () => {
    vi.useFakeTimers();
    let failMode: 'quota' | 'generic' | 'none' = 'quota';
    const timedIdb = createTimedIdbStub({
      writeLatencyMs: 20,
      shouldThrowOnPut: () => {
        if (failMode === 'quota') {
          return Object.assign(new Error('QuotaExceededError: disk limit reached'), {
            name: 'QuotaExceededError',
          });
        }
        if (failMode === 'generic') {
          return new Error('Transient IndexedDB I/O lock');
        }
        return null;
      },
    });

    const store = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    await store.hydrate();

    // 1. First burst hits QUOTA_EXCEEDED — both coalesced waiters receive QUOTA_EXCEEDED cleanly
    const q1 = store.saveProjectAsync(makeSaltglassProject('heavy-1', 1));
    const q2 = store.saveProjectAsync(makeSaltglassProject('heavy-2', 1));
    await vi.advanceTimersByTimeAsync(50);
    const [r1, r2] = await Promise.all([q1, q2]);
    expect(r1).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });
    expect(r2).toMatchObject({ ok: false, code: 'QUOTA_EXCEEDED' });

    // 2. Transient generic I/O failure maps to WRITE_FAILED without breaking queue
    failMode = 'generic';
    const ioFailPromise = store.saveProjectAsync(makeSaltglassProject('heavy-1', 2));
    await vi.advanceTimersByTimeAsync(25);
    expect(await ioFailPromise).toMatchObject({ ok: false, code: 'WRITE_FAILED' });

    // 3. Quota clears when deleteProjectAsync frees `heavy-2` and updates `heavy-1`
    failMode = 'none';
    const delPromise = store.deleteProjectAsync('heavy-2');
    const recoverySavePromise = store.saveProjectAsync(makeSaltglassProject('heavy-1', 3));
    await vi.advanceTimersByTimeAsync(50);
    await store.flush();

    expect(await delPromise).toEqual({ ok: true });
    expect(await recoverySavePromise).toEqual({ ok: true });

    const reader = createProjectStore(makeSaltglassStoreOptions({ indexedDB: timedIdb.factory }));
    const recovered = await reader.hydrate();
    expect(recovered.map((p) => ({ id: p.id, title: p.title }))).toEqual([
      { id: 'heavy-1', title: 'Saltglass Sluice Revision #3' },
    ]);
  });

  it('fails closed with STORE_CORRUPT on corrupt store roots without wiping raw storage', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fakeIdb = new FakeIDBFactory();
    await idbWriteEnvelope(fakeIdb, 'saltglass-rpg-sb', { brokenRoot: 'corrupt-saltglass-payload' });

    const store = createProjectStore(makeSaltglassStoreOptions({ indexedDB: fakeIdb }));
    const hydrated = await store.hydrate();
    expect(hydrated).toEqual([]);
    expect(store.getLastReadWarning()?.code).toBe('STORE_UNREADABLE');

    expect(store.saveProject(makeSaltglassProject('refused-1', 1))).toMatchObject({
      ok: false,
      code: 'STORE_CORRUPT',
    });
    expect(await store.saveProjectAsync(makeSaltglassProject('refused-2', 1))).toMatchObject({
      ok: false,
      code: 'STORE_CORRUPT',
    });
    expect(store.deleteProject('any-id')).toMatchObject({
      ok: false,
      code: 'STORE_CORRUPT',
    });
    expect(await store.deleteProjectAsync('any-id')).toMatchObject({
      ok: false,
      code: 'STORE_CORRUPT',
    });

    // Underlying corrupt payload remains untouched for raw backup export.
    expect(await idbReadEnvelope(fakeIdb, 'saltglass-rpg-sb')).toEqual({
      brokenRoot: 'corrupt-saltglass-payload',
    });
    warnSpy.mockRestore();
  });
});

describe('Project Saltglass — @storyboard-os/storage parseProjectPack negative seawalls', () => {
  it('rejects .storyboard-patch.json proposals, C4 handoffs, and cross-vertical packs cleanly', async () => {
    const fakeIdb = new FakeIDBFactory();
    const rpgStore = createProjectStore(makeSaltglassStoreOptions({ indexedDB: fakeIdb }));
    await rpgStore.hydrate();

    // 1. .storyboard-patch.json (`kind: 'storyboard-patch-proposal'`) -> PATCH_PROPOSAL_REQUIRES_REVIEW
    const patchProposalJson = JSON.stringify({
      kind: 'storyboard-patch-proposal',
      schemaVersion: 1,
      domain: 'rpg',
      projectId: 'saltglass-quest',
      basePackDigest: '0123456789abcdef',
      baseUpdatedAt: '2026-12-17T00:00:00.000Z',
      createdAt: '2026-12-17T00:01:00.000Z',
      variants: [],
    });
    const patchParsed = parseProjectPack<SaltglassProject>(patchProposalJson, {
      domain: 'rpg',
      currentSchemaVersion: 1,
      validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
    });
    expect(patchParsed.ok).toBe(false);
    if (!patchParsed.ok) {
      expect(patchParsed.warning.code).toBe('PATCH_PROPOSAL_REQUIRES_REVIEW');
    }
    const patchImported = await rpgStore.importProjectPack(patchProposalJson);
    expect(patchImported.ok).toBe(false);
    if (!patchImported.ok) {
      expect(patchImported.warning.code).toBe('PATCH_PROPOSAL_REQUIRES_REVIEW');
    }

    // 2. C4 Handoff (`formatVersion: 1` without Project Pack envelope) -> HANDOFF_NOT_PROJECT_PACK
    const c4HandoffJson = JSON.stringify({
      formatVersion: 1,
      id: 'saltglass-handoff',
      title: 'Saltglass Sluice Handoff',
      beats: [],
    });
    const handoffParsed = parseProjectPack<SaltglassProject>(c4HandoffJson, {
      domain: 'rpg',
      currentSchemaVersion: 1,
      validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
    });
    expect(handoffParsed.ok).toBe(false);
    if (!handoffParsed.ok) {
      expect(handoffParsed.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
    }
    const handoffImported = await rpgStore.importProjectPack(c4HandoffJson);
    expect(handoffImported.ok).toBe(false);
    if (!handoffImported.ok) {
      expect(handoffImported.warning.code).toBe('HANDOFF_NOT_PROJECT_PACK');
    }

    // 3. Cross-vertical domain mismatch (`marketing` pack loaded into `rpg` store) -> rejected
    const marketingPack = exportProjectPack(makeSaltglassProject('mkt-campaign', 1), {
      domain: 'marketing',
      schemaVersion: 1,
    });
    const crossDomainParsed = parseProjectPack<SaltglassProject>(JSON.stringify(marketingPack), {
      domain: 'rpg',
      currentSchemaVersion: 1,
      validate: (v) => ({ valid: isValidSingleBoardProject(v), errors: [] }),
    });
    expect(crossDomainParsed.ok).toBe(false);
    if (!crossDomainParsed.ok) {
      expect(crossDomainParsed.warning.code).toBe('RECORDS_DROPPED');
      expect(crossDomainParsed.warning.message).toContain('"marketing"');
      expect(crossDomainParsed.warning.message).toContain('"rpg"');
    }
    const crossDomainImported = await rpgStore.importProjectPack(JSON.stringify(marketingPack));
    expect(crossDomainImported.ok).toBe(false);
    expect(rpgStore.listProjects()).toEqual([]);
  });
});
