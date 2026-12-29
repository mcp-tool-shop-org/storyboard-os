// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── @storyboard-os/storage — types.ts ────────────────────────────────────────
//
// Domain-agnostic persistence contracts shared by all Storyboard OS verticals.
// Zero imports from core, canvas, routing, or any *-domain package.
// ─────────────────────────────────────────────────────────────────────────────

/** Minimum metadata every persisted Storyboard OS project carries. */
export interface StoredProjectBase {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Result of a write to browser storage (IndexedDB or localStorage fallback).
 * Callers MUST inspect `ok` before displaying a "Saved" state.
 */
export type WriteResult =
  | { ok: true }
  | { ok: false; code: 'QUOTA_EXCEEDED'; message: string }
  | { ok: false; code: 'WRITE_FAILED'; message: string }
  /** Store root is corrupt — refuse to write so sibling projects are not wiped. */
  | { ok: false; code: 'STORE_CORRUPT'; message: string };

/** Failed WriteResult variant surfaced by `getLastWriteError()` and `onPersistenceError()`. */
export type WriteErrorResult = Extract<WriteResult, { ok: false }>;

/** Minimal BroadcastChannel-compatible interface for cross-tab storage synchronization. */
export interface BroadcastChannelLike {
  readonly name?: string;
  postMessage(message: unknown): void;
  close(): void;
  onmessage?: ((event: { data: unknown }) => void) | null;
  addEventListener?: (type: 'message', listener: (event: { data: unknown }) => void) => void;
  removeEventListener?: (type: 'message', listener: (event: { data: unknown }) => void) => void;
}

/** Compact cross-tab sync payload broadcast after a committed IndexedDB delta batch. */
export interface StorageSyncMessage {
  type: 'delta';
  tabId: string;
  dbName: string;
  ids: string[];
}

/** Event delivered to `onExternalChange` subscribers after syncing remote tab changes. */
export interface ExternalChangeEvent<TProject extends StoredProjectBase = StoredProjectBase> {
  dbName: string;
  sourceTabId: string;
  ids: string[];
  projects: TProject[];
}

/** Structured warning codes surfaced on read, migration, or Project Pack import. */
export type ReadWarningCode =
  | 'STORE_UNREADABLE'
  | 'RECORDS_DROPPED'
  | 'NEWER_SCHEMA'
  | 'HANDOFF_NOT_PROJECT_PACK'
  | 'PATCH_PROPOSAL_REQUIRES_REVIEW';

/**
 * Non-throwing diagnostic surfaced when reads skip corrupt records, encounter a
 * newer schema version, find an unreadable store root, or reject a handoff file
 * uploaded to the Project Pack importer.
 */
export interface ReadWarning {
  code: ReadWarningCode;
  message: string;
  /** Number of records skipped/rejected (0 when the entire store root is unreadable). */
  dropped: number;
  /** Frame ids removed by soft-sanitize on a NEWER_SCHEMA load (optional). */
  strippedFrameIds?: string[];
  /** Connection ids removed by soft-sanitize on a NEWER_SCHEMA load (optional). */
  strippedConnectionIds?: string[];
}

export interface ProjectValidationIssue {
  code: string;
  message: string;
}

export interface ProjectValidationResult {
  valid: boolean;
  errors: ProjectValidationIssue[];
}

/** Result of soft-sanitizing one NEWER_SCHEMA project, including strip telemetry. */
export interface SoftSanitizeResult<TProject> {
  project: TProject;
  strippedFrameIds: string[];
  strippedConnectionIds: string[];
}

/** Versioned persistence envelope written to IndexedDB (v1 legacy) and localStorage. */
export interface StoreEnvelope {
  schemaVersion: number;
  projects: unknown[];
}

/**
 * Lightweight metadata stored in IndexedDB (`store` object store, key `'header'`)
 * for the v2 per-project storage layout. Valid projects live individually in the
 * `'projects'` object store keyed by `project.id`; quarantined corrupt records stay
 * here untouched so single-project saves never rewrite sibling projects.
 */
export interface StoreHeader {
  layoutVersion: 2;
  schemaVersion: number;
  quarantinedEntries: unknown[];
}

/** Single-project mutation delta persisted to the v2 `'projects'` object store. */
export type ProjectDelta =
  | { kind: 'put'; id: string; project: unknown }
  | { kind: 'delete'; id: string };

/** Metadata recorded in IndexedDB alongside the envelope. */
export interface StoreMeta {
  migratedFromLocalStorage?: boolean;
  migratedAt?: string;
  legacyKey?: string;
}

/**
 * Canonical lossless backup/restore envelope for an authored Storyboard OS
 * project (`.storyboard.json`).
 *
 * Distinct from downstream Handoff JSON (`formatVersion: 1 | 3`) per the C4
 * authority boundary: Project Packs carry `schemaVersion` and the complete
 * editable project state (including `progress`), whereas Handoff JSON is a
 * one-way deliverable for developers and engine adapters.
 */
export interface ProjectPack<TProject extends StoredProjectBase = StoredProjectBase> {
  kind: 'storyboard-project-pack';
  domain: string;
  schemaVersion: number;
  exportedAt: string;
  project: TProject;
}

export type ProjectPackImportResult<TProject extends StoredProjectBase> =
  | { ok: true; project: TProject; warning?: ReadWarning }
  | { ok: false; warning: ReadWarning; errors?: ProjectValidationIssue[] };

export type ConflictStrategy = 'rename-on-conflict' | 'overwrite';

export interface ImportProjectOptions {
  strategy?: ConflictStrategy;
  /** Optional deterministic id factory (defaults to crypto.randomUUID). */
  generateId?: () => string;
}

export type StoreImportResult<TProject extends StoredProjectBase> =
  | {
      ok: true;
      project: TProject;
      renamed: boolean;
      warning?: ReadWarning;
      writeResult: WriteResult;
    }
  | {
      ok: false;
      warning: ReadWarning;
      errors?: ProjectValidationIssue[];
      writeResult?: WriteResult;
    };

export interface ProjectStoreOptions<TProject extends StoredProjectBase> {
  /** IndexedDB database name (e.g. 'rpg-sb', 'marketing-sb', 'cinematic-sb'). */
  dbName: string;
  /** Vertical identifier stamped on exported/imported Project Packs (e.g. 'rpg'). */
  domain: string;
  /**
   * Optional legacy localStorage key (e.g. 'rpg-sb:projects').
   * When IndexedDB is available and not yet seeded, clean records are copied
   * once into IndexedDB while leaving the legacy key intact for rollback safety.
   * Also used as the fallback key when IndexedDB is unavailable.
   */
  legacyLocalStorageKey?: string;
  /** Current schema version written on every save. */
  currentSchemaVersion: number;
  /**
   * Stepwise migration ladder: `migrations[v]` upgrades a raw project array
   * from schema version `v` to `v + 1`.
   */
  migrations?: Record<number, (projects: unknown[]) => unknown[]>;
  /**
   * Optional per-record normalizer/migrator applied to each raw record before
   * validation when `schemaVersion < currentSchemaVersion` (or on Project Pack
   * import when migrating older packs).
   */
  migrate?: (raw: unknown) => unknown;
  /** Full structural + domain validator. Must return `{ valid, errors }` and never throw. */
  validate: (project: unknown) => ProjectValidationResult;
  /**
   * Optional soft sanitizer for `NEWER_SCHEMA` loads so records saved by a
   * newer build render safely without dropping newer fields.
   */
  softSanitizeNewer?: (raw: unknown) => SoftSanitizeResult<TProject> | null;
  /** Prefix for dev console.warn diagnostics (defaults to '[projectStorage]'). */
  logPrefix?: string;
  /** Optional explicit IndexedDB implementation (defaults to globalThis.indexedDB). */
  indexedDB?: IDBFactory | null;
  /** Optional explicit Storage implementation (defaults to globalThis.localStorage). */
  storage?: Storage | null;
  /**
   * Optional explicit BroadcastChannel-compatible instance for cross-tab sync.
   * Pass `null` to disable cross-tab synchronization. When omitted (along with
   * `createBroadcastChannel`), automatically uses `globalThis.BroadcastChannel`
   * if available (graceful no-op when undefined).
   */
  broadcastChannel?: BroadcastChannelLike | null;
  /**
   * Optional BroadcastChannel factory invoked with `storyboard-os:storage:${dbName}`.
   * Ignored if `broadcastChannel` is explicitly provided.
   */
  createBroadcastChannel?: (channelName: string) => BroadcastChannelLike | null;
}

export interface ProjectStore<TProject extends StoredProjectBase> {
  /** Database / namespace identifier. */
  readonly dbName: string;
  /** Vertical identifier stamped on Project Packs. */
  readonly domain: string;
  /** Current schema version this store reads and writes. */
  readonly currentSchemaVersion: number;

