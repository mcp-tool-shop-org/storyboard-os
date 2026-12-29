// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — idb.ts ──────────────────────────────────────────
//
// Minimal, zero-dependency Promise wrapper over browser IndexedDB.
// Opens and closes cleanly per operation (and handles `onversionchange`) so
// multi-tab upgrades and test teardowns never deadlock on open connections.
//
// Schema layout (DB_VERSION = 2):
//   - `store` object store:
//       - `'header'`   → `StoreHeader` (`layoutVersion: 2`, `schemaVersion`, `quarantinedEntries`)
//       - `'meta'`     → `StoreMeta` (legacy localStorage migration provenance)
//       - `'envelope'` → legacy v1 monolithic `StoreEnvelope` (or untouched corrupt root)
//   - `projects` object store:
//       - keyed by `project.id` → individual project records (`O(1)` per-project writes)
// ─────────────────────────────────────────────────────────────────────────────

import type { ProjectDelta, StoreHeader, StoreMeta } from './types';

export const IDB_SCHEMA_VERSION = 2;
const STORE_NAME = 'store';
const PROJECTS_STORE_NAME = 'projects';
const ENVELOPE_KEY = 'envelope';
const META_KEY = 'meta';
const HEADER_KEY = 'header';

export interface IdbStartupState {
  legacyEnvelope: unknown;
  meta: StoreMeta | undefined;
  header: unknown;
  projects: unknown[];
}

export interface IdbMigrateToV2Payload {
  header: StoreHeader;
  projects: ReadonlyArray<{ id: string; value: unknown }>;
  deleteLegacyEnvelope?: boolean;
  meta?: StoreMeta;
}

export interface IdbProjectsByIdsResult {
  legacyEnvelope: unknown;
  header: unknown;
  projects: Map<string, unknown>;
}

export interface PreHydrationCommitResult {
  headerWritten: boolean;
  headerSchemaVersion?: number;
}

function isReadableLegacyEnvelope(value: unknown): boolean {
  if (Array.isArray(value)) return true;
  if (typeof value === 'object' && value !== null) {
    const rec = value as Record<string, unknown>;
    return (
      typeof rec.schemaVersion === 'number' &&
      Number.isFinite(rec.schemaVersion) &&
      Array.isArray(rec.projects)
    );
  }
  return false;
}

function makeStoreCorruptError(): Error & { code: 'STORE_CORRUPT' } {
  return Object.assign(
    new Error(
      'Browser storage is corrupt and cannot be updated safely. ' +
        'Open Projects to export what you can, then clear site data for this origin and re-import.',
    ),
    { name: 'StoreCorruptError', code: 'STORE_CORRUPT' as const },
  );
}

function isValidStoreHeader(value: unknown): value is StoreHeader {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return (
    rec.layoutVersion === 2 &&
    typeof rec.schemaVersion === 'number' &&
    Number.isFinite(rec.schemaVersion) &&
    Array.isArray(rec.quarantinedEntries)
  );
}

function attachReqError(req: IDBRequest, fail: (err: unknown) => void): void {
  req.onerror = () => fail(req.error ?? new Error('IndexedDB request failed'));
}

function openDb(factory: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = factory.open(dbName, IDB_SCHEMA_VERSION);
    } catch (err) {
      reject(err);
      return;
    }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(PROJECTS_STORE_NAME)) {
        db.createObjectStore(PROJECTS_STORE_NAME);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked by another tab'));
  });
}

async function withTransaction<T>(
  factory: IDBFactory,
  dbName: string,
  storeNames: string | string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction, fail: (err: unknown) => void) => () => T,
): Promise<T> {
  const db = await openDb(factory, dbName);
  try {
    return await new Promise<T>((resolve, reject) => {
      let settled = false;
      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        reject(err);
      };

      let tx: IDBTransaction;
      let readResult: () => T;
      try {
        tx = db.transaction(storeNames, mode);
        readResult = fn(tx, fail);
      } catch (err) {
        fail(err);
        return;
      }

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(readResult());
      };
      const txFail = () => fail(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onerror = txFail;
      tx.onabort = txFail;
    });
  } finally {
    db.close();
  }
}

async function withStore<T>(
  factory: IDBFactory,
  dbName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return withTransaction<T>(factory, dbName, STORE_NAME, mode, (tx, fail) => {
    const req = fn(tx.objectStore(STORE_NAME));
    let value: T;
    let hasResult = false;
    req.onsuccess = () => {
      value = req.result;
      hasResult = true;
    };
    attachReqError(req, fail);
    return () => (hasResult ? value : (undefined as unknown as T));
  });
}

/**
 * Fetch startup hydration state (legacy envelope, migration metadata, v2 header,
 * and all per-project records) inside ONE `readonly` IndexedDB transaction.
 */
