// SPDX-License-Identifier: MIT
// Copyright (c) 2026 mcp-tool-shop

// ─── storyboard-app-shell / fsaBridge.ts ─────────────────────────────────────
//
// Progressive File System Access API bridge + opt-in "Link Workspace Folder"
// live-watch state machine for zero-egress collaboration with
// `@storyboard-os/sidecar`, `@storyboard-os/mcp`, and `@mcptoolshop/sensor-dramaturg`
// under strict `connect-src 'none'` CSP:
//   - Zero sockets, zero localhost HTTP servers, zero external network calls.
//   - Single-flight recursive `setTimeout` (`1500 ms`) directory polling with
//     `visibilitychange` pause (`PAUSED_HIDDEN`) and `0 ms` catch-up resume.
//   - Post-close OS-assigned `(lastModified, size, digest)` `selfWriteLedger`
//     eliminating FAT32 / WSL2 clock-skew write-read self-trigger loops.
//   - Multi-patch `*.storyboard-patch.json` discovery, 2 MB DoS ceiling,
//     mtime cache, `consumedProposalIds` suppression, `stale_digest` tracking,
//     and graceful `NotAllowedError` / `SecurityError` re-authorization.
//
// ─────────────────────────────────────────────────────────────────────────────

import { PATCH_PROPOSAL_KIND } from '@storyboard-os/core';
import { triggerJsonDownload } from './packFileIo';

export const WORKSPACE_WATCH_POLL_MS = 1500;
export const MAX_PATCH_FILE_BYTES = 2_097_152; // 2 MB DoS ceiling

export interface FileSystemWritableLike {
  write(data: string | Uint8Array): Promise<void>;
  close(): Promise<void>;
}

export interface FileLikeSnapshot {
  readonly lastModified?: number;
  readonly size?: number;
  text(): Promise<string>;
}

export interface FileSystemFileHandleLike {
  readonly kind?: 'file';
  readonly name: string;
  getFile(): Promise<FileLikeSnapshot>;
  createWritable(): Promise<FileSystemWritableLike>;
}

export type FsaPermissionState = 'granted' | 'denied' | 'prompt';

export interface FileSystemDirectoryHandleLike {
  readonly kind?: 'directory';
  readonly name: string;
  values(): AsyncIterable<FileSystemFileHandleLike | { readonly kind?: string; readonly name: string }>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileSystemFileHandleLike>;
  queryPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<FsaPermissionState>;
  requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<FsaPermissionState>;
}

export interface FsaWindowLike {
  readonly isSecureContext?: boolean;
  readonly showOpenFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike[]>;
  readonly showSaveFilePicker?: (opts?: Record<string, unknown>) => Promise<FileSystemFileHandleLike>;
  readonly showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandleLike>;
}

export interface VisibilityDocumentLike {
  readonly visibilityState?: 'visible' | 'hidden' | string;
  addEventListener?(type: 'visibilitychange', listener: () => void): void;
  removeEventListener?(type: 'visibilitychange', listener: () => void): void;
}

export type PickLocalJsonResult =
  | {
      readonly ok: true;
      readonly mode: 'fsa-picker';
      readonly text: string;
      readonly filename: string;
      readonly handle: FileSystemFileHandleLike;
    }
  | {
      readonly ok: false;
      readonly mode: 'cancelled' | 'unsupported';
    };

/** @deprecated Alias kept for callers importing the ok-variant name. */
export type OpenLocalJsonResult = Extract<PickLocalJsonResult, { readonly ok: true }>;

export interface SaveLocalJsonResult {
  readonly ok: boolean;
  readonly mode: 'fsa-handle' | 'fsa-picker' | 'blob-download' | 'cancelled' | 'unsupported';
  readonly handle?: FileSystemFileHandleLike;
  readonly message?: string;
}

export type PickWorkspaceDirectoryResult =
  | {
      readonly ok: true;
      readonly handle: FileSystemDirectoryHandleLike;
    }
  | {
      readonly ok: false;
      readonly mode: 'cancelled' | 'denied' | 'unsupported';
    };

export type WorkspaceWatchState =
  | 'UNLINKED'
  | 'LINKING'
  | 'WATCHING'
  | 'PAUSED_HIDDEN'
  | 'SAVING_BOARD'
  | 'ERROR_BACKOFF'
  | 'PERMISSION_PROMPT_REQUIRED';