  /**
   * Hydrate the in-memory cache from IndexedDB (running one-time non-destructive
   * migration from `legacyLocalStorageKey` if needed) or from the localStorage
   * fallback. Safe to call multiple times; resolves to the sorted valid list.
   */
  hydrate(): Promise<TProject[]>;
  /** Whether `hydrate()` has completed at least once. */
  isHydrated(): boolean;
  /** Wait for all queued async IndexedDB writes to settle. */
  flush(): Promise<void>;
  /** Reset in-memory cache state (primarily for tests). */
  resetCache(): void;

  /** All valid projects sorted most-recently-updated first. */
  listProjects(): TProject[];
  /** Single valid project by id, or undefined if absent. */
  getProject(id: string): TProject | undefined;
  /** Warning produced by the most recent read or hydration, or null when clean. */
  getLastReadWarning(): ReadWarning | null;
  /**
   * Most recent failed persistence WriteResult (from sync or async writes),
   * cleared on the next successful write or `resetCache()`.
   */
  getLastWriteError(): WriteErrorResult | null;
  /**
   * Subscribe to persistence write errors (including failures from queued
   * synchronous `saveProject` / `deleteProject` calls). Returns an unsubscribe function.
   */
  onPersistenceError(listener: (error: WriteErrorResult) => void): () => void;
  /**
   * Subscribe to external cross-tab IndexedDB changes synced via BroadcastChannel.
   * Returns an unsubscribe function.
   */
  onExternalChange(listener: (event: ExternalChangeEvent<TProject>) => void): () => void;
  /**
   * Close the BroadcastChannel and detach sync/error listeners cleanly.
   * Safe to call multiple times.
   */
  dispose(): void;