export function idbReadStartupState(
  factory: IDBFactory,
  dbName: string,
): Promise<IdbStartupState> {
  return withTransaction<IdbStartupState>(
    factory,
    dbName,
    [STORE_NAME, PROJECTS_STORE_NAME],
    'readonly',
    (tx, fail) => {
      const store = tx.objectStore(STORE_NAME);
      const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

      let legacyEnvelope: unknown;
      let rawMeta: unknown;
      let header: unknown;
      let projects: unknown[] = [];

      const envReq = store.get(ENVELOPE_KEY);
      envReq.onsuccess = () => { legacyEnvelope = envReq.result; };
      attachReqError(envReq, fail);

      const metaReq = store.get(META_KEY);
      metaReq.onsuccess = () => { rawMeta = metaReq.result; };
      attachReqError(metaReq, fail);

      const headerReq = store.get(HEADER_KEY);
      headerReq.onsuccess = () => { header = headerReq.result; };
      attachReqError(headerReq, fail);

      const projReq = projectsStore.getAll();
      projReq.onsuccess = () => { projects = Array.isArray(projReq.result) ? projReq.result : []; };
      attachReqError(projReq, fail);

      return () => ({
        legacyEnvelope,
        meta: rawMeta && typeof rawMeta === 'object' ? (rawMeta as StoreMeta) : undefined,
        header,
        projects,
      });
    },
  );
}

/**
 * Persist a coalesced batch of per-project `put`/`delete` deltas in a single
 * `readwrite` transaction without reading, cloning, or rewriting sibling projects.
 * When `header` is supplied, updates `'header'` and clears any legacy `'envelope'`
 * in the same atomic transaction.
 */
export function idbCommitProjectDeltas(
  factory: IDBFactory,
  dbName: string,
  deltas: ReadonlyMap<string, ProjectDelta>,
  header?: StoreHeader,
): Promise<void> {
  const storeNames: string | string[] = header
    ? [STORE_NAME, PROJECTS_STORE_NAME]
    : PROJECTS_STORE_NAME;

  return withTransaction<void>(factory, dbName, storeNames, 'readwrite', (tx, fail) => {
    const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

    for (const delta of deltas.values()) {
      const req =
        delta.kind === 'put'
          ? projectsStore.put(delta.project, delta.id)
          : projectsStore.delete(delta.id);
      attachReqError(req, fail);
    }

    if (header) {
      const store = tx.objectStore(STORE_NAME);
      attachReqError(store.put(header, HEADER_KEY), fail);
      attachReqError(store.delete(ENVELOPE_KEY), fail);
    }

    return () => undefined;
  });
}

/**
 * Safely persist per-project deltas queued BEFORE `hydrate()` completes.
 * Inspects the existing `'envelope'` and `'header'` records inside the same
 * `readwrite` transaction so pre-hydration writes NEVER wipe sibling projects,
 * quarantined entries, v1 legacy envelopes, or corrupt store roots:
 *   - Corrupt v1 envelope or corrupt v2 header → aborts with `STORE_CORRUPT`
 *   - Valid v2 header → writes ONLY the per-ID deltas to `'projects'`
 *   - Valid v1 legacy envelope → stages per-ID deltas in `'projects'` while
 *     leaving `'envelope'` untouched for `hydrate()` to migrate + overlay
 *   - Empty database → writes deltas to `'projects'` and optionally initializes
 *     `'header'` when `fallbackHeaderIfEmpty` is supplied
 */
export function idbCommitPreHydrationDeltas(
  factory: IDBFactory,
  dbName: string,
  deltas: ReadonlyMap<string, ProjectDelta>,
  fallbackHeaderIfEmpty?: StoreHeader,
): Promise<PreHydrationCommitResult> {
  return withTransaction<PreHydrationCommitResult>(
    factory,
    dbName,
    [STORE_NAME, PROJECTS_STORE_NAME],
    'readwrite',
    (tx, fail) => {
      const store = tx.objectStore(STORE_NAME);
      const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

      let legacyEnvelope: unknown;
      let header: unknown;
      let remainingReads = 2;
      let headerWritten = false;
      let headerSchemaVersion: number | undefined;

      const applyDeltas = () => {
        for (const delta of deltas.values()) {
          const req =
            delta.kind === 'put'
              ? projectsStore.put(delta.project, delta.id)
              : projectsStore.delete(delta.id);
          attachReqError(req, fail);
        }
      };

      const abortCorrupt = () => {
        fail(makeStoreCorruptError());
        try {
          tx.abort();
        } catch {
          // Ignore if transaction already ended.
        }
      };

      const applyAfterInspect = () => {
        remainingReads -= 1;
        if (remainingReads > 0) return;

        if (legacyEnvelope !== undefined) {
          if (!isReadableLegacyEnvelope(legacyEnvelope)) {
            abortCorrupt();
            return;
          }
          applyDeltas();
          return;
        }

        if (header !== undefined) {
          if (!isValidStoreHeader(header)) {
            abortCorrupt();
            return;
          }
          applyDeltas();
          return;
        }

        applyDeltas();
        if (fallbackHeaderIfEmpty) {
          attachReqError(store.put(fallbackHeaderIfEmpty, HEADER_KEY), fail);
          headerWritten = true;
          headerSchemaVersion = fallbackHeaderIfEmpty.schemaVersion;
        }
      };

      const envReq = store.get(ENVELOPE_KEY);
      envReq.onsuccess = () => {
        legacyEnvelope = envReq.result;
        applyAfterInspect();
      };
      attachReqError(envReq, fail);

      const headerReq = store.get(HEADER_KEY);
      headerReq.onsuccess = () => {
        header = headerReq.result;
        applyAfterInspect();
      };
      attachReqError(headerReq, fail);

      return () => ({ headerWritten, headerSchemaVersion });
    },
  );
}