export interface DiscoveredPatchProposal {
  readonly filename: string;
  readonly proposalId: string;
  readonly projectId: string;
  readonly domain: string;
  readonly basePackDigest: string;
  readonly createdAt: string;
  readonly lastModified: number;
  readonly rawText: string;
}

export interface WorkspaceWatchSnapshot {
  readonly state: WorkspaceWatchState;
  readonly folderName: string | null;
  readonly pendingProposals: readonly DiscoveredPatchProposal[];
  readonly staleDigestCount: number;
  readonly wrongProjectCount: number;
  readonly lastError: string | null;
}

export interface WorkspaceFolderWatcherOptions {
  readonly projectId: string;
  readonly domain: string;
  readonly activeBoardDigest: string;
  readonly pollIntervalMs?: number;
  readonly win?: FsaWindowLike;
  readonly doc?: VisibilityDocumentLike;
  readonly onSnapshotChange?: (snapshot: WorkspaceWatchSnapshot) => void;
}

export interface WorkspaceFolderWatcher {
  getSnapshot(): WorkspaceWatchSnapshot;
  linkDirectory(existingHandle?: FileSystemDirectoryHandleLike): Promise<boolean>;
  unlink(): void;
  reauthorize(): Promise<boolean>;
  setActiveBoard(projectId: string, activeBoardDigest: string): void;
  markProposalConsumed(proposalId: string): void;
  saveBoardToWorkspace(filename: string, canonicalJsonText: string, digest: string): Promise<boolean>;
  scanNow(): Promise<WorkspaceWatchSnapshot>;
  dispose(): void;
}

interface SelfWriteRecord {
  readonly lastModified: number;
  readonly size: number;
  readonly digest: string;
}

interface CachedPatchEntry {
  readonly filename: string;
  readonly lastModified: number;
  readonly size: number;
  readonly valid: boolean;
  readonly proposal?: DiscoveredPatchProposal;
}

function defaultWindow(): FsaWindowLike | undefined {
  return typeof window !== 'undefined' ? (window as unknown as FsaWindowLike) : undefined;
}

function defaultDocument(): VisibilityDocumentLike | undefined {
  return typeof document !== 'undefined' ? (document as unknown as VisibilityDocumentLike) : undefined;
}

/**
 * Chromium's File System Access API requires single-dot suffixes (e.g. `.json`)
 * in `types[].accept`; multi-dot extensions like `.storyboard.json` throw a
 * TypeError. Filter to valid single-dot suffixes with a `.json` fallback.
 */
function normalizeFsaExtensions(extensions?: readonly string[]): string[] {
  const valid = (extensions ?? ['.json']).filter(
    ext => ext.startsWith('.') && ext.length >= 2 && ext.length <= 16 && !ext.slice(1).includes('.'),
  );
  return valid.length > 0 ? valid : ['.json'];
}

/** True when Chromium File System Access API file pickers are available in a secure context. */
export function isFileSystemAccessSupported(win: FsaWindowLike | undefined = defaultWindow()): boolean {
  if (!win) return false;
  if (win.isSecureContext === false) return false;
  return typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function';
}

/** True when Chromium `window.showDirectoryPicker` is available in a secure context. */
export function isDirectoryAccessSupported(win: FsaWindowLike | undefined = defaultWindow()): boolean {
  if (!win) return false;
  if (win.isSecureContext === false) return false;
  return typeof win.showDirectoryPicker === 'function';
}

/** Prompt the user once via `showDirectoryPicker({ mode: 'readwrite' })`. */
export async function pickWorkspaceDirectoryWithFsa(
  win: FsaWindowLike | undefined = defaultWindow(),
): Promise<PickWorkspaceDirectoryResult> {
  if (!isDirectoryAccessSupported(win) || !win?.showDirectoryPicker) {
    return { ok: false, mode: 'unsupported' };
  }
  try {
    const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
    if (!handle) return { ok: false, mode: 'cancelled' };
    if (handle.queryPermission) {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        const req = handle.requestPermission
          ? await handle.requestPermission({ mode: 'readwrite' })
          : perm;
        if (req !== 'granted') return { ok: false, mode: 'denied' };
      }
    }
    return { ok: true, handle };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, mode: 'cancelled' };
    }
    if (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
      return { ok: false, mode: 'denied' };
    }
    return { ok: false, mode: 'unsupported' };
  }
}

