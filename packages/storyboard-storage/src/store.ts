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
  ImportProjectOptions,
  ProjectDelta,
  ProjectPack,
  ProjectStore,
  ProjectStoreOptions,
  ReadWarning,
  SoftSanitizeResult,
  StoreEnvelope,
  StoreHeader,
  StoreImportResult,
  StoredProjectBase,
  WriteResult,
} from './types';
import { isQuotaError, isRecord, safeErrorMessage } from './validate';
import { exportProjectPack, parseProjectPack, serializeProjectPackJson } from './pack';
import {
  idbCommitProjectDeltas,
  idbMigrateToV2,
  idbReadEnvelope,
  idbReadStartupState,
} from './idb';
import { createKeyedSingleFlightWriteQueue } from './coalescedWriteQueue';

const LEGACY_SCHEMA_VERSION = 0;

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

  // ── In-memory cache & keyed single-flight write queue ──────────────────────
  let hydrated = false;
  let lastReadWarning: ReadWarning | null = null;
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

  const idbWriteQueue = createKeyedSingleFlightWriteQueue<ProjectDelta>(async ({ deltas }) => {
    const factory = activeIdbFactory ?? resolveIndexedDB();
    if (!factory) {
      throw new Error('IndexedDB is not available in this environment');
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
  });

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

  // ── IndexedDB keyed single-flight delta enqueue & single-tx hydration ──────
  function enqueueIdbDelta(factory: IDBFactory, key: string, delta: ProjectDelta): Promise<WriteResult> {
    activeIdbFactory = factory;
    return idbWriteQueue.enqueue(key, delta);
  }

  async function hydrate(): Promise<TProject[]> {
    // Wait for any in-flight writes before reading back.
    await idbWriteQueue.flush();
    const idb = resolveIndexedDB();

    if (!idb) {
      const list = readAllFromLocalStorage();
      hydrated = true;
      return list;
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
      const list = readAllFromLocalStorage();
      hydrated = true;
      return list;
    }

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
        hydrated = true;
        return [];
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

      cachedRawEntries = entriesToStore;
      cachedValidProjects = evaluated.validProjects;
      cachedQuarantinedEntries = quarantinedEntries;
      cachedEnvelopeSchemaVersion = evaluated.schemaVersion;
      lastReadWarning = evaluated.warning;
      hydrated = true;
      return evaluated.validProjects;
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
        hydrated = true;
        return [];
      }

      const combinedRaw = [...startup.projects, ...header.quarantinedEntries];
      const evaluated = evaluateParsedStore({
        kind: 'store',
        schemaVersion: header.schemaVersion,
        projects: combinedRaw,
      });

      if (evaluated.migratedEntries && header.schemaVersion < currentSchemaVersion) {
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
      hydrated = true;
      return evaluated.validProjects;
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
        hydrated = true;
        return [];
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
          hydrated = true;
          return [];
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

        cachedRawEntries = entriesToStore;
        cachedQuarantinedEntries = quarantinedEntries;
        lastReadWarning = evaluated.warning;
        hydrated = true;
        return evaluated.validProjects;
      }
    }

    // ── Path 4: Empty store ────────────────────────────────────────────────
    cachedRawEntries = [];
    cachedValidProjects = [];
    cachedQuarantinedEntries = [];
    cachedEnvelopeSchemaVersion = currentSchemaVersion;
    headerPersistedInIdb = false;
    persistedHeaderSchemaVersion = null;
    headerDirty = false;
    lastReadWarning = null;
    hydrated = true;
    return [];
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
      if (cachedValidProjects.length > 0 || cachedRawEntries === null) {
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
        return { ok: false, code: 'WRITE_FAILED', message: 'localStorage is not available in this environment' };
      }
      const entries = readRawLocalStorageEntries();
      if (entries === null) return corruptWriteResult('save', project.id);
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
      return res;
    }

    const updated = applyUpsertToCache(project);
    if (!updated.ok) return updated.result;
    hydrated = true;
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
    const updated = applyUpsertToCache(project);
    if (!updated.ok) return updated.result;
    hydrated = true;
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
        return { ok: false, code: 'WRITE_FAILED', message: 'localStorage is not available in this environment' };
      }
      const entries = readRawLocalStorageEntries();
      if (entries === null) return corruptWriteResult('delete', id);
      const nextEntries = entries.filter((e) => !isMatchingValidProject(e, id));
      const res = writeLocalStorage(nextEntries);
      if (res.ok) {
        cachedRawEntries = nextEntries;
        cachedValidProjects = cachedValidProjects.filter((p) => p.id !== id);
      }
      return res;
    }

    const updated = applyDeleteToCache(id);
    if (!updated.ok) return updated.result;
    hydrated = true;
    void enqueueIdbDelta(idb, id, { kind: 'delete', id });
    return { ok: true };
  }

  async function deleteProjectAsync(id: string): Promise<WriteResult> {
    const idb = resolveIndexedDB();
    if (!idb) {
      return deleteProject(id);
    }
    const updated = applyDeleteToCache(id);
    if (!updated.ok) return updated.result;
    hydrated = true;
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
    if (hydrated && cachedRawEntries !== null && cachedRawEntries.length > 0) {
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

  return {
    dbName,
    domain,
    currentSchemaVersion,
    hydrate,
    isHydrated: () => hydrated,
    flush: () => idbWriteQueue.flush(),
    resetCache: () => {
      hydrated = false;
      lastReadWarning = null;
      cachedRawEntries = [];
      cachedValidProjects = [];
      cachedQuarantinedEntries = [];
      cachedEnvelopeSchemaVersion = currentSchemaVersion;
      cachedCorruptRawBlob = null;
      headerPersistedInIdb = false;
      persistedHeaderSchemaVersion = null;
      headerDirty = false;
      activeIdbFactory = null;
      idbWriteQueue.reset();
    },
    listProjects,
    getProject,
    getLastReadWarning,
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