/**
 * Fetch specific project records by ID alongside the v2 header and legacy
 * envelope sentinel in ONE `readonly` transaction (used for O(k) cross-tab sync).
 */
export function idbReadProjectsByIds(
  factory: IDBFactory,
  dbName: string,
  ids: ReadonlyArray<string>,
): Promise<IdbProjectsByIdsResult> {
  return withTransaction<IdbProjectsByIdsResult>(
    factory,
    dbName,
    [STORE_NAME, PROJECTS_STORE_NAME],
    'readonly',
    (tx, fail) => {
      const store = tx.objectStore(STORE_NAME);
      const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

      let legacyEnvelope: unknown;
      let header: unknown;
      const projects = new Map<string, unknown>();

      const envReq = store.get(ENVELOPE_KEY);
      envReq.onsuccess = () => { legacyEnvelope = envReq.result; };
      attachReqError(envReq, fail);

      const headerReq = store.get(HEADER_KEY);
      headerReq.onsuccess = () => { header = headerReq.result; };
      attachReqError(headerReq, fail);

      for (const id of new Set(ids)) {
        const req = projectsStore.get(id);
        req.onsuccess = () => { projects.set(id, req.result); };
        attachReqError(req, fail);
      }

      return () => ({ legacyEnvelope, header, projects });
    },
  );
}

/**
 * Migrate a v1 monolithic envelope (or legacy localStorage store) into the v2
 * per-project layout inside a single atomic `readwrite` transaction.
 */
export function idbMigrateToV2(
  factory: IDBFactory,
  dbName: string,
  payload: IdbMigrateToV2Payload,
): Promise<void> {
  return withTransaction<void>(
    factory,
    dbName,
    [STORE_NAME, PROJECTS_STORE_NAME],
    'readwrite',
    (tx, fail) => {
      const store = tx.objectStore(STORE_NAME);
      const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

      attachReqError(projectsStore.clear(), fail);

      for (const item of payload.projects) {
        attachReqError(projectsStore.put(item.value, item.id), fail);
      }

      attachReqError(store.put(payload.header, HEADER_KEY), fail);

      if (payload.deleteLegacyEnvelope) {
        attachReqError(store.delete(ENVELOPE_KEY), fail);
      }

      if (payload.meta) {
        attachReqError(store.put(payload.meta, META_KEY), fail);
      }

      return () => undefined;
    },
  );
}

/**
 * Read the full logical envelope from IndexedDB in a single `readonly` transaction.
 * Returns raw legacy `'envelope'` if present (e.g. corrupt v1 root), otherwise
 * reconstructs `{ schemaVersion, projects }` losslessly from the v2 `'header'`
 * and `'projects'` object store (including any quarantined records).
 */
export async function idbReadEnvelope(factory: IDBFactory, dbName: string): Promise<unknown> {
  const { legacyEnvelope, header, projects } = await idbReadStartupState(factory, dbName);
  if (legacyEnvelope !== undefined) return legacyEnvelope;
  if (header !== undefined) {
    if (isValidStoreHeader(header)) {
      return {
        schemaVersion: header.schemaVersion,
        projects: [...projects, ...header.quarantinedEntries],
      };
    }
    return header;
  }
  return undefined;
}

/**
 * Write a raw monolithic envelope into `'envelope'` and clear any v2 `'header'`
 * and `'projects'` entries atomically (preserves legacy seeding & recovery API).
 */
export function idbWriteEnvelope(
  factory: IDBFactory,
  dbName: string,
  envelope: unknown,
): Promise<void> {
  return withTransaction<void>(
    factory,
    dbName,
    [STORE_NAME, PROJECTS_STORE_NAME],
    'readwrite',
    (tx, fail) => {
      const store = tx.objectStore(STORE_NAME);
      const projectsStore = tx.objectStore(PROJECTS_STORE_NAME);

      attachReqError(projectsStore.clear(), fail);
      attachReqError(store.delete(HEADER_KEY), fail);
      attachReqError(store.put(envelope, ENVELOPE_KEY), fail);

      return () => undefined;
    },
  );
}

export function idbReadMeta(factory: IDBFactory, dbName: string): Promise<StoreMeta | undefined> {
  return withStore(factory, dbName, 'readonly', (store) => store.get(META_KEY)).then((val) =>
    val && typeof val === 'object' ? (val as StoreMeta) : undefined,
  );
}

export function idbWriteMeta(
  factory: IDBFactory,
  dbName: string,
  meta: StoreMeta,
): Promise<void> {
  return withStore(factory, dbName, 'readwrite', (store) => store.put(meta, META_KEY)).then(
    () => undefined,
  );
}

export function idbDeleteDatabase(factory: IDBFactory, dbName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = factory.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB delete blocked'));
  });
}