/**
 * Open a local JSON file (`.storyboard-patch.json` or `.storyboard.json`) using
 * `showOpenFilePicker` when supported. Distinguishes user cancellation (`cancelled`)
 * from unavailable FSA (`unsupported`) so callers only fall back to `<input type="file">`
 * when FSA is unavailable.
 */
export async function pickLocalJsonFileWithFsa(options?: {
  readonly description?: string;
  readonly extensions?: readonly string[];
  readonly win?: FsaWindowLike;
}): Promise<PickLocalJsonResult> {
  const win = options?.win ?? defaultWindow();
  if (!isFileSystemAccessSupported(win) || !win?.showOpenFilePicker) {
    return { ok: false, mode: 'unsupported' };
  }

  try {
    const handles = await win.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: options?.description ?? 'Storyboard OS JSON',
          accept: {
            'application/json': normalizeFsaExtensions(options?.extensions),
          },
        },
      ],
    });
    const handle = handles[0];
    if (!handle) return { ok: false, mode: 'cancelled' };
    const file = await handle.getFile();
    const text = await file.text();
    return { ok: true, mode: 'fsa-picker', text, filename: handle.name, handle };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, mode: 'cancelled' };
    }
    return { ok: false, mode: 'unsupported' };
  }
}

/**
 * Save UTF-8 JSON to disk progressively:
 *   1. If an existing `handle` is supplied, writes in-place via `createWritable()`.
 *   2. Else if `showSaveFilePicker` is available, prompts once and returns the new `handle`.
 *   3. Otherwise falls back to `triggerJsonDownload(filename, jsonText)`.
 */
export async function saveLocalJsonFile(
  filename: string,
  jsonText: string,
  options?: {
    readonly existingHandle?: FileSystemFileHandleLike | null;
    readonly win?: FsaWindowLike;
  },
): Promise<SaveLocalJsonResult> {
  const existing = options?.existingHandle;
  if (existing) {
    try {
      const writable = await existing.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return { ok: true, mode: 'fsa-handle', handle: existing };
    } catch {
      // Fall through to picker or blob download if handle permission expired
    }
  }

  const win = options?.win ?? defaultWindow();
  if (isFileSystemAccessSupported(win) && win?.showSaveFilePicker) {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: filename,
        types: [
          {
            description: 'Storyboard OS Project Pack (.storyboard.json)',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();
      return { ok: true, mode: 'fsa-picker', handle };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, mode: 'cancelled', message: 'Save cancelled.' };
      }
    }
  }

  const downloaded = triggerJsonDownload(filename, jsonText);
  return {
    ok: downloaded,
    mode: downloaded ? 'blob-download' : 'unsupported',
  };
}

function isPatchFilename(name: string): boolean {
  if (!name || name.startsWith('.')) return false;
  if (name.endsWith('.tmp')) return false;
  return name.endsWith('.storyboard-patch.json') || name.endsWith('.patch.json');
}

function isPermissionError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'NotAllowedError' || err.name === 'SecurityError')
  );
}

/**
 * Create a zero-egress Chromium File System Access directory watcher implementing
 * the v1.8.0 Steering Governor live-watch state machine (`connect-src 'none'` safe).
 */