  /**
   * Synchronous upsert: updates the in-memory cache immediately (avoiding stale
   * React closures) and either writes synchronously to localStorage (fallback
   * mode) or enqueues a serialized IndexedDB commit.
   */
  saveProject(project: TProject): WriteResult;
  /**
   * Async upsert: updates the in-memory cache synchronously and resolves with
   * the committed IndexedDB (or localStorage fallback) WriteResult.
   */
  saveProjectAsync(project: TProject): Promise<WriteResult>;

  /** Synchronous delete with queued IndexedDB commit (or sync localStorage fallback). */
  deleteProject(id: string): WriteResult;
  /** Async delete resolving once the IndexedDB transaction commits. */
  deleteProjectAsync(id: string): Promise<WriteResult>;

  /** Raw serialized store JSON (sync: from localStorage or cached envelope), or null. */
  getRawStoreBlob(): string | null;
  /** Raw serialized store JSON directly from IndexedDB (falling back to localStorage), or null. */
  getRawStoreBlobAsync(): Promise<string | null>;

  /** Serialize a project into a lossless Project Pack envelope (`schemaVersion`). */
  exportProjectPack(project: TProject): ProjectPack<TProject>;
  /** Serialize a project into formatted Project Pack JSON. */
  serializeProjectPack(project: TProject): string;
  /**
   * Validate, migrate, and persist an uploaded Project Pack JSON string.
   * Rejects `formatVersion` handoff files with `HANDOFF_NOT_PROJECT_PACK`.
   */
  importProjectPack(
    rawJson: string | unknown,
    options?: ImportProjectOptions,
  ): Promise<StoreImportResult<TProject>>;
}
