// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — store.ts ────────────────────────────────────────
//
// Parameterized project store factory with:
//   - IndexedDB v2 per-project primary backend (each project persisted under its
//     own key in the `projects` object store; O(1) single-project writes with
//     automatic lossless migration from v1 monolithic envelopes)
//   - ID-first cache and localStorage fallback filtering (skips structural
//     validation for untouched sibling projects while preserving quarantine)
//   - Synchronous in-memory cache + keyed single-flight coalescing async write
//     queue (zero stale React closures, zero out-of-order overwrites, per-ID
//     coalescing with zero setTimeout debounce lag)
//   - Single-transaction startup hydration (`idbReadStartupState`)
//   - One-time non-destructive migration from a legacy localStorage key
//     (leaving the legacy key intact for rollback safety)
//   - Automatic localStorage fallback when IndexedDB is unavailable
//   - Schema versioning, stepwise migration ladder, NEWER_SCHEMA preservation
//     + soft-sanitize, corrupt-record quarantine, and STORE_CORRUPT write refusal
//   - C4-guarded Project Pack (.storyboard.json) export & import
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BroadcastChannelLike,
  ExternalChangeEvent,
  ImportProjectOptions,
  ProjectDelta,
  ProjectPack,
  ProjectStore,
  ProjectStoreOptions,
  ReadWarning,
  SoftSanitizeResult,
  StorageSyncMessage,
  StoreEnvelope,
  StoreHeader,
  StoreImportResult,
  StoredProjectBase,
  WriteErrorResult,
  WriteResult,
} from './types';
import { isQuotaError, isRecord, safeErrorMessage } from './validate';
import { exportProjectPack, parseProjectPack, serializeProjectPackJson } from './pack';
import {
  idbCommitPreHydrationDeltas,
  idbCommitProjectDeltas,
  idbMigrateToV2,
  idbReadEnvelope,
  idbReadProjectsByIds,
  idbReadStartupState,
  type IdbProjectsByIdsResult,
} from './idb';
import { createKeyedSingleFlightWriteQueue } from './coalescedWriteQueue';

const LEGACY_SCHEMA_VERSION = 0;

let tabIdSequence = 0;

/**
 * Tracks custom injected `IDBFactory` instances for stores using the default
 * `globalThis.BroadcastChannel` so isolated in-memory `fake-indexeddb` test
 * instances sharing a `dbName` never cross-pollinate, while stores sharing the
 * same `IDBFactory` (and real browser tabs using `globalThis.indexedDB`) sync
 * seamlessly without altering the BroadcastChannel wire payload.
 */
const injectedTabFactories = new Map<string, WeakRef<IDBFactory>>();

type PreHydrationOp<TProject> =
  | { kind: 'save'; project: TProject }
  | { kind: 'delete'; id: string };

function parseSyncMessage(data: unknown): StorageSyncMessage | null {
  if (!isRecord(data)) return null;
  if (
    data.type === 'delta' &&
    typeof data.tabId === 'string' &&
    data.tabId.length > 0 &&
    typeof data.dbName === 'string' &&
    Array.isArray(data.ids) &&
    data.ids.every((id) => typeof id === 'string')
  ) {
    return {
      type: 'delta',
      tabId: data.tabId,
      dbName: data.dbName,
      ids: data.ids,
    };
  }
  return null;
}

type ParsedStore =
  | { kind: 'store'; schemaVersion: number; projects: unknown[] }
  | { kind: 'unreadable' };

function parseStoreValue(parsed: unknown): ParsedStore {
  if (Array.isArray(parsed)) {
    return { kind: 'store', schemaVersion: LEGACY_SCHEMA_VERSION, projects: parsed };
  }
  if (isRecord(parsed)) {
    const version = parsed.schemaVersion;
    const projects = parsed.projects;
    if (typeof version === 'number' && Number.isFinite(version) && Array.isArray(projects)) {
      return { kind: 'store', schemaVersion: version, projects };
    }
  }
  return { kind: 'unreadable' };
}

function parseStoreHeader(value: unknown): StoreHeader | null {
  if (!isRecord(value)) return null;
  if (
    value.layoutVersion === 2 &&
    typeof value.schemaVersion === 'number' &&
    Number.isFinite(value.schemaVersion) &&
    Array.isArray(value.quarantinedEntries)
  ) {
    return {
      layoutVersion: 2,
      schemaVersion: value.schemaVersion,
      quarantinedEntries: value.quarantinedEntries,
    };
  }
  return null;
}

function defaultGenerateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateTabId(): string {
  tabIdSequence += 1;
  return `${defaultGenerateId()}-${tabIdSequence}`;
}