export function createWorkspaceFolderWatcher(
  options: WorkspaceFolderWatcherOptions,
): WorkspaceFolderWatcher {
  const pollMs = Math.max(100, options.pollIntervalMs ?? WORKSPACE_WATCH_POLL_MS);
  const win = options.win ?? defaultWindow();
  const doc = options.doc ?? defaultDocument();

  let projectId = options.projectId;
  let activeBoardDigest = options.activeBoardDigest;
  let state: WorkspaceWatchState = 'UNLINKED';
  let dirHandle: FileSystemDirectoryHandleLike | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let scanInFlight: Promise<WorkspaceWatchSnapshot> | null = null;
  let saveInFlight: Promise<boolean> | null = null;
  let pendingSave: { filename: string; canonicalJsonText: string; digest: string } | null = null;
  let consecutiveErrors = 0;
  let lastError: string | null = null;
  let disposed = false;

  const selfWriteLedger = new Map<string, SelfWriteRecord>();
  const seenPatches = new Map<string, CachedPatchEntry>();
  const consumedProposalIds = new Set<string>();

  let pendingProposals: DiscoveredPatchProposal[] = [];
  let staleDigestCount = 0;
  let wrongProjectCount = 0;

  function buildSnapshot(): WorkspaceWatchSnapshot {
    return {
      state,
      folderName: dirHandle ? dirHandle.name : null,
      pendingProposals,
      staleDigestCount,
      wrongProjectCount,
      lastError,
    };
  }

  function emit(): WorkspaceWatchSnapshot {
    const snap = buildSnapshot();
    options.onSnapshotChange?.(snap);
    return snap;
  }

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function recomputeQueuesFromCache(): void {
    const dedupByProposalId = new Map<string, DiscoveredPatchProposal>();
    let stale = 0;
    let wrongProj = 0;

    for (const entry of seenPatches.values()) {
      if (!entry.valid || !entry.proposal) continue;
      const p = entry.proposal;
      if (p.domain !== options.domain || p.projectId !== projectId) {
        wrongProj += 1;
        continue;
      }
      if (consumedProposalIds.has(p.proposalId)) {
        continue;
      }
      if (p.basePackDigest !== activeBoardDigest) {
        stale += 1;
        continue;
      }
      const prev = dedupByProposalId.get(p.proposalId);
      if (!prev || p.lastModified > prev.lastModified) {
        dedupByProposalId.set(p.proposalId, p);
      }
    }

    const nextPending = [...dedupByProposalId.values()];
    nextPending.sort((a, b) => {
      if (b.lastModified !== a.lastModified) return b.lastModified - a.lastModified;
      if (b.createdAt !== a.createdAt) return b.createdAt < a.createdAt ? -1 : 1;
      return a.filename < b.filename ? -1 : a.filename > b.filename ? 1 : 0;
    });

    pendingProposals = nextPending;
    staleDigestCount = stale;
    wrongProjectCount = wrongProj;
  }

  function scheduleNext(delayMs: number): void {
    clearTimer();
    if (disposed || !dirHandle) return;
    if (state !== 'WATCHING' && state !== 'ERROR_BACKOFF') return;
    if (doc?.visibilityState === 'hidden') {
      state = 'PAUSED_HIDDEN';
      emit();
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      void runSingleFlightScan(true);
    }, delayMs);
  }

  async function runSingleFlightScan(rescheduleAfter: boolean): Promise<WorkspaceWatchSnapshot> {
    if (scanInFlight) return scanInFlight;
    if (!dirHandle || disposed) return buildSnapshot();

    scanInFlight = (async () => {
      try {
        if (dirHandle.queryPermission) {
          const perm = await dirHandle.queryPermission({ mode: 'readwrite' });
          if (perm !== 'granted') {
            clearTimer();
            state = 'PERMISSION_PROMPT_REQUIRED';
            lastError = 'Workspace folder permission expired; click Re-authorize to resume watching.';
            return emit();
          }
        }

        const seenOnDisk = new Set<string>();

        for await (const entry of dirHandle.values()) {
          if (!entry || typeof entry.name !== 'string') continue;
          if (entry.kind && entry.kind !== 'file') continue;

          const name = entry.name;
          const selfWrite = selfWriteLedger.get(name);
          const fileHandle = entry as FileSystemFileHandleLike;
          if (typeof fileHandle.getFile !== 'function') continue;

          // Skip non-patch files immediately unless checking selfWriteLedger
          if (!isPatchFilename(name)) {
            if (selfWrite) {
              const f = await fileHandle.getFile();
              if (f.lastModified === selfWrite.lastModified && f.size === selfWrite.size) {
                continue;
              }
            }
            continue;
          }

          const file = await fileHandle.getFile();
          const mtime = typeof file.lastModified === 'number' ? file.lastModified : 0;
          const size = typeof file.size === 'number' ? file.size : 0;

          // Fast gate: ignore 0-byte mid-write atomic truncations and >2MB DoS payloads
          if (size === 0 || size > MAX_PATCH_FILE_BYTES) continue;

          seenOnDisk.add(name);
          const cached = seenPatches.get(name);
          if (cached && cached.lastModified === mtime && cached.size === size) {
            continue;
          }

          const rawText = await file.text();
          if (rawText.length === 0 || rawText.length > MAX_PATCH_FILE_BYTES) continue;

          try {
            const parsed = JSON.parse(rawText) as Record<string, unknown>;
            if (
              parsed &&
              parsed.kind === PATCH_PROPOSAL_KIND &&
              typeof parsed.projectId === 'string' &&
              typeof parsed.domain === 'string' &&
              typeof parsed.basePackDigest === 'string'
            ) {
              const proposalId =
                typeof parsed.proposalId === 'string' && parsed.proposalId.trim().length > 0
                  ? parsed.proposalId
                  : `${name}:${parsed.basePackDigest}:${String(parsed.createdAt ?? mtime)}`;
              seenPatches.set(name, {
                filename: name,
                lastModified: mtime,
                size,
                valid: true,
                proposal: {
                  filename: name,
                  proposalId,
                  projectId: parsed.projectId,
                  domain: parsed.domain,
                  basePackDigest: parsed.basePackDigest,
                  createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
                  lastModified: mtime,
                  rawText,
                },
              });
            } else {
              seenPatches.set(name, { filename: name, lastModified: mtime, size, valid: false });
            }
          } catch {
            seenPatches.set(name, { filename: name, lastModified: mtime, size, valid: false });
          }
        }

        // Evict deleted patch files from cache
        for (const cachedName of [...seenPatches.keys()]) {
          if (!seenOnDisk.has(cachedName)) {
            seenPatches.delete(cachedName);
          }
        }

        consecutiveErrors = 0;
        lastError = null;
        if (state === 'ERROR_BACKOFF') {
          state = 'WATCHING';
        }
        recomputeQueuesFromCache();
        const snap = emit();
        if (rescheduleAfter && state === 'WATCHING') {
          scheduleNext(pollMs);
        }
        return snap;
      } catch (err) {
        if (isPermissionError(err)) {
          clearTimer();
          state = 'PERMISSION_PROMPT_REQUIRED';
          lastError = 'Workspace folder permission revoked; click Re-authorize to resume.';
          return emit();
        }
        consecutiveErrors += 1;
        lastError = err instanceof Error ? err.message : String(err);
        if (err instanceof Error && err.name === 'NotFoundError' && consecutiveErrors >= 5) {
          clearTimer();
          dirHandle = null;
          seenPatches.clear();
          pendingProposals = [];
          state = 'UNLINKED';
          return emit();
        }
        state = 'ERROR_BACKOFF';
        const snap = emit();
        if (rescheduleAfter) {
          scheduleNext(Math.min(pollMs * Math.pow(2, consecutiveErrors - 1), 15_000));
        }
        return snap;
      } finally {
        scanInFlight = null;
      }
    })();

    return scanInFlight;
  }

  function handleVisibilityChange(): void {
    if (disposed || !dirHandle) return;
    if (doc?.visibilityState === 'hidden') {
      if (state === 'WATCHING' || state === 'ERROR_BACKOFF') {
        clearTimer();
        state = 'PAUSED_HIDDEN';
        emit();
      }
    } else if (doc?.visibilityState === 'visible') {
      if (state === 'PAUSED_HIDDEN') {
        state = 'WATCHING';
        emit();
        scheduleNext(0); // Immediate 0ms catch-up scan!
      }
    }
  }

  doc?.addEventListener?.('visibilitychange', handleVisibilityChange);

  return {
    getSnapshot: buildSnapshot,

    async linkDirectory(existingHandle?: FileSystemDirectoryHandleLike): Promise<boolean> {
      if (disposed) return false;
      clearTimer();
      state = 'LINKING';
      emit();

      let handle = existingHandle ?? null;
      if (!handle) {
        const picked = await pickWorkspaceDirectoryWithFsa(win);
        if (!picked.ok) {
          state = picked.mode === 'denied' ? 'PERMISSION_PROMPT_REQUIRED' : 'UNLINKED';
          lastError = picked.mode === 'denied' ? 'Directory read/write permission was not granted.' : null;
          emit();
          return false;
        }
        handle = picked.handle;
      }

      dirHandle = handle;
      consecutiveErrors = 0;
      lastError = null;
      seenPatches.clear();
      state = doc?.visibilityState === 'hidden' ? 'PAUSED_HIDDEN' : 'WATCHING';
      emit();
      if (state === 'WATCHING') {
        await runSingleFlightScan(true);
      }
      return true;
    },

    unlink(): void {
      clearTimer();
      pendingSave = null;
      dirHandle = null;
      seenPatches.clear();
      selfWriteLedger.clear();
      pendingProposals = [];
      staleDigestCount = 0;
      wrongProjectCount = 0;
      lastError = null;
      state = 'UNLINKED';
      emit();
    },

    async reauthorize(): Promise<boolean> {
      if (!dirHandle) return false;
      try {
        const perm = dirHandle.requestPermission
          ? await dirHandle.requestPermission({ mode: 'readwrite' })
          : 'granted';
        if (perm === 'granted') {
          consecutiveErrors = 0;
          lastError = null;
          state = doc?.visibilityState === 'hidden' ? 'PAUSED_HIDDEN' : 'WATCHING';
          emit();
          if (state === 'WATCHING') {
            await runSingleFlightScan(true);
          }
          return true;
        }
        state = 'PERMISSION_PROMPT_REQUIRED';
        emit();
        return false;
      } catch {
        state = 'PERMISSION_PROMPT_REQUIRED';
        emit();
        return false;
      }
    },

    setActiveBoard(nextProjectId: string, nextDigest: string): void {
      if (projectId === nextProjectId && activeBoardDigest === nextDigest) return;
      projectId = nextProjectId;
      activeBoardDigest = nextDigest;
      recomputeQueuesFromCache();
      emit();
    },

    markProposalConsumed(proposalId: string): void {
      if (!proposalId) return;
      consumedProposalIds.add(proposalId);
      recomputeQueuesFromCache();
      emit();
    },

    async saveBoardToWorkspace(
      filename: string,
      canonicalJsonText: string,
      digest: string,
    ): Promise<boolean> {
      if (!dirHandle || disposed) return false;
      if (state === 'PERMISSION_PROMPT_REQUIRED' || state === 'UNLINKED') return false;

      pendingSave = { filename, canonicalJsonText, digest };
      if (saveInFlight) {
        return saveInFlight;
      }

      const prevState = state;
      clearTimer();
      state = 'SAVING_BOARD';
      emit();

      saveInFlight = (async () => {
        try {
          while (pendingSave !== null) {
            const next = pendingSave;
            pendingSave = null;
            if (!dirHandle || disposed) return false;

            const boardFileHandle = await dirHandle.getFileHandle(next.filename, { create: true });
            const bytes = new TextEncoder().encode(next.canonicalJsonText);
            const writable = await boardFileHandle.createWritable();
            await writable.write(bytes);
            await writable.close();

            // Record exact post-close OS-assigned mtime + byte size + digest to prevent self-trigger loops
            const committedFile = await boardFileHandle.getFile();
            selfWriteLedger.set(boardFileHandle.name, {
              lastModified:
                typeof committedFile.lastModified === 'number' ? committedFile.lastModified : 0,
              size: typeof committedFile.size === 'number' ? committedFile.size : bytes.byteLength,
              digest: next.digest,
            });

            activeBoardDigest = next.digest;
          }

          recomputeQueuesFromCache();
          state = doc?.visibilityState === 'hidden' ? 'PAUSED_HIDDEN' : 'WATCHING';
          emit();
          if (state === 'WATCHING') {
            scheduleNext(pollMs);
          }
          return true;
        } catch (err) {
          pendingSave = null;
          if (isPermissionError(err)) {
            state = 'PERMISSION_PROMPT_REQUIRED';
            lastError = 'Permission required to auto-save Project Pack into linked folder.';
            emit();
            return false;
          }
          state = prevState === 'PAUSED_HIDDEN' ? 'PAUSED_HIDDEN' : 'ERROR_BACKOFF';
          lastError = err instanceof Error ? err.message : String(err);
          emit();
          if (state === 'ERROR_BACKOFF') {
            scheduleNext(pollMs * 2);
          }
          return false;
        } finally {
          saveInFlight = null;
        }
      })();

      return saveInFlight;
    },

    async scanNow(): Promise<WorkspaceWatchSnapshot> {
      return runSingleFlightScan(false);
    },

    dispose(): void {
      disposed = true;
      pendingSave = null;
      clearTimer();
      doc?.removeEventListener?.('visibilitychange', handleVisibilityChange);
    },
  };
}