function sortMostRecent<TProject extends StoredProjectBase>(projects: TProject[]): TProject[] {
  return [...projects].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

export function createProjectStore<TProject extends StoredProjectBase>(
  options: ProjectStoreOptions<TProject>,
): ProjectStore<TProject> {
  const {
    dbName,
    domain,
    legacyLocalStorageKey,
    currentSchemaVersion,
    migrations,
    migrate,
    validate,
    softSanitizeNewer,
    logPrefix = '[projectStorage]',
  } = options;

  const storageKey = legacyLocalStorageKey ?? `${dbName}:projects`;
  const migratedMarkerKey = `${storageKey}:migrated`;

  // ── Runtime backend resolution (dynamic so test stubs work cleanly) ────────
  function resolveIndexedDB(): IDBFactory | null {
    if (options.indexedDB !== undefined) return options.indexedDB;
    if (typeof globalThis !== 'undefined' && typeof (globalThis as { indexedDB?: unknown }).indexedDB !== 'undefined') {
      return (globalThis as { indexedDB: IDBFactory }).indexedDB ?? null;
    }
    return null;
  }

  function resolveStorage(): Storage | null {
    if (options.storage !== undefined) return options.storage;
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function devWarn(message: string, context?: unknown): void {
    try {
      if (context === undefined) console.warn(`${logPrefix} ${message}`);
      else console.warn(`${logPrefix} ${message}`, context);
    } catch {
      // Never let diagnostics break reads/writes.
    }
  }

  function isValidProject(value: unknown): value is TProject {
    try {
      return validate(value).valid;
    } catch {
      return false;
    }
  }

  /**
   * ID-first predicate: checks the project identifier BEFORE running full
   * structural validation so untouched sibling projects never pay deep
   * validation cost while corrupt entries sharing `targetId` still fail
   * `isValidProject` and remain safely quarantined.
   */
  function isMatchingValidProject(entry: unknown, targetId: string): boolean {
    return isRecord(entry) && entry.id === targetId && isValidProject(entry);
  }

  function runMigrationLadder(projects: unknown[], fromVersion: number): unknown[] {
    let data = projects;
    if (migrations) {
      for (let v = fromVersion; v < currentSchemaVersion; v++) {
        const step = migrations[v];
        data = step ? step(data) : data;
      }
    }
    if (migrate) {
      data = data.map((entry) => {
        try {
          return migrate(entry);
        } catch {
          return entry;
        }
      });
    }
    return data;
  }

  /**
   * Partition a raw entry list into keyed `projects` records and `quarantinedEntries`
   * for v2 IndexedDB persistence without losing corrupt or newer-schema records.
   */
  function partitionEntriesForV2(
    entries: unknown[],
    schemaVersion: number,
  ): {
    projects: Array<{ id: string; value: unknown }>;
    quarantinedEntries: unknown[];
  } {
    const byId = new Map<string, unknown>();
    const quarantinedEntries: unknown[] = [];

    if (schemaVersion > currentSchemaVersion) {
      for (const entry of entries) {
        if (isRecord(entry) && typeof entry.id === 'string' && entry.id.length > 0 && !byId.has(entry.id)) {
          byId.set(entry.id, entry);
        } else {
          quarantinedEntries.push(entry);
        }
      }
    } else {
      for (const entry of entries) {
        if (isValidProject(entry)) {
          byId.set(entry.id, entry);
        } else {
          quarantinedEntries.push(entry);
        }
      }
    }

    const projects = Array.from(byId.entries(), ([id, value]) => ({ id, value }));
    return { projects, quarantinedEntries };
  }

  // ── In-memory cache, pre-hydration guard, cross-tab sync & error surface ───
  const broadcastChannelName = `storyboard-os:storage:${dbName}`;
  const tabId = generateTabId();
  const usingGlobalBroadcast =
    options.broadcastChannel === undefined && options.createBroadcastChannel === undefined;

  let hydrated = false;
  let activeHydratePromise: Promise<TProject[]> | null = null;
  let cacheGeneration = 0;
  let disposed = false;
  let lastReadWarning: ReadWarning | null = null;
  let lastWriteError: WriteErrorResult | null = null;
  /** Raw unvalidated entries (`null` means the store root is corrupt). */
  let cachedRawEntries: unknown[] | null = [];
  let cachedValidProjects: TProject[] = [];
  let cachedQuarantinedEntries: unknown[] = [];
  let cachedEnvelopeSchemaVersion: number = currentSchemaVersion;
  let cachedCorruptRawBlob: string | null = null;
  let headerPersistedInIdb = false;
  let persistedHeaderSchemaVersion: number | null = null;
  let headerDirty = false;
  let activeIdbFactory: IDBFactory | null = null;
  const pendingPreHydrationOps = new Map<string, PreHydrationOp<TProject>>();
  const localVersionById = new Map<string, number>();
  const externalChangeListeners = new Set<(event: ExternalChangeEvent<TProject>) => void>();
  const persistenceErrorListeners = new Set<(error: WriteErrorResult) => void>();

  let pendingExternalIds = new Set<string>();
  let latestExternalSourceTabId: string | null = null;
  let externalSyncPromise: Promise<void> | null = null;
  let broadcastChannel: BroadcastChannelLike | null = null;
  let broadcastListenerAttachedViaAddEventListener = false;

  function bumpLocalVersion(id: string): void {
    localVersionById.set(id, (localVersionById.get(id) ?? 0) + 1);
  }

  function recordWriteOutcome(result: WriteResult): WriteResult {
    if (result.ok) {
      lastWriteError = null;
      return result;
    }
    lastWriteError = result;
    for (const listener of Array.from(persistenceErrorListeners)) {
      try {
        listener(result);
      } catch {
        // Never let one failing persistence error listener break storage.
      }
    }
    return result;
  }

  function notifyExternalChange(sourceTabId: string, ids: string[]): void {
    if (disposed || externalChangeListeners.size === 0) return;
    const event: ExternalChangeEvent<TProject> = {
      dbName,
      sourceTabId,
      ids,
      projects: sortMostRecent(cachedValidProjects),
    };
    for (const listener of Array.from(externalChangeListeners)) {
      try {
        listener(event);
      } catch {
        // Never let one failing external change listener break sync.
      }
    }
  }

  function postSyncMessage(ids: string[]): void {
    if (disposed || !broadcastChannel || ids.length === 0) return;
    const msg: StorageSyncMessage = {
      type: 'delta',
      tabId,
      dbName,
      ids,
    };
    try {
      broadcastChannel.postMessage(msg);
    } catch {
      // Never let a closed/unavailable BroadcastChannel break committed writes.
    }
  }

  function scheduleExternalSync(sourceTabId: string, ids: string[]): void {
    if (disposed) return;
    for (const id of ids) {
      if (typeof id === 'string' && id.length > 0) {
        pendingExternalIds.add(id);
      }
    }
    if (pendingExternalIds.size === 0) return;
    latestExternalSourceTabId = sourceTabId;
    if (externalSyncPromise === null) {
      externalSyncPromise = drainExternalSync();
    }
  }

  async function drainExternalSync(): Promise<void> {
    try {
      while (!disposed && pendingExternalIds.size > 0) {
        const ids = Array.from(pendingExternalIds);
        const sourceTabId = latestExternalSourceTabId ?? '';
        pendingExternalIds = new Set<string>();
        const gen = cacheGeneration;

        // Wait for local in-flight writes to commit first so external refresh
        // never overwrites uncommitted local edits.
        await idbWriteQueue.flush();
        if (disposed || gen !== cacheGeneration) return;

        const idb = resolveIndexedDB();
        if (!idb) return;

        if (!hydrated && externalChangeListeners.size === 0) {
          // Store has not hydrated yet and nobody is subscribed to external changes;
          // wait for explicit hydrate() so we never flip `hydrated = true` prematurely.
          continue;
        }

        const versionSnapshot = new Map<string, number>();
        for (const id of ids) {
          versionSnapshot.set(id, localVersionById.get(id) ?? 0);
        }

        let fetched: IdbProjectsByIdsResult;
        try {
          fetched = await idbReadProjectsByIds(idb, dbName, ids);
        } catch (err) {
          devWarn('failed to refresh external IndexedDB change', {
            error: safeErrorMessage(err),
            ids,
          });
          continue;
        }

        if (disposed || gen !== cacheGeneration) return;

        const parsedHeader = fetched.header !== undefined ? parseStoreHeader(fetched.header) : null;
        if (
          fetched.legacyEnvelope !== undefined ||
          cachedRawEntries === null ||
          (fetched.header !== undefined &&
            (!parsedHeader || parsedHeader.schemaVersion !== cachedEnvelopeSchemaVersion))
        ) {
          await hydrate();
          if (disposed || gen !== cacheGeneration) return;
          notifyExternalChange(sourceTabId, ids);
          continue;
        }

        if (parsedHeader) {
          cachedQuarantinedEntries = parsedHeader.quarantinedEntries;
          headerPersistedInIdb = true;
          persistedHeaderSchemaVersion = parsedHeader.schemaVersion;
        }

        const appliedIds: string[] = [];
        let nextRaw = cachedRawEntries;
        let nextValid = cachedValidProjects;

        for (const id of ids) {
          if ((localVersionById.get(id) ?? 0) !== (versionSnapshot.get(id) ?? 0)) {
            // A newer local edit occurred on this ID while reading IDB — do not clobber.
            continue;
          }
          const value = fetched.projects.get(id);
          nextRaw = nextRaw.filter((e) => !isMatchingValidProject(e, id));
          nextValid = nextValid.filter((p) => p.id !== id);

          if (value !== undefined) {
            if (isValidProject(value)) {
              nextRaw = [...nextRaw, value];
              nextValid = [...nextValid, value];
            } else {
              nextRaw = [...nextRaw, value];
            }
          }
          appliedIds.push(id);
        }

        cachedRawEntries = nextRaw;
        cachedValidProjects = sortMostRecent(nextValid);

        if (appliedIds.length > 0) {
          notifyExternalChange(sourceTabId, appliedIds);
        }
      }
    } finally {
      externalSyncPromise = null;
    }
  }

  function handleBroadcastEvent(event: { data: unknown }): void {
    if (disposed) return;
    const msg = parseSyncMessage(event?.data);
    if (!msg || msg.tabId === tabId || msg.dbName !== dbName) return;

    if (usingGlobalBroadcast) {
      const myFactory = resolveIndexedDB();
      const senderRef = injectedTabFactories.get(msg.tabId);
      if (senderRef) {
        const senderFactory = senderRef.deref();
        if (!senderFactory) {
          injectedTabFactories.delete(msg.tabId);
          return;
        }
        if (senderFactory !== myFactory) return;
      } else if (
        options.indexedDB != null &&
        options.indexedDB !==
          (typeof globalThis !== 'undefined'
            ? (globalThis as { indexedDB?: unknown }).indexedDB
            : undefined)
      ) {
        return;
      }
    }

    scheduleExternalSync(msg.tabId, msg.ids);
  }

  function initBroadcastChannel(): void {
    if (options.broadcastChannel !== undefined) {
      broadcastChannel = options.broadcastChannel;
    } else if (options.createBroadcastChannel !== undefined) {
      try {
        broadcastChannel = options.createBroadcastChannel(broadcastChannelName);
      } catch (err) {
        devWarn('failed to create BroadcastChannel from custom factory', {
          error: safeErrorMessage(err),
        });
        broadcastChannel = null;
      }
    } else if (
      typeof globalThis !== 'undefined' &&
      typeof (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel === 'function'
    ) {
      try {
        const Ctor = (globalThis as unknown as {
          BroadcastChannel: new (name: string) => BroadcastChannelLike & { unref?: () => void };
        }).BroadcastChannel;
        const ch = new Ctor(broadcastChannelName);
        if (typeof ch.unref === 'function') {
          ch.unref();
        }
        broadcastChannel = ch;
        if (options.indexedDB != null) {
          injectedTabFactories.set(tabId, new WeakRef(options.indexedDB));
        }
      } catch (err) {
        devWarn('BroadcastChannel unavailable — cross-tab sync disabled', {
          error: safeErrorMessage(err),
        });
        broadcastChannel = null;
      }
    }

    if (broadcastChannel) {
      if (typeof broadcastChannel.addEventListener === 'function') {
        broadcastChannel.addEventListener('message', handleBroadcastEvent);
        broadcastListenerAttachedViaAddEventListener = true;
      } else {
        broadcastChannel.onmessage = handleBroadcastEvent;
        broadcastListenerAttachedViaAddEventListener = false;
      }
    }
  }

  initBroadcastChannel();

  const idbWriteQueue = createKeyedSingleFlightWriteQueue<ProjectDelta>(
    async ({ deltas }) => {
      const factory = activeIdbFactory ?? resolveIndexedDB();
      if (!factory) {
        throw new Error('IndexedDB is not available in this environment');
      }

      if (!hydrated) {
        const fallbackHeader: StoreHeader | undefined = hasPendingLegacyLocalStorage()
          ? undefined
          : {
              layoutVersion: 2,
              schemaVersion: cachedEnvelopeSchemaVersion,
              quarantinedEntries: cachedQuarantinedEntries,
            };
        const preRes = await idbCommitPreHydrationDeltas(factory, dbName, deltas, fallbackHeader);
        if (preRes.headerWritten && preRes.headerSchemaVersion !== undefined) {
          headerPersistedInIdb = true;
          persistedHeaderSchemaVersion = preRes.headerSchemaVersion;
          headerDirty = false;
        }
        return;
      }

      const needsHeaderWrite =
        !headerPersistedInIdb ||
        headerDirty ||
        persistedHeaderSchemaVersion !== cachedEnvelopeSchemaVersion;
      const headerToWrite: StoreHeader | undefined = needsHeaderWrite
        ? {
            layoutVersion: 2,
            schemaVersion: cachedEnvelopeSchemaVersion,
            quarantinedEntries: cachedQuarantinedEntries,
          }
        : undefined;

      await idbCommitProjectDeltas(factory, dbName, deltas, headerToWrite);

      if (headerToWrite) {
        headerPersistedInIdb = true;
        persistedHeaderSchemaVersion = headerToWrite.schemaVersion;
        headerDirty = false;
      }
    },
    {
      onSettled: ({ deltas }, result) => {
        recordWriteOutcome(result);
        if (result.ok) {
          postSyncMessage(Array.from(deltas.keys()));
        }
      },
    },
  );

  function evaluateParsedStore(
    store: ParsedStore,
    rawPreview?: string,
  ): {
    rawEntries: unknown[] | null;
    validProjects: TProject[];
    quarantinedEntries: unknown[];
    schemaVersion: number;
    warning: ReadWarning | null;
    migratedEntries?: unknown[];
  } {
    if (store.kind === 'unreadable') {
      devWarn('store unreadable — root is neither a bare array nor an envelope', {
        rawPrefix: rawPreview ? rawPreview.slice(0, 80) : undefined,
      });
      return {
        rawEntries: null,
        validProjects: [],
        quarantinedEntries: [],
        schemaVersion: currentSchemaVersion,
        warning: {
          code: 'STORE_UNREADABLE',
          message: 'Saved projects could not be read — the browser storage entry is corrupt.',
          dropped: 0,
        },
      };
    }

    if (store.schemaVersion > currentSchemaVersion) {
      const sanitized: SoftSanitizeResult<TProject>[] = [];
      if (softSanitizeNewer) {
        for (const entry of store.projects) {
          const res = softSanitizeNewer(entry);
          if (res) sanitized.push(res);
        }
      } else {
        for (const entry of store.projects) {
          if (isValidProject(entry)) {
            sanitized.push({ project: entry, strippedFrameIds: [], strippedConnectionIds: [] });
          }
        }
      }

      const strippedFrameIds = sanitized.flatMap((r) =>
        r.strippedFrameIds.map((fid) => `${r.project.id}/${fid}`),
      );
      const strippedConnectionIds = sanitized.flatMap((r) =>
        r.strippedConnectionIds.map((cid) => `${r.project.id}/${cid}`),
      );
      const strippedCount = strippedFrameIds.length + strippedConnectionIds.length;

      devWarn('newer schema encountered — soft-sanitizing crash shapes, not downgrading', {
        storedVersion: store.schemaVersion,
        currentVersion: currentSchemaVersion,
        projectCount: store.projects.length,
        strippedFrameCount: strippedFrameIds.length,
        strippedConnectionCount: strippedConnectionIds.length,
        strippedFrameIds,
        strippedConnectionIds,
      });

      const stripNotice = strippedCount > 0
        ? ` Soft-sanitize removed ${strippedFrameIds.length} frame(s) and ${strippedConnectionIds.length} connection(s) that could not be rendered safely.`
        : '';

      return {
        rawEntries: store.projects,
        validProjects: sortMostRecent(sanitized.map((r) => r.project)),
        quarantinedEntries: [],
        schemaVersion: store.schemaVersion,
        warning: {
          code: 'NEWER_SCHEMA',
          message:
            'These projects were saved by a newer version of the app. They are shown as-is; ' +
            'save from this older version only if you understand it may drop newer fields.' +
            stripNotice,
          dropped: strippedCount,
          strippedFrameIds: strippedFrameIds.length > 0 ? strippedFrameIds : undefined,
          strippedConnectionIds: strippedConnectionIds.length > 0 ? strippedConnectionIds : undefined,
        },
      };
    }

    const migrated =
      store.schemaVersion < currentSchemaVersion
        ? runMigrationLadder(store.projects, store.schemaVersion)
        : store.projects;

    if (store.schemaVersion < currentSchemaVersion) {
      devWarn('migration ran', {
        fromVersion: store.schemaVersion,
        toVersion: currentSchemaVersion,
        projectCount: migrated.length,
      });
    }

    const valid: TProject[] = [];
    const quarantined: unknown[] = [];
    for (const entry of migrated) {
      if (isValidProject(entry)) {
        valid.push(entry);
      } else {
        quarantined.push(entry);
      }
    }

    const dropped = quarantined.length;
    let warning: ReadWarning | null = null;
    if (dropped > 0) {
      const droppedIds = quarantined.map((e) =>
        isRecord(e) && typeof e.id === 'string' ? e.id : '<no id>',
      );
      devWarn('records dropped during read (failed validation)', {
        dropped,
        ids: droppedIds,
      });
      warning = {
        code: 'RECORDS_DROPPED',
        message: `${dropped} saved ${dropped === 1 ? 'project' : 'projects'} could not be read and ${dropped === 1 ? 'was' : 'were'} skipped. The data is still in browser storage, untouched.`,
        dropped,
      };
    }

    return {
      rawEntries: store.projects,
      validProjects: sortMostRecent(valid),
      quarantinedEntries: quarantined,
      schemaVersion: currentSchemaVersion,
      warning,
      migratedEntries: store.schemaVersion < currentSchemaVersion ? migrated : undefined,
    };
  }

  // ── Sync localStorage path (fallback when IndexedDB is unavailable) ────────
  function readLocalStorageRaw(): { raw: string | null; parsed: ParsedStore | 'empty' | 'json_error' } {
    const storage = resolveStorage();
    if (!storage) return { raw: null, parsed: 'empty' };
    let raw: string | null;
    try {
      raw = storage.getItem(storageKey);
    } catch {
      return { raw: null, parsed: 'empty' };
    }
    if (raw === null || raw === '') return { raw, parsed: 'empty' };
    try {
      const json = JSON.parse(raw);
      return { raw, parsed: parseStoreValue(json) };
    } catch (err) {
      devWarn('store unreadable — JSON.parse failed', {
        error: safeErrorMessage(err),
        rawPrefix: raw.slice(0, 80),
      });
      return { raw, parsed: 'json_error' };
    }
  }

  function readAllFromLocalStorage(): TProject[] {
    lastReadWarning = null;
    cachedCorruptRawBlob = null;
    const { raw, parsed } = readLocalStorageRaw();
    if (parsed === 'empty') {
      cachedRawEntries = [];
      cachedValidProjects = [];
      cachedQuarantinedEntries = [];
      cachedEnvelopeSchemaVersion = currentSchemaVersion;
      return [];
    }
    if (parsed === 'json_error') {
      cachedRawEntries = null;
      cachedValidProjects = [];
      cachedQuarantinedEntries = [];
      cachedCorruptRawBlob = raw;
      lastReadWarning = {
        code: 'STORE_UNREADABLE',
        message: 'Saved projects could not be read — the browser storage entry is corrupt.',
        dropped: 0,
      };
      return [];
    }

    const res = evaluateParsedStore(parsed, raw ?? undefined);
    cachedRawEntries = res.rawEntries;
    cachedValidProjects = res.validProjects;
    cachedQuarantinedEntries = res.quarantinedEntries;
    cachedEnvelopeSchemaVersion = res.schemaVersion;
    if (res.rawEntries === null) cachedCorruptRawBlob = raw;
    lastReadWarning = res.warning;
    return res.validProjects;
  }

  function writeLocalStorage(entries: unknown[]): WriteResult {
    const storage = resolveStorage();
    if (!storage) {
      return { ok: false, code: 'WRITE_FAILED', message: 'Browser storage is not available in this environment' };
    }
    const envelope: StoreEnvelope = { schemaVersion: currentSchemaVersion, projects: entries };
    try {
      storage.setItem(storageKey, JSON.stringify(envelope));
      return { ok: true };
    } catch (err) {
      if (isQuotaError(err)) {
        return {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message: 'Browser storage is full. Delete unused projects to free space.',
        };
      }
      return { ok: false, code: 'WRITE_FAILED', message: safeErrorMessage(err) };
    }
  }

  function corruptWriteResult(action: 'save' | 'delete', projectId: string): WriteResult {
    devWarn(`refusing ${action} — store root is corrupt; writing would wipe siblings`, {
      projectId,
    });
    return {
      ok: false,
      code: 'STORE_CORRUPT',
      message:
        'Browser storage is corrupt and cannot be updated safely. ' +
        'Open Projects to export what you can, then clear site data for this origin and re-import.',
    };
  }

  function hasPendingLegacyLocalStorage(): boolean {
    if (!legacyLocalStorageKey) return false;
    return readLocalStorageRaw().parsed !== 'empty';
  }

  // ── IndexedDB keyed single-flight delta enqueue & single-tx hydration ──────
  function enqueueIdbDelta(factory: IDBFactory, key: string, delta: ProjectDelta): Promise<WriteResult> {
    activeIdbFactory = factory;
    return idbWriteQueue.enqueue(key, delta);
  }

  async function finalizeHydration(
    idb: IDBFactory | null,
    needsRepersistAfterMigration: boolean,
    gen: number,
  ): Promise<TProject[]> {
    if (gen !== cacheGeneration) {
      return sortMostRecent(cachedValidProjects);
    }

    const pending = Array.from(pendingPreHydrationOps.entries());
    pendingPreHydrationOps.clear();

    if (cachedRawEntries === null) {
      if (pending.length > 0 && lastWriteError?.code !== 'STORE_CORRUPT') {
        const [id, op] = pending[pending.length - 1];
        recordWriteOutcome(corruptWriteResult(op.kind === 'save' ? 'save' : 'delete', id));
      }
      hydrated = true;
      return [];
    }

    const deltasToPersist: Array<{ key: string; delta: ProjectDelta }> = [];
    for (const [, op] of pending) {
      if (op.kind === 'save') {
        const res = applyUpsertToCache(op.project);
        if (res.ok) {
          const delta: ProjectDelta = res.incomingValid
            ? { kind: 'put', id: op.project.id, project: op.project }
            : { kind: 'delete', id: op.project.id };
          deltasToPersist.push({ key: op.project.id, delta });
        }
      } else {
        const res = applyDeleteToCache(op.id);
        if (res.ok) {
          deltasToPersist.push({ key: op.id, delta: { kind: 'delete', id: op.id } });
        }
      }
    }

    hydrated = true;

    if (idb && needsRepersistAfterMigration && deltasToPersist.length > 0) {
      for (const item of deltasToPersist) {
        void enqueueIdbDelta(idb, item.key, item.delta);
      }
      await idbWriteQueue.flush();
    }

    return sortMostRecent(cachedValidProjects);
  }

  async function runHydrate(gen: number): Promise<TProject[]> {
    // Wait for any in-flight writes before reading back.
    await idbWriteQueue.flush();
    if (gen !== cacheGeneration) return sortMostRecent(cachedValidProjects);

    const idb = resolveIndexedDB();

    if (!idb) {
      readAllFromLocalStorage();
      return finalizeHydration(null, false, gen);
    }

    lastReadWarning = null;
    cachedCorruptRawBlob = null;

    let startup;
    try {
      startup = await idbReadStartupState(idb, dbName);
    } catch (err) {
      devWarn('IndexedDB read failed — falling back to localStorage', {
        error: safeErrorMessage(err),
      });
      readAllFromLocalStorage();
      return finalizeHydration(null, false, gen);
    }

    if (gen !== cacheGeneration) return sortMostRecent(cachedValidProjects);

    // ── Path 1: Legacy v1 monolithic envelope (or untouched corrupt root) ──
    if (startup.legacyEnvelope !== undefined) {
      const parsed = parseStoreValue(startup.legacyEnvelope);
      const evaluated = evaluateParsedStore(
        parsed,
        typeof startup.legacyEnvelope === 'string' ? startup.legacyEnvelope : undefined,
      );
      if (evaluated.rawEntries === null) {
        cachedRawEntries = null;
        cachedValidProjects = [];
        cachedQuarantinedEntries = [];
        cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
        headerPersistedInIdb = false;
        persistedHeaderSchemaVersion = null;
        headerDirty = false;
        try {
          cachedCorruptRawBlob = typeof startup.legacyEnvelope === 'string'
            ? startup.legacyEnvelope
            : JSON.stringify(startup.legacyEnvelope);
        } catch {
          cachedCorruptRawBlob = null;
        }
        lastReadWarning = evaluated.warning;
        return finalizeHydration(idb, false, gen);
      }

      const entriesToStore = evaluated.migratedEntries ?? evaluated.rawEntries;
      const { projects, quarantinedEntries } =
        evaluated.schemaVersion > currentSchemaVersion
          ? partitionEntriesForV2(entriesToStore, evaluated.schemaVersion)
          : {
              projects: Array.from(
                new Map(evaluated.validProjects.map((p) => [p.id, p as unknown])).entries(),
                ([id, value]) => ({ id, value }),
              ),
              quarantinedEntries: evaluated.quarantinedEntries,
            };

      const v2Header: StoreHeader = {
        layoutVersion: 2,
        schemaVersion: evaluated.schemaVersion,
        quarantinedEntries,
      };

      try {
        await idbMigrateToV2(idb, dbName, {
          header: v2Header,
          projects,
          deleteLegacyEnvelope: true,
        });
        headerPersistedInIdb = true;
        persistedHeaderSchemaVersion = v2Header.schemaVersion;
        headerDirty = false;
      } catch (err) {
        headerPersistedInIdb = false;
        persistedHeaderSchemaVersion = null;
        headerDirty = true;
        devWarn('failed to migrate v1 IndexedDB envelope to per-project v2 store', {
          error: safeErrorMessage(err),
        });
      }

      if (gen !== cacheGeneration) return sortMostRecent(cachedValidProjects);

      cachedRawEntries = entriesToStore;
      cachedValidProjects = evaluated.validProjects;
      cachedQuarantinedEntries = quarantinedEntries;
      cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
      lastReadWarning = evaluated.warning;
      return finalizeHydration(idb, true, gen);
    }

    // ── Path 2: Native v2 per-project IndexedDB layout ─────────────────────
    if (startup.header !== undefined) {
      const header = parseStoreHeader(startup.header);
      if (!header) {
        cachedRawEntries = null;
        cachedValidProjects = [];
        cachedQuarantinedEntries = [];
        cachedEnvelopeSchemaVersion = currentSchemaVersion;
        headerPersistedInIdb = false;
        persistedHeaderSchemaVersion = null;
        headerDirty = false;
        try {
          cachedCorruptRawBlob = typeof startup.header === 'string'
            ? startup.header
            : JSON.stringify(startup.header);
        } catch {
          cachedCorruptRawBlob = null;
        }
        lastReadWarning = {
          code: 'STORE_UNREADABLE',
          message: 'Saved projects could not be read — the browser storage entry is corrupt.',
          dropped: 0,
        };
        return finalizeHydration(idb, false, gen);
      }

      const combinedRaw = [...startup.projects, ...header.quarantinedEntries];
      const evaluated = evaluateParsedStore({
        kind: 'store',
        schemaVersion: header.schemaVersion,
        projects: combinedRaw,
      });

      let migratedV2 = false;
      if (evaluated.migratedEntries && header.schemaVersion < currentSchemaVersion) {
        migratedV2 = true;
        const nextHeader: StoreHeader = {
          layoutVersion: 2,
          schemaVersion: evaluated.schemaVersion,
          quarantinedEntries: evaluated.quarantinedEntries,
        };
        const migratedProjects = Array.from(
          new Map(evaluated.validProjects.map((p) => [p.id, p as unknown])).entries(),
          ([id, value]) => ({ id, value }),
        );
        try {
          await idbMigrateToV2(idb, dbName, {
            header: nextHeader,
            projects: migratedProjects,
          });
          headerPersistedInIdb = true;
          persistedHeaderSchemaVersion = nextHeader.schemaVersion;
          headerDirty = false;
        } catch (err) {
          headerPersistedInIdb = true;
          persistedHeaderSchemaVersion = header.schemaVersion;
          headerDirty = true;
          devWarn('failed to persist migrated v2 projects to IndexedDB', {
            error: safeErrorMessage(err),
          });
        }
        if (gen !== cacheGeneration) return sortMostRecent(cachedValidProjects);
        cachedRawEntries = evaluated.migratedEntries;
        cachedQuarantinedEntries = evaluated.quarantinedEntries;
      } else {
        headerPersistedInIdb = true;
        persistedHeaderSchemaVersion = header.schemaVersion;
        headerDirty = false;
        cachedRawEntries = evaluated.rawEntries;
        cachedQuarantinedEntries =
          header.schemaVersion > currentSchemaVersion
            ? header.quarantinedEntries
            : evaluated.quarantinedEntries;
      }

      cachedValidProjects = evaluated.validProjects;
      cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
      lastReadWarning = evaluated.warning;
      return finalizeHydration(idb, migratedV2, gen);
    }

    // ── Path 3: Empty IndexedDB — one-time migration from legacy localStorage ─
    if (!startup.meta?.migratedFromLocalStorage && legacyLocalStorageKey) {
      const storage = resolveStorage();
      const legacy = readLocalStorageRaw();

      if (legacy.parsed === 'json_error') {
        cachedRawEntries = null;
        cachedValidProjects = [];
        cachedQuarantinedEntries = [];
        cachedCorruptRawBlob = legacy.raw;
        lastReadWarning = {
          code: 'STORE_UNREADABLE',
          message: 'Saved projects could not be read — the browser storage entry is corrupt.',
          dropped: 0,
        };
        return finalizeHydration(idb, false, gen);
      }

      if (legacy.parsed !== 'empty') {
        const evaluated = evaluateParsedStore(legacy.parsed, legacy.raw ?? undefined);
        cachedRawEntries = evaluated.rawEntries;
        cachedValidProjects = evaluated.validProjects;
        cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
        if (evaluated.rawEntries === null) {
          cachedQuarantinedEntries = [];
          cachedCorruptRawBlob = legacy.raw;
          lastReadWarning = evaluated.warning;
          return finalizeHydration(idb, false, gen);
        }

        const entriesToStore = evaluated.migratedEntries ?? evaluated.rawEntries;
        const { projects, quarantinedEntries } =
          evaluated.schemaVersion > currentSchemaVersion
            ? partitionEntriesForV2(entriesToStore, evaluated.schemaVersion)
            : {
                projects: Array.from(
                  new Map(evaluated.validProjects.map((p) => [p.id, p as unknown])).entries(),
                  ([id, value]) => ({ id, value }),
                ),
                quarantinedEntries: evaluated.quarantinedEntries,
              };

        const migratedAt = new Date().toISOString();
        const v2Header: StoreHeader = {
          layoutVersion: 2,
          schemaVersion: evaluated.schemaVersion,
          quarantinedEntries,
        };

        try {
          await idbMigrateToV2(idb, dbName, {
            header: v2Header,
            projects,
            meta: {
              migratedFromLocalStorage: true,
              migratedAt,
              legacyKey: legacyLocalStorageKey,
            },
          });
          headerPersistedInIdb = true;
          persistedHeaderSchemaVersion = v2Header.schemaVersion;
          headerDirty = false;
          if (storage) {
            try {
              storage.setItem(migratedMarkerKey, migratedAt);
            } catch {
              // Marker write is best-effort; never fail migration on quota.
            }
          }
          devWarn('migrated legacy localStorage store to IndexedDB (legacy key retained)', {
            legacyKey: legacyLocalStorageKey,
            dbName,
            projectCount: evaluated.validProjects.length,
          });
        } catch (err) {
          headerPersistedInIdb = false;
          persistedHeaderSchemaVersion = null;
          headerDirty = true;
          devWarn('failed to write migrated store to IndexedDB', {
            error: safeErrorMessage(err),
          });
        }

        if (gen !== cacheGeneration) return sortMostRecent(cachedValidProjects);

        cachedRawEntries = entriesToStore;
        cachedQuarantinedEntries = quarantinedEntries;
        lastReadWarning = evaluated.warning;
        return finalizeHydration(idb, true, gen);
      }
    }

    // ── Path 4: Empty store (or pre-hydration projects staged without header) ─
    if (startup.projects.length > 0) {
      const evaluated = evaluateParsedStore({
        kind: 'store',
        schemaVersion: currentSchemaVersion,
        projects: startup.projects,
      });
      cachedRawEntries = evaluated.rawEntries;
      cachedValidProjects = evaluated.validProjects;
      cachedQuarantinedEntries = evaluated.quarantinedEntries;
      cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
      headerPersistedInIdb = false;
      persistedHeaderSchemaVersion = null;
      headerDirty = true;
      lastReadWarning = evaluated.warning;
      return finalizeHydration(idb, false, gen);
    }

    cachedRawEntries = [];
    cachedValidProjects = [];
    cachedQuarantinedEntries = [];
    cachedEnvelopeSchemaVersion = currentSchemaVersion;
    headerPersistedInIdb = false;
    persistedHeaderSchemaVersion = null;
    headerDirty = false;
    lastReadWarning = null;
    return finalizeHydration(idb, false, gen);
  }

  function hydrate(): Promise<TProject[]> {
    if (activeHydratePromise !== null) {
      return activeHydratePromise;
    }
    const gen = cacheGeneration;
    const promise = runHydrate(gen).finally(() => {
      if (activeHydratePromise === promise) {
        activeHydratePromise = null;
      }
    });
    activeHydratePromise = promise;
    return promise;
  }

  // ── Public read operations ─────────────────────────────────────────────────
  function listProjects(): TProject[] {
    const idb = resolveIndexedDB();
    if (!idb) {
      return readAllFromLocalStorage();
    }
    if (!hydrated) {
      // Best-effort sync read before hydrate() completes: return cached items
      // if any were written synchronously, otherwise peek localStorage if legacy key exists.
      if (
        pendingPreHydrationOps.size > 0 ||
        cachedValidProjects.length > 0 ||
        cachedRawEntries === null
      ) {
        return sortMostRecent(cachedValidProjects);
      }
      if (legacyLocalStorageKey) {
        return readAllFromLocalStorage();
      }
      return [];
    }
    return sortMostRecent(cachedValidProjects);
  }

  function getProject(id: string): TProject | undefined {
    return listProjects().find((p) => p.id === id);
  }

  function getLastReadWarning(): ReadWarning | null {
    return lastReadWarning;
  }

  function getLastWriteError(): WriteErrorResult | null {
    return lastWriteError;
  }

  function onPersistenceError(listener: (error: WriteErrorResult) => void): () => void {
    if (disposed) return () => {};
    persistenceErrorListeners.add(listener);
    return () => {
      persistenceErrorListeners.delete(listener);
    };
  }

  function onExternalChange(listener: (event: ExternalChangeEvent<TProject>) => void): () => void {
    if (disposed) return () => {};
    externalChangeListeners.add(listener);
    return () => {
      externalChangeListeners.delete(listener);
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    pendingExternalIds.clear();
    externalChangeListeners.clear();
    persistenceErrorListeners.clear();
    injectedTabFactories.delete(tabId);
    if (broadcastChannel) {
      try {
        if (broadcastListenerAttachedViaAddEventListener) {
          broadcastChannel.removeEventListener?.('message', handleBroadcastEvent);
        } else {
          broadcastChannel.onmessage = null;
        }
      } catch {
        // Ignore teardown errors on custom channel stubs.
      }
      try {
        broadcastChannel.close();
      } catch {
        // Ignore close errors on already-closed channels.
      }
      broadcastChannel = null;
    }
  }

  // ── Shared cache mutation for upsert / delete (ID-first validation) ────────
  function applyUpsertToCache(project: TProject):
    | { ok: true; incomingValid: boolean }
    | { ok: false; result: WriteResult } {
    if (cachedRawEntries === null) {
      return { ok: false, result: corruptWriteResult('save', project.id) };
    }
    const kept = cachedRawEntries.filter((e) => !isMatchingValidProject(e, project.id));
    const nextEntries = [...kept, project];
    cachedRawEntries = nextEntries;
    cachedEnvelopeSchemaVersion = currentSchemaVersion;
    const nextValid = cachedValidProjects.filter((p) => p.id !== project.id);
    const incomingValid = isValidProject(project);
    if (incomingValid) {
      nextValid.push(project);
    } else {
      cachedQuarantinedEntries = [...cachedQuarantinedEntries, project];
      headerDirty = true;
    }
    cachedValidProjects = sortMostRecent(nextValid);
    return { ok: true, incomingValid };
  }

  function applyDeleteToCache(id: string):
    | { ok: true }
    | { ok: false; result: WriteResult } {
    if (cachedRawEntries === null) {
      return { ok: false, result: corruptWriteResult('delete', id) };
    }
    const nextEntries = cachedRawEntries.filter((e) => !isMatchingValidProject(e, id));
    cachedRawEntries = nextEntries;
    cachedEnvelopeSchemaVersion = currentSchemaVersion;
    cachedValidProjects = cachedValidProjects.filter((p) => p.id !== id);
    return { ok: true };
  }

  // ── Sync localStorage write helpers (preserve exact AP-003 / F-956fcb6d contract) ─
  function readRawLocalStorageEntries(): unknown[] | null {
    const storage = resolveStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(storageKey);
      if (raw === null || raw === '') return [];
      const parsed = parseStoreValue(JSON.parse(raw));
      return parsed.kind === 'store' ? parsed.projects : null;
    } catch {
      return null;
    }
  }

  function saveProject(project: TProject): WriteResult {
    const idb = resolveIndexedDB();
    if (!idb) {
      const storage = resolveStorage();
      if (!storage) {
        return recordWriteOutcome({
          ok: false,
          code: 'WRITE_FAILED',
          message: 'localStorage is not available in this environment',
        });
      }
      const entries = readRawLocalStorageEntries();
      if (entries === null) return recordWriteOutcome(corruptWriteResult('save', project.id));
      const kept = entries.filter((e) => !isMatchingValidProject(e, project.id));
      const nextEntries = [...kept, project];
      const res = writeLocalStorage(nextEntries);
      if (res.ok) {
        cachedRawEntries = nextEntries;
        cachedValidProjects = sortMostRecent([
          ...cachedValidProjects.filter((p) => p.id !== project.id),
          project,
        ]);
      }
      return recordWriteOutcome(res);
    }

    const updated = applyUpsertToCache(project);
    if (!updated.ok) return recordWriteOutcome(updated.result);
    bumpLocalVersion(project.id);
    if (!hydrated) {
      pendingPreHydrationOps.set(project.id, { kind: 'save', project });
    }
    const delta: ProjectDelta = updated.incomingValid
      ? { kind: 'put', id: project.id, project }
      : { kind: 'delete', id: project.id };
    void enqueueIdbDelta(idb, project.id, delta);
    return { ok: true };
  }

  async function saveProjectAsync(project: TProject): Promise<WriteResult> {
    const idb = resolveIndexedDB();
    if (!idb) {
      return saveProject(project);
    }
    if (!hydrated) {
      await hydrate();
    }
    const updated = applyUpsertToCache(project);
    if (!updated.ok) return recordWriteOutcome(updated.result);
    bumpLocalVersion(project.id);
    const delta: ProjectDelta = updated.incomingValid
      ? { kind: 'put', id: project.id, project }
      : { kind: 'delete', id: project.id };
    return enqueueIdbDelta(idb, project.id, delta);
  }

  function deleteProject(id: string): WriteResult {
    const idb = resolveIndexedDB();
    if (!idb) {
      const storage = resolveStorage();
      if (!storage) {
        return recordWriteOutcome({
          ok: false,
          code: 'WRITE_FAILED',
          message: 'localStorage is not available in this environment',
        });
      }
      const entries = readRawLocalStorageEntries();
      if (entries === null) return recordWriteOutcome(corruptWriteResult('delete', id));
      const nextEntries = entries.filter((e) => !isMatchingValidProject(e, id));
      const res = writeLocalStorage(nextEntries);
      if (res.ok) {
        cachedRawEntries = nextEntries;
        cachedValidProjects = cachedValidProjects.filter((p) => p.id !== id);
      }
      return recordWriteOutcome(res);
    }

    const updated = applyDeleteToCache(id);
    if (!updated.ok) return recordWriteOutcome(updated.result);
    bumpLocalVersion(id);
    if (!hydrated) {
      pendingPreHydrationOps.set(id, { kind: 'delete', id });
    }
    void enqueueIdbDelta(idb, id, { kind: 'delete', id });
    return { ok: true };
  }

  async function deleteProjectAsync(id: string): Promise<WriteResult> {
    const idb = resolveIndexedDB();
    if (!idb) {
      return deleteProject(id);
    }
    if (!hydrated) {
      await hydrate();
    }
    const updated = applyDeleteToCache(id);
    if (!updated.ok) return recordWriteOutcome(updated.result);
    bumpLocalVersion(id);
    return enqueueIdbDelta(idb, id, { kind: 'delete', id });
  }

  // ── Raw recovery blobs ─────────────────────────────────────────────────────
  function getRawStoreBlob(): string | null {
    if (cachedCorruptRawBlob !== null) return cachedCorruptRawBlob;
    const storage = resolveStorage();
    if (storage) {
      try {
        const raw = storage.getItem(storageKey);
        if (raw !== null && raw !== '') return raw;
      } catch {
        // Ignore storage read failure.
      }
    }
    if (cachedRawEntries !== null && cachedRawEntries.length > 0) {
      try {
        return JSON.stringify({
          schemaVersion: cachedEnvelopeSchemaVersion,
          projects: cachedRawEntries,
        });
      } catch {
        return null;
      }
    }
    return null;
  }

  async function getRawStoreBlobAsync(): Promise<string | null> {
    if (cachedCorruptRawBlob !== null) return cachedCorruptRawBlob;
    const idb = resolveIndexedDB();
    if (idb) {
      try {
        const env = await idbReadEnvelope(idb, dbName);
        if (env !== undefined) {
          return typeof env === 'string' ? env : JSON.stringify(env);
        }
      } catch {
        // Fall through to localStorage.
      }
    }
    return getRawStoreBlob();
  }

  // ── Project Pack export / import ───────────────────────────────────────────
  function exportPack(project: TProject): ProjectPack<TProject> {
    return exportProjectPack(project, { domain, schemaVersion: currentSchemaVersion });
  }

  function serializePack(project: TProject): string {
    return serializeProjectPackJson(project, { domain, schemaVersion: currentSchemaVersion });
  }

  async function importProjectPack(
    rawJson: string | unknown,
    importOptions?: ImportProjectOptions,
  ): Promise<StoreImportResult<TProject>> {
    if (!hydrated) {
      await hydrate();
    }

    const parsed = parseProjectPack<TProject>(rawJson, {
      domain,
      currentSchemaVersion,
      migrations,
      migrate,
      validate,
      softSanitizeNewer,
    });

    if (!parsed.ok) {
      return {
        ok: false,
        warning: parsed.warning,
        errors: parsed.errors,
      };
    }

    const strategy = importOptions?.strategy ?? 'rename-on-conflict';
    const generateId = importOptions?.generateId ?? defaultGenerateId;
    const existing = getProject(parsed.project.id);

    let projectToSave = parsed.project;
    let renamed = false;

    if (existing && strategy === 'rename-on-conflict') {
      let nextId = generateId();
      while (getProject(nextId)) {
        nextId = generateId();
      }
      const now = new Date().toISOString();
      projectToSave = {
        ...parsed.project,
        id: nextId,
        title: `${parsed.project.title} (Imported)`,
        updatedAt: now,
      };
      renamed = true;
    }

    const writeResult = await saveProjectAsync(projectToSave);
    if (!writeResult.ok) {
      return {
        ok: false,
        warning: {
          code: writeResult.code === 'STORE_CORRUPT' ? 'STORE_UNREADABLE' : 'RECORDS_DROPPED',
          message: writeResult.message,
          dropped: 1,
        },
        writeResult,
      };
    }

    return {
      ok: true,
      project: projectToSave,
      renamed,
      warning: parsed.warning,
      writeResult,
    };
  }

  async function flush(): Promise<void> {
    while (idbWriteQueue.isInFlight() || externalSyncPromise !== null) {
      await idbWriteQueue.flush();
      if (externalSyncPromise !== null) {
        await externalSyncPromise;
      }
    }
  }

  return {
    dbName,
    domain,
    currentSchemaVersion,
    hydrate,
    isHydrated: () => hydrated,
    flush,
    resetCache: () => {
      cacheGeneration += 1;
      hydrated = false;
      activeHydratePromise = null;
      lastReadWarning = null;
      lastWriteError = null;
      cachedRawEntries = [];
      cachedValidProjects = [];
      cachedQuarantinedEntries = [];
      cachedEnvelopeSchemaVersion = currentSchemaVersion;
      cachedCorruptRawBlob = null;
      headerPersistedInIdb = false;
      persistedHeaderSchemaVersion = null;
      headerDirty = false;
      activeIdbFactory = null;
      pendingPreHydrationOps.clear();
      pendingExternalIds.clear();
      localVersionById.clear();
      idbWriteQueue.reset();
    },
    listProjects,
    getProject,
    getLastReadWarning,
    getLastWriteError,
    onPersistenceError,
    onExternalChange,
    dispose,
    saveProject,
    saveProjectAsync,
    deleteProject,
    deleteProjectAsync,
    getRawStoreBlob,
    getRawStoreBlobAsync,
    exportProjectPack: exportPack,
    serializeProjectPack: serializePack,
    importProjectPack,
  };
}
